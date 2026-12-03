'use strict';
/**
 * 工作台界面逻辑。核心能力全部来自 window.OJCore（= 桌面版 lib 原样打包）。
 * 浏览器版与桌面版唯一的不同在"会话"：这里从 chrome.cookies 自动读 PHPSESSID，
 * 用户只要在浏览器登录过 OJ，就不必再手动复制 SID —— 真正零人工。
 */
const CORE = window.OJCore;
const DEFAULT_OJ_BASE = 'http://39.106.228.241';
const $ = id => document.getElementById(id);
// 无界面引擎模式的两个入口：
//   EMBEDDED  ：dashboard.html?embedded=1 以 1x1 iframe 嵌进 OJ 页（老方案，现作测试/兜底）
//   OFFSCREEN ：dashboard.html?offscreen=1 挂在扩展后台（chrome.offscreen），独立于任何网页存活，
//               OJ 页面刷新/关闭不影响任务 —— 主方案。
// 两个常量必须在 pushToPanel 之前声明（pushToPanel 按此选择回传通道）。
const EMBEDDED = new URLSearchParams(location.search).get('embedded') === '1';
const OFFSCREEN = new URLSearchParams(location.search).get('offscreen') === '1';
const QUIET = EMBEDDED || OFFSCREEN; // 无界面引擎模式（不发欢迎语、不处理 autostart）

let stopFlag = false;
let running = false;
let sidCache = '';

// ── 存储适配：扩展环境用 chrome.storage.local；普通页面(如本地预览/自检)退回内存 ──
// 这样即使 chrome API 因权限/环境不可用，界面也不会崩，只是配置不跨会话保存。
const memStore = {};
const HAS_CHROME_STORAGE = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
const HAS_CHROME_RUNTIME = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage && chrome.runtime.id;
// 把事件/状态回传给悬浮窗面板；非扩展环境（本地预览）静默跳过。
// 单通道原则：EMBEDDED 走 postMessage 直发父页面；OFFSCREEN/独立页走 runtime 广播（background 转发到标签页）。
// 绝不双发 —— 否则面板会把同一条事件渲染两遍。
function pushToPanel(payload) {
  if (EMBEDDED) { embReply(payload); return; }
  if (!HAS_CHROME_RUNTIME) return;
  try { chrome.runtime.sendMessage(payload, () => { void chrome.runtime.lastError; }); }
  catch (_) { /* 忽略 */ }
}
const storeGet = keys => new Promise(resolve => {
  if (!HAS_CHROME_STORAGE) {
    const out = {};
    (Array.isArray(keys) ? keys : [keys]).forEach(k => { if (k in memStore) out[k] = memStore[k]; });
    return resolve(out);
  }
  chrome.storage.local.get(keys, resolve);
});
const storeSet = obj => new Promise(resolve => {
  if (!HAS_CHROME_STORAGE) { Object.assign(memStore, obj); return resolve(); }
  chrome.storage.local.set(obj, resolve);
});

// ── 运行状态持久化：页面刷新/关闭会杀掉内嵌引擎 iframe，进度靠 chrome.storage 留痕。
//    新引擎启动时读到「上次 running=true 却没收尾」→ 明确报告"任务被刷新中断"，不让用户对着"空闲"猜。 ──
const runState = { running: false, cid: 0, total: 0, judged: 0, ac: 0, bad: 0, startedAt: 0 };
let runPersistTimer = null;
function persistRunState(patch) {
  const cur = Object.assign({}, memStore.ojRun || {}, patch);
  memStore.ojRun = cur;
  try { storeSet({ ojRun: cur }).catch(() => {}); } catch (_) { /* 忽略 */ }
}

// ───────────────────────── 工具 ─────────────────────────
function log(msg, cls = '') {
  const box = $('log');
  const line = document.createElement('div');
  const t = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  line.innerHTML = `<span class="t">[${t}]</span> <span class="${cls}">${String(msg).replace(/</g, '&lt;')}</span>`;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
  // 无界面引擎模式：错误/警告必须让悬浮窗面板看见（否则"点了开始没反应"无从排查）
  if (QUIET && !logInRender && (cls === 'er' || cls === 'wn')) {
    pushToPanel({ type: 'oj-event', event: { type: 'englog', text: String(msg), cls } });
  }
}
function setRunState(text, busy) {
  const rs = $('runState');
  rs.textContent = text;
  rs.classList.toggle('busy', !!busy);
  running = !!busy;
  $('btnStart').disabled = !!busy;
  $('btnStop').disabled = !busy;
  ['base','cid','contestPassword','user','targets','llmBase','model','apiKey','autoRetry','timeoutSec','gapMin','gapSec','promptExtra'].forEach(id => {
    const el = $(id); if (el) el.disabled = !!busy;
  });
  pushToPanel({ type: 'oj-state', running: !!busy, text });
}

// ───────────────────────── 标签页 ─────────────────────────
function showTab(name) {
  document.querySelectorAll('#tabNav .tab-btn').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + name));
  // 记住停留的标签页：扩展环境 chrome.storage，普通页面 localStorage
  try {
    if (HAS_CHROME_STORAGE) chrome.storage.local.set({ activeTab: name });
    else localStorage.setItem('ojActiveTab', name);
  } catch (_) { /* 忽略 */ }
}
async function restoreTab() {
  let tab = '';
  try {
    if (HAS_CHROME_STORAGE) { const r = await chrome.storage.local.get(['activeTab']); tab = r.activeTab || ''; }
    else tab = localStorage.getItem('ojActiveTab') || '';
  } catch (_) { /* 忽略 */ }
  if (tab && document.getElementById('pane-' + tab)) showTab(tab);
}

