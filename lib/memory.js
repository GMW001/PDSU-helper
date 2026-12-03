'use strict';
/**
 * lib/memory.js —— 判决落盘（跨轮记忆）。
 *
 * 审计点名的三块短板之一：以前进程一结束全清空，重跑同一个作业从零开始，
 * 模型不知道「上一轮已经交过 3 版都 WA 了、最近一版长什么样」。
 * 这里把每次提交的判决持久化，下一轮开工时读回来：
 *   ① 首次生成也带「历史尝试摘要」（以前反馈只在重试时才有）；
 *   ② 上一轮失败源码回喂，模型「对着错的改」而不是重抽；
 *   ③ 跨轮去重：上一轮交过且未通过的版本，这一轮再生成就拦下。
 *
 * 后端三选一，按环境自动降级，任何一步失败都不抛错（历史读不到不该挡住提交）：
 *   Node    → verdicts/<host>_cid<N>.json（OJ_VERDICT_DIR 可覆盖；asar 内只读则退回 ~/.oj-batch）
 *   浏览器  → localStorage（插件 dashboard 里跨刷新保留）
 *   都没有  → 纯内存（仅本轮有效）
 * 含真实源码，绝不入 git（.gitignore 已封 verdicts/）。
 */
let fs = null, os = null;
try { fs = require('fs'); } catch (e) { /* 浏览器 */ }
try { os = require('os'); } catch (e) { /* 浏览器 */ }
const path = (() => { try { return require('path'); } catch (e) { return null; } })();
const { hashNorm } = require('./srcnorm');

/**
 * ★ 2026-12-02：浏览器打包把 fs 换成了「空实现 shim」，但 require('fs') 仍返回一个
 * 真值对象 —— 结果 backendGet 走 fs 分支、readFileSync 抛错后直接 return null，
 * 永远读不到 localStorage；backendSet 的 writeFileSync 是空操作却 return true，
 * 数据当场丢掉。表现：插件版的跨轮记忆（历史/去重/上一版源码）**完全没生效**，
 * 而 README 写的是「存 localStorage」。
 * 这里用「读一个必然不存在的哨兵文件」区分真 fs 与 shim：真 fs 抛带 code
 * 的错误（ENOENT），shim 抛的是普通 Error（无 code）。
 */
const fsUsable = (() => {
  if (!fs || typeof fs.readFileSync !== 'function') return false;
  try {
    fs.readFileSync('__oj_fs_probe__.tmp');
    return true;                                  // 竟然读到了？当它是真 fs
  } catch (e) {
    return !!(e && e.code);                       // ENOENT → 真 fs；无 code → 浏览器 shim
  }
})();

/** 单个作业最多保留的历史尝试条数（防无限膨胀） */
const MAX_ATTEMPTS = 20;

/**
 * 源码指纹：FNV-1a 32 位，去空白后计算。去重用不着密码学强度，
 * 纯 JS 实现让浏览器端（无 crypto.createHash）也能算出一致的指纹。
 */
function hashSource(src) {
  const s = String(src || '').replace(/\s+/g, '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;   // 强制 32 位无符号
  }
  return h.toString(16).padStart(8, '0');
}

