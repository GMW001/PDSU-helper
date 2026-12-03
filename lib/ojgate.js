'use strict';
/**
 * 全局 POST 闸门（B1）：同一「站点+作业」的 submit / testRun 串行化。
 *
 * 为什么需要：`_respectCooldown` 是"各自 sleep 到点再发"，一旦有两个异步调用方
 * （后续流水线必然出现），两个都会算出相同等待、同时醒来、同时发——冷却形同虚设。
 * 这里用进程内 FIFO + 单飞，保证：
 *   · 相邻 POST 间隔 ≥ cooldown（默认 5.2s）；
 *   · 429 时整条队列一起暂停（不是单个请求重试）；
 *   · 会话失效（dead）后，后续请求直接抛 auth-expired，不白白再发；
 *   · 每批开始时 reset，避免上一批的 dead/pause 毒化下一批。
 *
 * 语义对照（成熟实现）：bottleneck 的 minTime + reservoir=1 + pause/resume，
 * p-queue 的 intervalCap=1/interval=cooldown。这里只取最小必要集，不引依赖。
 */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gates = new Map();   // key → { chain, lastAt, pausedUntil, dead, deadReason }

function gateKey(base, cid) {
  return `${String(base || '').replace(/\/+$/, '')}|${cid == null ? '' : cid}`;
}

function getGate(key) {
  let g = gates.get(key);
  if (!g) {
    g = { chain: Promise.resolve(), lastAt: 0, pausedUntil: 0, dead: false, deadReason: '' };
    gates.set(key, g);
  }
  return g;
}

/** 每批开始时调用：清掉上一批的 dead/pause/时间水位 */
function resetGate(key) {
  const g = getGate(key);
  g.chain = Promise.resolve();
  g.lastAt = 0;
  g.pausedUntil = 0;
  g.dead = false;
  g.deadReason = '';
}

function markDead(key, reason) {
  const g = getGate(key);
  g.dead = true;
  g.deadReason = reason || '会话已失效';
}

function pauseGate(key, ms) {
  const g = getGate(key);
  g.pausedUntil = Math.max(g.pausedUntil, Date.now() + Math.max(0, ms || 0));
}

/**
 * 让 fn 在闸门内执行（串行 + 冷却 + 暂停 + dead 熔断）。
 * 返回 fn 的结果；dead 时抛 code='auth-expired' 的错误。
 */
async function runThrough(key, cooldownMs, fn) {
  const g = getGate(key);
  const prev = g.chain;
  let release;
  g.chain = new Promise(r => { release = r; });
  try {
    await prev;
    const deadErr = () => {
      const e = new Error(g.deadReason || '会话已失效，请重新登录');
      e.code = 'auth-expired';
      return e;
    };
    if (g.dead) throw deadErr();
    const cd = Math.max(0, Number(cooldownMs) || 0);
    const wait = Math.max(0, Math.max(g.lastAt + cd, g.pausedUntil) - Date.now());
    if (wait > 0) await sleep(wait);
    if (g.dead) throw deadErr();
    return await fn();
  } finally {
    g.lastAt = Date.now();
    release();
  }
}

/** 只读快照，供自测/诊断 */
function gateState(key) {
  const g = getGate(key);
  return { lastAt: g.lastAt, pausedUntil: g.pausedUntil, dead: g.dead, deadReason: g.deadReason };
}

module.exports = { gateKey, getGate, resetGate, markDead, pauseGate, runThrough, gateState };
