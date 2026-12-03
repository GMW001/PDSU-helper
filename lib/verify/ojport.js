'use strict';
/**
 * OJ 端口（P1）：把 OjClient 收窄成"验证只需要的一件事"——给候选代码一个真编译结论。
 *
 * 关键约定：**任何拿不到结论的路径都必须返回 unavailable(why)**，
 * 绝不允许像旧代码那样用 null 同时表示"通过"和"没跑"（那是 v1 漏洞的根源）。
 * 事件名沿用旧 phase（samplecheck-start / -ce / -skip / samplecheck），UI 无需改动。
 */
const { OUTCOME, WHY } = require('./types');
const { normalizeSampleOutput } = require('../llm');
const { extractUndeclared } = require('../ceparse');

const un = (why, error) => ({ id: '样例自检', tier: 'proof', outcome: OUTCOME.UNAVAILABLE, why, error });

/**
 * 样例是否明显不可信。
 * 依据：OJ 的样例输出几乎不可能是中文；一旦抽出来带中文，多半是题面的
 * "说明/注意/解释" 段落被 grab 带进了期望输出——这种样例永远不可能满足，
 * 拿它拦题只会连正确代码一起拦掉（2026-12-02 批次 5 题被连拦 5 轮）。
 * 不可信时选择 fail-open：跳过自检放行，而不是硬拦。
 */
const PROSE_RE = /[\u4e00-\u9fa5]/;
function sampleLooksUnreliable(sample) {
  if (!sample) return null;
  if (PROSE_RE.test(String(sample.output || ''))) return '样例输出里出现中文，疑似把题面说明算进了期望输出';
  if (PROSE_RE.test(String(sample.input || ''))) return '样例输入里出现中文，疑似把题面说明算进了样例';
  return null;
}

/**
 * 首个差异位置提示：模型看到"第 N 个字符不一样 + 两边上下文"比只看两整段输出更容易改对。
 * 返回 { at, line, col, gotCtx, wantCtx }；完全相同返回 null。
 */
function diffHint(got, want) {
  const g = String(got || ''), w = String(want || '');
  if (g === w) return null;
  let i = 0;
  while (i < g.length && i < w.length && g[i] === w[i]) i++;
  const before = g.slice(0, i);
  const line = before.split('\n').length;
  const col = i - before.lastIndexOf('\n');
  return {
    at: i,
    line, col,
    gotCtx: g.slice(Math.max(0, i - 30), i + 50),
    wantCtx: w.slice(Math.max(0, i - 30), i + 50),
  };
}

