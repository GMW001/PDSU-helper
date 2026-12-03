'use strict';
/**
 * 验证闭环的类型与常量（P0：先有结构，不改判定）。
 *
 * 三档证据：
 *   proof —— 真编译/真跑（Test Run），唯一能"证明正确"的来源；
 *   fact  —— 确定性检查：只对"失败"确定（pass 不证明什么），再按是否能拼出提交物分两类；
 *   guess —— 正则/白名单启发式：可能误报，长期只作为提示。
 *
 * 注意：P0 阶段这些字段只用于记录/测试，裁决仍然是"首个失败即重做"，
 * 与改造前的行为完全一致；P1 才把它们接进裁决表。
 */
const TIER = Object.freeze({ PROOF: 'proof', FACT: 'fact', GUESS: 'guess' });

/** fact 的两类：assemble=不可/不确信装配（没有提交对象）；wellformed=已装配、形态可疑 */
const CLASS = Object.freeze({ ASSEMBLE: 'assemble', WELLFORMED: 'wellformed' });

const OUTCOME = Object.freeze({ PASS: 'pass', FAIL: 'fail', UNAVAILABLE: 'unavailable' });

/** proof 不可用的原因（P1 用；P0 只保留常量，供后续事件使用） */
const WHY = Object.freeze({
  NO_CLIENT: 'no-client',
  SELF_CHECK_OFF: 'self-check-off',
  NO_SAMPLE: 'no-sample',
  BAD_SAMPLE: 'bad-sample',        // 抽到的样例明显不可信（混入说明文字）→ 跳过自检放行
  NOT_INVITED: 'not-invited',
  TIMEOUT: 'timeout',
  HTTP_ERROR: 'http-error',
  BUDGET: 'budget-exhausted',
  STOPPED: 'stopped',
});

/**
 * 把校验器返回的 issue 规范成 Evidence。
 * 保留原始 issue（raw），因为 P0 的旧逻辑还要用它的 phase/failPhase/emit 字段发事件。
 */
function makeEvidence(validator, issue) {
  return {
    id: validator.id,
    tier: validator.tier || TIER.GUESS,
    class: (issue && issue.class) || validator.class || undefined,
    outcome: OUTCOME.FAIL,
    diagnosis: (issue && issue.diagnosis) || '',
    phase: issue && issue.phase,
    failPhase: issue && issue.failPhase,
    emit: (issue && issue.emit) || {},
    raw: issue,
  };
}

module.exports = { TIER, CLASS, OUTCOME, WHY, makeEvidence };
