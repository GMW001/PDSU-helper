'use strict';
/**
 * 思考模式自适应升级自测：
 *   首轮（关思考）样例不过 → 第二轮自动开启思考 → 通过；
 *   escalateThinking:false 时不升级，按原逻辑拦下。
 */
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const STMT = ['补全程序。', '```cpp', 'int main(){', '  //pdsu-c1', '  //pdsu-c1', '}', '```', '',
  '样例输入：', '5', '', '样例输出：', '5'].join('\n');

function mkLlm(tag) {
  return {
    baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', maxTokens: 8192,
    thinking: false, temperature: 0.2,
    async chat(req) {
      const sys = String(req.system || '');
      if (/OJ 提交格式分析器/.test(sys)) {
        return { text: '{"mode":"fill","blanks":1,"marker":"//pdsu-c1","reason":"x"}', code: '', usage: {}, finishReason: 'stop' };
      }
      tag.calls.push({ thinking: !!this.thinking, maxTokens: this.maxTokens });
      const body = this.thinking ? 'GOOD' : 'BAD';
      const text = `//pdsu-c1\n// ${body}\nint x = 1;\n//pdsu-c1`;
      return { text, code: text, usage: { completion_tokens: 5 }, finishReason: 'stop' };
    },
    async chatStream(req, onDelta) { const r = await this.chat(req); if (onDelta) onDelta(r.text); return r; },
  };
}

function mkClient(state) {
  return {
    async testRun({ source }) { state.last = source; return { ok: true, solutionId: '1', http: 200 }; },
    async pollVerdict() { return { done: true, code: 13 }; },
    async fetchRunOutput() { return { ok: true, http: 200, text: state.last.includes('GOOD') ? '5' : '' }; },
  };
}

(async () => {
  // ① 自动升级：首轮 BAD → 升级 → 第二轮 GOOD
  {
    const tag = { calls: [] };
    const events = [];
    let res = null, err = null;
    try {
      res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
        client: mkClient({}), llmClient: mkLlm(tag), emit: (n, p) => events.push(p),
        statementMode: 'manual', manualStatement: STMT, selfCheck: true, maxVerifyRetry: 2,
      });
    } catch (e) { err = e; }
    ok('① 升级后通过', !!res && !err, err && err.message);
    ok('① 发出 thinking-escalated 事件', events.some(e => e.phase === 'thinking-escalated'));
    ok('① 第一轮关思考、第二轮开思考', tag.calls.length >= 2 && tag.calls[0].thinking === false && tag.calls[1].thinking === true,
      JSON.stringify(tag.calls));
    ok('① 升级时提高了 maxTokens', tag.calls[1] && tag.calls[1].maxTokens >= 16384, JSON.stringify(tag.calls[1]));
  }

  // ② 关闭升级：不升级，按原逻辑拦下
  {
    const tag = { calls: [] };
    let res = null, err = null;
    try {
      res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
        client: mkClient({}), llmClient: mkLlm(tag), emit: () => {},
        statementMode: 'manual', manualStatement: STMT, selfCheck: true, maxVerifyRetry: 2,
        escalateThinking: false,
      });
    } catch (e) { err = e; }
    ok('② 关闭升级时被拦下', !res && !!err && err.code === 'verification-blocked', err && err.message);
    ok('② 全程没开思考', tag.calls.every(c => c.thinking === false), JSON.stringify(tag.calls));
  }

  // ③ P2 整批上限：共享预算 max=1 时，第二题不再升级
  {
    const budget = { used: 0, max: 1 };
    const call = async () => {
      const tag = { calls: [] };
      let res = null, err = null;
      try {
        res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
          client: mkClient({}), llmClient: mkLlm(tag), emit: () => {},
          statementMode: 'manual', manualStatement: STMT, selfCheck: true, maxVerifyRetry: 2,
          thinkingBudget: budget,
        });
      } catch (e) { err = e; }
      return { res, err, tag };
    };
    const a = await call();
    const b = await call();
    ok('③ 第一题用掉唯一一次升级并通过', !!a.res && budget.used === 1, JSON.stringify({ ok: !!a.res, used: budget.used }));
    ok('③ 第二题预算耗尽不再升级 → 拦下', !b.res && !!b.err && b.err.code === 'verification-blocked', b.err && b.err.message);
    ok('③ 第二题全程没开思考', b.tag.calls.every(c => c.thinking === false), JSON.stringify(b.tag.calls));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