// ───────────────────────── 进度卡（仿「当前任务」） ─────────────────────────
const prog = { total: 0, finalByLabel: new Map() };
const engCodes = new Map(); // label → 最近一次 AI 生成的完整代码（面板重开后恢复「查看代码」用）
function resetProgress(title, total) {
  prog.total = total || 0;
  prog.finalByLabel = new Map();
  $('taskTitle').textContent = title || '暂无任务';
  $('taskSub').textContent = prog.total ? '运行中…' : '等待任务开始';
  $('taskFill').style.width = '0%';
  $('taskFill').classList.remove('done');
  $('taskPct').textContent = '0%';
  $('statTotal').textContent = prog.total || '—';
  renderProgressStats();
}
function markFinal(label, verdict) {
  if (!label) return;
  const isNew = !prog.finalByLabel.has(label);
  prog.finalByLabel.set(label, verdict || '');
  // 运行进度同步进持久化（1 秒节流），刷新中断后能报出"跑到哪了"
  if (runState.running) {
    if (isNew) runState.judged++;
    let ac = 0, bad = 0;
    for (const vv of prog.finalByLabel.values()) {
      const c = verdictClass(vv);
      if (c === 'v-ok') ac++; else if (c !== 'v-wait') bad++;
    }
    runState.ac = ac; runState.bad = bad;
    clearTimeout(runPersistTimer);
    runPersistTimer = setTimeout(() => persistRunState(runState), 1000);
  }
  renderProgressStats();
}
function renderProgressStats() {
  const fin = prog.finalByLabel.size;
  let ac = 0, bad = 0;
  for (const v of prog.finalByLabel.values()) {
    if (verdictClass(v) === 'v-ok') ac++; else bad++;
  }
  $('statFinal').textContent = prog.total ? `${fin}/${prog.total}` : (fin || '—');
  $('statAc').textContent = ac || '—';
  $('statBad').textContent = bad || '—';
  const total = prog.total || fin;
  const pct = total ? Math.round(fin / total * 100) : 0;
  $('taskPct').textContent = pct + '%';
  const fill = $('taskFill');
  fill.style.width = pct + '%';
  fill.classList.toggle('done', total > 0 && fin >= total);
}
function finishProgress(items) {
  for (const it of items || []) if (it && it.label) markFinal(it.label, it.verdict || it.error || '');
  let ac = 0;
  for (const v of prog.finalByLabel.values()) if (verdictClass(v) === 'v-ok') ac++;
  $('taskSub').textContent = `完成：AC ${ac} / ${prog.total || prog.finalByLabel.size}（详细判决见下方结果表）`;
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
// 提交间隔的解析/回显统一走核心 parseIntervalMs / formatInterval（三端同源）

// ───────────────────────── 配置存取 ─────────────────────────
// 提交间隔在界面上是「X分 + X秒」两个框；配置里统一存毫秒（submitGap），存取时换算。
const CFG_KEYS = ['base','cid','contestPassword','user','targets','provider','llmBase','model','apiKey',
  'promptExtra','skipAc','dryRun','selfCheck','stream','autoRetry','timeoutSec','thinking',
  'maxVerifyRetry','maxTokensPerProblem','verifyStrict','verifyContradictionBlock'];
function gapMsFromDOM() {
  const min = Math.max(0, Number($('gapMin').value) || 0);
  const sec = Math.max(0, Number($('gapSec').value) || 0);
  return min * 60000 + sec * 1000;
}
function gapMsToDOM(ms) {
  const n = CORE.normalizeGapMs(ms, 3000);
  let min = Math.floor(n / 60000);
  let sec = Math.round((n % 60000) / 1000);
  if (sec >= 60) { min += 1; sec = 0; } // 59.5秒 → 1分0秒，不显示「60秒」
  $('gapMin').value = min;
  $('gapSec').value = sec;
}
function readCfgFromDOM() {
  const cfg = {};
  for (const k of CFG_KEYS) {
    const el = $(k);
    if (!el) continue;
    if (el.type === 'checkbox') cfg[k] = el.checked;
    else if (el.type === 'number') cfg[k] = el.value;
    else cfg[k] = el.value.trim();
  }
  cfg.submitGap = gapMsFromDOM(); // 毫秒数
  return cfg;
}
function applyCfg(cfg) {
  initProviderSelect();
  for (const k of CFG_KEYS) {
    const el = $(k);
    if (!el || cfg[k] === undefined) continue;
    if (el.type === 'checkbox') el.checked = !!cfg[k];
    else el.value = cfg[k];
  }
  if (cfg.submitGap !== undefined) gapMsToDOM(cfg.submitGap);
  refreshProviderUI();
  syncThinkingHint();
}
// ── 思考模式开关状态提示：开=🐢 慢速推理，关=⚡ 快速回复 ──
function syncThinkingHint() {
  const el = $('thinking'), hint = $('thinkingHint');
  if (!el || !hint) return;
  hint.textContent = el.checked ? '🐢 慢速推理、深度思考' : '⚡ 快速回复';
  hint.style.color = el.checked ? '#b45309' : '#6b7280';
}
// 用户点击开关时实时刷新提示
$('thinking').addEventListener('change', syncThinkingHint);

// ── 服务商预设（单一来源 lib/providers.js，已打进 core.js） ──
function initProviderSelect() {
  const sel = $('provider');
  if (!sel || sel.options.length) return;
  const providers = (CORE && CORE.LLM_PROVIDERS) ? CORE.LLM_PROVIDERS : {};
  for (const [id, p] of Object.entries(providers)) {
    const opt = document.createElement('option');
    opt.value = id; opt.textContent = p.label;
    sel.appendChild(opt);
  }
}
function refreshProviderUI() {
  const providers = (CORE && CORE.LLM_PROVIDERS) ? CORE.LLM_PROVIDERS : {};
  const id = ($('provider') && $('provider').value) || 'deepseek';
  const p = providers[id] || providers.deepseek;
  if (!p) return;
  const tip = $('providerTip'), link = $('keyHelp'), keyTip = $('keyTip');
  if (tip) tip.textContent = p.tip || '';
  if (link) {
    if (p.docs) { link.href = p.docs; link.textContent = '→ ' + (p.docsLabel || '申请 API Key'); link.style.display = ''; }
    else { link.href = '#'; link.textContent = ''; link.style.display = 'none'; }
  }
  if (keyTip) keyTip.textContent = 'Key 只保存在你的浏览器里，不会上传给任何第三方。' +
    (p.docs ? ' 申请请认准官网，别把 Key 发给别人。' : '');
}
function onProviderChange() {
  const providers = (CORE && CORE.LLM_PROVIDERS) ? CORE.LLM_PROVIDERS : {};
  const id = $('provider').value;
  const p = providers[id];
  if (p && id !== 'custom') {
    $('llmBase').value = p.baseUrl;
    $('model').value = p.model;
  }
  refreshProviderUI();
  saveCfg();
}
async function saveCfg() {
  const cfg = readCfgFromDOM();
  await storeSet(cfg);
  $('savedHint').innerHTML = '<span class="saved">✓ 已保存到本机浏览器</span>';
  setTimeout(() => { $('savedHint').textContent = ''; }, 2500);
}
async function loadCfg() {
  const cfg = await storeGet(CFG_KEYS);
  if (!cfg.base) cfg.base = DEFAULT_OJ_BASE;
  if (cfg.cid === undefined) cfg.cid = '';
  // 重试预算默认值（老配置升级 / 新装）：每题尝试次数 5 次、提交错重试 2 次、每题 token 不限
  if (cfg.maxVerifyRetry === undefined || cfg.maxVerifyRetry === '') cfg.maxVerifyRetry = 5;
  if (cfg.autoRetry === undefined || cfg.autoRetry === '') cfg.autoRetry = 2;
  if (cfg.maxTokensPerProblem === undefined || cfg.maxTokensPerProblem === '') cfg.maxTokensPerProblem = 0;
  // 验证策略（P3）：默认 fail-open
  if (cfg.verifyStrict === undefined) cfg.verifyStrict = false;
  if (cfg.verifyContradictionBlock === undefined) cfg.verifyContradictionBlock = false;
  // 新装默认 DeepSeek 预设；老配置按已存地址/模型反推，认不出就 custom，尊重原值
  if (!cfg.provider) cfg.provider = (CORE && CORE.matchProvider)
    ? CORE.matchProvider(cfg.llmBase, cfg.model) : 'deepseek';
  if (!cfg.llmBase && cfg.provider !== 'custom') {
    const p = CORE && CORE.LLM_PROVIDERS && CORE.LLM_PROVIDERS[cfg.provider];
    if (p) { cfg.llmBase = p.baseUrl; cfg.model = p.model; }
  }
  // DeepSeek 旧名 deepseek-chat 已弃用 → 升级到当前推荐名
  const providers = (CORE && CORE.LLM_PROVIDERS) || {};
  if (cfg.provider === 'deepseek' && /^deepseek-(chat|reasoner|v4-flash)$/.test((cfg.model || '').trim()) && providers.deepseek)
    cfg.model = providers.deepseek.model;
  applyCfg(cfg);
}

// ───────────────────────── 会话（浏览器 cookie 自动带） ─────────────────────────
// 读 PHPSESSID：普通扩展页面（工作台/iframe/popup）直接 chrome.cookies；
// offscreen 隐藏文档里这个 API 不存在（只开放 runtime 消息）→ 经 background SW 代读。
function readSidCookie(origin) {
  if (typeof chrome !== 'undefined' && chrome.cookies && chrome.cookies.get) {
    return chrome.cookies.get({ url: origin + '/', name: 'PHPSESSID' });
  }
  if (HAS_CHROME_RUNTIME) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage({ type: 'oj-sid', url: origin + '/' }, r => {
          void chrome.runtime.lastError;
          resolve(r && r.sid ? { value: r.sid } : null);
        });
      } catch (_) { resolve(null); }
    });
  }
  return Promise.resolve(null);
}
async function detectSession() {
  const box = $('sess'), txt = $('sessTxt');
  const base = ($('base').value || DEFAULT_OJ_BASE).replace(/\/+$/, '');
  let origin = base;
  try { origin = new URL(base).origin; } catch (_) {}
  try {
    const c = await readSidCookie(origin);
    if (c && c.value) {
      sidCache = c.value;
      box.className = 'status ok';
      txt.textContent = `已登录 OJ，会话就绪`;
      return true;
    }
    sidCache = '';
    box.className = 'status bad';
    txt.textContent = '未检测到 OJ 登录态 —— 请先在浏览器打开站点并登录，再回来提交';
    return false;
  } catch (e) {
    sidCache = '';
    box.className = 'status bad';
    txt.textContent = '读取 cookie 失败：' + (e && e.message || e) + '（检查 manifest 权限是否启用）';
    return false;
  }
}

