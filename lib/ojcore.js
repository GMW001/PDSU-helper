'use strict';
/**
 * lib/ojcore.js —— HUSTOJ 提交核心逻辑（无 UI 依赖）
 * CLI（submit_all.js）与 Electron 桌面版（electron/main.js）共用这一份实现，
 * 避免两套代码各踩一次同样的坑。
 *
 * 关键实现依据（均在本站实测确认）：
 *   · 判决码在 status.php 的隐藏 span 属性里：<span class='hidden' result='4'>
 *     —— 拿单元格文本 parseInt 会恒为 NaN（旧版 bug 的根因）。
 *   · 源码提交口径 = 明文直接传（raw），不是 base64。历史实测：服务端已不再对 source 字段做 base64 解码，直接交给编译器；故默认 raw。base64 仅作可选兼容项保留（旧服务端需自行解码才用）。
 *   · ace_key = AES-256-CBC(cookie+毫秒时间戳)，密钥/IV 默认 HUSTOJ 固定值（可用 OJ_ACE_KEY/OJ_ACE_IV 覆盖）。
 *   · 本站未登录时 submit.php 固定返回 500(0 字节)，不是 302，需专门识别。
 */

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const {
  buildUserPrompt, DEFAULT_SYSTEM, FILL_SYSTEM, FUNCTION_SYSTEM, buildFunctionUserPrompt,
  detectFillTask, parseFillAnswer, buildFillSubmission, buildFillUserPrompt, looksLikeStub,
  countStatementBlanks, detectFillProtocol, markerTokenOfLine,
  analyzeSubmissionFormat, extractCode, missingFuncDefs,
  extractSamples, composeFullProgram, normalizeSampleOutput, extractRunOutput,
  SAMPLE_CHECK_SYSTEM, buildSampleCheckPrompt,
} = require('./llm');
const { retryFeedback } = require('./retry'); // sameCode 由 runBatch 内的 sentSources 指纹集替代
const memory = require('./memory');           // 判决落盘：跨轮记忆（历史尝试/上一版失败源码/指纹去重）
const gate = require('./ojgate');             // 全局 POST 闸门：submit/testRun 串行 + 冷却 + 429/dead
const perfLog = require('./perf');            // E2 决策用：把每次批处理的 perf 落成 JSON
const { getSite } = require('./site');           // P2：站点差异收敛到 lib/site/*
const SITE = getSite();
const { hashNorm } = require('./srcnorm');    // A2：语义等价指纹（去注释 + 局部变量归一）
const nodeFs = (() => { try { return require('fs'); } catch (e) { return null; } })();
const { toLegacyFailure } = require('./verify/engine');
const { buildValidators } = require('./verify/validators');
const { collect } = require('./verify/collect');
const { arbitrate, createArbiterPolicy } = require('./verify/arbiter');
const { createOjPort } = require('./verify/ojport');
const { createBudget } = require('./verify/budget');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const VERDICT = SITE.verdicts;
const FINAL_RESULTS = new Set(SITE.finalResults);
const AC = SITE.codes.AC;

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 用户自设的提交间隔归一化：0 合法（不等待），空值/非有限数/负数/越界回落默认。 */
function normalizeGapMs(value, fallback = 2500) {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(n, 3600000);
}

/**
 * 把用户写的「提交间隔」文本解析成毫秒。三端（桌面 / CLI / 插件）共用同一口径。
 *   '5分20秒' / '5分钟20秒' / '5m20s' / '5:20' / '1小时5分20秒' → 毫秒
 *   纯数字 '2500' → 2500ms（沿用旧毫秒口径，旧配置零破坏）
 * 返回 null 表示看不懂，调用方自行回落默认值。
 */
function parseIntervalMs(input) {
  if (input === null || input === undefined) return null;
  const s = String(input).trim().replace(/[\s，,]+/g, '');
  if (s === '') return null;
  // 纯数字沿用毫秒口径——旧配置里存的就是毫秒，不能被重新解释成"秒"
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  const colon = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colon) {
    const h = colon[3] !== undefined ? Number(colon[1]) : 0;
    const m = colon[3] !== undefined ? Number(colon[2]) : Number(colon[1]);
    const sec = colon[3] !== undefined ? Number(colon[3]) : Number(colon[2]);
    if (sec > 59) return null;
    return h * 3600000 + m * 60000 + sec * 1000;
  }
  const re = /(\d+(?:\.\d+)?)(小时|分钟|时|分|h|m|秒|s)/gi;
  let total = 0, matched = false;
  let m;
  while ((m = re.exec(s))) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) return null;
    const u = m[2].toLowerCase();
    if (u === '小时' || u === '时' || u === 'h') total += n * 3600000;
    else if (u === '分钟' || u === '分' || u === 'm') total += n * 60000;
    else total += n * 1000;
    matched = true;
  }
  return matched && Number.isFinite(total) && total >= 0 ? Math.round(total) : null;
}

/** 回显给用户看：毫秒 → '5分20秒' / '2.5秒' / '0'（0 必须能再被 parseIntervalMs 解析） */
function formatInterval(value) {
  const n = normalizeGapMs(value, 2500);
  if (n === 0) return '0';
  if (n < 1000) return `${n}毫秒`;
  if (n < 60000) return `${+(n / 1000).toFixed(2)}秒`;
  const min = Math.floor(n / 60000);
  const sec = +((n % 60000) / 1000).toFixed(2);
  return sec ? `${min}分${sec}秒` : `${min}分`;
}
const verdictOf = code => (code === null || code === undefined) ? '未知' : (VERDICT[code] || `码${code}`);
const isFinal = code => code !== null && code !== undefined && FINAL_RESULTS.has(code);

// ─────────────────────────── HTTP ───────────────────────────
const agents = {
  'http:': new http.Agent({ keepAlive: true, maxSockets: 4 }),
  'https:': new https.Agent({ keepAlive: true, maxSockets: 4 }),
};

