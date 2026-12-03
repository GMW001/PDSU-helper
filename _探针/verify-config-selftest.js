'use strict';
/**
 * 验证策略开关自测（P3）：
 *   ① onContradiction=submit（默认）：编译器通过就提交，确定性检查被推翻；
 *   ② onContradiction=block（严格）：同样的证据 → 重问/拦下，不提交；
 *   ③ whenNoProof=block：没有真编译结论 → 拦下（不再 fail-open 提交）；
 *   ④ whenNoProof=allow（默认）：没有真编译结论 → 照常提交；
 *   ⑤ runBatch 把 cfg.verify 透传给 solveWithLlm（管道不漏）。
 */
const core = require('../lib/ojcore.js');
const { collect } = require('../lib/verify/collect');
const { arbitrate, createArbiterPolicy } = require('../lib/verify/arbiter');
const { createBudget } = require('../lib/verify/budget');
const { TIER, CLASS, OUTCOME } = require('../lib/verify/types');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};
const isNum = v => typeof v === 'number' && Number.isFinite(v);

const STMT = ['题目描述：补全函数，返回两数之和。', '//pdsu-c1', '//pdsu-c1', '',
  '样例输入：', '2 3', '', '样例输出：', '5'].join('\n');
function mockLlm() {
  return {
    baseUrl: 'http://fake', model: 'fake', maxTokens: 8192,
    async chat(req) {
      const sys = String(req.system || '');
      if (/OJ 提交格式分析器/.test(sys)) {
        return { text: '{"mode":"fill","blanks":1,"marker":"//pdsu-c1","reason":"成对空位"}', code: '', usage: {}, finishReason: 'stop' };
      }
      return { text: '//pdsu-c1\nreturn a + b;\n//pdsu-c1', code: '', usage: { completion_tokens: 5 }, finishReason: 'stop' };
    },
    async chatStream(req, onDelta) { const r = await this.chat(req); if (onDelta) onDelta(r.text); return r; },
  };
}

const fake = (id, tier, cls, issue) => ({ id, tier, class: cls, async check() { return issue; } });
const ctx = { source: 'x', parsed: null, parts: new Map(), res: { text: '' }, fillProto: { blanks: 1, token: '//pdsu-c1' } };
const proofPass = { id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.PASS };
const unavailablePort = { available: () => true, async judge() { return { id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.UNAVAILABLE, why: 'no-sample' }; } };