// ───────────────────────── 目标解析 ─────────────────────────
function parseTargets(str, count) {
  const out = [];
  const raw = String(str || '').trim();
  if (!raw) return out;
  // 形如 A:0,B:1,C:2 或 A,B,C（无 pid 时用字母序 A=0）
  for (const part of raw.split(/[,，\s]+/).filter(Boolean)) {
    const m = part.match(/^([A-Za-z]{1,2})(?::(\d+))?$/);
    if (!m) continue;
    const label = m[1].toUpperCase();
    let pid = m[2] !== undefined ? parseInt(m[2], 10) : label.charCodeAt(0) - 65;
    out.push({ label, pid, scope: 'contest' });
  }
  // 也支持 "A-K" 区间
  if (!out.length) {
    const rg = raw.match(/^([A-Za-z])-([A-Za-z])$/);
    if (rg) {
      const a = rg[1].toUpperCase().charCodeAt(0), b = rg[2].toUpperCase().charCodeAt(0);
      for (let c = a; c <= b; c++) out.push({ label: String.fromCharCode(c), pid: c - 65, scope: 'contest' });
    }
  }
  return out;
}

// ───────────────────────── 模型客户端 ─────────────────────────
function buildLlm(cfg) {
  const baseUrl = cfg.llmBase.trim();
  const model = cfg.model.trim();
  if (!baseUrl || !model) throw new Error('请填写 base_url 与模型名');
  const thinking = !!cfg.thinking;
  return new CORE.LlmClient({
    baseUrl,
    apiKey: cfg.apiKey.trim(),
    model,
    timeoutMs: 180000,
    temperature: 0.2,
    // 思考开关联动额度：关思考 8192 足够写代码；开思考给 32768，
    // 配合 reasoning_effort=low 限制思考烧量，既不空转也不憋死正文。
    maxTokens: thinking ? 32768 : 8192,
    thinking,
    reasoningEffort: 'low',
    retry: 2,
  });
}