/** 带超时 + 重试。只重试网络层失败与 5xx（4xx 是逻辑错误，重试无意义）。 */
async function request(method, url, opts = {}) {
  const { headers = {}, body = null, retry = 2, timeoutMs = 20000 } = opts;
  const u = new URL(url);
  const mod = u.protocol === 'https:' ? https : http;
  const payload = (body === null || body === undefined)
    ? null
    : (Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8'));

  const h = Object.assign({ 'User-Agent': UA }, headers);
  if (payload) {
    h['Content-Type'] = h['Content-Type'] || 'application/x-www-form-urlencoded';
    h['Content-Length'] = payload.length;
  }

  const once = () => new Promise(resolve => {
    const r = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method, headers: h, agent: agents[u.protocol],
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    r.on('error', e => resolve({ status: 0, headers: {}, body: '', error: e.message }));
    r.setTimeout(timeoutMs, () => r.destroy(new Error(`请求超时(${timeoutMs}ms)`)));
    if (payload) r.write(payload);
    r.end();
  });

  let last = { status: 0, headers: {}, body: '', error: 'unknown' };
  const tries = Math.max(1, (retry | 0) + 1);
  for (let attempt = 1; attempt <= tries; attempt++) {
    last = await once();
    const ok = last.status >= 200 && last.status < 400;
    if (ok) break;
    // ★ 429 限流：以前被当成普通 4xx 直接放弃，一次限流就让整题失败。
    //   现在按 Retry-After（缺省用递增退避）重试，最多等到 5s。
    if (last.status === 429) {
      if (attempt >= tries) break;
      const ra = parseInt(last.headers && last.headers['retry-after'], 10);
      await sleep(Number.isFinite(ra) ? Math.min(5000, ra * 1000) : Math.min(5000, 800 * attempt));
      continue;
    }
    // 其它 4xx 是确定性错误（参数/权限），不重试
    if (last.status >= 400 && last.status < 500) break;
    if (attempt < tries) await sleep(400 * attempt);
  }
  return last;
}

// ─────────────────────────── 令牌 / 编码 ───────────────────────────
// ace_key 的 key/iv 是 HUSTOJ 部署的固定值；若换站部署改过这组密钥，
// 用环境变量覆盖即可，不必改代码。
const ACE_KEY = process.env.OJ_ACE_KEY || 'ace_oj0123456789:;<=>?@ABCDEFGHI';
const ACE_IV = process.env.OJ_ACE_IV || 'ace_oj0123456789';
function makeAceKey(cookieStr, ts = Date.now()) {
  const key = Buffer.from(ACE_KEY, 'utf8');
  const iv = Buffer.from(ACE_IV, 'utf8');
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  return Buffer.concat([cipher.update(cookieStr + ts, 'utf8'), cipher.final()]).toString('base64');
}

/** 源码编码：raw（默认，明文直传，与服务端当前口径一致）或 base64（兼容旧服务端，需服务端自行解码） */
function encodeSource(src, mode = 'raw') {
  const clean = String(src).replace(/^\uFEFF/, '');
  return mode === 'raw' ? clean : Buffer.from(clean, 'utf8').toString('base64');
}

// ───────────────── 填空题（组合提交）规范 ─────────────────
// 本站这类题（题面写着"组合提交代码"）不收整份程序：
//   服务端按**题面里的那些标记**把提交内容拼回它自己的模板，再补 main() 编译。
//   旧题用 //pdsu-cN，但站点可能换标记（//xxx-c1、/*pdsu-c1*/、//fill…），
//   所以这里一律用 markerTokenOfLine 自动识别，不再写死 pdsu。
//   必须提交形如：
//       <题面用的标记1>
//       <函数体语句，不含签名、不含 main、不含 #include>
//       <题面用的标记1>
//   有多个空时依次出现，每个都要成对出现。
// 缺标记 / 提交了完整程序 → 内容被整段塞进模板 → 必然编译错误（结果码 11）。

/**
 * 统计一段 C++ 代码里花括号的净差（忽略注释、字符串与字符字面量）。
 * ★ 填空题专用：模板在每个空位之后自带一个 `}` 用来闭合外层函数；
 *   若空位内 `{` 比 `}` 多 1，模板那个 `}` 会被吃掉 → 外层函数不闭合 →
 *   编译器把后面每个函数体的 `{` 报成 "function-definition is not allowed here"。
 *   2026-11-18 题 3024 连续 6 次 CE 全是这个原因（c2 空位净差 +1）。
 */
function braceDeltaOf(text) {
  const s = String(text || '')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")      // 字符字面量，如 '\0'、'{'
    .replace(/"(?:\\.|[^"\\])*"/g, '""')      // 字符串字面量
    .replace(/\/\*[\s\S]*?\*\//g, '')         // 块注释
    .replace(/\/\/[^\n]*/g, '');              // 行注释（标记行已在调用方切掉）
  return (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;
}

/** 检查源码是否符合填空规范（纯静态检查，不联网；标记类型自动识别，不写死 pdsu） */
function checkFillSource(src) {
  const clean = String(src || '').replace(/^\uFEFF/, '');
  // ★ 空源码直接判不合格（2026-11-22 体检发现 undefined/'' 会静默 ok:true）
  if (!clean.trim()) return { ok: false, hasMarkers: false, blocks: [], markers: [], problems: ['源码为空'] };
  const counts = new Map();
  const stack = [];
  const markLines = new Map();
  const lines = clean.split(/\r?\n/);
  lines.forEach((ln, i) => {
    const tok = markerTokenOfLine(ln);
    if (!tok) return;
    counts.set(tok, (counts.get(tok) || 0) + 1);
    if (stack.length && stack[stack.length - 1] === tok) stack.pop();
    else stack.push(tok);
    if (!markLines.has(tok)) markLines.set(tok, []);
    markLines.get(tok).push(i);
  });
  const problems = [];
  for (const [tok, c] of counts) if (c % 2 !== 0) problems.push(`${tok} 出现 ${c} 次，必须成对`);
  if (stack.length) problems.push(`标记未闭合：${stack.join('、')}`);
  // 每段空位自身必须花括号配平，否则会吃掉模板的闭合 }（见 braceDeltaOf 注释）
  for (const [tok, idxs] of markLines) {
    for (let k = 0; k + 1 < idxs.length; k += 2) {
      const body = lines.slice(idxs[k] + 1, idxs[k + 1]).join('\n');
      // ★ 2026-11-22：标记之间没有代码 —— 只交一对空标记，服务端拼出来必是 CE，
      //   纯属浪费提交次数。（空段也能穿透旧校验：括号配平 0、非空、非空壳）
      if (!body.trim()) { problems.push(`${tok} 第 ${k / 2 + 1} 段是空的：标记之间必须填上该空位的代码`); continue; }
      const d = braceDeltaOf(body);
      if (d !== 0) problems.push(
        `${tok} 第 ${k / 2 + 1} 段花括号不配平：{ 比 } ${d > 0 ? '多' : '少'} ${Math.abs(d)} 个` +
        `（会${d > 0 ? '吃掉模板自带的闭合 }' : '提前闭合外层函数'}，导致外层函数体不闭合）`);
    }
  }
  if (/^\s*#\s*include\b/m.test(clean)) problems.push('含 #include：填空题只需提交标记内的函数体');
  if (/\bint\s+main\s*\(/.test(clean)) problems.push('含 main()：模板自带 main，重复定义必错');
  const markers = [...counts.keys()];
  return { ok: problems.length === 0, hasMarkers: counts.size > 0, blocks: markers, markers, problems };
}

/**
 * 按模式处理源码。
 *   auto（默认）：已有标记就原样发；没有标记则按题面协议包一层
 *   none        ：原样发，不做任何加工（用于确认服务端改版时排查）
 * ★ 没拿到真实协议就不包装 —— 绝不退回默认 //pdsu-c1 硬凑一个提交体。
 */
function fillifySource(src, mode = 'auto', proto) {
  const info = checkFillSource(src);
  const clean = String(src).replace(/^\uFEFF/, '').replace(/\s+$/, '');
  if (mode === 'none' || info.hasMarkers) return { source: clean, info, wrapped: false, warned: false };
  if (!proto || typeof proto.render !== 'function') {
    return { source: clean, info, wrapped: false, warned: true, marker: '' };
  }
  const mk = proto.render(1);
  return { source: `${mk}\n${clean}\n${mk}`, info, wrapped: true, warned: true, marker: mk };
}

// ─────────────────────────── 解析 ───────────────────────────
/** 解析 status.php。判决码直读 result 属性；文本仅作兜底。 */
function parseStatus(html) {
  const rows = [];
  for (const rowHtml of String(html).match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    if (/<th[\s>]/i.test(rowHtml)) continue;
    const tds = rowHtml.match(/<td[\s\S]*?<\/td>/gi) || [];
    if (tds.length < 4) continue;

    const text = td => td.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    const idM = tds[0].match(/(\d{4,})/);
    if (!idM) continue;

    const resM = tds[3].match(SITE.selectors.resultAttr);
    const pidM = rowHtml.match(/pid=(-?\d+)/i);
    const code = resM ? parseInt(resM[1], 10) : null;

    rows.push({
      id: parseInt(idM[1], 10),
      user: text(tds[1]),
      pid: pidM ? Math.abs(parseInt(pidM[1], 10)) : null,
      result: code,
      verdict: verdictOf(code),
      verdictText: text(tds[3]).replace(/\s*\d+$/, '').trim(),
      memory: text(tds[4]), time: text(tds[5]),
      lang: text(tds[6]), len: text(tds[7]),
      when: text(tds[8]) || '',
      isFinal: isFinal(code),
    });
  }
  return rows;
}

// ─────────────────────────── 题面抓取 ───────────────────────────
/** HTML → 纯文本，保留换行结构（题面里的样例格式对模型很重要） */
function htmlToText(html) {
  let s = String(html || '');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6]|pre|table)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, '\t')
    .replace(/<[^>]+>/g, '');
  const entities = {
    '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"',
    '&#39;': "'", '&apos;': "'", '&times;': '×', '&le;': '≤', '&ge;': '≥', '&hellip;': '…',
  };
  s = s.replace(/&[a-zA-Z#0-9]+;/g, m => entities[m] !== undefined ? entities[m]
    : (/^&#\d+;$/.test(m) ? String.fromCodePoint(parseInt(m.slice(2, -1), 10)) : m));
  return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '');
}

/** 提取指定 id 的 div 全文（按嵌套深度配对，正则非贪婪会在嵌套 div 上截错） */
function extractDivById(html, id) {
  const open = new RegExp(`<div[^>]*\\bid=['"]${id}['"][^>]*>`, 'i');
  const m = open.exec(html);
  if (!m) return '';
  let i = m.index + m[0].length;
  let depth = 1;
  const tagRe = /<div\b[^>]*>|<\/div\s*>/gi;
  tagRe.lastIndex = i;
  let t;
  while ((t = tagRe.exec(html))) {
    if (/^<\/div/i.test(t[0])) {
      depth--;
      if (depth === 0) return html.slice(i, t.index);
    } else {
      depth++;
    }
  }
  return html.slice(i);   // 没闭合就取到末尾
}

/** 提取指定 class 的 div 全文（同样按嵌套深度配对） */
function extractDivByClass(html, className) {
  const open = new RegExp(`<div[^>]*\\bclass=['"][^'"]*\\b${className}\\b[^'"]*['"][^>]*>`, 'i');
  const m = open.exec(html);
  if (!m) return '';
  let i = m.index + m[0].length;
  let depth = 1;
  const tagRe = /<div\b[^>]*>|<\/div\s*>/gi;
  tagRe.lastIndex = i;
  let t;
  while ((t = tagRe.exec(html))) {
    if (/^<\/div/i.test(t[0])) {
      depth--;
      if (depth === 0) return html.slice(i, t.index);
    } else depth++;
  }
  return html.slice(i);
}

/**
 * 取题面。本站有两种模板，都要能吃下：
 *   A) bs3 新版作业页：正文在 <div class="jumbotron"> 里，
 *      各段形如 <h2>题目描述</h2><div class=content>…</div>，元信息在 <span id="creator"> 之前
 *   B) 老版/其它主题：正文在 <div id="problem-content"> 里
 * 另外支持公共题库（scope='public' → /problem.php?id=N，提交用 id=N）。
 *
 * 返回 {ok, text, html, source, reason, scoped}
 */
async function fetchStatement(client, target, opts = {}) {
  const { inject = {} } = opts;
  const isPublic = target && target.scope === 'public';
  const pid = target && typeof target === 'object' ? target.pid : target;
  const url = isPublic
    ? `${client.base}${SITE.endpoints.problem}?id=${pid}`
    : `${client.base}${SITE.endpoints.problem}?cid=${client.cid}&pid=${pid}`;
  let html = '';

  if (typeof inject.statementFetcher === 'function') {
    const r = await inject.statementFetcher({ url, cid: client.cid, pid, scope: isPublic ? 'public' : 'contest' });
    html = r && r.body ? r.body : (r || '');
    if (!html) return { ok: false, text: '', html: '', source: url, reason: '注入的题面源返回空' };
  } else {
    const r = await client.get(new URL(url).pathname + new URL(url).search, {
      Referer: isPublic ? `${client.base}${SITE.endpoints.problemset}` : `${client.base}${SITE.endpoints.contest}?cid=${client.cid}`,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    });
    if (r.status !== 200) {
      return { ok: false, text: '', html: '', source: url, reason: `题面页 HTTP ${r.status}${r.error ? ` (${r.error})` : ''}` };
    }
    html = r.body;
  }

  // 先在「整页」上判定各种"看不到题"的状态 —— 不能等切片后再判：
  // "Not Invited!" 页面只有 <h2>Not Invited!</h2>，切片后正文是空的，只会误报"内容过短"。
  const fullText = htmlToText(html);
  const lockedReason = (() => {
    if (/Not\s*Invited/i.test(html)) {
      return isPublic
        ? 'Not Invited!——该题未开放给你'
        : 'Not Invited!——这个私有作业没把你加进名单（需老师把该账号加入作业），或还没用密码解锁';
    }
    if (contestNeedsPassword(html)) return '这个作业需要密码：填入作业密码后会自动解锁（界面 ① 里的“作业密码”）';
    if (/比赛尚未开始或私有/.test(fullText)) return '比赛尚未开始或私有，不能查看题目';
    if (/不能查看题目/.test(fullText)) return '当前账号不能查看该题';
    if (/Please\s*login|请登录/.test(fullText) && fullText.replace(/\s/g, '').length < 120) return '需要登录后才能查看题面';
    return '';
  })();

  // 再切正文（只取题面容器，避免导航/页脚进 prompt）
  const jumbo = extractDivByClass(html, 'jumbotron');
  let body = '';
  let structure = '';
  if (jumbo) {
    // 结构：<h2>题号: 题名</h2> 时间限制/内存限制/提交数/命题人 <h2>题目描述</h2><div class=content>…
    // 从「第二个 <h2>」开始才是正文（第一个是标题）；到 [提交][状态] 链接前结束
    let seg = jumbo;
    const h2s = [...seg.matchAll(/<h2[\s>]/gi)].map(m => m.index);
    if (h2s.length >= 2) seg = seg.slice(h2s[1]);
    else if (h2s.length === 1) seg = seg.slice(h2s[0]);
    const tail = seg.search(/\[?\s*<a[^>]*>\s*提交|\[提交\]|\[状态\]/i);
    if (tail > 0) seg = seg.slice(0, tail);
    body = seg;
    structure = 'bs3-jumbotron';
  } else {
    // 再试 problem-content
    const inner = extractDivById(html, 'problem-content');
    if (inner) { body = inner; structure = 'problem-content'; }
  }
  if (!body) { body = html; structure = '整页兜底'; }

  const text = htmlToText(body);
  if (lockedReason) {
    return { ok: false, text: '', html, source: url, reason: lockedReason, structure, needsPassword: contestNeedsPassword(html) };
  }
  // 阈值要低：题目可以很短（"输入两个整数求和"整题才 23 个非空白字符），
  // 但空壳页（如只有 Not Invited!）约 12 —— 取 15 能挡住空壳又不误杀短题。
  if (text.replace(/\s/g, '').length < 15) {
    return { ok: false, text: '', html, source: url, reason: `题面页内容过短（${text.replace(/\s/g, '').length} 字符），可能未取到正文`, structure };
  }
  return { ok: true, text, html, source: url, reason: '', structure, scoped: structure !== '整页兜底' };
}

/**
 * 从题面 HTML 里抽出「服务端真正用来拼装的代码模板」。
 *
 * ★ 历史案例：题面**正文**里写的是
 *     `bool Judge(char a[],SqStack &S) { //pdsu-c1  //pdsu-c1  }`
 *   —— 看着像"只填空函数体"；但服务端真实模板（页面里那段 <pre>）**没有 Judge 的签名**，
 *   于是只交函数体语句就必然 `'Judge' was not declared`（编译错误），
 *   反而要交**整个函数定义**才 AC。两者不一致，按正文判会一路判错。
 *   所以：判定"模板里有没有这个函数"必须用 <pre> 里那份代码，不能用正文文本。
 */
/** HTML 实体解码（OJ 的编译器输出里 `'` 会变成 &lsquo; &rsquo;，不解码喂给模型等于噪音） */
function decodeHtmlEntities(s) {
  const named = {
    lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ',
    lsquo: "'", rsquo: "'", sbquo: "'", ldquo: '"', rdquo: '"',
    hellip: '…', mdash: '—', ndash: '–', times: '×', middot: '·',
  };
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z][a-z0-9]*);/gi, (m, n) => (named[n.toLowerCase()] !== undefined ? named[n.toLowerCase()] : m));
}

/**
 * 抓 OJ 给这道提交的**编译器原文**（ceinfo.php?sid=）。
 *
 * ★ 历史案例：某题判编译错误，status.php 那行里挂着 `ceinfo.php?sid=4550960`，
 *   抓下来第一行就是铁证 ——
 *     Main.cc:9:1: error: a function-definition is not allowed here before '{' token
 *   即「空位里写了整个函数定义，而模板已有该签名」。
 *   以前重试只给模型一段通用排查清单，模型得自己猜；现在把带着**行号**的原文一起喂回去，
 *   基本一次就能改对。拿不到就返回空串，调用方退回通用清单。
 */
async function fetchCeInfo(client, sid) {
  if (!sid) return '';
  try {
    const r = await client.get(`${SITE.endpoints.ceInfo}${encodeURIComponent(sid)}`);
    if (r.status !== 200) return '';
    const html = String(r.body || '');
    // ★ A1 顺手修：优先官方 errtxt 容器（Hydro 的 HUSTOJ provider 用的就是它），
    //   再回退"第一个 <pre>"——站点一改结构时前者更稳。
    const m = html.match(SITE.selectors.cePre) || html.match(SITE.selectors.ceFallback);
    if (!m) return '';
    return decodeHtmlEntities(m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
      .replace(/\r/g, '').trim().slice(0, 4000);
  } catch { return ''; }
}

/**
 * 从提交页里取隐藏字段（csrf / vcode 等）。
 * 本站当前不校验这两个字段，所以一直硬编码 9999/xxxx；但换部署或站点开启校验后，
 * 硬编码会让每一份提交都被拒，而且 error 为空、界面上只看到"提交失败"。
 * 找不到就返回空对象，由调用方回落常量并显式记录。
 */
function extractHiddenFields(html) {
  const out = {};
  const re = /<input\b[^>]*>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const tag = m[0];
    if (!/\btype\s*=\s*['"]?hidden/i.test(tag)) continue;
    const name = (tag.match(/\bname\s*=\s*['"]([^'"]+)['"]/i) || [])[1];
    if (!name) continue;
    const value = (tag.match(/\bvalue\s*=\s*['"]([^'"]*)['"]/i) || [])[1] || '';
    out[name] = decodeHtmlEntities(value);
  }
  return out;
}

/** 提交被拒时把响应正文压成一行，作为"失败原因"（以前 error 恒为空，界面只有"提交失败"） */
function pageErrorText(html, limit = 160) {
  const text = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, limit);
}

function extractTemplateFromHtml(html) {
  const raw = String(html || '');
  if (!raw) return '';
  const dec = s => String(s)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const blocks = [...raw.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)].map(m => dec(m[1]));
  if (!blocks.length) return '';
  // 只在"像代码"的块里挑：有 #include / main( / 填空标记；样例块（纯数据）排除
  const scored = blocks.map(b => {
    let sc = 0;
    if (/#\s*include/.test(b)) sc += 3;
    if (/\bint\s+main\s*\(/.test(b)) sc += 3;
    if (/\/\/\s*[A-Za-z][\w.-]*\d|pdsu-c\d/.test(b)) sc += 2;
    if (/[;{}]/.test(b)) sc += 1;
    return { b, sc };
  }).sort((x, y) => y.sc - x.sc);
  const best = scored[0];
  if (!best || best.sc < 4) return '';       // 都像样例，就别硬当模板
  return best.b;
}

/**
 * 解析作业/比赛列表（/contest.php）。
 * 表头：ID | Name | Status | Private | Creator
 * 未登录也能看，方便先找到作业号，再登录提交。
 */
function parseContestList(html) {
  const out = [];
  for (const rowHtml of String(html).match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    if (/<th[\s>]/i.test(rowHtml)) continue;
    const cidM = rowHtml.match(SITE.selectors.contestCid);
    if (!cidM) continue;
    const tds = rowHtml.match(/<td[\s\S]*?<\/td>/gi) || [];
    const text = td => td.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    const cells = tds.map(text);
    const statusText = cells[2] || '';
    let status = 'other', remain = '';
    if (/运行中|进行中/.test(statusText)) {
      status = 'running';
      const m = statusText.match(/剩余\s*([0-9]+天)?\s*([0-9]+小时)?\s*([0-9]+分)?\s*([0-9]+秒)?/);
      if (m) remain = [m[1], m[2], m[3], m[4]].filter(Boolean).join('');
    } else if (/已结束|结束/.test(statusText)) {
      status = 'ended';
    } else if (/未开始|尚未开始|即将/.test(statusText)) {
      status = 'pending';
    }
    out.push({
      cid: parseInt(cidM[1], 10),
      name: cells[1] || '',
      status, statusText, remain,
      private: /私有/.test(cells[3] || ''),
      privacy: cells[3] || '',
      creator: cells[4] || '',
      url: `${SITE.endpoints.contest}?cid=${cidM[1]}`,
    });
  }
  return out;
}

/** 解析公共题库（/problemset.php）：problem.php?id=N */
function parseProblemList(html) {
  const out = [];
  for (const rowHtml of String(html).match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    if (/<th[\s>]/i.test(rowHtml)) continue;
    const idM = rowHtml.match(SITE.selectors.problemPid);
    if (!idM) continue;
    const tds = rowHtml.match(/<td[\s\S]*?<\/td>/gi) || [];
    const text = td => td.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    const cells = tds.map(text);
    const nonEmpty = cells.filter(c => c.length);
    out.push({
      id: parseInt(idM[1], 10),
      title: nonEmpty[1] || nonEmpty[0] || '',
      accepted: /√|Y|yes/i.test(nonEmpty[3] || '') ? true : (/×|N|no/i.test(nonEmpty[3] || '') ? false : null),
      raw: nonEmpty,
    });
  }
  return out;
}

/** 拉作业/比赛列表（分页，默认前 N 页），无需登录 */
async function fetchContests(client, { pages = 2 } = {}) {
  const all = [];
  const seen = new Set();
  for (let p = 1; p <= pages; p++) {
    const r = await client.get(`${SITE.endpoints.contest}?page=${p}`, { Referer: `${client.base}/` });
    if (r.status !== 200) return { ok: false, error: `contest.php 第 ${p} 页 HTTP ${r.status}`, contests: all };
    const list = parseContestList(r.body);
    if (!list.length) break;
    for (const c of list) if (!seen.has(c.cid)) { seen.add(c.cid); all.push(c); }
  }
  return { ok: true, contests: all };
}

/** 拉公共题库列表 */
async function fetchProblems(client, { pages = 1 } = {}) {
  const all = [];
  const seen = new Set();
  for (let p = 1; p <= pages; p++) {
    const r = await client.get(`${SITE.endpoints.problemset}?page=${p}`, { Referer: `${client.base}/` });
    if (r.status !== 200) return { ok: false, error: `problemset.php 第 ${p} 页 HTTP ${r.status}`, problems: all };
    const list = parseProblemList(r.body);
    if (!list.length) break;
    for (const x of list) if (!seen.has(x.id)) { seen.add(x.id); all.push(x); }
  }
  return { ok: true, problems: all };
}

/**
 * 枚举作业/比赛内的题目（用于界面“一次性检查有多少题”）。
 * 从 pid=0 起逐个探测 problem.php?cid=X&pid=N，用与 fetchStatement 一致的判据
 * 区分「有效题目 / Not Invited / 需要密码 / 无此题目 / 题目被停用」，命中连续无效后停止。
 * 返回 { ok, problems:[{pid,label,title}], count, reason }
 */
const PROBLEM_DISABLED_RE = SITE.text.problemDisabled;

/** pid → 标签：0→A … 25→Z，26→AA（HUSTOJ 作业里题目就是这么编号的） */
function pidLabel(pid) {
  let n = pid, s = '';
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

async function listContestProblems(client, { maxPid = 40, grace = 3, headGrace = 8 } = {}) {
  const out = [];
  let skipped = 0;
  let consecInvalid = 0;
  // 一个都没探到之前允许更多次落空（开头本来可能就有空位），
  // 探到题之后再连续 grace 个位置都空就收工 —— 否则空作业会把 41 个 pid 全跑一遍。
  const missed = () => { skipped++; return ++consecInvalid > (out.length ? grace : headGrace); };
  for (let pid = 0; pid <= maxPid; pid++) {
    const r = await client.get(`${SITE.endpoints.problem}?cid=${client.cid}&pid=${pid}`, {
      Referer: `${client.base}${SITE.endpoints.contest}?cid=${client.cid}`,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    });
    if (r.status !== 200) {
      if (missed()) break;
      continue;
    }
    const html = r.body;
    if (/Not\s*Invited/i.test(html)) {
      return { ok: false, reason: 'Not Invited!——这个私有作业还没把你的账号加进名单，或没用密码解锁', problems: out, count: out.length };
    }
    if (contestNeedsPassword(html)) {
      return { ok: false, reason: '这个作业需要密码：在 ① 里填好作业密码后点“解锁”，再点“检查全部题数”', problems: out, count: out.length };
    }
    const fullText = htmlToText(html);
    if (/No Such Problem|没有该题目|题目不存在|题目不存在或已隐藏/i.test(fullText)) {
      if (missed()) break;
      continue;
    }
    // ★ 关键：HUSTOJ 对「位置存在但题被停用」的 pid 会给一张像模像样的页面
    //   （标题「题目当前不可用!」，正文还带一段解释），长度远超 15 字，
    //   以前会被当成有效题 —— 误把停用占位页当成有效题，会把题数虚高到几十题。
    if (PROBLEM_DISABLED_RE.test(fullText)) {
      if (missed()) break;
      continue;
    }
    let title = '';
    const h2 = html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    if (h2) {
      title = htmlToText(h2[1])
        .replace(/^(?:问题|Problem)\s*[A-Z0-9]+\s*[:：]\s*/i, '')   // 「问题 A: xxx」「Problem B: xxx」
        .replace(/^#?\d+[:.、\s]+/, '')                             // 「#12: xxx」
        .trim().slice(0, 60);
    }
    const jumbo = extractDivByClass(html, 'jumbotron');
    const inner = extractDivById(html, 'problem-content');
    const bodyHtml = jumbo || inner || html;
    const text = htmlToText(bodyHtml);
    if (text.replace(/\s/g, '').length < 15) {
      if (missed()) break;
      continue;
    }
    out.push({ pid, label: pidLabel(pid), title });
    consecInvalid = 0;
  }
  if (!out.length) {
    return {
      ok: false, count: 0, problems: [],
      reason: `从 pid=0 起连续 ${headGrace} 个位置都没探到题面：确认 cid 填对了、作业密码已「解锁」，或这个作业里确实还没有题`,
    };
  }
  return { ok: true, problems: out, count: out.length };
}

// ─────────────────────────── 客户端 ───────────────────────────
class OjClient {
  constructor({ base, sid, cid, retry = 2, timeoutMs = 20000, inject = {}, cooldownMs = SITE.limits.cooldownMs }) {
    this.base = String(base || '').replace(/\/+$/, '');
    this.sid = sid;
    this.cid = cid;
    this.retry = retry;
    this.timeoutMs = timeoutMs;
    this.inject = inject;                       // { request } 供离线自测替换传输层
    this.cooldownMs = cooldownMs;               // submit / testRun 共用的服务端冷却（自测可调小）
    this.gateKey = gate.gateKey(this.base, this.cid);  // 同一站点+作业共享一个 POST 闸门
    this.site = SITE;                           // P2：站点描述符（端口/适配层可读）
    this.cookie = `${SITE.auth.cookieName}=${sid}; lastlang=1`;
    this.rotated = false;                       // 会话是否在中途被服务端轮换过（观测用）
  }
  /**
   * ★ 服务端可能在任何响应里轮换 PHPSESSID —— 实测（2026-11-19）解锁作业的
   * POST contest.php?cid=N 会 session_regenerate_id，Set-Cookie 发新 id，
   * 解锁权限（c3241）记在**新会话**上。不接住的话，后续提交一律 "not invited"。
   * 所以每次响应都要看 set-cookie，换了就跟着更新 this.cookie，
   * 这样 submit() 里 makeAceKey(this.cookie) 才和请求头一致（WAF 校验的是请求 cookie）。
   */
  _absorbSession(r) {
    const raw = r && r.headers && (r.headers['set-cookie'] || r.headers['Set-Cookie']);
    if (!raw) return false;
    const lines = Array.isArray(raw) ? raw : [String(raw)];
    for (const line of lines) {
      const m = String(line).match(/PHPSESSID=([^;\s]+)/);
      if (m && m[1] && m[1] !== this.sid) {
        this.sid = m[1];
        this.cookie = `PHPSESSID=${this.sid}; lastlang=1`;
        this.rotated = true;
        return true;
      }
    }
    return false;
  }
  async get(pathname, extra = {}) {
    const doReq = this.inject.request || request;
    const r = await doReq('GET', this.base + pathname, {
      headers: Object.assign({ Cookie: this.cookie }, extra),
      retry: this.retry, timeoutMs: this.timeoutMs,
    });
    this._absorbSession(r);
    return r;
  }
  async post(pathname, body, extra = {}) {
    const doReq = this.inject.request || request;
    const r = await doReq('POST', this.base + pathname, {
      headers: Object.assign({ Cookie: this.cookie, Origin: this.base }, extra),
      body, retry: this.retry, timeoutMs: this.timeoutMs,
    });
    this._absorbSession(r);
    return r;
  }
  status(userId, page, top) {
    // ★ 2026-11-22 实测（39.106.228.241）：status.php 的 page 参数被服务端忽略（page=2/3 返回与
    //   第一页完全相同的行），真正可用的翻页参数是 top=<上一页最小的 sid>（返回 sid 更小的后续行）。
    //   所以这里优先用 top 翻页；page 参数保留只为兼容旧 mock。
    const F = SITE.fields;
    const q = `${F.cid}=${this.cid}` + (userId ? `&${F.userId}=${encodeURIComponent(userId)}` : '')
      + (top ? `&${F.top}=${top}` : (page > 1 ? `&${F.page}=${page}` : ''));
    return this.get(`${SITE.endpoints.status}?${q}`, { Referer: `${this.base}${SITE.endpoints.contest}?cid=${this.cid}` });
  }
  async fetchStatusRows(userId, page, top) {
    const r = await this.status(userId, page, top);
    if (r.status !== 200) return { rows: [], http: r.status, error: r.error };
    return { rows: parseStatus(r.body), http: 200 };
  }
  async submit({ pid, source, language = 1, sourceEncoding = 'raw', scope = 'contest', fillMode = 'auto' }) {
    const isPublic = scope === 'public';
    const referer = isPublic
      ? `${this.base}${SITE.endpoints.submitPage}?id=${pid}`
      : `${this.base}${SITE.endpoints.submitPage}?cid=${this.cid}&pid=${pid}`;
    // 先访问前置页，让服务端刷新会话（旧脚本也这么做）
    if (isPublic) {
      await this.get(SITE.endpoints.problemset, { Referer: `${this.base}/` });
    } else {
      await this.get(`${SITE.endpoints.contest}?cid=${this.cid}`, { Referer: `${this.base}/` });
    }
    const formPage = await this.get(new URL(referer).pathname + new URL(referer).search, {
      Referer: isPublic ? `${this.base}${SITE.endpoints.problemset}` : `${this.base}${SITE.endpoints.contest}?cid=${this.cid}`,
    });
    // ★ 2026-12-02：隐藏字段能抓到就用站点真值；抓不到才回落常量（由调用方记录缺失）
    const hidden = extractHiddenFields(formPage && formPage.body);

    // 填空题：先把源码规范成标记包裹的形式（缺失标记会被服务端整段塞进模板 → 编译错误）。
    // fillMode='none'（完整程序/函数提交）时原样发，不做任何加工。
    const prepared = fillifySource(source, fillMode);

    // 公共题库用 id=N；作业用 cid=&pid=
    const F = SITE.fields, D = SITE.defaults;
    const fields = isPublic
      ? [`${F.publicId}=${pid}`, `${F.lang}=${language}`]
      : [`${F.cid}=${this.cid}`, `${F.pid}=${pid}`, `${F.lang}=${language}`];
    // 与浏览器表单保持同样的字段集合（站点未启用校验时字段缺失会被判成非浏览器口径）
    fields.push(`${F.vcode}=` + encodeURIComponent(hidden[F.vcode] || D.vcode));
    fields.push(`${F.source}=${encodeURIComponent(encodeSource(prepared.source, sourceEncoding))}`);
    fields.push(`${F.inputText}=` + encodeURIComponent(D.inputText));
    fields.push(`${F.out}=` + encodeURIComponent(D.out));
    fields.push(`${F.csrf}=` + encodeURIComponent(hidden[F.csrf] || D.csrf));
    fields.push(`${F.aceKey}=${encodeURIComponent(makeAceKey(this.cookie))}`);
    const body = fields.join('&');
    const htmlHeaders = {
      Referer: referer,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9',
      'Upgrade-Insecure-Requests': '1',
      'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': 'same-origin',
    };
    const ajaxHeaders = {
      Referer: referer,
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    };

    // ★ A1a：优先走网页自己用的 ?ajax 端点 —— 服务端会把 solution_id 直接当纯数字返回
    //   （Test Run 已实测过）。拿到 sid 后，判决归属就按 id 精确匹配，不用再猜行。
    //   三种响应：
    //     3xx            → 旧口径，提交成功但没 sid（回退按 pid 匹配）
    //     200 + 纯数字    → 提交成功 + sid
    //     200 + 非数字    → 该站可能不支持 ajax 提交 → 回退旧端点再试一次
    //   ★ 500/0 字节（会话失效签名）**不**回退：否则掉登录时会白打两枪。
    let r = await this._postGated(SITE.endpoints.submitAjax, body, ajaxHeaders);
    let accepted = (r.status >= 300 && r.status < 400);
    let solutionId = '';
    let viaAjax = true;
    if (!accepted && r.status === 200) {
      const txt = String(r.body || '').trim();
      if (/^\d+$/.test(txt)) { accepted = true; solutionId = txt; }
      else {
        const r2 = await this._postGated(SITE.endpoints.submit, body, htmlHeaders);
        r = r2; viaAjax = false;
        accepted = (r2.status >= 300 && r2.status < 400);
        if (!accepted && r2.status === 200) {
          const t2 = String(r2.body || '').trim();
          if (/^\d+$/.test(t2)) { accepted = true; solutionId = t2; }
        }
      }
    }
    this._lastOjPostAt = Date.now();
    // ★ 提交被拒时把响应正文压成一行当原因：以前 error 只来自传输层，
    //   200 的错误页/重定向异常都会表现成"提交失败"但原因空白。
    const redirected = r.status >= 300 && r.status < 400;
    const error = accepted
      ? ''
      : (r.error || pageErrorText(r.body) || (r.status === 500 ? 'submit.php 500(未登录/被拒)' : ''));
    // ★ P1：302 的 Location 里带 user_id（服务端认定的登录账号）——用它核对界面上填的 user。
    const loc = String((r.headers && (r.headers.location || r.headers.Location)) || '');
    const um = loc.match(/[?&]user_id=([^&]+)/i);
    const submitUser = um ? decodeURIComponent(um[1]) : '';
    return Object.assign({}, r, {
      accepted, solutionId, viaAjax, submitUser,
      location: loc, error, fill: prepared, bodyPrepared: prepared.source,
      formFields: { csrf: !!hidden[F.csrf], vcode: !!hidden[F.vcode] },
    });
  }

  // ───────────── Test Run（OJ 自带「测试运行」：真编译真跑，不耗提交次数） ─────────────
  // 2026-11-19 实测（作业3358）：接口 = POST submit.php?ajax，题号取负（公共题 id=-N / 作业 cid=-cid）；
  // 判决轮询 status-ajax.php?solution_id=，完成码 13（Test Run 专用，非 AC 的 4）；
  // 真实输出/编译错误 = status-ajax.php?tr=1&solution_id=。
  // ★ source 口径：只传"空位内容"——服务端自动按标记把 source 拼进题目模板再编译。
  //   传"拼好的完整程序"反而错（整份被塞进一个空位 → 嵌套函数 CE）。
  //   所以这里与正式提交一样走 fillifySource 规范化：填空输出（标记分段）原样、完整程序原样。
  // Test Run 与正式提交共用 5 秒冷却（服务端口径）。
  // ★ 2026-12-02（B1）：冷却改由 lib/ojgate 的进程内 FIFO 闸门统一执行 ——
  //   多个异步调用方（流水线）同时走到 POST 时，"各自 sleep 到点再发"会撞车。
  //   这里保留旧方法只为兼容外部调用，内部提交路径不再使用。
  async _respectCooldown(ms = this.cooldownMs || 5200) {
    const now = Date.now();
    const wait = this._lastOjPostAt ? (this._lastOjPostAt + ms - now) : 0;
    if (wait > 0) await sleep(wait);
    this._lastOjPostAt = Date.now();
  }
  /**
   * 经闸门发 POST：串行化 + 冷却 + 429 全局暂停。
   * 429 时先暂停整条队列（Retry-After 优先，缺省 1.2s），再重试一次；
   * 仍失败就把 429 返回给调用方（由它决定记失败还是跳过）。
   */
  async _postGated(pathname, body, extra = {}) {
    const run = () => this.post(pathname, body, extra);
    let r = await gate.runThrough(this.gateKey, this.cooldownMs || 5200, run);
    if (r && r.status === 429) {
      const ra = parseInt(String((r.headers && r.headers['retry-after']) || ''), 10);
      gate.pauseGate(this.gateKey, Number.isFinite(ra) ? Math.min(10000, ra * 1000) : 1200);
      r = await gate.runThrough(this.gateKey, this.cooldownMs || 5200, run);
    }
    this._lastOjPostAt = Date.now();
    return r;
  }
  async testRun({ pid, source, language = 1, scope = 'contest', fillMode = 'auto', input = '', out = '' }) {
    if (!pid && pid !== 0) return { ok: false, solutionId: '', http: 0, error: '缺少题号 pid', raw: '' };
    const isPublic = scope === 'public';
    const referer = isPublic
      ? `${this.base}${SITE.endpoints.submitPage}?id=${pid}`
      : `${this.base}${SITE.endpoints.submitPage}?cid=${this.cid}&pid=${pid}`;
    // 预热页（与 submit 同款：让服务端刷新会话）
    if (isPublic) {
      await this.get(SITE.endpoints.problemset, { Referer: `${this.base}/` });
    } else {
      await this.get(`${SITE.endpoints.contest}?cid=${this.cid}`, { Referer: `${this.base}/` });
    }
    await this.get(new URL(referer).pathname + new URL(referer).search, {
      Referer: isPublic ? `${this.base}${SITE.endpoints.problemset}` : `${this.base}${SITE.endpoints.contest}?cid=${this.cid}`,
    });

    const prepared = fillifySource(source, fillMode);
    // ★ Test Run 标志 = 题号取负（HUSTOJ 官方源码口径：$test_run = $cid < 0 或 $id < 0）
    const F = SITE.fields, D = SITE.defaults;
    const fields = isPublic
      ? [`${F.publicId}=${-pid}`, `${F.lang}=${language}`]
      : [`${F.cid}=${-this.cid}`, `${F.pid}=${pid}`, `${F.lang}=${language}`];
    fields.push(`${F.vcode}=` + encodeURIComponent(D.vcode));
    fields.push(`${F.source}=${encodeURIComponent(encodeSource(prepared.source, 'raw'))}`);
    fields.push(`${F.inputText}=${encodeURIComponent(String(input || ''))}`);
    fields.push(`${F.out}=${encodeURIComponent(String(out || ''))}`);
    fields.push(`${F.csrf}=` + encodeURIComponent(D.csrf));
    fields.push(`${F.aceKey}=${encodeURIComponent(makeAceKey(this.cookie))}`);

    const r = await this._postGated(SITE.endpoints.submitAjax, fields.join('&'), {
      Referer: referer,
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    });
    this._lastOjPostAt = Date.now();
    const body = String(r.body || '').trim();
    const m = body.match(/^\d+$/);
    const ok = r.status === 200 && !!m;
    let error = '';
    if (!ok) {
      if (r.status === 200) error = SITE.text.notInvited.test(body) ? '作业未解锁（not invited）：请在浏览器里打开该作业并输密码解锁后重试'
        : body ? `响应异常：${body.slice(0, 80)}` : '响应为空';
      else error = `HTTP ${r.status}${body ? ' ' + body.slice(0, 60) : ''}`;
    }
    return { ok, solutionId: m ? m[0] : '', http: r.status, error, raw: body };
  }
  // 轮询判决：完成（code >= 4，Test Run 完成码 13 / CE 11 也在此列）即返回
  // ★ 2026-12-02：固定 700ms×15 改成「快起慢收」退避（150ms 起、1s 封顶）：
  //   判题通常 1–3s 出结果，前几跳更快能让单题少等 1–3s；总上限与原来接近（约 11s）。
  async pollVerdict(solutionId, { tries = 14, gapMs = 150, maxGapMs = 1000 } = {}) {
    let gap = gapMs;
    for (let i = 0; i < tries; i++) {
      await sleep(gap);
      gap = Math.min(maxGapMs, Math.max(gapMs, Math.round(gap * 1.6)));
      let r;
      try {
        r = await this.get(`${SITE.endpoints.statusAjax}${solutionId}`, { Referer: `${this.base}${SITE.endpoints.status}` });
      } catch (e) { continue; }
      // 被限流：多等一会儿再问，别把这次轮询直接浪费掉
      if (r.status === 429) { await sleep(Math.min(3000, gap * 2)); continue; }
      if (r.status !== 200) continue;
      const code = parseInt(String(r.body).trim().split(',')[0], 10);
      if (Number.isFinite(code) && code >= 4) return { done: true, code, raw: String(r.body).trim() };
    }
    return { done: false, code: 0, raw: '' };
  }
  // 取 Test Run 结果：编译错误全文（CE）或程序真实 stdout
  async fetchRunOutput(solutionId) {
    const r = await this.get(`${SITE.endpoints.statusAjaxRun}${solutionId}`, { Referer: `${this.base}${SITE.endpoints.status}` });
    if (r.status !== 200) return { ok: false, text: '', http: r.status };
    // tr 接口返回的是 HTML 转义过的纯文本（&lsquo; &lt; …），还原后即提交页右栏显示的内容
    return { ok: true, text: decodeHtmlEntities(String(r.body || '')), http: r.status };
  }
}

// ─────────────────────────── 预检 ───────────────────────────
async function checkSession(client) {
  const r = await client.get(SITE.endpoints.submit, { Referer: `${client.base}/` });
  const isRedirect = r.status >= 300 && r.status < 400;
  const anon500 = r.status === 500 && !r.body.length;
  // 本站口径（实测 历史）：匿名会话 → 500 且 0 字节；有效会话 → 200，
  // 正文为 "ace.js文件错误。请勿修改文件"（40 字节），并非 3xx 跳转。
  // 早期版本只认 3xx，导致把有效会话误判为失效，这里放宽为「非 500(0字节) 且是正常响应」。
  const ok = !anon500 && (isRedirect || (r.status >= 200 && r.status < 300));
  return {
    ok,
    http: r.status,
    anon500,
    detail: anon500
      ? 'submit.php 返回 500(0 字节) => PHPSESSID 已失效/未登录。浏览器重新登录后 F12 → Application → Cookies 复制新的 PHPSESSID'
      : ok
        ? `有效（submit.php → HTTP ${r.status}）`
        : `submit.php 返回 HTTP ${r.status}（非 200/3xx，且不是 500(0字节)），会话状态无法判定`,
  };
}

async function checkContest(client, cid) {
  const r = await client.get(`${SITE.endpoints.contest}?cid=${cid}`, { Referer: `${client.base}/` });
  if (r.status !== 200) {
    return { ok: false, detail: `contest.php 返回 HTTP ${r.status}${r.error ? ` (${r.error})` : ''}` };
  }
  const html = r.body.replace(/<script[\s\S]*?<\/script>/gi, '');
  const needsPassword = contestNeedsPassword(r.body);
  const locked = /比赛尚未开始或私有|不能查看题目/.test(html);
  if (needsPassword) {
    return {
      ok: false, needsPassword: true,
      detail: '当前需要作业密码才能查看（“比赛尚未开始或私有，不能查看题目” + 密码输入框）',
    };
  }
  return {
    ok: !locked,
    needsPassword: false,
    detail: locked
      ? '当前不可访问（“比赛尚未开始或私有，不能查看题目”）——比赛未开始/已结束/不在名单里，提交必然失败'
      : '可访问',
  };
}

/** 页面是否需要作业密码（HUSTOJ：锁定页会给一个 name=password 的表单） */
function contestNeedsPassword(html) {
  const s = String(html || '');
  if (SITE.text.contestPassword.test(s)) return true;
  return SITE.text.contestPasswordHint.test(s) && SITE.text.contestForm.test(s);
}

/**
 * 提交作业密码。HUSTOJ 把授权记在会话里，所以提交一次之后，
 * 同一会话下的题面/提交/状态请求就都通了。
 * 成功判据：密码表单消失（服务端对错密码也返回 200，没有状态码可依赖）。
 */
async function unlockContest(client, cid, password) {
  if (!password) return { ok: false, needsPassword: true, error: '没提供密码' };

  const first = await client.get(`${SITE.endpoints.contest}?cid=${cid}`, { Referer: `${client.base}${SITE.endpoints.contest}` });
  if (first.status !== 200) {
    return { ok: false, error: `contest.php HTTP ${first.status}`, needsPassword: contestNeedsPassword(first.body) };
  }
  if (!contestNeedsPassword(first.body)) {
    return { ok: true, alreadyUnlocked: true };   // 本来就能看
  }

  const r = await client.post(`${SITE.endpoints.contest}?cid=${cid}`, `password=${encodeURIComponent(password)}`, {
    Referer: `${client.base}${SITE.endpoints.contest}?cid=${cid}`,
    Origin: client.base,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  });
  if (r.status >= 400) {
    return { ok: false, error: `提交密码失败 HTTP ${r.status}${r.error ? ` (${r.error})` : ''}`, needsPassword: true };
  }

  // 复核一次：密码表单还在就是没通过
  const check = await client.get(`${SITE.endpoints.contest}?cid=${cid}`, { Referer: `${client.base}${SITE.endpoints.contest}?cid=${cid}` });
  if (contestNeedsPassword(check.body)) {
    return { ok: false, needsPassword: true, error: '密码不正确（页面仍在要求输入密码）' };
  }
  return { ok: true, http: r.status };
}

/** 一次性预检：返回 { ok, items:[{key,label,ok,detail}] } */
async function preflight({ base, sid, cid, retry = 2, timeoutMs = 20000, contestPassword = '', cooldownMs }) {
  const client = new OjClient({ base, sid, cid, retry, timeoutMs, cooldownMs });
  const [session, contest] = await Promise.all([
    checkSession(client),
    checkContest(client, cid),
  ]);
  const items = [
    { key: 'session', label: '登录会话', ok: session.ok, detail: session.detail, http: session.http },
  ];

  if (!contest.ok && contest.needsPassword) {
    if (!contestPassword) {
      items.push({
        key: 'contest', label: `作业 cid=${cid}`, ok: false, needsPassword: true,
        detail: '这个作业需要密码（不是"没开始"）—— 填入作业密码后会自动解锁',
      });
    } else {
      const un = await unlockContest(client, cid, contestPassword);
      items.push({
        key: 'contest', label: `作业 cid=${cid}`, ok: un.ok,
        detail: un.ok
          ? (un.alreadyUnlocked ? '可访问（本来就不需要密码）' : '已用密码解锁成功（会话内有效）')
          : `密码解锁失败：${un.error}`,
      });
    }
  } else {
    items.push({ key: 'contest', label: `作业 cid=${cid}`, ok: contest.ok, detail: contest.detail });
  }

  return { ok: items.every(i => i.ok), items, client };
}

// ─────────────────────────── 批量流程 ───────────────────────────
/**
 * 批量提交 + 轮询 + 可选 AI 生成题解。onEvent 收到结构化进度（CLI 打印它，GUI 渲染它）。
 * 事件类型：preflight / baseline / statement / solve / submit / verdict / poll / done / error / stopped
 *
 * obtainSource(target, ctx): 返回该题的源码字符串。两种用法：
 *   · 传统：从本地文件读（CLI 默认）
 *   · AI：先抓题面再调大模型生成（--solve / 界面开关）
 */
/**
 * 重试时给模型的反馈 —— 按上一次的判决类型给**不同的排查清单**。
 *
 * ★ 历史案例：
 *   所有判决都只回一句"核对样例和调用关系"是没用的 ——
 *   CE 要查"函数定义有没有写全"，TLE 要查"死循环/复杂度"，两者跟样例对不对毫无关系。
 *   按类型分派后，重试才有意义。
 */
// retryFeedback / sameCode 已抽到 lib/retry.js（见 Q12：重试反馈与去重逻辑独立成模块）

async function runBatch(cfg, onEvent = () => {}) {
  const {
    base, sid, cid, user = '', targets, language = 1, sourceEncoding = 'raw',
    submitGap = 2500, pollInterval = 3000, timeoutSec = 120, retry = 2,
    timeoutMs = 20000, obtainSource, dryRun = false, shouldStop = () => false,
    autoRetry = 2, promptExtra = '', languageName = 'C++', contestPassword = '',
    cooldownMs, // 仅自测用：把 submit/testRun 的 5.2s 冷却调小
    fillMode = 'auto', skipAc = true, maxVerifyRetry = 5,
    maxTokensPerProblem = 0, // 每题 LLM 输出 token 总预算；0=不设上限
    maxThinkingEscalations = 3, // P2：整批最多几次"失败→升级思考"（0=不升级）
  } = cfg;

  // 提交前的解题预算（重做次数 / 每题 token 上限）——透传给每次 obtainSource，
  // 由 dashboard 的回调合并进 solveWithLlm 的 ctx。
  // P2：思考升级的整批上限（默认 3 次；0 = 不升级）。失败题才烧 token，但仍要防"批批全升"。
  const thinkingBudget = { used: 0, max: Math.max(0, Math.floor(Number(maxThinkingEscalations) || 0)) };
  const solveBudget = { maxVerifyRetry, maxTokensPerProblem, verify: cfg.verify, thinkingBudget };

  // 提交间隔由用户自设（界面 / CLI / 插件）。清空输入框、非数字、负数会让
  // sleep(NaN)/sleep(-1) 立刻返回，等于悄悄取消间隔；这类值一律回落默认 2500ms。
  const gapMs = normalizeGapMs(submitGap);

  const emit = (type, data) => onEvent(Object.assign({ type, at: Date.now() }, data));

  // 源码格式体检（本地静态检查）：提前报出"会让服务端编译失败"的格式问题
  const coreCheckFill = (src, mode) => {
    const info = checkFillSource(src);
    return Object.assign({}, info, { willWrap: mode !== 'none' && !info.hasMarkers });
  };

  // 1) 预检（需要密码的作业会自动用 contestPassword 解锁）
  const pre = await preflight({ base, sid, cid, retry, timeoutMs, contestPassword, cooldownMs });
  emit('preflight', { items: pre.items, ok: pre.ok });
  if (!pre.ok) {
    emit('done', { fatal: true, reason: '预检未通过', items: pre.items });
    return { fatal: true, items: [], ac: 0, total: targets.length };
  }
  if (dryRun) {
    emit('done', { dryRun: true, total: targets.length, items: [] });
    return { dryRun: true, items: [], ac: 0, total: targets.length };
  }

  const client = pre.client;
  gate.resetGate(client.gateKey);   // B1：每批重置闸门（上一批的 dead/pause 不能毒化本批）
  const tBatch = Date.now();   // E1 perf：批次计时起点
  // E1：perf 汇总（solve 阶段来自 solveWithLlm 的 meta.perf；submit/verdict 在本层计时）
  const perfAgg = { solveMs: 0, tokens: 0, proofCalls: 0, submitMs: 0, verdictMs: 0 };
  const submittedAt = new Map();       // label → 提交成功时间
  const verdictMsByLabel = new Map();  // label → 从提交到出终判的等待
  const submitIdByLabel = new Map();   // label → 服务端给的 solution_id（A1：判决精确归属用）
  const perfByLabel = new Map();       // label → 每次 solve 的 perf（含重做轮次）
  const absorbPerf = (meta, label) => {
    const p = meta && meta.perf;
    if (!p) return;
    perfAgg.solveMs += Number(p.totalMs) || 0;
    perfAgg.tokens += Number(p.tokens) || 0;
    perfAgg.proofCalls += Number(p.proofCalls) || 0;
    if (label) {
      if (!perfByLabel.has(label)) perfByLabel.set(label, []);
      perfByLabel.get(label).push(p);
    }
  };

  // ★ 1b) 目标题号交叉校验（P0-2）：pid 填错会把代码交到别的题上，而且结果是"成功提交"。
  //   默认开；大作业想省掉这次题表探测可传 validateTargets:false。
  //   题表拿不到（未解锁/站点异常）只告警不拦——预检已经处理过访问问题。
  if (cfg.validateTargets !== false && targets.some(t => t.scope !== 'public')) {
    const tCheck = Date.now();
    let list = null;
    try { list = await listContestProblems(client); } catch (e) { list = { ok: false, reason: (e && e.message) || String(e) }; }
    const targetsEv = {
      ok: !!(list && list.ok),
      count: (list && list.count) || 0,
      problems: (list && list.problems) || [],
      ms: Date.now() - tCheck,
    };
    if (!targetsEv.ok) targetsEv.warn = (list && list.reason) || '无法获取题表，跳过题号校验';
    emit('targets', targetsEv);
    if (targetsEv.ok) {
      const have = new Set(targetsEv.problems.map(p => p.pid));
      const bad = targets.filter(t => t.scope !== 'public' && !have.has(t.pid));
      if (bad.length) {
        const reason = `目标题号不在该作业里：${bad.map(t => `${t.label}:${t.pid}`).join('、')}`
          + `（作业实际 ${targetsEv.count} 题：${targetsEv.problems.map(p => `${p.label}:${p.pid}`).join('、')}）——已停止，未提交`;
        emit('done', { fatal: true, reason, items: [] });
        return { fatal: true, reason, items: [], ac: 0, total: targets.length };
      }
    }
  }

  // ★ 判决落盘（跨轮记忆）：开工时读回这个作业的历史 —— 模型从第一版就知道
  //   「上一轮交过哪些写法、都判了什么」，而不是从零开始重抽。
  //   cfg.remember=false 可显式关掉（默认开）；dry-run 不读不写。
  const store = cfg.remember === false ? { pids: {} } : memory.loadVerdicts(base, cid);
  const histHashByLabel = new Map();   // label → 跨轮已交过的源码指纹（含上一轮失败版）
  const histNormByLabel = new Map();   // label → 跨轮已交过的"语义等价"指纹
  const histTurnsByLabel = new Map();  // label → 多轮对话历史（assistant=上一版源码）
  const ceByLabel = new Map();         // label → 最近抓到的 CE 原文（终判落盘用）
  const recFor = t => store.pids[String(t.pid)];
  const seedHistory = t => {
    if (!histTurnsByLabel.has(t.label)) {
      const rec = recFor(t);
      histTurnsByLabel.set(t.label, memory.historyMessages(rec));
      histHashByLabel.set(t.label, memory.seenHashes(rec));
      histNormByLabel.set(t.label, memory.seenNormHashes(rec));
      const n = (rec && rec.attempts || []).length;
      if (n) emit('memory', { target: t, phase: 'loaded', attempts: n, lastVerdict: rec.lastVerdict || '' });
    }
    return histTurnsByLabel.get(t.label);
  };

  // 2) 基线
  const baseline = await client.fetchStatusRows(user);
  const beforeIds = new Set(baseline.rows.map(r => r.id));
  // ★ 状态页 id 水位：每轮轮询只认「本轮提交之后新产生」的行。
  //   跨轮累积 fresh 会把上一轮已判完的 WA 当成本轮结果，导致秒退 → 无脑重复提交。
  let maxSeenId = baseline.rows.length ? Math.max(...baseline.rows.map(r => r.id)) : 0;
  emit('baseline', { count: baseline.rows.length, maxId: baseline.rows.length ? maxSeenId : null });

  // 2b) 已 AC 跳过（2026-11-04 晚用户反馈：E/K 已 AC 又整批重交、还各添 2 条 WA）：
  //     开工前查这个账号在这个作业里已经 AC 的题，交过的不再交。
  //     账号名来源：cfg.user 填了就用；没填则等第一次提交后从状态行学到（emit whoami，界面可自动回填）。
  //     ★ 2026-11-22 修复：page 翻页参数在该服务端失效（page=2 返回与第一页相同的行，已实测），
  //       旧写法实际只看到「最新 20 行」窗口，窗口外的老 AC 被漏掉 → 已 AC 的题照样重交白烧提交次数。
  //       改用 top=<上一页最小sid> 完整翻页，直到抓全；行数不满一页或翻到头即停。
  let me = String(user || '').trim();
  // ★ 2026-12-02 归属凭据：unknown = 还不知道"我"是谁。
  //   unknown 时绝不查询无过滤的 status.php（那是全站所有人的提交），
  //   也绝不把任何状态行算到自己头上 —— 否则会把同学的 AC 认领成自己的，
  //   再经 recordVerdict 写进跨轮记忆，污染下一批的提示与结论。
  //   来源：cfg.user（用户声明，记为 provided）/ 首轮提交后从状态行学到（verified）。
  let ownership = me ? 'provided' : 'unknown';
  const ownershipOk = () => ownership !== 'unknown';
  let userProven = false;             // 提供的 user 是否已被服务端 302 的 user_id 证实
  let identityMismatch = null;        // 配置的 user 与实际登录账号不一致 → 停批
  let warnedUnverifiedUser = false;
  let warnedUnattributed = false;
  let acPids = null;        // null = 还没查过；Set = 已 AC 的 pid 集合
  let whoamiDone = false;
  const learnAc = async () => {
    if (!me || acPids !== null) return;
    const pids = new Set();
    const seen = new Set();
    let top = null;
    let incomplete = '';
    try {
      for (let page = 1; page <= 20; page++) {
        // 分页任何一页失败都重试；仍失败就整份列表作废（半份列表会漏掉后面页的 AC → 重交）
        let snap = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          snap = await client.fetchStatusRows(me, 1, top);
          if (snap.http === 200) break;
          if (attempt < 2) await sleep(400 * (attempt + 1));
        }
        if (!snap || snap.http !== 200) { incomplete = `状态页 HTTP ${(snap && snap.http) || '?'}`; break; }
        const rows = snap.rows || [];
        if (!rows.length) break;
        // 防御：带 user_id 过滤理应只回本人行；混进别人说明过滤被服务端忽略 → AC 集不可信，放弃
        if (rows.some(r => r.user && r.user !== me)) { incomplete = '状态页 user_id 过滤失效'; break; }
        let fresh = 0;
        let minId = Infinity;
        for (const r of rows) {
          if (seen.has(r.id)) continue;
          seen.add(r.id); fresh++;
          if (r.id < minId) minId = r.id;
          if (r.result === AC && r.pid !== null && r.pid !== undefined) pids.add(r.pid);
        }
        if (!fresh) break;               // 全是旧的 → 翻完了
        if (rows.length < 20) break;     // 不满一页 → 已经是最后一页
        top = minId - 1;                 // 下一页从更小的 sid 继续
      }
    } catch (e) { incomplete = e.message; }
    if (incomplete) {
      acPids = new Set();                // 明确"不跳过"，绝不拿半份列表去跳题
      emit('skipac-unavailable', { reason: incomplete });
      return;
    }
    acPids = pids;
  };
  if (me) await learnAc();   // 先拉列表；但 user 未证实时不会用它跳过（见 skipAc 条件）
  const learnWhoami = async (pid) => {
    if (me || whoamiDone) return;
    whoamiDone = true;
    try {
      // ★ 2026-11-22 修复：原本抓「不过滤的状态页」（全作业所有人的行）拿第一个 pid 匹配的新行当
      //   自己 —— 同学同时交同一题就会学错账号，之后 AC 集/判决全按同学的查，
      //   「已 AC 跳过」就会跳过根本没 AC 的题。现在候选名字必须经 user_id 过滤复查验证后才采用。
      // ★ 2026-12-02：状态行可能比 302 晚几秒才出现，单次查询学不到就白丢识别机会 → 最多等 3 次。
      for (let tries = 0; tries < 3 && !ownershipOk(); tries++) {
        const snap = await client.fetchStatusRows('');
        const cands = (snap.rows || []).filter(r => !beforeIds.has(r.id) && r.pid === pid && r.user);
        for (const row of cands) {
          const verify = await client.fetchStatusRows(row.user, 1);
          if (verify.http !== 200) continue;
          const vrows = verify.rows || [];
          // 复查必须"干净"：带 user_id 过滤还混进别人 → 过滤失效，名字不可信
          if (!vrows.length || vrows.some(r => r.user && r.user !== row.user)) continue;
          const mine = vrows.find(r => r.id === row.id);
          if (!mine) continue;    // 复查对不上 → 这行不是他的，看下一个候选
          me = row.user;
          ownership = 'verified';
          emit('solve', { target: { label: '' }, phase: 'whoami', user: me, verified: true });
          await learnAc();
          return;
        }
        if (tries < 2) await sleep(800);
      }
      // 全部候选都验证不过 → 不猜。宁可不用「已 AC 跳过」，也不按别人的账本跳题。
      emit('solve', { target: { label: '' }, phase: 'whoami', error: '无法确认本人账号（候选均验证失败），本次不启用已AC跳过' });
    } catch (e) { /* 学不到就算了 */ }
  };

  // 3) 逐题：取源码（文件或 AI）→ 提交
  const sent = [];
  let blockedCount = 0;   // 被本地校验拦下、根本没提交的题数（收尾时区别于「提交被拒」）
  let stopped = false;
  let authLost = false;          // 会话失效（submit.php 500/0 字节）→ 立即停批
  let warnedFormFields = false;  // 站点隐藏字段没抓到，只提醒一次
  const lastSource = new Map();   // label → 最近一次交上去的源码（回喂给模型）
  const sentSources = new Map();  // label → 该题历次已交版本的去空白指纹（跨轮去重）
  const sentNorm = new Map();     // label → 语义等价指纹（去注释 + 局部变量归一）
  const rememberSource = (label, src) => {
    lastSource.set(label, src);
    if (!sentSources.has(label)) sentSources.set(label, new Set());
    sentSources.get(label).add(memory.hashSource(src));
    if (!sentNorm.has(label)) sentNorm.set(label, new Set());
    sentNorm.get(label).add(hashNorm(src));
  };
  // 只比「上一版」会被模型换个变量名/加行注释绕过；改成比该题所有历史版本
  // （本轮交过的 + 上一轮运行落盘的 —— 跨轮也去重）。
  // ★ A2：精确指纹之外再加一层"语义等价"指纹（去注释 + 局部变量归一），
  //   命中同样走"加码重问一次，仍相同才跳过"，不直接拦。
  const isSeen = (label, src) => {
    const h = memory.hashSource(src);
    if ((sentSources.get(label) || new Set()).has(h)) return true;
    if ((histHashByLabel.get(label) || new Set()).has(h)) return true;
    const nh = hashNorm(src);
    if ((sentNorm.get(label) || new Set()).has(nh)) return true;
    return (histNormByLabel.get(label) || new Set()).has(nh);
  };
  for (let ti = 0; ti < targets.length; ti++) {
    const t = targets[ti];
    if (shouldStop()) { stopped = true; emit('stopped', { phase: 'submit', at: t.label }); break; }

    // ★ 已 AC 的题直接跳过：不再生成、不再提交，结果记「跳过未交」。
    //   ★ 口径修正（2026-11-22）：之前记成「正确（此前已 AC，跳过提交）」，汇总里还会把它算进
    //     「正确 N 题」——用户重做时看到"判定成提交了"却根本没交，误以为是提交成功。
    //     现在明确写成"未提交"，汇总也单独计一类。
    if (skipAc && t.scope !== 'public' && acPids && userProven && acPids.has(t.pid)) {
      const item = Object.assign({}, t, {
        skippedAc: true, accepted: false, http: 0,
        verdict: '未提交：此前已 AC，按「已 AC 跳过」设置跳过（要强制重做请关掉「已 AC 跳过」勾选）',
        result: AC,
      });
      sent.push(item);
      emit('skipac', { target: t, pid: t.pid });
      continue;
    }

    let source = '';
    let meta = {};
    try {
      const got = await obtainSource(t, {
        client, emit, languageName, promptExtra, autoRetry, shouldStop, ...solveBudget,
        history: seedHistory(t),                      // 跨轮多轮：上一轮的失败源码放回上下文
        historyHint: memory.historyHint(recFor(t)),   // 跨轮摘要：以前交过几版、都判了什么
      });
      source = typeof got === 'string' ? got : (got && got.source) || '';
      meta = (got && got.meta) || {};
      absorbPerf(meta, t.label);
      if (!source || !source.trim()) throw new Error('拿到空源码');
    } catch (e) {
      // 手动停止：直接收工，别把当前题记成「获取源码失败」刷一片红
      if (String((e && e.message) || '').includes(STOP_SIGNAL)) {
        stopped = true;
        emit('stopped', { phase: 'generate', at: t.label });
        break;
      }
      // 验证拦下（样例/形态/严格策略）：结构化错误，保留旧信号兼容
      if (e.code === 'verification-blocked' || String((e && e.message) || '').includes(SAMPLE_FAIL_SIGNAL)) {
        blockedCount++;
        if (e.meta) absorbPerf(e.meta, t.label);   // 被拦题也计入 tokens/proofCalls/生成耗时
        const reason = e.blockReason || '样例自检多轮仍不符，已拦下未提交（交上去也是 WA，留着提交次数）';
        emit('solve', { target: t, phase: 'blocked', reason, decision: e.decision || null });
        // ★ 2026-12-02：被拦下的题也必须进结果表 —— 以前这里直接 continue，
        //   它既不在 sent 也不在 out.items，结果表/进度卡里整题消失，
        //   看起来像"只显示正确的"。现在作为"未提交"结果保留（不参与轮询/重试）。
        sent.push(Object.assign({}, t, {
          accepted: false, http: 0, blocked: true, blockReason: reason,
          verdict: `未提交：${reason}`, error: reason,
        }));
        continue;
      }
      const item = Object.assign({}, t, { accepted: false, error: `获取源码失败: ${e.message}` });
      sent.push(item);
      emit('submit', { target: t, accepted: false, http: 0, error: item.error });
      continue;
    }

    // ★ 跨轮去重（只拦 AI 生成的源码；本地文件模式交给用户自己决定）：
    //   这一版与上一轮运行中已判失败的版本完全相同 → 先加码重问一次，
    //   仍相同就不提交 —— 交了也是同样的判决，白烧一次提交次数。
    if (meta.genSource === 'AI' && isSeen(t.label, source)) {
      emit('solve', { target: t, phase: 'dupsame', crossRun: true, attempt: 0 });
      const rec = recFor(t);
      const lastAtt = (rec && rec.attempts || []).slice(-1)[0] || {};
      const ultimatum = retryFeedback(
        { verdict: rec ? rec.lastVerdict : '未通过', time: lastAtt.time, memory: lastAtt.memory },
        lastAtt.ce || '', rec ? rec.lastSource : '')
        + '\n【最后通牒】你刚才给出的代码与上一轮运行中已判失败的版本**相同**（或只改了注释/变量名）。'
        + '这次必须改出实质不同：先写出你认定的出错原因，再给修正后的代码。给不出不同代码就不要输出。';
      let got2 = null;
      try {
        got2 = await obtainSource(t, {
          client, emit, languageName, promptExtra, autoRetry, shouldStop, ...solveBudget,
          history: seedHistory(t).slice(-12),
          feedback: ultimatum,
        });
      } catch (e) {
        // 手动停止不能吞：冒泡给外层统一收工，否则会误记成「与此前版本相同已跳过」
        if (String((e && e.message) || '').includes(STOP_SIGNAL)) throw e;
        /* 其余重问失败就按跳过处理 */
      }
      const fixed = typeof got2 === 'string' ? got2 : (got2 && got2.source) || '';
      if (fixed && fixed.trim() && !isSeen(t.label, fixed)) {
        source = fixed;
        meta = Object.assign({}, meta, (got2 && got2.meta) || {});
        absorbPerf(got2 && got2.meta, t.label);
      } else {
        const item = Object.assign({}, t, {
          accepted: false, http: 0,
          error: '与此前运行中已判失败的版本相同（或仅注释/变量名不同），重问一次后仍未改变，已跳过提交（交了也是同样的判决）',
        });
        sent.push(item);
        emit('submit', { target: t, accepted: false, http: 0, error: item.error, source, meta });
        if (ti < targets.length - 1) await sleep(gapMs);
        continue;
      }
    }

    // 非填空题（完整程序/函数提交）不包标记原样发；填空题按原逻辑走
    const effFillMode = meta.submitRaw ? 'none' : fillMode;
    const pre = coreCheckFill(source, effFillMode);
    emit('fillcheck', { target: t, check: pre });

    // ★ 最后一关：填空模式却把整份程序包进标记 / 标记不成对 → 直接拦下，不浪费提交次数。
    //   （上游已经拦过一轮，这里是兜底；宁可这一题报错，也不要交上去判 CE）
    if (!meta.submitRaw && pre && !pre.ok) {
      const item = Object.assign({}, t, meta, {
        accepted: false, http: 0,
        error: `提交体不合格，已拦下未提交：${pre.problems.join('；')}`,
      });
      sent.push(item);
      emit('submit', { target: t, accepted: false, http: 0, error: item.error, source, meta });
      continue;
    }

    const tSubmit = Date.now();
    let r;
    try {
      // 每次提交前清掉上一轮的 sid：这轮若回 302（没有 sid），不能拿旧 sid 去认领
      submitIdByLabel.delete(t.label);
      r = await client.submit({ pid: t.pid, source, language, sourceEncoding, scope: t.scope || 'contest', fillMode: effFillMode });
    } catch (e) {
      // B1：闸门判定 dead（会话已确认失效）→ 与 denied 路径一样立即停批
      if (e && e.code === 'auth-expired') {
        authLost = true;
        stopped = true;
        emit('auth-expired', { target: t, detail: e.message, via: 'gate' });
        break;
      }
      throw e;
    }
    const submitMs = Date.now() - tSubmit;
    perfAgg.submitMs += submitMs;
    const accepted = (typeof r.accepted === 'boolean') ? r.accepted : (r.status >= 300 && r.status < 400);
    const denied = !accepted && r.status === 500 && !String(r.body || '').length;
    const item = Object.assign({}, t, meta, {
      accepted, http: r.status, location: r.location, denied, submitMs,
      submitId: r.solutionId || null,
      error: r.error || (denied ? 'submit.php 500(未登录/被拒)' : ''),
      codeLenSent: source.length,
    });
    sent.push(item);
    if (accepted) {
      rememberSource(t.label, source);
      if (r.solutionId) submitIdByLabel.set(t.label, String(r.solutionId));
      submittedAt.set(t.label, Date.now());   // E1：判决等待从提交成功开始算
      // P1：服务端 302 的 Location 带 user_id —— 首次提交后核对配置的 user，防止填错人导致
      //     「按别人的 AC 跳题 / 判决全判不出」。对不上直接停批。
      if (!userProven) {
        if (r.submitUser) {
          if (me && r.submitUser !== me) {
            identityMismatch = { configured: me, actual: r.submitUser };
            stopped = true;
            emit('user-mismatch', { target: t, configured: me, actual: r.submitUser });
            break;
          }
          if (!me) me = r.submitUser;
          ownership = 'verified';
          userProven = true;
          emit('whoami', { user: me, source: 'submit-location', verified: true });
          await learnAc();            // 账号证实后才学 AC 列表 → 才允许跳过
        } else if (!me) {
          // 站点没在 Location 里带 user_id：走原来的状态行学习
          await learnWhoami(t.pid);
          if (ownershipOk()) userProven = true;
        } else if (!warnedUnverifiedUser) {
          warnedUnverifiedUser = true;
          emit('user-unverified', { user: me, hint: '服务端 302 未带 user_id，无法证实配置的账号；本次不启用「已 AC 跳过」' });
        }
      }
    }
    emit('submit', {
      target: t, accepted, http: r.status, location: r.location, denied,
      error: item.error, source, meta, formFields: r.formFields || null,
      submitId: r.solutionId || null, viaAjax: r.viaAjax !== false,
    });
    if (r.formFields && !r.formFields.csrf && !r.formFields.vcode && !warnedFormFields) {
      warnedFormFields = true;
      emit('formfields', {
        target: t, csrf: false, vcode: false,
        hint: '提交页没抓到隐藏校验字段（csrf/vcode），已回落默认值；若本批全部提交失败，先检查站点是否启用了校验码',
      });
    }
    // ★ 2026-12-02：500 + 0 字节是本站"会话失效"的签名（checkSession 同判据）。
    //   以前只记成这一题"提交失败"然后 continue，整批白跑；现在先复查一次再停批。
    if (denied) {
      const sess = await checkSession(client);
      if (!sess.ok) {
        authLost = true;
        stopped = true;
        gate.markDead(client.gateKey, sess.detail);   // B1：后续 POST 直接熔断，不再白试
        emit('auth-expired', { target: t, http: r.status, detail: sess.detail });
        break;
      }
    }
    if (ti < targets.length - 1) await sleep(gapMs);
  }

  // ★ 会话中途失效：立即停批，不要把剩下的题都记成"提交失败"白跑一趟
  if (authLost) {
    const reason = '会话已失效（submit.php 返回 500/0 字节），已停止本批：请重新登录 OJ 后重跑';
    emit('done', { fatal: true, reason, items: sent, stopped: true, authLost: true });
    return { fatal: true, reason, items: sent, ac: 0, total: sent.length, stopped: true, authLost: true };
  }

  // ★ 收尾判定只看「真提交过的题」；已 AC 跳过的题（accepted=false 但不是失败）不参与，
  //   否则「整批都是已 AC 跳过」会被误报成「全部提交被拒（可能会话失效）」。
  const effSent = sent.filter(s => !s.skippedAc && !s.blocked);
  if (!sent.length || (effSent.length && effSent.every(s => !s.accepted))) {
    const firstErr = effSent.find(s => s.error);
    let reason;
    if (firstErr) reason = `全部未能提交：${firstErr.error}`;
    else if (blockedCount > 0) {
      // ★ 全部题都被本地校验拦下（没发出任何提交）——别误报「会话失效」，
      //   真凶是生成质量（如缺函数定义），上方 blocked 日志里有每题诊断。
      reason = `${blockedCount} 题全部被本地校验拦截，未提交（生成内容不过关，如缺函数定义/格式不符，诊断见上方日志）`;
    } else reason = '全部提交被拒（可能会话失效或比赛已关闭）';
    emit('done', { fatal: true, reason, items: sent, stopped });
    return { fatal: true, reason, items: sent, ac: 0, total: sent.length, stopped };
  }

  // 4) 轮询 + 失败重生成（autoRetry 次）
  const deadlineTotal = Date.now() + timeoutSec * 1000 * Math.max(1, autoRetry + 1);
  const byLabel = new Map();      // label → 最新提交行（末次尝试生效）
  const attempts = new Map();     // label → 已尝试次数
  let round = 0;

  const pollOnce = async (batch, floorId) => {
    const deadline = Date.now() + timeoutSec * 1000;
    let lastSig = '';
    // ★ 首跳快、随后逐步退到用户设定的轮询间隔：判题快时少等 1–2s，
    //   判题慢时最终仍按 pollInterval 节奏，不额外增加站点压力。
    let wait = Math.max(1, Math.min(pollInterval, Math.round(pollInterval / 3)));
    for (;;) {
      if (shouldStop()) { stopped = true; emit('stopped', { phase: 'poll' }); return; }
      // ★ 归属未知：不查全站状态页、不认领任何行。宁可显示"未归属"，
      //   也不把同学的行算成自己的（那会写进跨轮记忆，污染下一批）。
      if (!ownershipOk()) {
        if (!warnedUnattributed) {
          warnedUnattributed = true;
          emit('ownership-unknown', {
            hint: '未确认本人 OJ 账号，本批判决不做归属（不会认领状态页上别人的行）；建议在配置里填写用户名后重跑',
          });
        }
        return;
      }
      await sleep(wait);
      wait = Math.min(pollInterval, Math.max(1, Math.round(wait * 1.5)));
      round++;
      const snap = await client.fetchStatusRows(me);
      if (snap.http !== 200) emit('poll', { round, warn: `状态页请求失败 HTTP ${snap.http}` });
      maxSeenId = Math.max(maxSeenId, ...snap.rows.map(r => r.id));
      // ★ 只认本轮提交之后新产生的行；再按 user 二次过滤（过滤被服务端忽略时自保）
      const fresh = snap.rows.filter(r => r.id > floorId && (!r.user || r.user === me));
    const acceptedInFlight = batch.filter(x => x.accepted).length;

      for (const t of batch) {
        if (!t.accepted) continue;
        // 归属（A1）：优先用服务端返回的 solution_id 精确匹配；
        // 没有 sid 时只按 pid（+user 过滤）匹配。
        // P3：仅当本轮只有 1 题在途时，才允许认领"pid 缺失"的无名新行（多题在途时认领会串号）。
        const wantId = submitIdByLabel.get(t.label);
        let row = wantId ? fresh.find(r => String(r.id) === String(wantId)) : null;
        if (!row) {
          const mine = fresh.filter(r => r.pid === t.pid);
          row = mine.length ? mine[0] : null;
        }
        if (!row && acceptedInFlight === 1) {
          const claimed = new Set([...byLabel.values()].map(r => r.id));
          const cand = fresh.filter(r => r.pid === null && !claimed.has(r.id));
          if (cand.length === 1) row = cand[0];
        }
        if (row) byLabel.set(t.label, row);
        // E1：首次拿到终判时记下"提交 → 出结果"的等待（整批 polling 总耗时由此累加）
        if (row && row.isFinal && submittedAt.has(t.label) && !verdictMsByLabel.has(t.label)) {
          const ms = Date.now() - submittedAt.get(t.label);
          verdictMsByLabel.set(t.label, ms);
          // ★ 不在这里累加 perfAgg.verdictMs：轮询是多题并行的，逐题求和会超过整批墙钟
          //   （实测 470s 的批次被记成 3347s）。perfAgg.verdictMs 由 pollOnce 外层按墙钟累加。
        }
      }

      const snapshot = batch.map(t => {
        const row = byLabel.get(t.label);
        if (t.skippedAc) return { label: t.label, verdict: '未提交（此前已 AC，跳过）', result: AC, isFinal: true };
        if (!t.accepted) return { label: t.label, verdict: '提交失败', result: null, isFinal: true };
        if (!row) return { label: t.label, verdict: '排队中', result: null, isFinal: false };
        return {
          label: t.label, verdict: row.verdict, result: row.result, isFinal: row.isFinal,
          memory: row.memory, time: row.time, id: row.id,
        };
      });
      const sig = snapshot.map(s => `${s.label}:${s.verdict}`).join('|');
      if (sig !== lastSig) { emit('poll', { round, snapshot }); lastSig = sig; }

      const pending = batch.filter(t => t.accepted && !t.skippedAc && (!byLabel.has(t.label) || !byLabel.get(t.label).isFinal));
      if (pending.length === 0) return;
      const hardStop = Date.now() >= deadline || Date.now() >= deadlineTotal;
      if (hardStop) {
        emit('poll', { round, timeout: true, pending: pending.map(t => t.label) });
        return;
      }
    }
  };

  // P1：配置的 user 与实际登录账号不一致 → 立即停批（继续会跳错题/判错归属）
  if (identityMismatch) {
    const reason = `登录账号是 ${identityMismatch.actual}，但配置的 user 是 ${identityMismatch.configured}：已停止本批。请把 user 改成 ${identityMismatch.actual}，或留空让程序自动识别。`;
    emit('done', { fatal: true, reason, items: sent, stopped: true, identityMismatch });
    return { fatal: true, reason, items: sent, ac: 0, total: sent.length, stopped: true, identityMismatch };
  }

  let current = sent;
  {
    const tPoll = Date.now();
    await pollOnce(current, maxSeenId);
    perfAgg.verdictMs += Date.now() - tPoll;   // 轮询阶段的墙钟耗时
  }

  // 未通过（非 AC 且非排队）的题，把判决反馈回模型再试
  for (let attempt = 0; attempt < autoRetry; attempt++) {
    if (shouldStop()) { stopped = true; break; }
    // ★ 本轮提交前的 id 水位：这次新提交产生的状态行 id 必然大于它。
    const roundFloor = maxSeenId;
    const retryable = current.filter(t => {
      if (!t.accepted || t.skippedAc) return false;
      const row = byLabel.get(t.label);
      return row && row.isFinal && row.result !== AC;
    });
    if (!retryable.length) break;

    const labels = retryable.map(t => t.label);
    emit('retry', { attempt: attempt + 1, labels, verdicts: Object.fromEntries(labels.map(l => [l, (byLabel.get(l) || {}).verdict])) });
    const batch = [];
    for (const t of retryable) {
      attempts.set(t.label, (attempts.get(t.label) || 1) + 1);
      const prev = byLabel.get(t.label);
      // 编译错误时，先把服务端编译器的原文（带行号）抓下来 —— 模型看到真实报错基本一次就能改对，
      // 比让它照着通用清单猜有效得多。抓不到就退回通用清单。
      let ceDetail = '';
      if (prev && prev.id && /编译错误/.test(String(prev.verdict || ''))) {
        ceDetail = await fetchCeInfo(client, prev.id);
        if (ceDetail) ceByLabel.set(t.label, ceDetail);
        emit('cedetail', { target: t, sid: prev.id, ok: !!ceDetail, chars: ceDetail.length, detail: ceDetail });
      }
      try {
        // ★ 把上一版源码一起喂给模型：看不到自己写的错码，它就会一遍遍重写同样的错
        //
        const prevCode = lastSource.get(t.label) || '';
        // ★ 多轮对话：上一版作为 assistant 回合放回上下文，本轮完整反馈在最终 user 消息里
        //   （以前每次都是全新单次调用，模型看不到「第 1 版 CE、第 2 版 WA」这条时间线）。
        const turns = histTurnsByLabel.get(t.label) || [];
        if (prevCode) {
          turns.push({ role: 'assistant', content: prevCode });
          turns.push({
            role: 'user',
            content: `判决「${prev ? prev.verdict : '未通过'}」`
              + `${prev && prev.time ? `（耗时 ${prev.time}ms）` : ''}，这一版未通过。`,
          });
          histTurnsByLabel.set(t.label, turns);
        }
        const got = await obtainSource(t, {
          client, emit, languageName, promptExtra, autoRetry, shouldStop, ...solveBudget,
          attempt: attempt + 1,
          feedback: retryFeedback(prev, ceDetail, prevCode),
          history: turns.slice(-12),
        });
        let source = typeof got === 'string' ? got : (got && got.source) || '';
        if (!source || !source.trim()) throw new Error('拿到空源码');

        // ★ 换汤不换药拦截：新代码与上一版只是空白/换行差异 → 判了也是同样的结果。
        //   给它一次"必须不一样"的加码重生成；还是一样就不交，省一次提交、留一条明白日志。
        if (isSeen(t.label, source)) {
          emit('solve', { target: t, phase: 'dupsame', attempt: attempt + 1 });
          const got2 = await obtainSource(t, {
            client, emit, languageName, promptExtra, autoRetry, shouldStop, ...solveBudget,
            attempt: attempt + 1,
            feedback: retryFeedback(prev, ceDetail, prevCode)
              + '\n【最后通牒】你刚才给出的代码与上一版**相同**（或只改了注释/变量名）（判决「'
              + String(prev ? prev.verdict : '未通过') + '」）。这次必须改出实质不同：'
              + '先写出你认定的出错行号和原因，再给修正后的代码。给不出不同代码就不要输出。',
            history: turns.slice(-12),
          });
          const s2 = typeof got2 === 'string' ? got2 : (got2 && got2.source) || '';
          if (s2 && s2.trim()) source = s2;
        }
        if (isSeen(t.label, source)) {
          const item = Object.assign({}, t, {
            accepted: false,
            error: '重试两次生成的代码与之前提交过的版本相同（或仅注释/变量名不同），已跳过本次提交（交了也是同样的判决）',
          });
          batch.push(item);
          emit('submit', { target: t, accepted: false, http: 0, error: item.error, retryOf: prev ? prev.id : null });
          continue;
        }

        const gotMeta = (got && got.meta) || {};
        absorbPerf(gotMeta, t.label);
        const effFillMode = gotMeta.submitRaw ? 'none' : fillMode;
        const pre = coreCheckFill(source, effFillMode);
        emit('fillcheck', { target: t, check: pre });
        // 同上：填空提交体不合格就别交（抛出去会走下面的 catch，记成"重试失败"）
        if (!gotMeta.submitRaw && pre && !pre.ok) {
          throw new Error(`提交体不合格，已拦下未提交：${pre.problems.join('；')}`);
        }

        const tSubmit = Date.now();
        submitIdByLabel.delete(t.label);   // 同首轮：重交前先清旧 sid，避免拿上一轮的 id 认领
        const r = await client.submit({ pid: t.pid, source, language, sourceEncoding, scope: t.scope || 'contest', fillMode: effFillMode });
        const submitMs = Date.now() - tSubmit;
        perfAgg.submitMs += submitMs;
        const accepted = (typeof r.accepted === 'boolean') ? r.accepted : (r.status >= 300 && r.status < 400);
        const item = Object.assign({}, t, (got && got.meta) || {}, {
          accepted, http: r.status, location: r.location, submitMs,
          submitId: r.solutionId || null,
          error: r.error || '', codeLenSent: source.length,
        });
        batch.push(item);
        if (accepted) {
          rememberSource(t.label, source);
          if (r.solutionId) submitIdByLabel.set(t.label, String(r.solutionId));
          submittedAt.set(t.label, Date.now());
          // ★ 清掉上一轮的判决，pollOnce 才会真正等本轮新行出现并判完。
          byLabel.delete(t.label);
        }
        emit('submit', {
          target: t, accepted, http: r.status, location: r.location, source, meta: item,
          retryOf: prev ? prev.id : null, submitId: r.solutionId || null, viaAjax: r.viaAjax !== false,
        });
      } catch (e) {
        // ★ 手动停止：与首轮（约 1019 行）对齐，别把用户主动停止记成「重试获取源码失败」刷红
        if (String((e && e.message) || '').includes(STOP_SIGNAL)) {
          stopped = true;
          emit('stopped', { phase: 'retry-generate', at: t.label });
          break;
        }
        // B1：闸门判定会话已失效 → 立即停批，不要再往后面的题交
        if (e && e.code === 'auth-expired') {
          authLost = true;
          stopped = true;
          emit('auth-expired', { target: t, detail: e.message, via: 'gate' });
          break;
        }
        // 重试轮又被校验拦下：保留"未提交"结果，别记成"重试获取源码失败"
        if (e && e.code === 'verification-blocked') {
          blockedCount++;
          if (e.meta) absorbPerf(e.meta, t.label);
          const reason = e.blockReason || '样例自检多轮仍不符，已拦下未提交';
          emit('solve', { target: t, phase: 'blocked', reason, decision: e.decision || null });
          batch.push(Object.assign({}, t, {
            accepted: false, http: 0, blocked: true, blockReason: reason,
            verdict: `未提交：${reason}`, error: reason,
          }));
          continue;
        }
        const item = Object.assign({}, t, { accepted: false, error: `重试获取源码失败: ${e.message}` });
        batch.push(item);
        emit('submit', { target: t, accepted: false, http: 0, error: item.error, retryOf: prev ? prev.id : null });
      }
      await sleep(gapMs);
    }
    for (const t of batch) {
      const idx = current.findIndex(c => c.label === t.label);
      if (idx >= 0) current[idx] = t; else current.push(t);
    }
    {
      const tPoll = Date.now();
      await pollOnce(batch, roundFloor);
      perfAgg.verdictMs += Date.now() - tPoll;
    }
  }

  // ★ 重试轮里也可能撞上闸门 dead：同样立即停批
  if (authLost) {
    const reason = '会话已失效（submit.php 返回 500/0 字节），已停止本批：请重新登录 OJ 后重跑';
    emit('done', { fatal: true, reason, items: current, stopped: true, authLost: true });
    return { fatal: true, reason, items: current, ac: 0, total: current.length, stopped: true, authLost: true };
  }

  // 5) 汇总
  const items = current.map(t => {
    const row = byLabel.get(t.label);
    // ★ 归属未知：提交成功但判决没归属——必须显式标出来，不能显示成普通"未出结果"
    const unattributed = !!(t.accepted && !t.skippedAc && !ownershipOk());
    const item = Object.assign({}, t, {
      unattributed,
      verdict: t.skippedAc
        ? '未提交：此前已 AC，按「已 AC 跳过」设置跳过'
        : (t.blocked
          ? `未提交：${t.blockReason || '被本地校验拦下'}`
          : (!t.accepted ? '提交失败' : (row ? row.verdict : (unattributed ? '已提交（账号未确认，判决未归属）' : '未出结果')))),
      result: t.skippedAc ? AC : (row ? row.result : null),
      memory: row ? row.memory : '', time: row ? row.time : '', codeLen: row ? row.len : '',
      // submitId 保留提交时服务端返回的 sid；statusId/id 是状态页最终归属到的那一行
      submitId: t.submitId || null,
      statusId: row ? row.id : null,
      id: row ? row.id : null,          // 兼容旧 UI：工作台结果表的"提交ID"列读 it.id
      submitMs: t.submitMs || 0,                    // E1：本次提交的 HTTP 耗时
      verdictMs: verdictMsByLabel.get(t.label) || 0, // E1：提交成功 → 终判的等待
      attempts: attempts.get(t.label) || 1,
    });
    // ★ 终判落盘（跨轮记忆）：真实提交过的题（含 WA/CE/TLE/AC）都记进 verdicts/，
    //   下一轮开工时 seedHistory 会把这份历史带回给模型。跳过题/提交被拒的不记。
    //   ★ 归属未知的判决不落盘 —— 那是别人的行，写进去会污染下一批的提示。
    if (cfg.remember !== false && t.accepted && !t.skippedAc && ownershipOk()) {
      try {
        memory.recordVerdict(base, cid, {
          pid: t.pid, label: t.label,
          verdict: item.verdict, source: lastSource.get(t.label) || '',
          time: row ? row.time : '', memory: row ? row.memory : '',
          submitId: row ? row.id : null,
          ceDetail: ceByLabel.get(t.label) || '',
          ac: row ? row.result === AC : false,
        });
      } catch (e) {
        emit('memory', { target: t, phase: 'record-failed', error: e.message });
      }
    }
    return item;
  });
  // ★ 汇总口径修正（2026-11-22）：「正确」只数真提交且判对的题；已 AC 跳过的题单独计成
  //   skippedAc —— 之前跳过题也带 result=AC，被算进「正确 N 题」，看起来像提交成功了。
  const ac = items.filter(i => i.result === AC && !i.skippedAc).length;
  const skippedAc = items.filter(i => i.skippedAc).length;
  const unattributed = items.filter(i => i.unattributed).length;
  const blockedShown = items.filter(i => i.blocked).length;
  const out = {
    fatal: false, items, ac, skippedAc, unattributed, blocked: blockedShown, total: items.length, stopped,
    // E1：整批性能账本（solve 阶段来自 solveWithLlm，submit/verdict 在本层计时）
    perf: Object.assign({ totalMs: Date.now() - tBatch }, perfAgg),
  };
  // E2 决策用：把本次批处理的 perf 落盘（Node 且未显式关闭时；浏览器端自动跳过）
  try {
    const explicitPath = (typeof cfg.perfLog === 'string' && cfg.perfLog) ? cfg.perfLog : '';
    const envOff = String((typeof process !== 'undefined' && process.env && process.env.OJ_PERF_LOG) || '') === '0';
    const enabled = cfg.perfLog !== false && (!!explicitPath || !envOff);
    if (enabled && typeof __dirname !== 'undefined' && nodeFs && typeof nodeFs.writeFileSync === 'function') {
      // ★ 打包后 __dirname 在 app.asar 内（只读）：perf 必须落到用户目录，
      //   否则 writeFileSync 静默失败、桌面包永远量不到 g（memory.js 的判决落盘同理）。
      const inAsar = /app\.asar/i.test(String(__dirname));
      const home = (typeof process !== 'undefined' && process.env
        && (process.env.APPDATA || process.env.USERPROFILE || process.env.HOME)) || '';
      const baseDir = (inAsar && home) ? `${home}/oj-batch/perf` : `${__dirname}/../logs/perf`;
      const file = explicitPath
        || `${baseDir}/perf-cid${cid}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const cut = Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\'));
      if (cut > 0) nodeFs.mkdirSync(file.slice(0, cut), { recursive: true });
      const rec = perfLog.buildRecord({ base, cid, out, items, perfByLabel });
      nodeFs.writeFileSync(file, JSON.stringify(rec, null, 1), 'utf8');
      emit('perf-log', { file });
    }
  } catch (e) { /* 落盘失败不影响结果 */ }
  emit('done', out);
  return out;
}

// ─────────────────────────── AI 出题解 ───────────────────────────
/**
 * 抓题面 → 调大模型 → 返回可直接提交的源码。
 * 返回 { source, meta:{ statementSource, statementChars, model, usage, llmMs, finishReason, attempts } }
 */
/** 手动停止信号：runBatch / solveWithLlm 靠它识别「用户点了停止」，跟普通失败区分开 */
const STOP_SIGNAL = '__STOPPED_BY_USER__';
/** 样例反复不过信号：样例跑不对就别交（交上去必 WA，白烧提交次数），由 runBatch 记成明白日志 */
const SAMPLE_FAIL_SIGNAL = '__SAMPLE_CHECK_FAILED__';

/**
 * 验证拦下的结构化错误（P1）：带 code 与完整 decision，
 * 同时保留旧的 SAMPLE_FAIL_SIGNAL 前缀，让 runBatch 的既有分支（以及 UI）继续可用一个版本。
 */
function blockedError(decision, maxRounds) {
  const r = (decision && decision.reason) || {};
  const head = String(r.diagnosis || '验证未通过').split('\n')[0];
  const noProof = r.kind === 'no-proof' || r.id === '未验证';
  const em = r.emit || {};
  const one = s => String(s == null ? '' : s).replace(/\s*\n+\s*/g, '⏎').trim().slice(0, 80);
  // 样例不符时把「实际 ≠ 期望」写进拦下原因：结果表即使被截断也能一眼看出差在哪
  const diff = (em.got != null && em.want != null)
    ? `（实际输出「${one(em.got)}」≠ 期望「${one(em.want)}」）` : '';
  // 措辞修正：严格模式拦下时并没有"校验 N 轮"；maxRounds=0 也不该写"0 轮"
  const detail = noProof
    ? '未验证（真编译不可用，严格模式已拦下）'
    : `${r.id || '验证'} ${maxRounds > 0 ? `校验 ${maxRounds} 轮仍未通过` : '校验未通过'}：${head}${diff}`;
  const e = new Error(SAMPLE_FAIL_SIGNAL + ' ' + detail);
  e.code = 'verification-blocked';
  e.decision = decision;
  e.blockReason = `${detail}，已拦下未提交`;
  return e;
}

async function solveWithLlm(target, ctx = {}) {
  const {
    client, llmClient, emit = () => {}, languageName = 'C++', promptExtra = '',
    attempt = 1, feedback = '', systemPrompt = DEFAULT_SYSTEM,
    statementMode = 'fetch', manualStatement = '', onDelta = null,
    contestPassword = '', maxStatementChars = 20000,
    shouldStop = () => false,
    // 提交前样例试跑：默认开。没有编译器时这是唯一能挡住"答案错误"的手段。
    selfCheck = true,
    // ★ 通用验证闭环：提交前最多重做 maxVerifyRetry 次（maxSampleRound 为旧名兼容）。
    //   maxTokensPerProblem：本题 LLM 累计输出 token 上限，0=不限（防止反复重做空转烧额度）。
    maxVerifyRetry, maxSampleRound, maxTokensPerProblem = 0,
    // 多轮记忆：history = 此前轮次 [{role,content}]（跨轮落盘 + 本轮重试累积），
    // historyHint = 跨轮历史摘要（拼进提示词）。都没有就是以前的单轮行为。
    history = [], historyHint = '',
  } = ctx;

  if (!llmClient || !llmClient.baseUrl || !llmClient.model) {
    throw new Error('大模型未配置：请在界面填 base_url 与模型名');
  }
  const tBegin = Date.now();   // E1 perf：本题计时起点

  // 点了「停止」时，若当前题正在跑，必须当场掐掉——
  // 否则停止信号要等下一题开头才生效，这一题照样烧 token、照样提交。
  if (shouldStop()) {
    emit('stopped', { phase: 'generate', at: target.label });
    throw new Error(STOP_SIGNAL);
  }

  // ① 题面（取不到且是"要密码/没权限"时，若给了密码就自动解锁后重试一次）
  let statement = '';
  let statementSource = '';
  let statementHtml = '';
  let unlocked = '';
  if (statementMode === 'manual' && manualStatement) {
    statement = manualStatement;
    statementSource = '手动提供';
  } else if (statementMode !== 'skip') {
    emit('statement', { target, phase: 'fetch' });
    let st = await fetchStatement(client, target);
    if (!st.ok && contestPassword && client && target.scope !== 'public') {
      const un = await unlockContest(client, client.cid, contestPassword);
      emit('statement', { target, phase: 'unlock', ok: un.ok, error: un.error || '' });
      if (un.ok) {
        unlocked = un.alreadyUnlocked ? '本来无需密码' : '已用密码解锁';
        st = await fetchStatement(client, target);
      }
    }
    statement = st.text;
    statementHtml = st.html || '';
    statementSource = st.ok ? st.source : `取题面失败：${st.reason}`;
    emit('statement', { target, ok: st.ok, source: st.source, reason: st.reason, chars: statement.length, structure: st.structure });
  } else {
    statementSource = '已跳过题面（盲写）';
  }
  if (statement.length > maxStatementChars) statement = statement.slice(0, maxStatementChars);
  const tStatement = Date.now();   // E1 perf：题面阶段结束

  // 题面没抓到就别让模型瞎蒙：以前会带着"按题号给通用解法"的提示词继续跑，
  // 结果模型糊一个 puts("0") 当答案，交上去只是 WA，白白浪费提交次数。
  if (statementMode === 'fetch' && !String(statement || '').trim()) {
    const reason = statementSource || '题面为空';
    emit('solve', { target, phase: 'nostatement', error: reason });
    throw new Error(`题面未取到（${reason}），已停止生成，避免交空壳代码。可用 --skip-statement 显式盲写。`);
  }

  // 服务端真正拼装用的模板（题面 <pre> 那份）——判提交形式、断空位、试跑都用它。
  // ★ 必须早点算出来：题面正文里常常写着"你应该提交 //pdsu-c1 … //pdsu-c1 形如此类"
  //   这种**示例**，拿正文数空位会把 1 个算成 2 个；模板里没有示例，才是权威口径。
  // ★ pairs 计数只能在"确实是 <pre> 模板"时启用：取不到 <pre> 就退回题面原文，
  //   而原文里混着示例，按成对次数数必然多算（见 heuristicSubmitMode）。
  const tplFromHtml = extractTemplateFromHtml(statementHtml);
  const tplForCheck = tplFromHtml || statement;

  // ② 判提交形式（完整程序 full / 代码填空 fill / 只交函数 function）：
  //    启发式先行，拿不准时让模型自己读题面判断（一次轻量 JSON 分类调用）
  if (shouldStop()) {
    emit('stopped', { phase: 'generate', at: target.label });
    throw new Error(STOP_SIGNAL);
  }
  const fmt = await analyzeSubmissionFormat(statement, { llmClient, template: tplFromHtml });
  // ★ 零人工：提交格式读不到契约就跳过本题、写日志，下一轮自动重试。
  //   runBatch 已统一捕获「获取源码失败」→ accepted:false + 日志 + 继续下一题，
  //   绝不用猜出来的标记硬交（猜错必 CE/WA，还浪费一次提交）。
  if (fmt.mode === 'unresolved') {
    emit('solve', { target, phase: 'format-unresolved', via: fmt.via, reason: fmt.reason });
    throw new Error(`提交格式读不到（${fmt.reason}），已跳过本题、未提交`);
  }
  const submitMode = fmt.mode;                      // 'full' | 'fill' | 'function'
  const isFill = submitMode === 'fill';
  const isFunction = submitMode === 'function';
  const fillProto = fmt.protocol || null;           // 填空时只认模板/题面里的真实标记
  if (isFill && !(fillProto && fillProto.blanks > 0)) {
    emit('solve', { target, phase: 'format-unresolved', reason: '填空题没有可用的标记协议' });
    throw new Error('填空题没有可用的标记协议，已跳过本题、未提交');
  }
  emit('solve', {
    target, phase: 'format',
    mode: submitMode, via: fmt.via, reason: fmt.reason, blanks: fmt.blanks || 0,
    marker: (fillProto && fillProto.token) || '',
  });
  // E1 perf：题面/判格式各自的耗时（generate/verify 在循环里累加）
  const perf = { statementMs: tStatement - tBegin, formatMs: Date.now() - tStatement, generateMs: 0, verifyMs: 0 };

  const sysPrompt = isFill ? FILL_SYSTEM : (isFunction ? FUNCTION_SYSTEM : systemPrompt);
  // 跨轮历史摘要拼进提示词 extra：首轮生成也能看到「上一轮交过什么、判了什么」
  const extraAll = [promptExtra, historyHint, feedback].filter(Boolean).join('\n');
  const user = isFill
    ? buildFillUserPrompt({
      statement, label: target.label, pid: target.pid,
      cid: client ? client.cid : '', base: client ? client.base : '',
      language: languageName,
      template: tplForCheck,
      extra: extraAll,
    })
    : isFunction
      ? buildFunctionUserPrompt({
        statement, label: target.label, pid: target.pid,
        cid: client ? client.cid : '', base: client ? client.base : '',
        language: languageName,
        extra: extraAll,
      })
      : buildUserPrompt({
        statement, label: target.label, pid: target.pid, cid: client ? client.cid : '', base: client ? client.base : '',
        language: languageName,
        extra: extraAll,
      });

  emit('solve', { target, phase: 'start', statementChars: statement.length, attempt, fill: isFill, mode: submitMode });
  const t0 = Date.now();
  let res;
  let source = '';
  let fillParts = null;
  let unverifiedSubmit = false;   // 无真编译结论就提交（fail-open）
  let askUser = user;
  // 提交前统一额度：显式传 0 = 不重做；都没传才默认 5（maxSampleRound 为旧名兜底）。
  const explicitVerify = (maxVerifyRetry !== undefined && maxVerifyRetry !== null && maxVerifyRetry !== '')
    ? Number(maxVerifyRetry)
    : ((maxSampleRound !== undefined && maxSampleRound !== null && maxSampleRound !== '') ? Number(maxSampleRound) : 5);
  const maxVerify = Number.isFinite(explicitVerify) ? Math.max(0, Math.floor(explicitVerify)) : 5;
  const numTokens = r => {
    const u = (r && r.usage) || {};
    return Number(u.completion_tokens != null ? u.completion_tokens : (u.total_tokens || 0)) || 0;
  };
  // 多轮对话历史：跨轮种子 + 本轮每次回答都追加，让重做成真正的多轮修正。
  const turns = Array.isArray(history) ? history.slice() : [];
  let boostTokens = 0;   // 空回答且疑似 token 耗尽时，临时提高 max_tokens 再试一次
  let activeLlm = llmClient;   // 可被"思考模式升级"替换（见下）
  let thinkingEscalated = false;
  // ★ 思考模式自适应升级：默认关思考（快、省），但样例/编译反复不过时说明模型需要更多推理。
  //   实测：deepseek-flash 关思考时图算法填空连错 5 轮，开思考后第 1 轮就过。
  //   只在失败重试时升级，通过的题不受影响。
  const thinkingCapable = () => /deepseek|bigmodel|glm/i.test(`${activeLlm.model || ''} ${activeLlm.baseUrl || ''}`);
  const escalateThinking = () => {
    if (thinkingEscalated || !thinkingCapable()) return false;
    const tb = ctx.thinkingBudget;
    if (tb) {
      if (tb.used >= tb.max) return false;   // P2：整批升级次数用完
      tb.used++;
    }
    const clone = Object.assign(Object.create(Object.getPrototypeOf(activeLlm)), activeLlm);
    clone.thinking = true;
    clone.maxTokens = Math.max(Number(clone.maxTokens) || 0, 16384);
    activeLlm = clone;
    thinkingEscalated = true;
    emit('solve', { target, phase: 'thinking-escalated', model: clone.model, used: tb ? tb.used : null, max: tb ? tb.max : null });
    return true;
  };
  const askOnce = async () => {
    const call = { system: sysPrompt, user: askUser, history: turns };
    if (boostTokens) call.maxTokens = boostTokens;
    if (onDelta) {
      try {
        return await activeLlm.chatStream(call, onDelta);
      } catch (e) {
        emit('solve', { target, phase: 'fallback', error: e.message });
        return await activeLlm.chat(call);
      }
    }
    return await activeLlm.chat(call);
  };

  // ── ③ 通用「生成 → 校验 → 重做」闭环（v1.4.0）─────────────────────────
  // 设计：把过去散落的「填空格式 / 缺函数定义 / 花括号 / 空壳 / 样例自检」校验，
  // 收敛成一组可插拔 VALIDATORS。主循环不认具体问题类型，只认校验器返回的 diagnosis：
  //   · 全部通过 → 提交；
  //   · 有失败 → 诊断文本原样回喂模型重做；累计 maxVerify 轮仍失败 → 拦下不提交。
  // 以后新增校验项（如分号、占位符）只需往 VALIDATORS 加一条，主循环一行不改。
  // 事件：统一发 phase='verify'（诊断用），同时保留旧 phase 名兼容 UI / 既有自测。
  // 校验器已搬到 lib/verify/validators.js；proof（Test Run）在 lib/verify/ojport.js。
  // P1：裁决改由 lib/verify/arbiter.js 的规则表决定（不再有"卡死降级"启发式）。
  const verifyCfg = (ctx.verify && typeof ctx.verify === 'object') ? ctx.verify : {};
  const policy = createArbiterPolicy(verifyCfg);
  let proofCalls = 0;
  const VALIDATORS = buildValidators({ isFill, isFunction, braceDeltaOf });
  const ojPort = (selfCheck && client)
    ? createOjPort(client, { target, emit, onProof: () => { proofCalls++; } })
    : null;
  const sample = extractSamples(statement);
  const budget = createBudget({
    maxRounds: maxVerify,
    maxTokens: maxTokensPerProblem,
    maxGuessAdvice: policy.maxGuessAdvice,
  });

  while (true) {
    if (shouldStop()) {
      emit('stopped', { phase: 'generate', at: target.label });
      throw new Error(STOP_SIGNAL);
    }
    const tGen = Date.now();
    res = await askOnce();
    perf.generateMs += Date.now() - tGen;
    // 空回答（模型层问题，不属于代码校验）：原样保留，不计入重做轮次
    if (res.empty || !String(res.text || res.code || '').trim()) {
      const fin = res.finishReason || '';
      const usage = res.usage || {};
      const used = usage.completion_tokens != null ? `（输出 ${usage.completion_tokens} tokens）` : '';
      emit('solve', {
        target, phase: 'empty', finishReason: fin, usage, viaReasoning: !!res.viaReasoning,
        reason: `模型返回了空内容，finish_reason=${fin || '未知'}${used}`,
      });
      if (fin === 'length' && !boostTokens && llmClient.maxTokens) {
        boostTokens = Math.min(llmClient.maxTokens * 2, 65536);
        emit('solve', { target, phase: 'empty-boost', maxTokens: boostTokens });
        continue;
      }
      throw new Error(`模型返回空内容（finish_reason=${fin || '未知'}${used}），已拦下未提交。`
        + (fin === 'length' ? '输出长度上限被耗尽。若用 DeepSeek，插件已自动关闭思考模式；仍失败请确认模型名正确、API Key 额度充足。'
          : '请确认模型名可用、API Key 额度充足。'));
    }
    turns.push({ role: 'assistant', content: String(res.text || res.code || '') });
    budget.chargeTokens(numTokens(res));

    // 构建候选源码（fill 解析/拼装，function 抽代码，full 直取）
    let parsed = null, built = null, parts = null, candSource = '';
    if (!isFill) {
      if (isFunction) {
        candSource = String(extractCode(res.text || res.code || '') || res.code || '').trim();
        // include 习惯性带上就去掉；main() 保留给 V0 校验器拦下（模板自带会重定义）
        if (/^\s*#\s*include\b/m.test(candSource)) {
          candSource = candSource.split(/\r?\n/)
            .filter(l => !/^\s*#\s*include\b/.test(l) && !/^\s*using\s+namespace\s+std\s*;/.test(l))
            .join('\n').trim();
        }
      } else {
        candSource = (res.code || '').trim();
      }
    } else {
      parsed = parseFillAnswer(res.text || res.code, fmt.blanks || fillProto.blanks || 1, tplForCheck);
      if (parsed.ok && parsed.parts.size) {
        built = buildFillSubmission(parsed.parts, fillProto, tplForCheck);
        parts = parsed.parts;
        candSource = built.source;
        if (built.keptDefinitions && built.keptDefinitions.length) {
          emit('solve', { target, phase: 'keepdef', kept: built.keptDefinitions });
        }
        if (built.dropped.length || (countStatementBlanks(statement) > 0 && parsed.parts.size !== countStatementBlanks(statement))) {
          emit('solve', {
            target, phase: 'fillwarn',
            got: parsed.parts.size, real: countStatementBlanks(statement),
            dropped: built.dropped, chars: candSource.length, preview: candSource.slice(0, 300),
          });
        }
      }
    }
    const fullCode = isFill ? (composeFullProgram(tplForCheck, parts, fillProto) || candSource) : candSource;
    const cctx = {
      source: candSource, parts, parsed, built, fullCode,
      tplForCheck, fillProto, statement, shouldStop, res,
      isFill, isFunction, scope: target.scope || 'contest',
    };

    // 收集证据 → 裁决（P1：proof 优先，fact 分层，guess 只建议）
    const tVerify = Date.now();
    const collected = await collect(cctx, VALIDATORS, { port: ojPort, sample, policy });
    perf.verifyMs += Date.now() - tVerify;
    const decision = arbitrate(collected, budget, policy);

    // 样例/编译不过 → 下一轮升级思考模式（默认关思考太快太省，难图会连错；
    // 实测 flash 关思考图算法填空 5 轮全错，开思考第 1 轮过）
    if (decision.action !== 'submit' && ctx.escalateThinking !== false) escalateThinking();

    // 严格模式：编译器通过、但确定性检查判失败 → 说明是"按校验器拦下"，
    // 单独发一条 contradiction 事件，避免用户看日志以为"编译器说不过"。
    if (decision.action !== 'submit' && collected.proof && collected.proof.outcome === 'pass') {
      const strictVals = (collected.facts || []).filter(f => f.outcome === 'fail').map(f => f.id);
      if (strictVals.length) emit('solve', { target, phase: 'validator-contradiction', validators: strictVals, strict: true });
    }

    if (decision.action === 'submit') {
      if (decision.contradiction && decision.contradiction.length) {
        emit('solve', { target, phase: 'validator-contradiction', validators: decision.contradiction });
      }
      if (decision.overruled && decision.overruled.length) {
        emit('solve', {
          target, phase: 'validator-overruled', validators: decision.overruled,
          unverified: !!decision.unverified,
        });
      }
      if (decision.unverified) {
        unverifiedSubmit = true;
        emit('solve', { target, phase: 'verify-unverified', oracle: decision.oracle });
      }
      source = candSource;
      fillParts = parts;
      break; // 裁决为提交
    }

    const failure = toLegacyFailure(decision.reason);
    const roundNo = budget.used.rounds;
    const head = (failure.diagnosis || '').split('\n')[0];

    if (decision.action === 'abort') {
      emit('solve', { target, phase: failure.failPhase, rounds: roundNo + 1, diagnosis: head });
      const e = blockedError(decision, budget.maxRounds);
      // 被拦下的题也发生过生成/真编译，把 perf 一起带回 runBatch（否则 tokens/proofCalls 少算）
      e.meta = {
        perf: Object.assign({}, perf, {
          rounds: budget.used.rounds + 1, tokens: budget.used.tokens,
          proofCalls, totalMs: Date.now() - tBegin,
        }),
      };
      throw e;
    }

    // 还有额度：统一事件（诊断用）+ 旧 phase 事件（兼容 UI / 自测）
    emit('solve', {
      target, phase: 'verify', validator: failure.validator,
      round: roundNo, max: budget.maxRounds,
      diagnosis: head,
    });
    emit('solve', Object.assign({
      target, round: roundNo, max: budget.maxRounds,
    }, failure.emit || {}, { phase: failure.phase }));

    // 每题 token 预算护栏：累计输出超上限就拦下，避免反复重做空转烧额度
    if (budget.tokensExceeded()) {
      emit('solve', { target, phase: 'token-limit', used: budget.used.tokens, limit: budget.maxTokens });
      const e = new Error(SAMPLE_FAIL_SIGNAL + ` 本题累计输出 ${budget.used.tokens} tokens 已达上限 ${budget.maxTokens}，避免空转烧额度`);
      e.code = 'verification-blocked';
      e.blockReason = `本题累计输出 ${budget.used.tokens} tokens 已达上限 ${budget.maxTokens}，已拦下未提交（避免空转烧额度）。`;
      throw e;
    }

    // ★ 诊断进历史（v1.4.1）：把完整诊断作为一条 user 轮 push 进 turns，
    //   让对话变成 assistant(上一版) → user(诊断) → assistant(修正版) 的真多轮结构。
    //   以前 turns 只 push assistant，模型看到一串"自己说的话"，第 3 轮往后
    //   已经忘了第 1 版错在哪，容易重复同码（"三连同码"病根在重构后的残留）。
    //   buildBody 对 history 每条截 6000、只留最近 8 条；诊断几百字不会被截，
    //   最新一条必在窗口内。诊断只进这条 history，本轮 user 不再重复贴整段，省上下文。
    turns.push({
      role: 'user',
      content: [
        '===== 自动校验未通过（这样交上去必错，已拦下未提交）=====',
        `检查项：${failure.validator}`,
        failure.diagnosis,
      ].join('\n'),
    });

    // 本轮 user：题面仍在这里给一次（buildBody 对本轮 user 不截断，是题面的唯一安全通道），
    // 诊断已进 history，这里只给一句指引，不再重复整段诊断。
    askUser = [
      user, '',
      '上面是对你上一版输出的自动校验诊断，请逐条修正后重新输出全部内容。',
      '填空题仍用成对标记包住每个空位，不要把模板原有的 #include / main 抄回来。',
    ].join('\n');
  }

  const llmMs = Date.now() - t0;
  if (!source) throw new Error('大模型没有返回可用代码（回答为空）');

  // E1 perf：阶段耗时 / token / 真编译调用次数（跨题汇总由 runBatch 负责）
  const perfSummary = Object.assign({}, perf, {
    rounds: budget.used.rounds + 1,
    tokens: budget.used.tokens,
    proofCalls,
    totalMs: Date.now() - tBegin,
  });

  // 空壳/样例试跑已经在循环内的第 ④ 关做过，这里不再重复

  emit('solve', {
    target, phase: 'done', attempt, llmMs,
    fill: isFill, fillBlanks: fillParts ? fillParts.size : 0, mode: submitMode,
    codeChars: source.length, usage: res.usage || null, finishReason: res.finishReason || null,
    preview: source.slice(0, 200),
    perf: perfSummary,
    source, // 完整代码随事件带出（悬浮窗「查看代码」用；postMessage/内存通道量级可承受）
  });

  return {
    source,
    meta: {
      statementSource, statementChars: statement.length, unlocked,
      isFill, fillBlanks: fillParts ? fillParts.size : 0,
      submitMode, submitRaw: !isFill,     // 非填空（full/function）不包标记，原样提交
      model: llmClient.model, llmMs,
      usage: res.usage || null, finishReason: res.finishReason || null,
      attempts: attempt, genSource: 'AI',
      unverified: unverifiedSubmit,       // 无真编译结论就提交（fail-open）
      perf: perfSummary,                  // E1：runBatch 汇总用
    },
  };
}

module.exports = {
  UA, VERDICT, FINAL_RESULTS, AC, DEFAULT_SYSTEM,
  sleep, normalizeGapMs, parseIntervalMs, formatInterval, verdictOf, isFinal, htmlToText, extractDivById, extractDivByClass,
  request, makeAceKey, encodeSource, checkFillSource, fillifySource, parseStatus,
  OjClient, checkSession, checkContest, contestNeedsPassword, unlockContest, preflight, runBatch,
  fetchStatement, solveWithLlm, extractTemplateFromHtml, retryFeedback,
  fetchCeInfo, decodeHtmlEntities, extractHiddenFields, pageErrorText,
  parseContestList, parseProblemList, fetchContests, fetchProblems, listContestProblems,
};
