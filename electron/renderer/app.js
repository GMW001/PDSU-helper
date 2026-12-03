'use strict';
/**
 * electron/renderer/app.js —— 界面逻辑
 * 渲染进程无 node 权限：文件、网络、大模型调用全走 preload 暴露的 window.oj。
 *
 * 已去掉“题目与源码”里的本地文件依赖：源码改为可选由大模型现场生成。
 */

const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

const CFG_KEYS = [
  'base', 'cid', 'sid', 'user', 'contestPassword',
  'provider', 'apiBase', 'apiModel', 'apiKey', 'temperature', 'maxTokens', 'apiTimeout',
  'autoRetry', 'statementMode', 'streamMode', 'promptExtra',
  'maxVerifyRetry', 'maxTokensPerProblem',
  'verifyStrict', 'verifyContradictionBlock',
  'pollInterval', 'timeoutSec', 'retry', 'language', 'sourceEncoding',
];
// 服务商预设（单一来源 lib/providers.js，经 preload 暴露）；界面未就绪时用空表兜底
const PROVIDERS = (window.oj && window.oj.getProviders) ? window.oj.getProviders() : {};
const NUM_KEYS = new Set(['cid', 'temperature', 'maxTokens', 'apiTimeout', 'autoRetry',
  'maxVerifyRetry', 'maxTokensPerProblem',
  'pollInterval', 'timeoutSec', 'retry']);
const BOOL_KEYS = new Set(['aiEnabled', 'selfCheck', 'skipAc', 'thinking',
  'verifyStrict', 'verifyContradictionBlock']);

const DEFAULT_CFG = {
  // 默认站点地址来自 lib/config.js（经 preload 桥接），全工程唯一来源
  base: (window.oj && window.oj.getDefaultBase) ? window.oj.getDefaultBase() : 'http://39.106.228.241',
  cid: 3071,
  sid: '',
  user: '',
  contestPassword: '',
  aiEnabled: true,
  provider: 'deepseek',
  apiBase: 'https://api.deepseek.com',
  apiModel: 'deepseek-flash',
  apiKey: '',
  temperature: 0.2,
  maxTokens: 8192,
  apiTimeout: 180,
  autoRetry: '2',
  thinking: false,
  maxVerifyRetry: 5,
  maxTokensPerProblem: 0,
  // 验证策略开关（P3）：默认 fail-open（无真编译也提交、冲突信编译器）
  verifyStrict: false,
  verifyContradictionBlock: false,
  selfCheck: true,
  skipAc: true,
  statementMode: 'fetch',
  streamMode: '1',
  promptExtra: '',
  submitGap: 2500,
  pollInterval: 3000,
  timeoutSec: 120,
  retry: 2,
  language: '1',
  sourceEncoding: 'raw',
};

/** 默认题目：从第一题 A（pid=0）起，到 K（pid=10） */
const DEFAULT_TARGETS = Array.from({ length: 11 }, (_, i) => ({
  label: String.fromCharCode(65 + i), pid: i, statementUrl: '',
}));

const S = {
  cfg: Object.assign({}, DEFAULT_CFG),
  targets: [],
  running: false,
  checking: false,
  logLines: [],
  streamBuf: '',
};

// ───────────────────────── 工具 ─────────────────────────
const verdictClass = r =>
  r === 4 ? 'c-ok' : (r === null || r === undefined) ? 'c-wait' : (r <= 3 ? 'c-wait' : 'c-bad');

function autoStatementUrl(pid) {
  const base = String(S.cfg.base || '').replace(/\/+$/, '');
  return base ? `${base}/problem.php?cid=${S.cfg.cid}&pid=${pid}` : '';
}
/** 该题面地址是否还是自动生成的（没被手改过） */
function isAutoUrl(url, pid) {
  if (!url) return true;
  return !/^https?:\/\//i.test(url) || url === autoStatementUrl(pid);
}

function log(msg, cls) {
  const t = new Date().toTimeString().slice(0, 8);
  S.logLines.push({ t, msg, cls });
  const box = $('log');
  const n = el('div');
  n.appendChild(el('span', 't', `[${t}] `));
  n.appendChild(el('span', cls || '', msg));
  box.appendChild(n);
  box.scrollTop = box.scrollHeight;
}

function streamLine(text) {
  const box = $('aiStream');
  if (S.streamBuf === '') box.textContent = '';
  S.streamBuf += text;
  if (S.streamBuf.length > 4000) S.streamBuf = S.streamBuf.slice(-4000);
  box.textContent = S.streamBuf;
  box.scrollTop = box.scrollHeight;
}
function streamReset(header) {
  S.streamBuf = '';
  const box = $('aiStream');
  box.textContent = '';
  if (header) box.appendChild(el('span', 'hd', header + '\n'));
}

function setStatus(text, kind) {
  $('statusText').textContent = text;
  $('dot').className = 'dot' + (kind ? ' ' + kind : '');
}
function setRunning(v) {
  S.running = v;
  $('btnRun').disabled = v;
  $('btnTest').disabled = v;
  $('btnTestLlm').disabled = v;
  $('btnStop').disabled = !v;
  $('btnRun').textContent = v ? '运行中…' : '开始提交';
  if (v) setStatus('运行中…', 'run');
}