// ───────────────────────── 事件渲染 ─────────────────────────
// QUIET（offscreen）模式下 renderEvent 里的 log 如果再推 englog，会和 370 行
// 已镜像的原始事件在面板上渲染两遍（★ 2026-11-22 实录：每条错误日志都出现两次）。
// renderEvent 期间挂上标志，log() 对这些调用不再重复推送；
// 事件路径之外的 log（如测试接口失败、任务中断）仍照常推 englog。
let logInRender = false;
function renderEvent(ev) {
  if (!ev) return;
  if (ev.type !== 'ai-delta') pushToPanel({ type: 'oj-event', event: ev }); // 悬浮窗镜像
  logInRender = true;
  try {
  const t = ev.target && ev.target.label ? ev.target.label + ' ' : '';
  switch (ev.type) {
    case 'preflight':
      log(`预检：${ev.ok ? '通过' : '未通过'} — ${(ev.items||[]).map(x=>x.label||x.name||'').filter(Boolean).join(' / ')}`, ev.ok ? 'ok' : 'er');
      break;
    case 'baseline':
      log(`基线：已有 ${ev.count} 条提交记录${ev.maxId?`（最大 ID ${ev.maxId}）`:''}`, '');
      break;
    case 'targets':
      if (ev.ok) log(`题号校验：作业共 ${ev.count} 题，目标题号全部匹配`, 'info');
      else log(`⚠ 跳过题号校验：${ev.warn || '无法获取题表'}`, 'wn');
      break;
    case 'solve':
      if (ev.phase === 'start') log(`  ${t}生成中…`, 'info');
      else if (ev.phase === 'format') log(`  ${t}判定提交形式：${ev.mode || ''}`, 'info');
      else if (ev.phase === 'empty') {
        log(`  ${t}模型返回空内容：${ev.reason || ''}`, 'er');
      }
      else if (ev.phase === 'empty-boost') {
        log(`  ${t}怀疑输出额度被思考耗尽，自动加大到 ${ev.maxTokens} tokens 重试一次…`, 'wn');
      }
      else if (ev.phase === 'refill') {
        log(`  ${t}格式不合格，打回重做：${ev.reason || ''}`, 'wn');
        if (ev.preview) log(`  ${t}模型输出预览：${ev.preview}`, 'wn');
      }
      else if (ev.phase === 'verify') log(`  ${t}第 ${ev.round}/${ev.max} 轮校验未过【${ev.validator}】：${ev.diagnosis || ''}`, 'wn');
      else if (ev.phase === 'validator-overruled') log(`  ${t}真编译通过，静态告警被推翻（${(ev.validators || []).join('、')}）${ev.unverified ? '（未验证提交）' : ''}`, 'wn');
      else if (ev.phase === 'validator-contradiction') log(`  ${t}⚠ 编译器推翻了确定性检查：${(ev.validators || []).join('、')}${ev.strict ? '（严格模式：按校验器拦下并重问）' : '（可能是校验器自身 bug，建议反馈）'}`, 'wn');
      else if (ev.phase === 'verify-unverified') log(`  ${t}⚠ 真编译不可用（${(ev.oracle || {}).why || '未知'}），本次未验证提交`, 'wn');
      else if (ev.phase === 'dupsame') log(`  ${t}重试代码与上一版完全相同，已加码重写`, 'wn');
      else if (ev.phase === 'brace-retry') log(`  ${t}花括号不配平（${ev.detail || ''}），第 ${ev.round}/2 次重做`, 'wn');
      else if (ev.phase === 'brace-fail') log(`  ${t}花括号仍不配平，已拦下未提交：${ev.detail || ''}`, 'er');
      else if (ev.phase === 'samplecheck-start') log(`  ${t}样例自检：OJ「测试运行」真编译真跑`, 'info');
      else if (ev.phase === 'samplecheck-ce') log(`  ${t}测试运行：编译错误（原文回喂给模型重写）`, 'wn');
      else if (ev.phase === 'samplecheck') {
        if (ev.ok) log(`  ${t}样例自检通过 ✓（OJ 真跑输出与样例一致）`, 'ok');
        else log(`  ${t}真跑输出不符，打回重做（got: ${ev.got || '空'}… / want: ${ev.want || '空'}…）`, 'wn');
      }
      else if (ev.phase === 'samplecheck-retry') log(`  ${t}样例第 ${ev.round}/${ev.max} 次重做`, 'wn');
      else if (ev.phase === 'samplecheck-fail') log(`  ${t}样例自检 ${ev.rounds} 轮仍不符，拦下不提交（交上去也是 WA）`, 'er');
      else if (ev.phase === 'thinking-escalated') log(`  ${t}样例/编译反复不过 → 下一轮自动开启思考模式（模型：${ev.model || '?'}）`, 'wn');
      else if (ev.phase === 'blocked') {
        log(`  ${t}${ev.reason || '已拦下未提交'}`, 'er');
        // 被拦下的题也计入进度/结果（最终结果表由 done 的 items 重建）
        const label = (ev.target || {}).label;
        if (label) markFinal(label, `未提交：${ev.reason || '被校验拦下'}`);
      }
      else if (ev.phase === 'samplecheck-skip') log(`  ${t}跳过样例自检（${ev.error || '无样例'}），不拦题`, '');
      else if (ev.phase === 'keepdef') log(`  ${t}空位补上了模板缺失的函数定义`, 'info');
      else if (ev.phase === 'whoami') {
        if (ev.user) log(`识别到账号：${ev.user}（已验证）`, 'info');
        else if (ev.error) log(`  ${ev.error}`, 'wn');
      }
      else if (ev.phase === 'done') {
        log(`  ${t}生成完成（${ev.codeChars} 字符，${ev.llmMs}ms）`, 'ok');
        if (ev.source && (ev.target || {}).label) engCodes.set(ev.target.label, ev.source);
      }
      break;
    case 'fillcheck':
      if (ev.check && ev.check.ok === false) log(`  ${t}填空体检异常：${(ev.check.problems||[]).join('；')}`, 'er');
      break;
    case 'submit':
      if (ev.accepted) log(`  ${t}提交成功 ✓`, 'ok');
      else log(`  ${t}提交失败：${ev.error || ('HTTP '+ev.http)}`, 'er');
      break;
    case 'auth-expired':
      log(`✗ 会话已失效（${ev.detail || 'submit.php 500/0 字节'}），已停止本批：请重新登录 OJ 后重跑`, 'er');
      break;
    case 'ownership-unknown':
      log(`⚠ ${ev.hint || '未确认本人 OJ 账号，本批判决不做归属'}`, 'wn');
      break;
    case 'formfields':
      log(`⚠ ${ev.hint || '提交页未取到隐藏校验字段，已回落默认值'}`, 'wn');
      break;
    case 'skipac':
      log(`  ${t}未提交：此题此前已 AC（OJ 上已是正确状态）。要强制重做请关掉「已 AC 跳过」勾选`, 'wn');
      markFinal((ev.target || {}).label, '未提交（此前已 AC，跳过）');
      break;
    case 'skipac-unavailable':
      log(`⚠ 已 AC 列表没读全（${ev.reason || '状态页异常'}）—— 本次不启用「已 AC 跳过」，避免拿半份列表跳错`, 'wn');
      break;
    case 'user-mismatch':
      log(`✗ 配置的 user（${ev.configured}）与服务端登录账号（${ev.actual}）不一致，已停止本批：请改成 ${ev.actual} 或留空`, 'er');
      break;
    case 'user-unverified':
      log(`⚠ 服务端 302 未带 user_id，无法证实配置的账号（${ev.user}）：本次不启用「已 AC 跳过」`, 'wn');
      break;
    case 'poll':
      if (ev.warn) log(`  ${t}轮询警告：${ev.warn}`, 'wn');
      if (ev.snapshot) {
        updateResults(ev.snapshot);
        for (const s of ev.snapshot) {
          if (s.isFinal && s.verdict) {
            log(`  ${s.label} 判决：${s.verdict}`, verdictClass(s.verdict)==='v-ok'?'ok':(verdictClass(s.verdict)==='v-wait'?'':'er'));
            markFinal(s.label, s.verdict);
          }
        }
      }
      if (ev.timeout) log(`轮询超时，仍在处理：${(ev.pending||[]).join(', ')}`, 'wn');
      break;
    case 'retry':
      log(`第 ${ev.attempt} 轮重试：${(ev.labels||[]).join(', ')} — ${JSON.stringify(ev.verdicts||{})}`, 'wn');
      if (running) $('taskSub').textContent = `第 ${ev.attempt} 轮重试中…`;
      break;
    case 'memory':
      log(`${(ev.target||{}).label||''} 此前交过 ${ev.attempts} 次（最后判决「${ev.lastVerdict}」），已自动带上历史记录`, 'wn');
      break;
    case 'done':
      if (ev.fatal) log(`结束：${ev.reason || ' fatal'}`, 'er');
      else if (ev.skippedAc) log(`结束：AC ${ev.ac||0}/${ev.total||0}，另有 ${ev.skippedAc} 题此前已 AC 未提交（未计入 AC 数）`, 'ok');
      else log(`结束：AC ${ev.ac||0}/${ev.total||0}`, 'ok');
      if (ev.perf) {
        const f = ms => (Number(ms || 0) / 1000).toFixed(1);
        log(`  ⏱ 本批 ${f(ev.perf.totalMs)}s：生成 ${f(ev.perf.solveMs)}s / 提交 ${f(ev.perf.submitMs)}s / 判决 ${f(ev.perf.verdictMs)}s`
          + `，tokens ${ev.perf.tokens || 0}，真编译 ${ev.perf.proofCalls || 0} 次`, '');
      }
      break;
    case 'stopped':
      log(`已停止（${ev.phase||''} ${ev.at||''}）`, 'wn');
      break;
    case 'ai-delta':
      // 流式片段量大，不打日志，避免刷屏
      break;
    default:
      if (ev.type === 'fillwarn') log(`  ${t}填空提示：${ev.reason||''}`, 'wn');
      else if (ev.type === 'cedetail') log(`  ${t}取到编译错误详情`, 'info');
      else if (ev.type === 'whoami') {
        log(`识别到账号：${ev.user}`, 'info');
        // 学到的账号名持久化：下次开跑第一步就能查 AC 集，第一题也能"已 AC 跳过"
        try {
          if (ev.user && $('user')) { $('user').value = ev.user; saveCfg(); }
        } catch (_) { /* 忽略 */ }
      }
      break;
  }
  } finally { logInRender = false; }
}
function verdictClass(v) {
  if (/正确|AC|跳过/.test(v || '')) return 'v-ok';
  if (/排队|等待|编译中|运行/.test(v || '')) return 'v-wait';
  return 'v-bad';
}
function updateResults(items) {
  const body = $('resultBody');
  body.innerHTML = '';
  $('resultCount').textContent = String(items.length);
  // 站点返回的文本一律转义后再进 innerHTML（与 log() 同一纪律）
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  for (const it of items) {
    const tr = document.createElement('tr');
    const v = it.verdict || '—';
    tr.innerHTML = `<td>${esc(it.label)}</td>`
      + `<td class="${verdictClass(v)}">${esc(v)}</td>`
      + `<td>${esc(it.time) || '—'}</td><td>${esc(it.memory) || '—'}</td><td>${esc(it.statusId || it.id) || '—'}</td>`;
    body.appendChild(tr);
  }
}