(async () => {
  // ①/② 冲突策略
  {
    const vs = [fake('花括号配平', TIER.FACT, CLASS.WELLFORMED, { phase: 'brace-retry', failPhase: 'brace-fail', diagnosis: '不配平' })];
    const port = { available: () => true, async judge() { return proofPass; } };
    // F3'：默认策略下 proof 有结论就不跑静态检查 → 直接提交、无 contradiction
    const cDefault = await collect(ctx, vs, { port, sample: {}, policy: { onContradiction: 'submit' } });
    const dAllow = arbitrate(cDefault, createBudget({ maxRounds: 2 }), createArbiterPolicy({ onContradiction: 'submit' }));
    ok('① 默认：proof 通过 → 提交（不跑形态检查）',
      dAllow.action === 'submit' && dAllow.contradiction.length === 0, JSON.stringify(dAllow));
    // 勾"冲突时拦下"：collect 给静态检查机会，冲突才拦
    const cBlock = await collect(ctx, vs, { port, sample: {}, policy: { onContradiction: 'block' } });
    const dBudget = createBudget({ maxRounds: 1 });
    const dBlock = arbitrate(cBlock, dBudget, createArbiterPolicy({ onContradiction: 'block' }));
    ok('② 严格：冲突时转为重问', dBlock.action === 'retry' && dBlock.reason.id === '花括号配平', JSON.stringify(dBlock));
    const dBlock2 = arbitrate(cBlock, dBudget, createArbiterPolicy({ onContradiction: 'block' }));
    ok('② 严格：额度尽后拦下', dBlock2.action === 'abort', JSON.stringify(dBlock2));
  }

  // ③ whenNoProof=block → 无真编译结论时拦下
  {
    let res = null, threw = null;
    try {
      res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
        llmClient: mockLlm(), emit: () => {}, statementMode: 'manual', manualStatement: STMT,
        selfCheck: false, maxVerifyRetry: 0, verify: { whenNoProof: 'block' },
      });
    } catch (e) { threw = e; }
    ok('③ 严格模式：无真编译 → 拦下', !res && !!threw && threw.code === 'verification-blocked', threw && threw.message);
    ok('③ 拦下原因写明未验证', /未验证|真编译/.test(String(threw && threw.blockReason)), threw && threw.blockReason);
    ok('③ 原因不再出现"0 轮/ N 轮仍未通过"的错误措辞', !/\d+ 轮仍未通过/.test(String(threw && threw.blockReason)), threw && threw.blockReason);
  }

  // ③b 冲突严格模式端到端：#if 0 里的孤立 { 让花括号计数误报，但真编译通过
  {
    const CODE = '//pdsu-c1\n#if 0\n{\n#endif\nreturn 0;\n//pdsu-c1';
    const llm = {
      baseUrl: 'http://fake', model: 'fake', maxTokens: 8192,
      async chat(req) {
        const sys = String(req.system || '');
        if (/OJ 提交格式分析器/.test(sys)) return { text: '{"mode":"fill","blanks":1,"marker":"//pdsu-c1","reason":"x"}', code: '', usage: {}, finishReason: 'stop' };
        return { text: CODE, code: CODE, usage: { completion_tokens: 9 }, finishReason: 'stop' };
      },
      async chatStream(req, onDelta) { const r = await this.chat(req); if (onDelta) onDelta(r.text); return r; },
    };
    const oj = {
      async testRun() { return { ok: true, solutionId: 1 }; },
      async pollVerdict() { return { done: true, code: 4 }; },
      async fetchRunOutput() { return { ok: true, http: 200, text: '5' }; },
    };
    const ev = [];
    let res = null, threw = null;
    try {
      res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
        client: oj, llmClient: llm, emit: (n, p) => ev.push(p), statementMode: 'manual',
        manualStatement: STMT, selfCheck: true, maxVerifyRetry: 0,
        verify: { onContradiction: 'block' },
      });
    } catch (e) { threw = e; }
    ok('③b 严格冲突：编译器通过也拦下', !res && !!threw && threw.code === 'verification-blocked', threw && threw.message);
    ok('③b 发出 strict 标记的 contradiction 事件',
      ev.some(e => e.phase === 'validator-contradiction' && e.strict === true),
      JSON.stringify(ev.filter(e => e.phase === 'validator-contradiction')));
    ok('③b 不出现 overruled（没有放行）', !ev.some(e => e.phase === 'validator-overruled'));
  }

  // ④ 默认 allow → 照常提交
  {
    let res = null, threw = null;
    const ev = [];
    try {
      res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
        llmClient: mockLlm(), emit: (n, p) => ev.push(p), statementMode: 'manual', manualStatement: STMT,
        selfCheck: false, maxVerifyRetry: 0,
      });
    } catch (e) { threw = e; }
    ok('④ 默认 fail-open：无真编译也提交', !!res && !threw, threw && threw.message);
    ok('④ 标记 verify-unverified', ev.some(e => e.phase === 'verify-unverified'));
    ok('④ meta.unverified=true', !!(res && res.meta && res.meta.unverified === true));
  }

  // ⑤ runBatch 透传 verify
  {
    let seen = null;
    const http = require('http');
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      if (req.method === 'POST' && u.pathname === '/submit.php') {
        res.writeHead(302, { Location: '/status.php' }); res.end(); return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><body>ok</body></html>');
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    try {
      await core.runBatch({
        base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
        targets: [{ label: 'A', pid: 0, scope: 'contest' }],
        submitGap: 1, pollInterval: 8, timeoutSec: 3, retry: 0, cooldownMs: 1,
        fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false, autoRetry: 0,
        validateTargets: false,
        verify: { whenNoProof: 'block', onContradiction: 'block' },
        obtainSource: async (t, opts) => { seen = opts.verify; return { source: 'int main(){return 0;}', meta: { submitRaw: true } }; },
      }, () => {});
    } finally { srv.close(); }
    ok('⑤ runBatch 把 verify 透传给 solve', !!seen && seen.whenNoProof === 'block' && seen.onContradiction === 'block', JSON.stringify(seen));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