// ───────────────────────── 配置持久化 ─────────────────────────
function loadCfg() {
  try {
    const raw = localStorage.getItem('oj-cfg2');
    if (raw) Object.assign(S.cfg, JSON.parse(raw));
    // 迁移：本站服务端已不再解 base64（旧默认），强制切到 raw，避免老配置继续踩坑
    if (S.cfg.sourceEncoding === 'base64') S.cfg.sourceEncoding = 'raw';
    // 迁移：老配置默认「未通过不重试」，错一题就留一个错答案在那儿。
    // 现在重试是能对症的（CE 会带上 OJ 编译器原文、WA 会点名核样例/下标方向），补默认 2 次。
    // ★ 2026-12-02：只给"没设置过"的用户补；以前 Math.max(2, ...) 会把用户明确设的 0 强行抬到 2，
    //   用户想关都关不掉。三端默认已统一为 2（CLI / 桌面 / 插件）。
    if (!S.cfg.retryMigrated) {
      if (S.cfg.autoRetry === undefined || S.cfg.autoRetry === '' || Number.isNaN(Number(S.cfg.autoRetry))) {
        S.cfg.autoRetry = '2';
      }
      S.cfg.retryMigrated = true;
    }
    // 迁移：老配置没有 skipAc（2026-11-04 之前交过的题会整批重交、再刷一遍 WA）—— 默认打开
    if (S.cfg.skipAc === undefined) S.cfg.skipAc = true;
    // 迁移：老配置没有 provider —— 按已存的接口地址/模型名反推；认不出来就 custom，尊重用户原值不动
    if (!S.cfg.provider) {
      S.cfg.provider = (window.oj && window.oj.matchProvider)
        ? window.oj.matchProvider(S.cfg.apiBase, S.cfg.apiModel)
        : 'deepseek';
    }
    // 迁移：DeepSeek 旧模型名 deepseek-chat 已弃用（2026-07），升级到当前推荐名
    if (S.cfg.provider === 'deepseek' && /^deepseek-(chat|reasoner|v4-flash)$/.test(S.cfg.apiModel || '')) {
      const p = PROVIDERS.deepseek;
      if (p) S.cfg.apiModel = p.model;
    }
    const rawT = localStorage.getItem('oj-targets2');
    if (rawT) {
      const t = JSON.parse(rawT);
      if (Array.isArray(t) && t.length) S.targets = t;
    }
  } catch (e) { /* 配置损坏就用默认值 */ }
  if (!S.targets.length) S.targets = DEFAULT_TARGETS.map(t => Object.assign({}, t));
  for (const t of S.targets) {
    if (!t.statementUrl) t.statementUrl = autoStatementUrl(t.pid);
  }
}
function saveCfg() {
  try {
    localStorage.setItem('oj-cfg2', JSON.stringify(S.cfg));
    localStorage.setItem('oj-targets2', JSON.stringify(S.targets));
  } catch (e) { /* 忽略 */ }
}
function readCfgFromDOM() {
  for (const k of CFG_KEYS) {
    const node = $(k);
    if (!node) continue;
    if (NUM_KEYS.has(k)) {
      const raw = String(node.value).trim();
      const n = Number(raw);
      // 清空/非法值回落到默认，避免 Number('') === 0 把间隔、超时悄悄改成 0
      S.cfg[k] = raw !== '' && Number.isFinite(n) ? n : DEFAULT_CFG[k];
    } else {
      S.cfg[k] = node.value;
    }
  }
  // 提交间隔 = 分 + 秒 两个数字框，合成毫秒（两个都为 0 = 不等待）
  const gm = Math.max(0, Number($('#gapMin') && $('#gapMin').value) || 0);
  const gs = Math.max(0, Number($('#gapSec') && $('#gapSec').value) || 0);
  S.cfg.submitGap = (gm * 60 + gs) * 1000;
  for (const k of BOOL_KEYS) {
    const node = $(k);
    if (node) S.cfg[k] = !!node.checked;
  }
  syncThinkingHint();
  saveCfg();
  syncAiState();
}
function writeCfgToDOM() {
  // 服务商下拉是动态生成的，先填选项（只填一次）
  initProviderSelect();
  for (const k of CFG_KEYS) {
    const node = $(k);
    if (node) node.value = S.cfg[k];
  }
  // 提交间隔毫秒拆回 分/秒 两个数字框
  const ms = Math.max(0, Number(S.cfg.submitGap) || 0);
  const gm = Math.floor(ms / 60000);
  const gs = Math.round((ms % 60000) / 1000);
  if ($('#gapMin')) $('#gapMin').value = gm;
  if ($('#gapSec')) $('#gapSec').value = gs;
  for (const k of BOOL_KEYS) {
    const node = $(k);
    if (node) node.checked = !!S.cfg[k];
  }
  syncThinkingHint();
  refreshProviderUI();
  syncAiState();
}

/** 生成「选服务商」下拉选项（唯一数据源 lib/providers.js） */
function initProviderSelect() {
  const sel = $('provider');
  if (!sel || sel.options.length) return;
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const opt = document.createElement('option');
    opt.value = id; opt.textContent = p.label;
    sel.appendChild(opt);
  }
}

/** 下拉/配置变化时，刷新提示文案与申请 Key 链接（不改地址/模型，避免覆盖高级里手填的值） */
function refreshProviderUI() {
  const p = PROVIDERS[S.cfg.provider] || PROVIDERS.deepseek;
  if (!p) return;
  const tip = $('providerTip'), link = $('keyHelp'), keyTip = $('keyTip');
  if (tip) tip.textContent = p.tip || '';
  if (link) {
    if (p.docs) { link.href = p.docs; link.textContent = '→ ' + (p.docsLabel || '申请 API Key'); link.style.display = ''; }
    else { link.href = '#'; link.textContent = ''; link.style.display = 'none'; }
  }
  if (keyTip) {
    keyTip.textContent = 'Key 只保存在你自己的电脑里，不会上传到本站以外的任何地方。' +
      (p.docs ? '申请时若要点数/付费，认准 ' + (p.docsLabel || '官网') + '，别把 Key 发给别人。' : '');
  }
}

/** 用户选了服务商 → 自动把该家的地址/模型填进高级区，并即时生效 */
function onProviderChange() {
  const id = $('provider').value;
  const p = PROVIDERS[id];
  S.cfg.provider = id;
  if (p && id !== 'custom') {
    S.cfg.apiBase = p.baseUrl;
    S.cfg.apiModel = p.model;
    const baseNode = $('apiBase'), modelNode = $('apiModel');
    if (baseNode) baseNode.value = p.baseUrl;
    if (modelNode) modelNode.value = p.model;
  }
  refreshProviderUI();
  syncAiState();
  saveCfg();
}
function syncAiState() {
  const on = !!S.cfg.aiEnabled;
  $('aiState').textContent = on ? `已启用 · ${S.cfg.apiModel || '未填模型'}` : '未启用（读本地源码文件）';
  $('aiState').style.color = on ? 'var(--ai)' : '';
  const nameEl = $('contestName');
  if (nameEl) nameEl.textContent = S.cfg.cid ? `cid = ${S.cfg.cid}` : '未选择';
}

/** 思考模式开关状态提示（🐢=开 深度推理 / ⚡=关 快速回复），与插件工作台同款 */
function syncThinkingHint() {
  const node = $('thinking'), hint = $('thinkingHint');
  if (!node || !hint) return;
  const on = !!node.checked;
  hint.textContent = on ? '🐢 慢速推理、深度思考' : '⚡ 快速回复';
  hint.style.color = on ? 'var(--warn)' : '';
}