// ───────────────────────── 检查题数 ─────────────────────────
async function doCheck() {
  const out = $('checkOut');
  window.__ojCheck = null; // 先清旧结果：检查失败绝不能拿上一个作业的题表来填充
  const cfg = readCfgFromDOM();
  const cid = parseInt(cfg.cid, 10);
  if (!cid) { out.textContent = '请先填 CID'; return; }
  if (!(await detectSession())) { out.textContent = '未登录 OJ'; return; }
  out.textContent = '检查中…';
  try {
    const client = new CORE.OjClient({
      base: (cfg.base||DEFAULT_OJ_BASE).replace(/\/+$/,''), sid: sidCache, cid,
      retry: 1, timeoutMs: 20000,
    });
    // 需要密码的作业先解锁
    if (cfg.contestPassword) {
      await CORE.unlockContest(client, cid, cfg.contestPassword);
    }
    const r = await CORE.listContestProblems(client, { maxPid: 60 });
    if (r.ok) {
      const list = r.problems.map(p => `${p.label}(pid${p.pid})`).join(' ');
      out.textContent = `共 ${r.count} 题：${list}`;
      log(`检查到 ${r.count} 题：${list}`, 'ok');
      // 供悬浮窗「检查题数」自动填充使用：真实题表（label+pid），几道填几道，不写死 A–K
      window.__ojCheck = { count: r.count, problems: r.problems.map(p => ({ label: p.label, pid: p.pid })) };
    } else {
      out.textContent = r.reason || '未探到题目';
      log(`检查失败：${r.reason||''}`, 'er');
    }
  } catch (e) {
    out.textContent = '检查异常：' + (e && e.message || e);
    log(`检查异常：${e && e.message || e}`, 'er');
  }
}

