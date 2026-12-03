'use strict';
/**
 * 预算（P1）：轮次 / token / "猜语义建议"轮次。
 * 与旧实现的区别：轮次不再由 solveWithLlm 手写 verifyRound++ 维护，
 * 而是由裁决器在决定 retry 时记账，避免"先发事件后判额度"的错位。
 */
function createBudget(opts = {}) {
  const maxRounds = Math.max(0, Math.floor(Number(opts.maxRounds == null ? 5 : opts.maxRounds)));
  const maxTokens = Number(opts.maxTokens) || 0;
  const maxGuessAdvice = Math.max(0, Math.floor(Number(opts.maxGuessAdvice == null ? 1 : opts.maxGuessAdvice)));
  const used = { rounds: 0, advice: 0, tokens: 0 };
  return {
    maxRounds, maxTokens, maxGuessAdvice, used,
    roundsLeft: () => used.rounds < maxRounds,
    adviceLeft: () => used.advice < maxGuessAdvice,
    tokensExceeded: () => maxTokens > 0 && used.tokens >= maxTokens,
    chargeRound() { used.rounds++; },
    chargeAdvice() { used.advice++; },
    chargeTokens(n) { used.tokens += Number(n) || 0; return !this.tokensExceeded(); },
  };
}

module.exports = { createBudget };