// ───────────────────────── 题目表 ─────────────────────────
function renderTargets() {
  const tbody = $('targets');
  tbody.textContent = '';
  S.targets.forEach((t, i) => {
    const tr = el('tr');

    const tdL = el('td');
    const inL = el('input');
    inL.type = 'text'; inL.value = t.label; inL.maxLength = 3;
    inL.style.textTransform = 'uppercase';
    inL.addEventListener('input', () => {
      const v = inL.value.trim().toUpperCase();
      t.label = v; inL.value = v;
      if (!t.pidLocked && /^[A-Z]$/.test(v)) t.pid = v.charCodeAt(0) - 65;   // 本站 A=0, D=3
      if (isAutoUrl(t.statementUrl, t.pid)) t.statementUrl = autoStatementUrl(t.pid);
      saveCfg(); renderTargets();
    });
    tdL.appendChild(inL);
    tr.appendChild(tdL);

    const tdP = el('td', 'num');
    const inP = el('input');
    inP.type = 'number'; inP.value = t.pid; inP.style.textAlign = 'right';
    inP.addEventListener('input', () => {
      t.pid = Number(inP.value); t.pidLocked = true;
      if (isAutoUrl(t.statementUrl, t.pid)) t.statementUrl = autoStatementUrl(t.pid);
      saveCfg(); renderTargets();
    });
    tdP.appendChild(inP);
    tr.appendChild(tdP);

    const tdU = el('td');
    const inU = el('input');
    inU.type = 'text'; inU.value = t.statementUrl; inU.spellcheck = false;
    inU.addEventListener('input', () => { t.statementUrl = inU.value; t.urlEdited = true; saveCfg(); });
    tdU.appendChild(inU);
    tr.appendChild(tdU);

    const tdX = el('td');
    const btnX = el('button', 'tiny ghost', '✕');
    btnX.title = '删除这一行';
    btnX.addEventListener('click', () => { S.targets.splice(i, 1); saveCfg(); renderTargets(); });
    tdX.appendChild(btnX);
    tr.appendChild(tdX);

    tbody.appendChild(tr);
  });
  $('targetCount').textContent = `${S.targets.length} 题`;
}

// ───────────────────────── 预检 / 结果渲染 ─────────────────────────
function renderChecks(items, title) {
  const box = $('checks');
  box.textContent = '';
  if (title) {
    const h = el('div');
    h.style.cssText = 'font-size:12px;color:var(--dim);margin-bottom:7px';
    h.textContent = title;
    box.appendChild(h);
  }
  for (const it of items) {
    const d = el('div', 'check');
    d.appendChild(el('span', 'ic ' + (it.ok ? 'ok' : 'bad'), it.ok ? '✓' : '✗'));
    d.appendChild(el('span', 'lb', it.label));
    d.appendChild(el('span', 'dt', it.detail || ''));
    box.appendChild(d);
  }
}

function renderResults(items) {
  const tbody = $('results');
  tbody.textContent = '';
  if (!items || !items.length) {
    const tr = el('tr');
    const td = el('td', '', '还没有结果');
    td.colSpan = 8; td.style.cssText = 'color:var(--dim);text-align:center;padding:18px';
    tr.appendChild(td); tbody.appendChild(tr);
    return;
  }
  for (const it of items) {
    const rc = verdictClass(it.result);
    // 已 AC 跳过的题：不是"提交成功"，用灰色行 + 徽标区分，别标绿
    const tr = el('tr', it.skippedAc ? 'dim' : (it.result === 4 ? 'done-ok' : (it.result != null && it.result > 3 ? 'done-bad' : '')));
    tr.appendChild(el('td', '', it.label));
    tr.appendChild(el('td', 'num', String(it.pid)));
    const tdV = el('td'); tdV.appendChild(el('span', 'chip ' + rc, it.verdict)); tr.appendChild(tdV);
    tr.appendChild(el('td', 'num', String(it.attempts || 1)));
    const tdS = el('td');
    const src = it.statementSource || '';
    if (/取题面失败/.test(src)) tdS.appendChild(el('span', 'badge b-bad', '未取到'));
    else if (/跳过/.test(src)) tdS.appendChild(el('span', 'badge b-dim', '跳过'));
    else if (src) tdS.appendChild(el('span', 'badge b-ai', `/pid=${it.pid}`));
    else tdS.appendChild(el('span', 'badge b-dim', '本地文件'));
    tr.appendChild(tdS);
    tr.appendChild(el('td', 'num', it.llmMs ? `${(it.llmMs / 1000).toFixed(1)}s` : '-'));
    tr.appendChild(el('td', 'num', it.submitId ? String(it.submitId) : '-'));
    tr.appendChild(el('td', 'mono', it.error || ''));
    tbody.appendChild(tr);
  }
}

function renderSummary(res) {
  const box = $('summary');
  box.textContent = '';
  if (!res) return;
  const add = (big, lbl, color) => {
    const d = el('div');
    const b = el('div', 'big', big);
    if (color) b.style.color = color;
    d.appendChild(b); d.appendChild(el('div', 'lbl', lbl));
    box.appendChild(d);
  };
  add(`${res.ac}/${res.total}`, '通过', res.ac === res.total ? 'var(--ok)' : 'var(--warn)');
  const bad = (res.items || []).filter(i => i.result != null && i.result > 3 && i.result !== 4).length;
  const pend = (res.items || []).filter(i => i.accepted !== false && i.result == null).length;
  const tok = (res.items || []).reduce((s, i) => s + ((i.usage && i.usage.total_tokens) || 0), 0);
  if (bad) add(String(bad), '未通过', 'var(--err)');
  if (pend) add(String(pend), '无结果', 'var(--warn)');
  if (tok) add(String(tok), 'tokens', 'var(--ai)');
}

