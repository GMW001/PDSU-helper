'use strict';
/**
 * 裁决行为自测（P1，替代原 validator-bypass-selftest）：
 *   S1 模型死活不改 + 真编译 CE → 额度用尽拦下（绝不提交已知编译不过的代码）
 *   S2 真编译通过 + 猜测误报 → 1 轮即提交，猜测进 overruled（不再需要"连续两轮降级"）
 *   S3 真编译不可用 + 猜测失败 → 只劝 1 轮，然后按 whenNoProof=allow 提交并标 unverified
 *
 * 旧机制（guess 连续两轮同诊断降级）已删除；这里断言的是新的不变量。
 */
const core = require('../lib/ojcore.js');

let ok = 0, bad = 0;
const t = (name, cond, extra) => {
  if (cond) { ok++; console.log('  PASS  ' + name); }
  else { bad++; console.log('  FAIL  ' + name + (extra ? '  → ' + String(extra).replace(/\s+/g, ' ').slice(0, 240) : '')); }
};
const sep = s => console.log('─'.repeat(64) + (s ? ' ' + s : ''));

const STMT = [
  '组合提交代码，仅需要提交代码填空，不要把所有的都提交了',
  '已经更新为//zzz-c1类型，你应该提交',
  '//zzz-c1',
  '//zzz-c1',
  '形如此类。',
  '',
  '题目描述：读入 n，当 Foo(n) 为真输出 n。',
  '输出格式：一个整数，表示 n',
  '样例输入',
  '5',
  '样例输出',
  '5',
  '',
  '代码模板：',
  '#include <iostream>',
  'int main()',
  '{',
  '    int n;',
  '    std::cin >> n;',
  '//zzz-c1',
  '//zzz-c1',
  '    if (Foo(n)) std::cout << n << std::endl;',
  '    return 0;',
  '}',
].join('\n');

const BAD_ANS = '//zzz-c1\nif (n > 0) tag = 1;\n//zzz-c1';   // 死活不定义 Foo

/** 假 OJ：testRun 可配置成 CE / AC / not invited */
function fakeOj(mode) {
  return {
    async testRun() {
      if (mode === 'notInvited') return { ok: false, error: '作业未解锁（not invited）' };
      return { ok: true, solutionId: 777 };
    },
    async pollVerdict() { return { done: true, code: mode === 'ce' ? 11 : 4 }; },
    async fetchRunOutput() { return { ok: true, http: 200, text: mode === 'ce' ? "error: 'Foo' was not declared in this scope" : '5' }; },
  };
}

function fakeLlm() {
  let call = 0;
  return {
    llm: {
      baseUrl: 'http://fake', model: 'fake-model',
      async chat(req) {
        const sys = String(req.system || '');
        if (/OJ 提交格式分析器/.test(sys)) {
          return { text: '{"mode":"fill","blanks":1,"marker":"//zzz-c1","reason":"成对空位"}', code: '', usage: {}, finishReason: 'stop' };
        }
        call++;
        return { text: BAD_ANS, code: BAD_ANS, usage: {}, finishReason: 'stop' };
      },
      async chatStream(req, onDelta) { const r = await this.chat(req); if (onDelta) onDelta(r.text); return r; },
    },
    calls: () => call,
  };
}

async function run(name, mode, maxVerifyRetry = 5) {
  sep(name);
  const { llm, calls } = fakeLlm();
  const events = [];
  let res = null, threw = null;
  try {
    res = await core.solveWithLlm({ label: 'D', pid: 4, scope: 'contest' }, {
      client: fakeOj(mode), llmClient: llm, emit: (n, p) => events.push(p),
      statementMode: 'manual', manualStatement: STMT, selfCheck: true, maxVerifyRetry,
    });
  } catch (e) { threw = e; }
  return { res, threw, events, calls: calls() };
}

(async () => {
  // S1：真编译一直 CE → 额度用尽拦下，绝不提交
  {
    const { res, threw, events, calls } = await run('S1 模型死活不改 + CE → 拦下', 'ce', 5);
    t('S1 抛拦下信号（不再"第 5 轮放行"）', !!threw && /__SAMPLE_CHECK_FAILED__/.test(threw.message), threw && threw.message);
    t('S1 结构化错误码', threw && threw.code === 'verification-blocked', threw && threw.code);
    t('S1 带 decision 记录', threw && threw.decision && threw.decision.action === 'abort', threw && JSON.stringify(threw.decision));
    t('S1 没有返回提交体', !res, JSON.stringify(res && res.source));
    t('S1 每轮都真跑过编译（6 次：5 轮重做 + 最后拦下）', calls === 6, `calls=${calls}`);
    t('S1 发出 samplecheck-fail', events.some(e => e.phase === 'samplecheck-fail'));
    t('S1 从未出现 validator-bypass', !events.some(e => e.phase === 'validator-bypass'));
  }

  // S2：真编译通过 + 猜测误报 → 1 轮提交，记 overruled
  {
    const { res, threw, events, calls } = await run('S2 真编译通过 + 猜测误报 → 直接提交', 'ac', 5);
    t('S2 不抛错', !threw, threw && threw.message);
    t('S2 只问 1 次', calls === 1, `calls=${calls}`);
    const ov = events.find(e => e.phase === 'validator-overruled');
    t("S2 F3'：proof 通过后不跑猜测（无 overruled 事件）", !ov, JSON.stringify(ov));
    t('S2 提交体是模型原样输出（编译器已判合格）', !!(res && res.source && res.source.includes('tag = 1')), res && res.source);
  }

  // S3：真编译不可用 + 猜测失败 → 劝 1 轮 → allow 提交并标 unverified
  {
    const { res, threw, events, calls } = await run('S3 无裁判 + 猜测失败 → 劝 1 轮后放行', 'notInvited', 5);
    t('S3 不抛错', !threw, threw && threw.message);
    t('S3 问了 2 次（首轮 + 劝 1 轮）', calls === 2, `calls=${calls}`);
    t('S3 提交体存在', !!(res && res.source), res && res.source);
    const ov = events.find(e => e.phase === 'validator-overruled');
    t('S3 标记 unverified 提交', events.some(e => e.phase === 'verify-unverified'), JSON.stringify(ov));
    t('S3 出现 samplecheck-skip（not invited）', events.some(e => e.phase === 'samplecheck-skip'));
  }

  sep();
  console.log(`${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ ' + (e.stack || e)); process.exit(1); });