function createOjPort(client, { target = null, emit = () => {}, onProof = () => {} } = {}) {
  return {
    available: () => !!(client && typeof client.testRun === 'function'),

    /** @returns Evidence：pass / fail（带诊断）/ unavailable（带 why） */
    async judge({ cctx, sample }) {
      if (!sample) return un(WHY.NO_SAMPLE);
      // 样例明显不可信（混入说明文字）→ 跳过自检放行，绝不拿它拦正确代码
      const unreliable = sampleLooksUnreliable(sample);
      if (unreliable) {
        emit('solve', { target, phase: 'samplecheck-skip', error: `${unreliable}，已跳过样例自检放行` });
        return un(WHY.BAD_SAMPLE, unreliable);
      }
      if (cctx && cctx.shouldStop && cctx.shouldStop()) return un(WHY.STOPPED);
      emit('solve', { target, phase: 'samplecheck-start', chars: String(cctx.source || '').length, via: 'testrun' });

      // ① 发 Test Run（题号取负；与正式提交同冷却，防止撞 5 秒限制）
      let tr;
      onProof();
      try {
        tr = await client.testRun({
          pid: target.pid, source: cctx.source, language: 1,
          scope: cctx.scope, fillMode: cctx.isFill ? 'auto' : 'none',
          input: sample.input, out: sample.output,
        });
      } catch (e) {
        const msg = (e && e.message) || String(e);
        emit('solve', { target, phase: 'samplecheck-skip', error: msg });
        return un(WHY.HTTP_ERROR, msg);
      }
      if (!tr || !tr.ok) {
        const why = (((client && client.site) || {}).text || require('../site').getSite().text).notInvited.test(String((tr && tr.raw) || ''))
        ? WHY.NOT_INVITED : WHY.HTTP_ERROR;
        emit('solve', { target, phase: 'samplecheck-skip', error: (tr && tr.error) || 'Test Run 未受理' });
        return un(why, (tr && tr.error) || 'Test Run 未受理');
      }

      // ② 轮询判决 + 取真实输出/编译错误
      const verdict = await client.pollVerdict(tr.solutionId);
      if (!verdict || !verdict.done) {
        emit('solve', { target, phase: 'samplecheck-skip', error: '判决轮询超时' });
        return un(WHY.TIMEOUT);
      }
      const out = await client.fetchRunOutput(tr.solutionId);
      const realText = String((out && out.text) || '').replace(/\r\n/g, '\n');

      // ③ 编译错误（判决码 11）：g++ 错误原文回喂，模型能精确修
      if (verdict.code === 11) {
        emit('solve', { target, phase: 'samplecheck-ce', chars: realText.length });
        // A3：编译器已经点名"谁没声明"，直接把这些符号喂回去，比白名单猜更准
        const syms = extractUndeclared(realText);
        return {
          id: '样例自检', tier: 'proof', outcome: OUTCOME.FAIL,
          phase: 'samplecheck-retry', failPhase: 'samplecheck-fail',
          diagnosis: [
            '你的代码没有通过编译（OJ「测试运行」真实 g++ 报错，已拦下未提交）：',
            '```', realText || '(编译器未返回详情)', '```',
            syms.length
              ? `编译器点名缺少这些名字：${syms.join('、')}。如果它们在模板里被调用过，对应空位要补**完整的函数/类型定义**。`
              : '',
            '请按报错的文件/行号修正代码（常见：漏分号/括号、类型不匹配、在函数里又定义函数、头文件写错），重新输出全部内容。',
          ].filter(Boolean).join('\n'),
          emit: { ce: String(realText).slice(0, 300), undeclared: syms },
        };
      }
      if (!out || !out.ok) {
        emit('solve', { target, phase: 'samplecheck-skip', error: `取输出失败 HTTP ${(out && out.http) || '?'}` });
        return un(WHY.HTTP_ERROR);
      }

      // ④ 运行完成：真实 stdout 与样例期望逐字符比对
      const want = normalizeSampleOutput(sample.output);
      const got = normalizeSampleOutput(realText);
      const same = got === want;
      const diff = same ? null : diffHint(got, want);
      emit('solve', {
        target, phase: 'samplecheck', ok: same, conclusive: true, via: 'testrun', verdict: verdict.code,
        got: String(realText).slice(0, 600), want: String(want).slice(0, 600),
        diffAt: diff ? { at: diff.at, line: diff.line, col: diff.col } : null,
      });
      if (same) return { id: '样例自检', tier: 'proof', outcome: OUTCOME.PASS };
      return {
        id: '样例自检', tier: 'proof', outcome: OUTCOME.FAIL,
        phase: 'samplecheck-retry', failPhase: 'samplecheck-fail',
        diagnosis: [
          '样例跑不过（OJ「测试运行」真编译真跑的结果，这样交上去必错）：程序实际输出是：',
          '```', realText || '(空输出)', '```',
          '而题面要求的样例输出是：',
          '```', want, '```',
          diff ? `首个差异：第 ${diff.line} 行第 ${diff.col} 列（整段第 ${diff.at + 1} 个字符）`
            + `；实际附近「${diff.gotCtx.replace(/\n/g, '⏎')}」，期望附近「${diff.wantCtx.replace(/\n/g, '⏎')}」。`
            : '',
          '请逐字符对照（顺序 / 大小写 / 分隔符 / 空格 / 换行都要一致），找出差异并修正。',
          '如果差的是数值或顺序，说明算法或下标方向错了（例如指针该先移再取值、',
          '该往小下标走却走了大下标、某个位置从没被写入过），要改逻辑而不是改打印。',
        ].filter(Boolean).join('\n'),
        emit: {
          got: String(realText).slice(0, 300), want: String(want).slice(0, 300),
          diffAt: diff ? diff.at : null,
        },
      };
    },
  };
}

module.exports = { createOjPort, diffHint, sampleLooksUnreliable };