// ───────────────────────── 事件流 ─────────────────────────
function handleEvent(ev) {
  switch (ev.type) {
    case 'preflight': {
      renderChecks(ev.items, `预检（${ev.ok ? '通过' : '未通过'}）`);
      log(`预检 ${ev.ok ? '通过' : '未通过'}：` + ev.items.map(i => `${i.ok ? '✓' : '✗'}${i.label}`).join('  '), ev.ok ? 'ok' : 'bad');
      for (const it of ev.items) if (!it.ok) log(`  ✗ ${it.label} — ${it.detail}`, 'bad');
      break;
    }
    case 'baseline':
      log(`基线：状态页已有 ${ev.count} 条提交，最大 id ${ev.maxId ?? '-'}`, 'hl');
      break;
    case 'targets':
      if (ev.ok) log(`题号校验：作业共 ${ev.count} 题，目标题号全部匹配`, 'hl');
      else log(`⚠ 跳过题号校验：${ev.warn || '无法获取题表'}`, 'wn');
      break;
    case 'ai-config':
      log(`AI 配置：${ev.model} @ ${ev.endpoint}｜Key：${ev.apiKeySet ? '已带（' + (ev.keyFrom || '已配置') + '）' : '未带（将不带 Authorization 头）'}｜题面 ${ev.statementMode === 'fetch' ? '抓 problem.php' : '跳过'}｜自动重试 ${ev.autoRetry} 次`, 'ai');
      break;
    case 'statement': {
      const t = ev.target || {};
      if (ev.phase === 'fetch') { log(`取题面 ${t.label} (pid=${t.pid})…`); break; }
      if (ev.ok) log(`✓ 题面 ${t.label}：${ev.chars} 字符  ${ev.source}`, 'ok');
      else log(`⚠ 题面 ${t.label} 未取到：${ev.reason}（将按题号盲写）`, 'wn');
      break;
    }
    case 'solve': {
      const t = ev.target || {};
      if (ev.phase === 'format') {
        const via = ev.via && ev.via.startsWith('heuristic') ? '本地规则' : 'AI 读题判断';
        const modeName = ev.mode === 'fill' ? '代码填空' : (ev.mode === 'function' ? '只交函数' : '完整程序');
        const detail = ev.mode === 'fill'
          ? `${ev.blanks || '?'} 个空位，标记 ${ev.marker || '未知'}`
          : (ev.mode === 'function' ? '只交函数/类定义，不带 main 与 include' : '原样交整份源码');
        log(`判定提交形式 ${t.label}：${modeName}（${via}${ev.reason ? '：' + ev.reason : ''}）→ ${detail}`, 'ai');
      }
      if (ev.phase === 'start') {
        const tag = ev.mode === 'fill' ? '　（填空题）' : (ev.mode === 'function' ? '　（函数提交）' : '');
        streamReset(`── ${t.label} 题面 ${ev.statementChars} 字，开始生成 ──\n`);
        log(`生成 ${t.label}…${tag}`, 'ai');
        if (ev.mode === 'fill') log(ev.fillBlanks > 1
          ? `代码填空（${ev.fillBlanks} 空位），按题面实际标记拼装提交`
          : '代码填空，只取空位语句（不带签名 / include / main）', 'ai');
        else if (ev.mode === 'function') log('只交函数/类定义：抽代码块后校验没有 main/include', 'ai');
      }
      else if (ev.phase === 'fillwarn') {
        const bits = [];
        if (ev.real > 0) bits.push(`题面 ${ev.real} 个空位，模型给了 ${ev.got} 段`);
        if (ev.dropped && ev.dropped.length) bits.push(`丢弃片段 ${ev.dropped.join(', ')}（疑似混进了模板内容）`);
        log(`⚠ ${t.label} 拼装对不上，交上去多半判错：${bits.join('；')}`, 'wn');
        if (ev.preview) log(`　预览：${ev.preview.split('\n').filter(Boolean).slice(0, 4).join(' ⏎ ').replace(/\s+/g, ' ').slice(0, 160)}`, 'wn');
      }
      else if (ev.phase === 'refill') {
        // 模型交成了整份程序 / 缺函数定义 / 拼装为空 —— 已当场打回重问，不会提交这一版
        const why = ev.reason
          || (ev.missing && ev.missing.length ? `模板里调用了但没定义：${ev.missing.join('、')}` : '');
        log(`⚠ ${t.label} 上一次输出不合格（${why || '格式不对'}），已打回重问，这一版不提交`, 'wn');
        if (ev.preview) log(`　问题输出：${String(ev.preview).split('\n').filter(Boolean).slice(0, 3).join(' ⏎ ').replace(/\s+/g, ' ').slice(0, 140)}`, 'wn');
      }
      else if (ev.phase === 'keepdef') {
        const kept = (ev.kept || []).map(k => `${k.blank}:${k.func}`).join('、');
        log(`　${t.label} 模板缺的函数定义已由空位补上（保留签名不剥壳）：${kept}`, 'ai');
      }
      else if (ev.phase === 'verify') log(`⚠ ${t.label} 第 ${ev.round}/${ev.max} 轮校验未过【${ev.validator}】：${ev.diagnosis || ''}`, 'wn');
      else if (ev.phase === 'blocked') log(`✗ ${t.label} 未提交：${ev.reason || '被本地校验拦下'}`, 'bad');
      else if (ev.phase === 'validator-overruled') log(`⚠ ${t.label} 真编译通过，静态告警被推翻（${(ev.validators || []).join('、')}）${ev.unverified ? '（未验证提交）' : ''}`, 'wn');
      else if (ev.phase === 'validator-contradiction') log(`⚠ ${t.label} 编译器推翻了确定性检查：${(ev.validators || []).join('、')}${ev.strict ? '（严格模式：按校验器拦下并重问）' : '（可能是校验器自身 bug）'}`, 'wn');
      else if (ev.phase === 'verify-unverified') log(`⚠ ${t.label} 真编译不可用（${(ev.oracle || {}).why || '未知'}），本次未验证提交`, 'wn');
      else if (ev.phase === 'fallback') log(`⚠ 流式失败（${ev.error}），回退非流式`, 'wn');
      else if (ev.phase === 'dupsame') log(`⚠ ${t.label} 重试生成的代码与上一版完全相同，已加码要求重写（避免重复提交同样的错误代码）`, 'wn');
      else if (ev.phase === 'whoami') {
        // 从状态行学到了本会话的账号名 → 自动回填「用户」输入，以后跑批都靠它查"已 AC 跳过"
        if (ev.user && !S.cfg.user) {
          const node = $('user');
          if (node) node.value = ev.user;
          S.cfg.user = ev.user;
          saveCfg();
          log(`　识别到当前账号：${ev.user}（已自动填入"用户"栏，用于已 AC 跳过）`, 'ai');
        }
      }
      else if (ev.phase === 'nostatement') log(`⚠ ${t.label} 题面没取到，已跳过生成（不会交空壳代码）`, 'wn');
      else if (ev.phase === 'samplecheck-start') log(`　${t.label} 提交前试跑：把合成后的完整程序按样例输入跑一遍…`, 'ai');
      else if (ev.phase === 'samplecheck-skip') log(`　${t.label} 样例试跑跳过（${ev.error}），继续走提交流程`, 'wn');
      else if (ev.phase === 'samplecheck') {
        if (ev.ok) {
          log(`✓ ${t.label} 样例试跑通过：输出与题面样例逐字符一致`, 'ok');
        } else {
          log(`⚠ ${t.label} 样例试跑不一致 —— 交上去必然是错的，已打回重做`, 'bad');
          log(`　实际输出：${String(ev.got || '(空)').split('\n').slice(0, 4).join(' ⏎ ').slice(0, 160)}`, 'wn');
          log(`　期望输出：${String(ev.want || '(空)').split('\n').slice(0, 4).join(' ⏎ ').slice(0, 160)}`, 'wn');
        }
      }
      else if (ev.phase === 'thinking-escalated') log(`⚠ ${t.label} 样例/编译反复不过 → 下一轮自动开启思考模式（模型：${ev.model || '?'}）`, 'wn');
      else if (ev.phase === 'done') {
        const fill = ev.mode === 'fill'
          ? `　${ev.fillBlanks > 1 ? `（填空 ${ev.fillBlanks} 段）` : '（填空）'}`
          : (ev.mode === 'function' ? '　（函数提交）' : '');
        log(`✓ ${t.label} 生成完成：${ev.codeChars} 字符，${ev.llmMs}ms${ev.usage ? `，tokens ${ev.usage.total_tokens}` : ''}${fill}`, 'ai');
        // 关了流式时日志里看不到生成内容，这里补一行预览，方便核对再决定要不要提交
        if (ev.preview) {
          const head = ev.preview.split('\n').filter(Boolean).slice(0, 3).join(' ⏎ ').replace(/\s+/g, ' ').slice(0, 110);
          log(`　预览：${head}`, 'ai');
        }
      }
      break;
    }
    case 'retry': {
      const parts = Object.entries(ev.verdicts || {}).map(([l, v]) => `${l}(${v})`).join(', ');
      log(`── 第 ${ev.attempt} 轮重试：${parts}，把判决反馈回模型重新生成 ──`, 'wn');
      break;
    }
    case 'cedetail': {
      const t = ev.target || {};
      if (ev.ok) {
        const first = String(ev.detail || '').split('\n').filter(Boolean).slice(0, 2).join(' ⏎ ').replace(/\s+/g, ' ').slice(0, 140);
        log(`　取到 ${t.label} 的编译器原文（${ev.chars} 字符，提交 #${ev.sid}）：${first}`, 'wn');
      } else {
        log(`　${t.label} 的编译器原文没取到（#${ev.sid}），本轮用通用排查清单重试`, 'wn');
      }
      break;
    }
    case 'memory': {
      const t = ev.target || {};
      log(`　跨轮记忆：${t.label} 此前交过 ${ev.attempts} 次（最后判决「${ev.lastVerdict}」），已把历史带回给模型`, 'wn');
      break;
    }
    case 'fillcheck': {
      const t = ev.target || {};
      const ck = ev.check || {};
      const marks = (ck.markers || ck.blocks || []).join(' / ');
      if (!ck.ok) {
        log(`⚠ ${t.label} 提交体不合格，已拦下不提交：${(ck.problems || []).join('；')}`, 'bad');
      } else if (ck.willWrap) {
        log(`　${t.label} 无标记，已退回包一层 //pdsu-c1（若题面是新格式请检查）`, 'wn');
      } else {
        log(`　${t.label} 格式体检：标记成对 ✓${marks ? `（${marks}）` : ''}`, 'ai');
      }
      break;
    }
    case 'submit': {
      const t = ev.target || {};
      if (ev.meta && ev.meta.preview && !ev.retryOf) { /* 预览已在 aiStream 里 */ }
      if (ev.accepted) log(`✓ 提交 ${t.label} (pid=${t.pid}) → HTTP ${ev.http} ${ev.location || ''}${ev.retryOf ? ` (重试，上次 #${ev.retryOf})` : ''}`, 'ok');
      else log(`✗ 提交 ${t.label} (pid=${t.pid}) → HTTP ${ev.http || '-'} ${ev.denied ? '(未登录/被拒)' : ''} ${ev.error || ''}`, 'bad');
      break;
    }
    case 'skipac':
      log(`↷ ${((ev.target || {}).label)} 未提交：此题此前已 AC（OJ 上已是正确状态）。要强制重做请关掉「已 AC 跳过」勾选`, 'ai');
      break;
    case 'skipac-unavailable':
      log(`⚠ 已 AC 列表没读全（${ev.reason || '状态页异常'}）—— 本次不启用「已 AC 跳过」，避免拿半份列表跳错`, 'wn');
      break;
    case 'user-mismatch':
      log(`✗ 配置的 user（${ev.configured}）与服务端登录账号（${ev.actual}）不一致，已停止本批：请把 user 改成 ${ev.actual} 或留空自动识别`, 'bad');
      break;
    case 'user-unverified':
      log(`⚠ 服务端 302 未带 user_id，无法证实配置的账号（${ev.user}）：本次不启用「已 AC 跳过」`, 'wn');
      break;
    case 'auth-expired':
      log(`✗ 会话已失效（${ev.detail || 'submit.php 500/0 字节'}），已停止本批：请重新登录 OJ 后重跑`, 'bad');
      break;
    case 'ownership-unknown':
      log(`⚠ ${ev.hint || '未确认本人 OJ 账号，本批判决不做归属'}`, 'wn');
      break;
    case 'formfields':
      log(`⚠ ${ev.hint || '提交页未取到隐藏校验字段，已回落默认值'}`, 'wn');
      break;
    case 'poll': {
      if (ev.warn) { log(`⚠ 轮询第 ${ev.round} 轮：${ev.warn}`, 'wn'); break; }
      if (ev.timeout) { log(`⚠ 到达时间上限，仍未出结果：${(ev.pending || []).join(', ')}`, 'wn'); break; }
      $('roundPill').textContent = `轮询 ${ev.round} 轮`;
      log(`轮询 #${ev.round}  ${(ev.snapshot || []).map(s => `${s.label}:${s.verdict}`).join('  ')}`);
      break;
    }
    case 'stopped':
      log(`已按用户请求停止（阶段：${ev.phase}${ev.at ? '，停在 ' + ev.at : ''}）`, 'wn');
      break;
    case 'ai-delta':
      streamLine(ev.text || '');
      break;
    case 'error':
      log(`异常：${ev.message}`, 'bad');
      break;
    case 'done': {
      if (ev.fatal) { log(`任务终止：${ev.reason}`, 'bad'); setStatus('未完成', 'err'); break; }
      if (ev.dryRun) { log('演练结束：预检通过，未提交。', 'ok'); setStatus('演练完成', 'ok'); break; }
      renderResults(ev.items);
      renderSummary(ev);
      if (ev.perf) {
        const f = ms => (Number(ms || 0) / 1000).toFixed(1);
        log(`⏱ 本批 ${f(ev.perf.totalMs)}s：生成 ${f(ev.perf.solveMs)}s / 提交 ${f(ev.perf.submitMs)}s / 判决 ${f(ev.perf.verdictMs)}s`
          + `｜tokens ${ev.perf.tokens || 0}｜真编译 ${ev.perf.proofCalls || 0} 次`);
      }
      const skipTxt = ev.skippedAc ? `，另有 ${ev.skippedAc} 题此前已 AC 未提交` : '';
      const tail = `通过 ${ev.ac}/${ev.total}` + skipTxt + (ev.stopped ? '（已手动停止）' : '');
      log(`完成：${tail}`, ev.ac === ev.total ? 'ok' : 'wn');
      setStatus(ev.ac === ev.total ? '全部通过' : '完成（有未通过）', ev.ac === ev.total ? 'ok' : 'err');
      break;
    }
    default:
      break;
  }
}

// ───────────────────────── 动作 ─────────────────────────
function collectTargets() {
  const bad = [];
  for (const t of S.targets) {
    if (!/^[A-Za-z]{1,2}$/.test(String(t.label))) bad.push(`题号非法：${t.label}`);
    if (!Number.isFinite(Number(t.pid))) bad.push(`${t.label} 的 pid 非法`);
  }
  return bad;
}

function connCfg() {
  readCfgFromDOM();
  return {
    base: S.cfg.base, cid: S.cfg.cid, sid: S.cfg.sid, user: S.cfg.user,
    contestPassword: S.cfg.contestPassword || '',
    language: S.cfg.language, sourceEncoding: S.cfg.sourceEncoding,
    retry: S.cfg.retry,
    skipAc: S.cfg.skipAc !== false,
  };
}
function aiCfg() {
  return {
    enabled: !!S.cfg.aiEnabled,
    baseUrl: S.cfg.apiBase,
    model: S.cfg.apiModel,
    apiKey: S.cfg.apiKey || '',
    temperature: Number(S.cfg.temperature),
    maxTokens: Number(S.cfg.maxTokens),
    timeoutSec: Number(S.cfg.apiTimeout),
    autoRetry: Number(S.cfg.autoRetry) || 0,
    thinking: !!S.cfg.thinking,
    maxVerifyRetry: Number(S.cfg.maxVerifyRetry) || 0,
    maxTokensPerProblem: Number(S.cfg.maxTokensPerProblem) || 0,
    statementMode: S.cfg.statementMode,
    stream: S.cfg.streamMode === '1',
    promptExtra: S.cfg.promptExtra || '',
    selfCheck: S.cfg.selfCheck !== false,
    // P3：验证策略（默认 fail-open；勾选后变严格）
    verify: {
      whenNoProof: S.cfg.verifyStrict ? 'block' : 'allow',
      onContradiction: S.cfg.verifyContradictionBlock ? 'block' : 'submit',
    },
  };
}

/** 应用内登录窗口：登录后自动取走 PHPSESSID */
async function doBrowserLogin() {
  const base = ($('base').value || '').trim();
  if (!/^https?:\/\//i.test(base)) { log('站点地址不合法，先填好 ① 里的站点地址', 'bad'); return; }
  readCfgFromDOM();
  setStatus('等待登录…', 'run');
  log(`打开登录窗口：${base}（在里面正常登录，登录成功后窗口会自动关闭）`, 'hl');
  try {
    const r = await window.oj.browserLogin({ base, cookieName: 'PHPSESSID', timeoutSec: 300 });
    if (r.ok) {
      $('sid').value = r.sid;
      S.cfg.sid = r.sid;
      saveCfg();
      const masked = r.sid.length > 10 ? `${r.sid.slice(0, 6)}…${r.sid.slice(-4)}` : r.sid;
      log(`✓ 已自动取得 PHPSESSID（${r.sid.length} 字符，${masked}） 域=${r.domain}`, 'ok');
      if (r.reused) log('会话本来就有效，窗口自动关闭属正常，不是闪退（无需重新登录）。', 'hl');
      setStatus('已取得 SID', 'ok');
      await doTestLogin();
    } else {
      log(`✗ 未取得 SID：${r.error}`, 'bad');
      setStatus('未取得 SID', 'err');
    }
  } catch (e) {
    log('✗ 登录窗口异常：' + (e.message || e), 'bad');
    setStatus('未取得 SID', 'err');
  }
}

/** 从系统浏览器的 cookie 库读取（可能因 v20 加密失败，会如实说明） */
async function doGrabSid() {
  const base = ($('base').value || '').trim();
  if (!/^https?:\/\//i.test(base)) { log('站点地址不合法', 'bad'); return; }
  setStatus('读取浏览器 cookie…', 'run');
  log(`从本机浏览器读取 PHPSESSID（域名 ${(() => { try { return new URL(base).hostname; } catch { return '?'; } })()}）…`);
  try {
    const r = await window.oj.grabSid({ base, cookieName: 'PHPSESSID' });
    log(`发现浏览器：${(r.installed || []).map(b => `${b.name}(${b.profiles.join('/')})`).join('  ') || '无'}`, 'hl');
    for (const a of r.attempts || []) {
      log(`  ${a.ok ? '·' : '✗'} ${a.browser}${a.profile ? '/' + a.profile : ''}：${a.ok ? `${a.how}，命中 ${a.hits} 条` : a.error}`, a.ok ? '' : 'bad');
    }
    if (r.ok) {
      $('sid').value = r.sid; S.cfg.sid = r.sid; saveCfg();
      const masked = r.sid.length > 10 ? `${r.sid.slice(0, 6)}…${r.sid.slice(-4)}` : r.sid;
      log(`✓ 读取成功：${r.sid.length} 字符（${masked}）`, 'ok');
      setStatus('已取得 SID', 'ok');
      await doTestLogin();
    } else {
      log(`✗ ${r.error}`, 'bad');
      if ((r.found || []).some(f => f.appBound)) {
        log('  浏览器把 cookie 用 v20（App-Bound）加密了，密钥由浏览器安全服务保管，DPAPI 碰不到。', 'wn');
        log('  绕过它要提权到 SYSTEM 去取那个服务的密钥 —— 那是破解浏览器安全边界，本工具不做。', 'wn');
        log('  改用上面的「浏览器登录」按钮即可，本应用自己的会话不受影响。', 'hl');
      }
      setStatus('未取得 SID', 'err');
    }
  } catch (e) {
    log('✗ 读取异常：' + (e.message || e), 'bad');
    setStatus('未取得 SID', 'err');
  }
}

/** 用密码解锁作业 */
async function doUnlock() {
  const base = ($('base').value || '').trim();
  const cid = Number($('cid').value);
  const pw = $('contestPassword').value;
  if (!cid) { log('先选一个作业（或填 cid）', 'bad'); return; }
  if (!pw) { log('先填作业密码', 'bad'); return; }
  if (!S.cfg.sid) { log('作业密码是记在登录会话里的，请先「浏览器登录」或填 PHPSESSID', 'bad'); return; }
  readCfgFromDOM();
  setStatus('解锁中…', 'run');
  log(`用密码解锁作业 cid=${cid}…（密码只发给本站，会话内有效）`);
  try {
    const r = await window.oj.unlockContest({ base, cid, sid: S.cfg.sid, password: pw });
    if (r.ok) {
      log(`✓ 解锁成功${r.already ? '（本来就不需要密码）' : ''}，现在可以取题面/提交了`, 'ok');
      setStatus('已解锁', 'ok');
      await doTestLogin();
    } else {
      log(`✗ 解锁失败：${r.error}`, 'bad');
      if (r.needsPassword) log('  密码不对。确认一下老师给的密码（区分大小写），或换一个作业。', 'wn');
      setStatus('解锁失败', 'err');
    }
  } catch (e) {
    log('✗ 解锁异常：' + (e.message || e), 'bad');
    setStatus('解锁失败', 'err');
  }
}

/** 选择作业：弹原生列表 → 写入 cid → 自动刷新题目表 */
async function doPickContest() {
  setStatus('读取作业列表…', 'run');
  log('从 /contest.php 读取作业列表（不需要登录）…');
  try {
    const r = await window.oj.pickContest({ base: ($('base').value || '').trim(), scope: 'running' });
    if (r.canceled) { log('已取消选择', 'dim'); setStatus('就绪'); return; }
    if (!r.ok) { log('✗ 读取失败：' + r.error, 'bad'); setStatus('读取失败', 'err'); return; }

    const c = r.contest;
    $('cid').value = c.cid;
    S.cfg.cid = c.cid;
    saveCfg();
    const st = c.status === 'running' ? `运行中${c.remain ? '·剩' + c.remain : ''}` : c.statusText;
    log(`✓ 已选作业 [${c.cid}] ${c.name}（${st}${c.private ? '·私有' : ''}）`, 'ok');
    if (c.private) log('  注意：私有作业需要你的账号已在名单里，否则题面会显示 Not Invited!', 'wn');
    setStatus(`已选 ${c.cid}`, 'ok');
    renderTargets();
  } catch (e) {
    log('✗ 异常：' + (e.message || e), 'bad');
    setStatus('读取失败', 'err');
  }
}

/** 列出作业（不弹框，只打进日志，便于粘贴 cid） */
async function doListContests() {
  setStatus('读取作业列表…', 'run');
  try {
    const r = await window.oj.listContests({ base: ($('base').value || '').trim(), pages: 2 });
    if (!r.ok) { log('✗ 读取失败：' + r.error, 'bad'); setStatus('读取失败', 'err'); return; }
    log(`共 ${r.contests.length} 个作业/比赛，其中运行中 ${r.running.length} 个：`, 'hl');
    for (const c of r.running) {
      log(`  [${c.cid}]${c.private ? '🔒' : '  '} ${c.name}  —  运行中${c.remain ? '·剩' + c.remain : ''}`);
    }
    if (r.pending.length) {
      log(`  未开始 ${r.pending.length} 个：` + r.pending.map(c => `[${c.cid}]${c.name.slice(0, 18)}`).join('  '));
    }
    setStatus('就绪', 'ok');
  } catch (e) {
    log('✗ 异常：' + (e.message || e), 'bad');
    setStatus('读取失败', 'err');
  }
}

async function doTestLogin() {
  const c = connCfg();
  if (!c.sid) { log('请先填 PHPSESSID（可用「浏览器登录」自动获取）', 'bad'); return; }
  setStatus('检查登录…', 'run');
  log(`测试登录：GET ${c.base}/submit.php …`);
  const r = await window.oj.preflight(c);
  const s = r.items.find(i => i.key === 'session');
  const ct = r.items.find(i => i.key === 'contest');
  renderChecks(r.items, '登录 / 比赛 状态');
  log(`${s.ok ? '✓' : '✗'} 登录：${s.detail}`, s.ok ? 'ok' : 'bad');
  log(`${ct.ok ? '✓' : '✗'} 比赛：${ct.detail}`, ct.ok ? 'ok' : 'bad');
  setStatus(s.ok ? '登录有效' : '登录失效', s.ok ? 'ok' : 'err');
}

async function doCheckProblems() {
  const c = connCfg();
  if (!c.cid) { log('先选作业或填 cid', 'bad'); return; }
  if (!c.sid) { log('请先「浏览器登录」或填 PHPSESSID', 'bad'); return; }
  // 老包/旧 preload 里没有这个方法，直接报「不是函数」很难懂，这里换成能照着做的提示
  if (typeof window.oj.listContestProblems !== 'function') {
    log('✗ 当前运行的桌面版是旧版本（preload 里没有 listContestProblems）。', 'bad');
    log('  请用最新版：工程根目录的「启动桌面版.bat」，或重新生成的 dist 里的 exe。', 'wn');
    setStatus('版本过旧', 'err');
    return;
  }
  if (S.checking) { log('正在检查题数，请等这一轮跑完', 'wn'); return; }
  S.checking = true;
  $('btnCheckProblems').disabled = true;
  setStatus('检查题数…', 'run');
  log(`检查作业 cid=${c.cid} 内有多少题（从 pid=0 逐个探测，遇到连续无效即停止）…`);
  try {
    const r = await window.oj.listContestProblems({
      base: c.base, cid: c.cid, sid: c.sid,
      contestPassword: c.contestPassword || '', maxPid: 40,
    });
    if (!r.ok) {
      log(`✗ 检查失败：${r.reason || '未知错误'}`, 'bad');
      setStatus('检查失败', 'err');
      return;
    }
    const probs = r.problems || [];
    log(`✓ 共 ${r.count} 题：`, 'ok');
    log('  ' + probs.map(p => `${p.label}(pid=${p.pid})${p.title ? '·' + p.title : ''}`).join('  '), 'hl');
    // 直接把表格替换成实际有效的题（从第一题 A 开始）
    S.targets = probs.map(p => ({ label: p.label, pid: p.pid, statementUrl: autoStatementUrl(p.pid) }));
    saveCfg(); renderTargets();
    log(`已按实际题数填充题目表（${S.targets.length} 题，从 A 开始）`, 'ok');
    setStatus(`共 ${r.count} 题`, 'ok');
  } catch (e) {
    log('✗ 检查异常：' + (e.message || e), 'bad');
    setStatus('检查失败', 'err');
  } finally {
    S.checking = false;
    $('btnCheckProblems').disabled = false;
  }
}

async function doTestLlm() {
  const a = aiCfg();
  if (!a.baseUrl || !a.model) { log('请先填接口地址和模型名', 'bad'); return; }
  setStatus('测模型…', 'run');
  log(`测试大模型：${a.baseUrl} / ${a.model}`, 'ai');
  streamReset('── 接口自检 ──\n');
  try {
    const r = await window.oj.testLlm(Object.assign(a, { stream: true }));
    if (r.ok) {
      log(`✓ 配置成功，模型可用！${r.ms}ms${r.usage ? `，tokens ${r.usage.total_tokens}` : ''} —— 现在可以点「开始提交」了`, 'ok');
      log(`  实际接口：${r.model} @ ${r.endpoint}｜Key：${r.apiKeySet ? '已带（' + (r.keyFrom || '已配置') + '）' : '未带'}`, 'ai');
      if (r.apiKeySet && r.keyFrom && /API_KEY/.test(r.keyFrom))
        log(`  ⓘ 该 Key 来自环境变量「${r.keyFrom}」：若刚修改过，请用 setx 设为用户级变量后重启桌面版才生效`, 'wn');
      if (!r.apiKeySet)
        log('  ⓘ 未带 Key：可在界面填写，或用 setx 设置 LLM_API_KEY / DEEPSEEK_API_KEY / GLM_API_KEY 后重启桌面版', 'wn');
      if (r.code) log(`  抽出代码 ${r.code.length} 字符，首行：${r.code.split('\n')[0].slice(0, 80)}`, 'ai');
      else log('  ⚠ 回答里没抽到代码块，检查模型是否按要求只输出代码', 'wn');
      setStatus('模型可用', 'ok');
    } else {
      log(`✗ 模型不可用：${r.error}`, 'bad');
      setStatus('模型不可用', 'err');
    }
  } catch (e) {
    log('✗ 测试异常：' + (e.message || e), 'bad');
    setStatus('模型不可用', 'err');
  }
}

async function doRun() {
  const c = connCfg();
  const a = aiCfg();
  if (!c.sid) { log('请先填 PHPSESSID', 'bad'); return; }
  const bad = collectTargets();
  if (bad.length) { bad.forEach(b => log(b, 'bad')); setStatus('配置有误', 'err'); return; }

  if (a.enabled) {
    if (!a.baseUrl || !a.model) { log('启用了 AI 出题解，但接口地址/模型名没填', 'bad'); setStatus('配置有误', 'err'); return; }
    log(`源码来源：AI 生成（${a.model}）｜题面：${a.statementMode === 'fetch' ? '抓 problem.php' : '跳过'}｜未通过重试 ${a.autoRetry} 次`, 'ai');
    // 组合陷阱：严格模式 + 关掉自检 = 所有题都会因"无验证"被拦下
    if (a.verify && a.verify.whenNoProof === 'block' && !a.selfCheck) {
      log('⚠ 已勾选「无真编译验证时拦下」，但同时关闭了「提交前 OJ 测试运行自检」：所有题都会因没有验证被拦下，一题也交不出去。', 'bad');
      setStatus('配置冲突', 'err');
      return;
    }
  } else {
    log('源码来源：本地文件（AI 未启用）');
  }

  const dry = $('dryRun').checked;
  if (!dry) log(`即将处理 ${S.targets.length} 题，cid=${c.cid}，提交间隔 ${window.oj.formatInterval(S.cfg.submitGap)}（${S.cfg.submitGap}ms），等判决上限 ${S.cfg.timeoutSec}s`, 'hl');

  setRunning(true);
  $('roundPill').textContent = '—';
  streamReset('AI 输出 — 等待开始…\n');
  try {
    const r = await window.oj.runBatch(Object.assign(c, {
      dryRun: dry,
      targets: S.targets.map(t => ({ label: t.label, pid: t.pid, statementUrl: t.statementUrl })),
      submitGap: S.cfg.submitGap,
      pollInterval: S.cfg.pollInterval,
      timeoutSec: S.cfg.timeoutSec,
      languageName: 'C++',
      ai: a,
    }));
    if (!r.ok) { log('失败：' + r.error, 'bad'); setStatus('出错', 'err'); }
  } catch (e) {
    log('异常：' + (e.message || e), 'bad');
    setStatus('出错', 'err');
  } finally { setRunning(false); }
}

// ───────────────────────── 绑定 ─────────────────────────
function bind() {
  for (const k of CFG_KEYS) {
    const node = $(k);
    if (!node) continue;
    node.addEventListener('change', () => {
      const beforeBase = S.cfg.base, beforeCid = S.cfg.cid;
      readCfgFromDOM();
      if (k === 'base' || k === 'cid') {
        for (const t of S.targets) {
          if (!t.urlEdited || isAutoUrl(t.statementUrl, t.pid)) {
            t.urlEdited = false;
            t.statementUrl = autoStatementUrl(t.pid);
          }
        }
        renderTargets();
      }
      saveCfg();
    });
    node.addEventListener('input', () => { readCfgFromDOM(); });
  }
  $('aiEnabled').addEventListener('change', () => { readCfgFromDOM(); saveCfg(); });
  // 思考模式开关：通用 change 已保存配置，这里只刷新 🐢/⚡ 状态提示
  $('thinking').addEventListener('change', syncThinkingHint);
  // 选服务商 → 自动填地址/模型 + 刷新申请 Key 指引（通用 change 已保存配置）
  $('provider').addEventListener('change', onProviderChange);
  // API Key 显示 / 隐藏
  $('btnShowKey').addEventListener('click', () => {
    const inp = $('apiKey'), btn = $('btnShowKey');
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.textContent = show ? '隐藏' : '显示';
  });

  $('btnAdd').addEventListener('click', () => {
    const used = new Set(S.targets.map(t => String(t.label).toUpperCase()));
    let label = 'A';
    for (let i = 0; i < 26; i++) { const ch = String.fromCharCode(65 + i); if (!used.has(ch)) { label = ch; break; } }
    const pid = label.charCodeAt(0) - 65;
    S.targets.push({ label, pid, statementUrl: autoStatementUrl(pid) });
    saveCfg(); renderTargets();
  });
  $('btnFillK').addEventListener('click', () => {
    S.targets = Array.from({ length: 11 }, (_, i) => ({
      label: String.fromCharCode(65 + i), pid: i, statementUrl: autoStatementUrl(i),
    }));
    log('已填充 A–K（pid 0–10，从第一题开始）', 'hl');
    saveCfg(); renderTargets();
  });
  $('btnCheckProblems').addEventListener('click', doCheckProblems);
  $('btnTest').addEventListener('click', doTestLogin);
  $('btnPickContest').addEventListener('click', doPickContest);
  $('btnRefreshContest').addEventListener('click', doListContests);
  $('btnUnlock').addEventListener('click', doUnlock);
  $('btnBrowserLogin').addEventListener('click', doBrowserLogin);
  $('btnGrabSid').addEventListener('click', doGrabSid);
  $('btnTestLlm').addEventListener('click', doTestLlm);
  $('btnRun').addEventListener('click', doRun);
  $('btnStop').addEventListener('click', async () => {
    log('已请求停止，等待当前请求收尾…', 'wn');
    await window.oj.stopBatch();
  });
  $('btnClearLog').addEventListener('click', () => { S.logLines = []; $('log').textContent = ''; });
  $('btnSaveLog').addEventListener('click', async () => {
    const text = S.logLines.map(l => `[${l.t}] ${l.msg}`).join('\n');
    const r = await window.oj.saveLog(text || '(空日志)');
    if (r.ok) log('日志已导出：' + r.filePath, 'ok');
  });
}

// ───────────────────────── 启动 ─────────────────────────
loadCfg();
writeCfgToDOM();
bind();
renderTargets();
window.oj.onBatchEvent(handleEvent);
log('界面就绪。① 填 PHPSESSID 点“测试登录”；② 配好模型点“测试接口”；都绿了就点“开始提交”。', 'hl');
log('AI 启用后不再读本地源码文件：自动抓题面 → 生成 → 提交 → 轮询判决，未通过可按设置带反馈重试。', 'ai');

// 把「我现在跑的是哪个文件」打到日志里。
// 踩过的坑：桌面版有好几份拷贝（D 盘工程 + 桌面），改了工程却双击了桌面上那份旧的，
// 报错一模一样，白查半天。有了这行一眼就能看出运行的是哪一份、preload 齐不齐。
(async () => {
  try {
    const info = await window.oj.appInfo();
    log(`运行位置：${info.appPath}${info.packaged ? '（打包版）' : '（源码）'}`, '');
    const need = ['listContestProblems', 'runBatch', 'preflight', 'browserLogin', 'appInfo'];
    const miss = need.filter(k => typeof window.oj[k] !== 'function');
    if (miss.length) log(`⚠ preload 桥缺少：${miss.join(', ')}——这份程序是旧拷贝，请用最新构建`, 'wn');
  } catch (e) { /* appInfo 缺失时静默（旧 preload 没有这个方法） */ }
})();
