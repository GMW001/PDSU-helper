'use strict';
/**
 * 验证引擎（P0 版）：把"跑校验器链"从 solveWithLlm 里搬出来，行为完全不变。
 *
 * P0 的语义 = 改造前：按注册顺序跑，**第一个失败即停**，后续不再执行；
 * 通过则继续下一个。P1 会换成"全部收集 → 裁决表"（proof/fact/guess + assemble 短路），
 * 届时 collect 改成分层收集，arbiter 替换 firstFailure，调用方只认 Evidence。
 */
const { OUTCOME, makeEvidence } = require('./types');

/**
 * 按顺序收集证据，遇到第一个失败就停（P0 兼容语义）。
 * @returns {{evidence: Array, first: object|null}} first 是第一个失败证据
 */
async function collect(cctx, validators) {
  const evidence = [];
  for (const v of validators) {
    const issue = await v.check(cctx);
    if (issue) {
      const ev = makeEvidence(v, issue);
      evidence.push(ev);
      return { evidence, first: ev };
    }
    evidence.push({
      id: v.id, tier: v.tier, class: v.class,
      outcome: OUTCOME.PASS, diagnosis: '', emit: {},
    });
  }
  return { evidence, first: null };
}

/**
 * Evidence → 旧 failure 对象（保持 downstream 字段一致）：
 *   { validator, failPhase, phase, diagnosis, emit, ...原始 issue }
 * proof 证据没有 raw，直接取自身字段；静态校验沿用 raw（字段完全一致）。
 */
function toLegacyFailure(ev) {
  if (!ev) return null;
  const base = {
    validator: ev.id,
    failPhase: ev.failPhase || 'verify-fail',
    phase: ev.phase,
    diagnosis: ev.diagnosis || '',
    emit: ev.emit || {},
  };
  return Object.assign(base, ev.raw || {});
}

module.exports = { collect, toLegacyFailure };
