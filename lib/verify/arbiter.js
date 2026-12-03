'use strict';
/**
 * 裁决器（P1）：纯函数，无 IO。输入一轮的证据，输出 submit / retry / abort。
 *
 * 规则（与 DESIGN-验证闭环重构.md 第 4 节一致）：
 *   0. assemble 失败            → 不编译，直接重问/拦下（没有可提交对象）
 *   1. proof 失败（CE / 输出不符）→ 重问/拦下，回喂真编译诊断
 *   2. proof 通过               → 提交；wellformed 被推翻记 contradiction，guess 记 overruled
 *   3. proof 不可用 + wellformed 失败 → 形态检查恢复为闸门
 *   4. proof 不可用 + 仅 guess 失败   → 最多劝 maxGuessAdvice 轮
 *   5. proof 不可用 + 全过            → whenNoProof: 'allow' → 提交（unverified）/ 'block' → 拦下
 */
const { OUTCOME, TIER } = require('./types');

const oracleOf = proof => {
  if (!proof) return { status: 'unavailable', why: 'no-client' };
  if (proof.outcome === OUTCOME.PASS) return { status: 'pass' };
  if (proof.outcome === OUTCOME.FAIL) return { status: 'fail', why: proof.why || 'verdict' };
  return { status: 'unavailable', why: proof.why || 'unknown' };
};

const reasonOf = ev => ({
  id: ev.id,
  tier: ev.tier,
  diagnosis: ev.diagnosis || '',
  phase: ev.phase,
  failPhase: ev.failPhase,
  emit: ev.emit || {},
  raw: ev.raw,
});

function createArbiterPolicy(opts = {}) {
  return {
    whenNoProof: opts.whenNoProof === 'block' ? 'block' : 'allow',
    onContradiction: opts.onContradiction === 'block' ? 'block' : 'submit',
    maxGuessAdvice: opts.maxGuessAdvice == null ? 1 : Math.max(0, Math.floor(Number(opts.maxGuessAdvice))),
  };
}

/**
 * @param {{proof:object, facts:Array, guesses:Array, assembleFailed:boolean}} collected
 * @param {object} budget  createBudget 实例
 * @param {object} policy
 */
function arbitrate(collected, budget, policy) {
  const { proof, facts, guesses, assembleFailed } = collected;
  const oracle = oracleOf(proof);
  const factsFail = (facts || []).filter(f => f.outcome === OUTCOME.FAIL);
  const guessFail = (guesses || []).filter(g => g.outcome === OUTCOME.FAIL);

  // 0. 拼不出提交物：没有可裁决的对象
  if (assembleFailed) return gate(factsFail[0], oracle);

  // 1. 真编译不通过（CE 或输出不符）
  if (proof && proof.outcome === OUTCOME.FAIL) return gate(proof, oracle);

  // 2. 真编译通过：压制一切形态/猜测告警（严格模式下仍按确定性检查拦下）
  if (proof && proof.outcome === OUTCOME.PASS) {
    if (factsFail.length && policy.onContradiction === 'block') return gate(factsFail[0], oracle);
    const overruled = [...factsFail.map(f => f.id), ...guessFail.map(g => g.id)];
    return {
      action: 'submit', oracle,
      overruled,
      contradiction: factsFail.map(f => f.id),
      unverified: false,
      reason: null,
    };
  }

  // 3. 没有裁判：形态检查当闸门
  if (factsFail.length) return gate(factsFail[0], oracle);

  // 4. 只剩猜测：最多劝 maxGuessAdvice 轮（且要还有总轮次）
  if (guessFail.length && budget.adviceLeft() && budget.roundsLeft()) {
    budget.chargeRound();
    budget.chargeAdvice();
    return { action: 'retry', oracle, overruled: [], contradiction: [], advice: true, reason: reasonOf(guessFail[0]) };
  }

  // 5. 全过但无真编译结论
  if (policy.whenNoProof === 'block') {
    return {
      action: 'abort', oracle, overruled: [], contradiction: [], unverified: true,
      reason: { id: '未验证', tier: TIER.PROOF, diagnosis: '真编译不可用，按严格策略拦下未提交', why: oracle.why },
    };
  }
  return { action: 'submit', oracle, overruled: [], contradiction: [], unverified: true, reason: null };

  function gate(ev, o) {
    if (!ev) return { action: 'submit', oracle: o, overruled: [], contradiction: [], unverified: true, reason: null };
    if (budget.roundsLeft()) {
      budget.chargeRound();
      return { action: 'retry', oracle: o, overruled: [], contradiction: [], reason: reasonOf(ev) };
    }
    return { action: 'abort', oracle: o, overruled: [], contradiction: [], reason: reasonOf(ev) };
  }
}

module.exports = { arbitrate, createArbiterPolicy };
