'use strict';
/**
 * 证据收集（P1 + F3'）：按"能不能拼出提交物 → 真编译 → 形态 → 猜测"分层。
 *
 * F3' 调整：
 *   - 先跑 assemble 类（拼不出提交物就不编译、也不跑其他检查）；
 *   - 然后**先做真编译**：proof 一旦有结论（通过/失败），其余静态检查
 *     没有任何机会影响裁决（裁决表本来就 proof 优先），直接跳过；
 *   - 只有在"没有裁判"（无样例/掉登录/自检关）或用户勾了
 *     "冲突时拦下"（onContradiction='block'）时，才跑剩下的 fact + guess。
 *
 * 注意：这不改变任何判决结果，只是不再计算注定被忽略的证据。
 */
const { TIER, CLASS, OUTCOME, makeEvidence } = require('./types');

const pass = v => ({ id: v.id, tier: v.tier, class: v.class, outcome: OUTCOME.PASS, emit: {} });

async function collect(cctx, validators, { port = null, sample = null, policy = null } = {}) {
  const facts = [], guesses = [];

  // ① assemble 类：拼不出提交物时，编译结果没有意义
  for (const v of validators.filter(v => v.tier === TIER.FACT && v.class === CLASS.ASSEMBLE)) {
    const issue = await v.check(cctx);
    facts.push(issue ? makeEvidence(v, issue) : pass(v));
  }
  const assembleFail = facts.find(f => f.outcome === OUTCOME.FAIL && f.class === CLASS.ASSEMBLE);
  if (assembleFail) {
    return {
      assembleFailed: true, facts, guesses,
      proof: { id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.UNAVAILABLE, why: 'not-assemblable' },
    };
  }

  // ② proof 层（assemble 通过才编）
  let proof;
  if (!port || !port.available()) {
    proof = { id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.UNAVAILABLE, why: 'no-client' };
  } else {
    proof = await port.judge({ cctx, sample });
  }

  // ③ proof 有结论 → 其余证据注定被裁决表忽略；除非用户明确要求"信校验器"
  const decided = proof && (proof.outcome === OUTCOME.PASS || proof.outcome === OUTCOME.FAIL);
  const wantContradiction = !!(policy && policy.onContradiction === 'block');
  if (decided && !wantContradiction) {
    return { assembleFailed: false, facts, guesses, proof };
  }

  // ④ 没有裁判（或用户要求冲突时拦下）：形态检查当闸门，猜测只作建议
  for (const v of validators.filter(v => v.tier === TIER.FACT && v.class !== CLASS.ASSEMBLE)) {
    const issue = await v.check(cctx);
    facts.push(issue ? makeEvidence(v, issue) : pass(v));
  }
  for (const v of validators.filter(v => v.tier === TIER.GUESS)) {
    const issue = await v.check(cctx);
    guesses.push(issue ? makeEvidence(v, issue) : pass(v));
  }

  return { assembleFailed: false, facts, guesses, proof };
}

module.exports = { collect };