// ───────────────────────── 测试模型 ─────────────────────────
async function doTestLlm() {
  const out = $('llmOut');
  const cfg = readCfgFromDOM();
  try {
    const llm = buildLlm(cfg);
    out.textContent = '测试中…';
    const res = await llm.chat({
      system: '你是一个 C++ 助手。只输出代码，不要解释。',
      user: '写一个 C++ 程序，读入两个整数，输出它们的和。只给代码。',
    });
    out.textContent = `✓ 通了，可以开始提交了（模型 ${cfg.model}）`;
    log(`✓ 配置成功，模型可用：endpoint=${llm.endpoint}, ${res.text.length} 字`, 'ok');
  } catch (e) {
    out.textContent = '✗ ' + (e && e.message || e);
    log(`模型接口失败：${e && e.message || e}`, 'er');
  }
}

// ───────────────────────── 批量提交 ─────────────────────────
async function doStart() {
  if (running) return;
  const cfg = readCfgFromDOM();
  const cid = parseInt(cfg.cid, 10);
  if (!cid) { log('请先填 CID', 'er'); return; }
  if (!(await detectSession())) { log('未检测到 OJ 登录态，请先登录站点', 'er'); return; }

  let llm;
  try { llm = buildLlm(cfg); } catch (e) { log(e.message, 'er'); return; }

  const targets = parseTargets(cfg.targets);
  if (!targets.length) { log('题目范围为空或格式不对（例 A:0,B:1）', 'er'); return; }

  // 组合陷阱：严格模式 + 关掉自检 = 所有题都会因"无验证"被拦下
  if (cfg.verifyStrict && cfg.selfCheck === false) {
    log('⚠ 已勾选「无真编译时拦下」，但同时关闭了「提交前 OJ 测试运行自检」：所有题都会因没有验证被拦下，一题也交不出去。', 'er');
    return;
  }

  stopFlag = false;
  setRunState('运行中', true);
  showTab('home');
  $('log').innerHTML = '';
  engCodes.clear(); // 新任务：清掉上一任务的代码缓存
  $('resultBody').innerHTML = '<tr><td colspan="5" class="hint">暂无结果</td></tr>';
  $('resultCount').textContent = '0';
  resetProgress(`作业 cid=${cid} · ${targets.length} 题`, targets.length);
  pushToPanel({ type: 'oj-task', title: `作业 cid=${cid} · ${targets.length} 题`, total: targets.length });
  // 任务开跑：进度写进持久化（刷新中断后能报出跑到哪）
  Object.assign(runState, { running: true, cid, total: targets.length, judged: 0, ac: 0, bad: 0, startedAt: Date.now() });
  persistRunState(runState);
  log(`开始：cid=${cid}，${targets.length} 题，模型 ${cfg.model}`);

  try {
    const result = await CORE.runBatch({
      base: (cfg.base||DEFAULT_OJ_BASE).replace(/\/+$/,''),
      sid: sidCache,
      cid,
      user: cfg.user || '',
      targets,
      language: 1,
      sourceEncoding: 'raw',
      contestPassword: cfg.contestPassword || '',
      submitGap: CORE.normalizeGapMs(cfg.submitGap, 3000),
      pollInterval: 3000,
      timeoutSec: Number(cfg.timeoutSec) || 120,
      retry: 1,
      autoRetry: Number(cfg.autoRetry) || 0,
      maxVerifyRetry: Number(cfg.maxVerifyRetry) || 0,
      maxTokensPerProblem: Number(cfg.maxTokensPerProblem) || 0,
      verify: {
        whenNoProof: cfg.verifyStrict ? 'block' : 'allow',
        onContradiction: cfg.verifyContradictionBlock ? 'block' : 'submit',
      },
      fillMode: 'auto',
      skipAc: cfg.skipAc !== false,
      promptExtra: cfg.promptExtra || '',
      dryRun: !!cfg.dryRun,
      languageName: 'C++',
      shouldStop: () => stopFlag,
      obtainSource: (t, ctx) => CORE.solveWithLlm(t, Object.assign({}, ctx, {
        llmClient: llm,
        statementMode: 'fetch',
        contestPassword: cfg.contestPassword || '',
        selfCheck: cfg.selfCheck !== false,
        onDelta: cfg.stream ? () => {} : null,
        shouldStop: () => stopFlag,
      })),
    }, ev => renderEvent(ev));

    if (result && result.items) { updateResults(result.items); finishProgress(result.items); }
    log(`完成：AC ${result.ac||0}/${result.total||0}${result.fatal?'（异常结束）':''}`, result.fatal ? 'er' : 'ok');
    if (result && result.fatal && result.reason) $('taskSub').textContent = '异常结束：' + result.reason;
  } catch (e) {
    log(`运行异常：${e && e.message || e}`, 'er');
  } finally {
    runState.running = false;
    persistRunState({ running: false, endedAt: Date.now() }); // 正常收尾：清掉运行标记
    setRunState(stopFlag ? '已停止' : '空闲', false);
  }
}