function keyFor(base, cid) {
  const host = String(base || '').replace(/^https?:\/\//, '').replace(/[^a-z0-9.]/gi, '_') || 'oj';
  return `${host}_cid${cid == null ? '' : cid}`;
}

/** Node 后端的文件路径（浏览器后端不用） */
function fileFor(base, cid) {
  const key = keyFor(base, cid);
  if (!path) return key;
  return path.join(verdictDir(), `${key}.json`);
}

/** 判决存储目录（仅 Node 后端有意义）：OJ_VERDICT_DIR 优先；工程根 verdicts/；
 *  打包进 asar 时写不进（虚拟文件系统只读）→ 退回 ~/.oj-batch/verdicts。 */
function verdictDir() {
  if (!fsUsable) return '';
  if (process.env.OJ_VERDICT_DIR) return process.env.OJ_VERDICT_DIR;
  const join = path ? path.join : (...a) => a.join('/');
  const local = join(__dirname, '..', 'verdicts');
  try { fs.mkdirSync(local, { recursive: true }); return local; } catch (e) { /* asar 内只读 */ }
  const home = join(os && os.homedir ? os.homedir() : '/tmp', '.oj-batch', 'verdicts');
  try { fs.mkdirSync(home, { recursive: true }); } catch (e) { /* 最后的挣扎也失败就算了 */ }
  return home;
}

function backendGet(key) {
  if (fsUsable) {
    try { return fs.readFileSync(fileForKey(key), 'utf8'); } catch (e) { return null; }
  }
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem('ojv:' + key) || null;
  } catch (e) { /* 隐私模式等 */ }
  return null;
}
function fileForKey(key) {
  if (!path) return key;
  return path.join(verdictDir(), `${key}.json`);
}
function backendSet(key, json) {
  if (fsUsable) {
    const file = fileForKey(key);
    try {
      const join = path ? path.join : (...a) => a.join('/');
      fs.mkdirSync(path ? path.dirname(file) : '.', { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, json, 'utf8');
      fs.renameSync(tmp, file);
      return true;
    } catch (e) { return false; }
  }
  try {
    if (typeof localStorage !== 'undefined') { localStorage.setItem('ojv:' + key, json); return true; }
  } catch (e) { /* 配额满等 */ }
  return false;
}

/** 读取某作业的历史。损坏/不存在都返回空结构，绝不抛错。 */
function loadVerdicts(base, cid) {
  try {
    const raw = backendGet(keyFor(base, cid));
    if (raw) {
      const data = JSON.parse(raw);
      if (data && typeof data.pids === 'object') return data;
    }
  } catch (e) { /* 不存在或损坏 → 从零开始 */ }
  return { pids: {} };
}

/** "3"/3/"2084" → 数字；空/无法解析 → null。实测数据进存储统一成数字。 */
function numOrNull(v) {
  if (v == null || v === '') return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}

/** 记录一次尝试。entry: { pid, label, verdict, source, time, memory, submitId, ceDetail, ac } */
function recordVerdict(base, cid, entry) {
  if (!entry || entry.pid == null || String(entry.pid) === '') return null;
  const data = loadVerdicts(base, cid);
  const pid = String(entry.pid);
  if (!data.pids[pid]) data.pids[pid] = { attempts: [] };
  const rec = data.pids[pid];
  rec.attempts.push({
    at: new Date().toISOString(),
    label: entry.label || '',
    verdict: String(entry.verdict || ''),
    hash: hashSource(entry.source),
    nhash: hashNorm(entry.source),   // 二级指纹：去注释 + 局部变量归一，用于识别"换汤不换药"
    time: numOrNull(entry.time),
    memory: numOrNull(entry.memory),
    submitId: entry.submitId == null ? null : entry.submitId,
    ce: String(entry.ceDetail || '').slice(0, 600),
  });
  if (rec.attempts.length > MAX_ATTEMPTS) rec.attempts = rec.attempts.slice(-MAX_ATTEMPTS);
  rec.lastVerdict = rec.attempts[rec.attempts.length - 1].verdict;
  rec.lastHash = rec.attempts[rec.attempts.length - 1].hash;
  // 只在未通过的版本上记 lastSource：AC 过的题不需要「对着错的改」
  if (!entry.ac && entry.source) rec.lastSource = String(entry.source).slice(0, 60000);
  if (entry.ac) rec.lastSource = '';
  try { backendSet(keyFor(base, cid), JSON.stringify(data, null, 1)); } catch (e) { /* 存不进就只当本轮记忆 */ }
  return rec;
}

/** 该 pid 历史上所有交过的源码指纹（跨轮去重用） */
/** 该 pid 历史上所有交过的源码指纹（跨轮去重用；精确指纹） */
function seenHashes(rec) {
  return new Set(((rec && rec.attempts) || []).map(a => a.hash).filter(Boolean));
}

/** 该 pid 历史上的"语义等价"指纹（去注释 + 局部变量归一） */
function seenNormHashes(rec) {
  return new Set(((rec && rec.attempts) || []).map(a => a.nhash).filter(Boolean));
}

/**
 * 历史摘要 → 提示词片段。没有历史返回 ''（首次运行零打扰）。
 * @param {object} rec   loadVerdicts().pids[pid]
 * @param {number} limit 最多列最近几次
 */
function historyHint(rec, limit = 6) {
  if (!rec || !rec.attempts || !rec.attempts.length) return '';
  const list = rec.attempts.slice(-limit);
  const lines = list.map((a, i) => {
    const n = rec.attempts.length - list.length + i + 1;
    const extra = [];
    if (a.time != null && a.time !== '') extra.push(`耗时 ${a.time}ms`);
    if (a.memory != null && a.memory !== '') extra.push(`内存 ${a.memory}KB`);
    if (a.ce) extra.push(`报错首行: ${String(a.ce).split(/\r?\n/)[0].slice(0, 120)}`);
    return `  第${n}次：${a.verdict}${extra.length ? '（' + extra.join('，') + '）' : ''}`;
  });
  const out = ['===== 这道题的历史提交记录（此前运行已交过，别重走老路）====='];
  out.push(...lines);
  if (/^正确/.test(String(rec.lastVerdict || ''))) {
    out.push('上一轮已经 AC，正常发挥即可。');
  } else if (rec.lastSource) {
    out.push('最近一版未通过的源码在下方（若有），先找出它为什么没过，再决定怎么改 —— '
      + '与它几乎相同的写法已被判定无效，不要再交。');
  }
  return out.join('\n');
}

/** 跨轮多轮对话种子：把上一轮的失败源码当作 assistant 回合放回上下文 */
function historyMessages(rec) {
  if (!rec || !rec.lastSource) return [];
  return [
    { role: 'assistant', content: String(rec.lastSource) },
    { role: 'user', content: `（上一轮运行）这一版最终判决「${rec.lastVerdict || '未通过'}」，已确认无效。` },
  ];
}

module.exports = {
  MAX_ATTEMPTS, verdictDir, hashSource, loadVerdicts, recordVerdict,
  seenHashes, seenNormHashes, historyHint, historyMessages, keyFor, fileFor,
};
