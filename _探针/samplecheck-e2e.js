'use strict';
/**
 * 端到端自测：提交前样例自检（v1.4.2 起走 OJ「测试运行」真编译真跑，不再 LLM 心算）
 *
 * 场景（真站点 + 真 Test Run，mock 只有 LLM）：
 *   作业 3358 的 pid=12「二叉树高度」（1 个空位，样例期望输出 4 3）。
 *   假模型：
 *     第 1 次生成：错版实现 `return 1;`（高度恒 1）→ OJ 真 Test Run 真跑输出 1 1 ≠ 4 3
 *     → 工具应触发 samplecheck(ok:false) 并把"真实输出 vs 期望"回喂；
 *     第 2 次生成：正确版（空树 0，否则左右高度取大 +1）→ 真 Test Run 输出 4 3 → 放行提交。
 *
 * 前置：_探针/session.txt 有有效会话、账号已解锁作业 3358（浏览器里解锁一次即可）。
 * 用法：node _探针/samplecheck-e2e.js
 */
const fs = require('fs');
const path = require('path');
const core = require('../lib/ojcore.js');

const BAD_FILL = '//pdsu-c1\nreturn 1;\n//pdsu-c1';              // 错版：高度恒 1
const GOOD_FILL = [
  '//pdsu-c1',
  'if(T==NULL) return 0;',
  'int lh=Depth(T->lchild);',
  'int rh=Depth(T->rchild);',
  'return (lh>rh?lh:rh)+1;',
  '//pdsu-c1',
].join('\n');

const seen = { gen: [], history: [] };
let genCall = 0;
const fakeLlm = {
  baseUrl: 'http://fake', model: 'fake-model',
  async chat(req) {
    const sys = String(req.system || '');
    // 记录生成调用的 history（诊断进历史的回归断言用）
    if (!/OJ 提交格式分析器/.test(sys)) {
      seen.history.push(Array.isArray(req.history) ? req.history : []);
    }
    if (/OJ 提交格式分析器/.test(sys)) {
      const text = '{"mode":"fill","blanks":1,"marker":"//pdsu-c1","reason":"模板给了成对空位"}';
      return { text, code: text, usage: {}, finishReason: 'stop' };
    }
    seen.gen.push(String(req.user || ''));
    const text = genCall++ === 0 ? BAD_FILL : GOOD_FILL;
    return { text, code: text, usage: {}, finishReason: 'stop' };
  },
  async chatStream(req, onDelta) {
    const r = await this.chat(req);
    if (onDelta) onDelta(r.text);
    return r;
  },
};

let ok = 0, bad = 0;
const t = (name, cond, extra = '') => {
  if (cond) { ok++; console.log('  PASS  ' + name); }
  else { bad++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')); }
};

(async () => {
  const sid = fs.readFileSync(path.join(__dirname, 'session.txt'), 'utf8').trim();
  const client = new core.OjClient({ base: 'http://39.106.228.241', sid, cid: 3358, retry: 1, timeoutMs: 25000 });
  const un = await core.unlockContest(client, 3358, '456');
  if (!un.ok) {
    console.log('✗ 作业 3358 不可用（未解锁/未开始）：' + (un.error || '') +
      '\n  请在浏览器里打开该作业并解锁后重试（脚本侧解锁本站不可行，见 2026-11-19 日志）');
    process.exit(2);
  }

  const events = [];
  const emit = (name, payload) => events.push({ name, payload });

  const res = await core.solveWithLlm(
    { label: 'M', pid: 12, scope: 'contest' },
    { client, llmClient: fakeLlm, emit, statementMode: 'fetch', contestPassword: '456' }
  );

  // ★ 真站 e2e 的「环境通道」：测试运行（Test Run）接口不可用时明确跳过，
  //   不冒充断言失败（★ 2026-11-22 实录：站点 Test Run 返回 HTTP 500，用例前提失效）。
  const skipEv = events.find(e => e.name === 'solve' && e.payload && e.payload.phase === 'samplecheck-skip');
  const anyCheck = events.find(e => e.name === 'solve' && e.payload && e.payload.phase === 'samplecheck');
  if (skipEv && !anyCheck) {
    console.log('⚠ OJ「测试运行」不可用（' + (skipEv.payload.error || '未知') + '）：真跑前提不成立，本 e2e 跳过 —— 非代码回归，等站点恢复后重跑确认。');
    process.exit(2);
  }

  console.log('─'.repeat(64));
  t('生成被调了 2 次（第 1 版样例跑不过 → 重问）', genCall === 2, `genCall=${genCall}`);

  const starts = events.filter(e => e.name === 'solve' && e.payload && e.payload.phase === 'samplecheck-start');
  const checks = events.filter(e => e.name === 'solve' && e.payload && e.payload.phase === 'samplecheck');
  t('发出了 samplecheck-start 事件（via=testrun）', starts.length >= 1 && starts[0].payload.via === 'testrun',
    starts[0] && JSON.stringify(starts[0].payload).slice(0, 120));
  t('第一次自检判不合格（真编译真跑）', checks[0] && checks[0].payload.ok === false,
    checks[0] && JSON.stringify(checks[0].payload).slice(0, 200));
  t('第一次自检是确定性的（conclusive=true，非心算）', checks[0] && checks[0].payload.conclusive === true);
  t('不合格时回报了实际输出 1', checks[0] && /^1/.test(String(checks[0].payload.got || '').trim()),
    checks[0] && JSON.stringify(checks[0].payload.got));
  t('不合格时回报了期望输出 4 3', checks[0] && /4\s+3/.test(String(checks[0].payload.want || '').trim()));
  t('第二次自检判合格', checks[1] && checks[1].payload.ok === true);

  // v1.4.1：诊断作为 user 轮进 history（重问的 user 只剩题面+指引）
  const h2 = seen.history[1] || [];
  const diag2 = h2.filter(m => m && m.role === 'user' && /自动校验未通过/.test(String(m.content || '')));
  const diagText = diag2.length ? String(diag2[diag2.length - 1].content) : '';
  t('重问 history 诊断轮带「样例跑不过」', /样例跑不过/.test(diagText), diagText.slice(-300));
  t('重问 history 诊断轮注明是「测试运行」真跑结果', /测试运行/.test(diagText));
  t('重问 history 诊断轮提示改逻辑而不是凑格式', /改逻辑/.test(diagText));

  t('最终源码用的是第 2 版（正确高度实现）', /return \(lh>rh\?lh:rh\)\+1;/.test(res.source), res.source.slice(0, 160));
  t('最终源码不含「return 1;」错版', !/return 1;\s*$/.test(res.source.replace(/\r/g, '')));
  t('meta.isFill 为 true', res.meta && res.meta.isFill === true);
  t('标记成对（c1 两次）', (res.source.match(/\/\/pdsu-c1/g) || []).length === 2, res.source.slice(0, 120));

  console.log('─'.repeat(64));
  console.log(`${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ ' + (e.stack || e)); process.exit(1); });