// ───────────────────────── 绑定 ─────────────────────────
$('btnSave').addEventListener('click', saveCfg);
$('btnCheck').addEventListener('click', doCheck);
$('btnTestLlm').addEventListener('click', doTestLlm);
$('provider').addEventListener('change', onProviderChange);
$('btnShowKey').addEventListener('click', () => {
  const inp = $('apiKey'), btn = $('btnShowKey');
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.textContent = show ? '隐藏' : '显示';
});
$('btnStart').addEventListener('click', doStart);
$('btnStop').addEventListener('click', () => {
  stopFlag = true;
  log('收到停止请求，将在当前步骤后停下…', 'wn');
});
$('base').addEventListener('change', detectSession);
document.querySelectorAll('#tabNav .tab-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

// ───────────────────────── 悬浮窗远程命令（经 background 路由） ─────────────────────────
if (HAS_CHROME_RUNTIME && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener(msg => {
    if (!msg || msg.type !== 'oj-cmd' || !msg.viaBg) return; // 只吃 background 转发的，防广播重复触发
    if (msg.cmd === 'start' && !running) {
      log('收到悬浮窗指令：开始批量提交', 'info');
      showTab('home');
      doStart();
    } else if (msg.cmd === 'stop' && running) {
      stopFlag = true;
      log('收到悬浮窗指令：停止（等当前步骤收尾…）', 'wn');
    }
  });
}

// ───────────────────── 无界面引擎模式（iframe 内嵌 / offscreen 后台） ─────────────────────
// 悬浮窗面板远程驱动本页执行任务，两条传输通道共用同一套指令处理（execCmd）：
//   EMBEDDED：面板 ↔ 引擎走 window.postMessage（面板刷新会带走引擎，任务中断 —— 兜底/测试用）
//   OFFSCREEN：引擎挂在扩展后台（chrome.offscreen），独立于网页存活，页面刷新不影响任务；
//              面板 ↔ 引擎走 chrome.runtime 消息（事件经 background 转发到标签页）
function embReply(payload) {
  try { window.parent.postMessage(Object.assign({ __ojEmb: true }, payload), '*'); }
  catch (_) { /* 忽略 */ }
}
// offscreen 模式的完整状态快照：面板刷新/重开后据此"重新接上"实时进度/结果/代码
function stateSnapshot() {
  const finals = [];
  for (const [label, verdict] of prog.finalByLabel) finals.push({ label, verdict });
  const codes = {};
  for (const [k, v] of engCodes) codes[k] = v;
  return {
    // ★ type 必须用 'oj-state'：background 只转发 PANEL_TYPES 白名单里的消息，
    //   之前用 'state' 被静默丢弃 → 面板收不到快照（配置全空/登录态卡住/服务商下拉空）。
    type: 'oj-state', snap: true,
    cfg: readCfgFromDOM(), running, logged: !!sidCache,
    text: ($('runState') && $('runState').textContent) || '',
    task: prog.total ? { title: ($('taskTitle') && $('taskTitle').textContent) || '', total: prog.total } : null,
    finals, codes,
    providers: (CORE && CORE.LLM_PROVIDERS) || {},
  };
}
// 指令回执：EMBEDDED 用 postMessage 原格式；OFFSCREEN 包成 oj-reply 经 background 转发
function cmdReply(msg) {
  if (EMBEDDED) embReply(msg);
  else pushToPanel({ type: 'oj-reply', payload: msg });
}
function execCmd(cmd, payload) {
  const cfg = payload && payload.cfg;
  switch (cmd) {
    case 'getstate':
      (async () => {
        await detectSession(); // 快照前重读 cookie：用户可能在引擎启动后才登录
        if (EMBEDDED) embReply({ type: 'state', cfg: readCfgFromDOM(), running, logged: !!sidCache });
        else pushToPanel(stateSnapshot());
      })();
      break;
    case 'startapply':
      (async () => {
        if (running) return;
        applyCfg(cfg || {});
        await storeSet(readCfgFromDOM()); // 面板填的配置也持久化
        doStart();
      })();
      break;
    case 'savecfg':
      (async () => { applyCfg(cfg || {}); await storeSet(readCfgFromDOM()); cmdReply({ type: 'saved' }); })();
      break;
    case 'check':
      (async () => {
        applyCfg(cfg || {});
        await doCheck();
        cmdReply({ type: 'checkdone', text: $('checkOut').textContent, check: window.__ojCheck || null });
      })();
      break;
    case 'testllm':
      (async () => {
        applyCfg(cfg || {});
        await doTestLlm();
        cmdReply({ type: 'llmdone', text: $('llmOut').textContent });
      })();
      break;
    case 'stop':
      if (running) {
        stopFlag = true;
        log('收到停止请求：当前这步做完就停（正在生成的那道题会等它跑完，不会浪费半截答案）…', 'wn');
      } else {
        log('收到停止请求，但当前没有任务在运行。', 'wn');
      }
      break;
  }
}
if (EMBEDDED) {
  if (HAS_CHROME_RUNTIME) {
    chrome.runtime.onMessage.addListener(msg => {
      if (!msg || msg.type !== 'oj-cmd' || !msg.viaBg) return; // 兼容旧通道
      if (msg.cmd === 'start' && !running) doStart();
      else if (msg.cmd === 'stop') stopFlag = true;
    });
  }
  window.addEventListener('message', ev => {
    const d = ev.data;
    if (!d || d.__ojEmb !== true) return;
    execCmd(d.type, d.payload);
  });
}
if (OFFSCREEN && HAS_CHROME_RUNTIME) {
  // offscreen 引擎：面板指令（{type:'oj-engine', cmd, payload}）经 runtime 广播直达本页
  chrome.runtime.onMessage.addListener(msg => {
    if (!msg || msg.type !== 'oj-engine') return;
    execCmd(msg.cmd, msg.payload);
  });
}

(async () => {
  if (!CORE) {
    log('core.js 加载失败 —— 请确认 extension/core.js 存在（运行 node extension/build.js 生成）', 'er');
    return;
  }
  restoreTab();
  await loadCfg();
  await detectSession();
  if (QUIET) {
    // 上一次运行若没来得及收尾（iframe 模式=页面被刷新；offscreen 模式=扩展被重载），明确报告"任务中断"
    const prev = (await storeGet('ojRun')).ojRun || {};
    memStore.ojRun = prev; // 进内存缓存，后续 persistRunState 合并不丢字段
    if (prev.running) {
      const why = EMBEDDED ? '页面被刷新/关闭' : '扩展被重载/浏览器关闭';
      log(`上次任务（cid=${prev.cid||'?'}）跑到 已判 ${prev.judged||0}/${prev.total||0}（AC ${prev.ac||0}）时${why}，任务中断了。`, 'er');
      pushToPanel({ type: 'oj-event', event: {
        type: 'interrupted', cid: prev.cid, total: prev.total,
        judged: prev.judged || 0, ac: prev.ac || 0, bad: prev.bad || 0, startedAt: prev.startedAt,
      } });
    }
    persistRunState({ running: false }); // 本次启动是全新状态，清掉旧标记
    if (EMBEDDED) {
      embReply({ type: 'ready' });
      embReply({ type: 'providers', providers: (CORE && CORE.LLM_PROVIDERS) || {} });
    } else {
      pushToPanel(stateSnapshot()); // offscreen：开机即把完整快照（配置+登录态+运行中任务）推给面板
    }
    return; // 无界面引擎不打印欢迎语、不处理 autostart（启动由面板驱动）
  }
  log('工作台就绪。', 'info');
  // 悬浮窗远程启动：background 找不到工作台时会带 ?autostart=1 新开本页
  try {
    if (new URLSearchParams(location.search).get('autostart') === '1') {
      log('悬浮窗远程启动：用已保存的配置自动开始', 'info');
      showTab('home');
      setTimeout(() => { doStart(); }, 600);
    }
  } catch (_) { /* 忽略 */ }
})();
