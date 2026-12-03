'use strict';
/**
 * F3' 自测：collect 的顺序与跳过逻辑。
 *   ① proof 通过 → 只跑 assemble，其余 fact/guess 不跑
 *   ② proof 失败 → 同样跳过其余检查（用 proof 的诊断）
 *   ③ proof 不可用 → assemble + 其余 fact + guess 都跑
 *   ④ 勾"冲突时拦下" + proof 通过 → 仍然跑其余 fact/guess（保留开关语义）
 *   ⑤ assemble 失败 → 不调 port.judge
 */
const { collect } = require('../lib/verify/collect');
const { TIER, CLASS, OUTCOME } = require('../lib/verify/types');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function val(id, tier, cls, calls, issue = null) {
  return { id, tier, class: cls, async check() { calls.push(id); return issue; } };
}
function port(outcome, calls) {
  return {
    available: () => true,
    async judge() { calls.push('judge'); return { id: '样例自检', tier: TIER.PROOF, outcome }; },
  };
}

(async () => {
  // ① proof 通过
  {
    const calls = [];
    const vals = [
      val('assemble', TIER.FACT, CLASS.ASSEMBLE, calls),
      val('fact2', TIER.FACT, CLASS.WELLFORMED, calls),
      val('guess1', TIER.GUESS, CLASS.WELLFORMED, calls),
    ];
    const r = await collect({}, vals, { port: port(OUTCOME.PASS, calls), policy: { onContradiction: 'submit' } });
    ok('① proof 通过：只跑 assemble + judge', calls.join(',') === 'assemble,judge', calls.join(','));
    ok('① facts 只含 assemble', r.facts.length === 1 && r.facts[0].id === 'assemble', JSON.stringify(r.facts.map(f => f.id)));
    ok('① guesses 为空', r.guesses.length === 0);
  }

  // ② proof 失败
  {
    const calls = [];
    const vals = [
      val('assemble', TIER.FACT, CLASS.ASSEMBLE, calls),
      val('fact2', TIER.FACT, CLASS.WELLFORMED, calls),
      val('guess1', TIER.GUESS, CLASS.WELLFORMED, calls),
    ];
    const r = await collect({}, vals, { port: port(OUTCOME.FAIL, calls), policy: { onContradiction: 'submit' } });
    ok('② proof 失败：其余检查跳过', calls.join(',') === 'assemble,judge', calls.join(','));
    ok('② proof 结果保留', r.proof.outcome === OUTCOME.FAIL);
  }

  // ③ 没有裁判
  {
    const calls = [];
    const vals = [
      val('assemble', TIER.FACT, CLASS.ASSEMBLE, calls),
      val('fact2', TIER.FACT, CLASS.WELLFORMED, calls),
      val('guess1', TIER.GUESS, CLASS.WELLFORMED, calls),
    ];
    const r = await collect({}, vals, { port: port(OUTCOME.UNAVAILABLE, calls), policy: { onContradiction: 'submit' } });
    ok('③ 无裁判：fact + guess 都跑', calls.join(',') === 'assemble,judge,fact2,guess1', calls.join(','));
    ok('③ facts 含 assemble + fact2', r.facts.length === 2, JSON.stringify(r.facts.map(f => f.id)));
    ok('③ guesses 含 guess1', r.guesses.length === 1, JSON.stringify(r.guesses.map(g => g.id)));
  }

  // ④ 冲突时拦下（开关语义保留）
  {
    const calls = [];
    const vals = [
      val('assemble', TIER.FACT, CLASS.ASSEMBLE, calls),
      val('fact2', TIER.FACT, CLASS.WELLFORMED, calls),
      val('guess1', TIER.GUESS, CLASS.WELLFORMED, calls),
    ];
    const r = await collect({}, vals, { port: port(OUTCOME.PASS, calls), policy: { onContradiction: 'block' } });
    ok('④ 开关打开：proof 通过也跑其余检查', calls.join(',') === 'assemble,judge,fact2,guess1', calls.join(','));
    ok('④ facts 两条', r.facts.length === 2, JSON.stringify(r.facts.map(f => f.id)));
  }

  // ⑤ assemble 失败不编译
  {
    const calls = [];
    const vals = [
      val('assemble', TIER.FACT, CLASS.ASSEMBLE, calls, { diagnosis: '拼不出来' }),
      val('fact2', TIER.FACT, CLASS.WELLFORMED, calls),
    ];
    const r = await collect({}, vals, { port: port(OUTCOME.PASS, calls), policy: { onContradiction: 'submit' } });
    ok('⑤ assemble 失败：不调 judge', calls.join(',') === 'assemble', calls.join(','));
    ok('⑤ assembleFailed=true', r.assembleFailed === true);
    ok('⑤ proof 标记 not-assemblable', r.proof.why === 'not-assemblable', r.proof.why);
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
