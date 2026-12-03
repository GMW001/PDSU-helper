'use strict';
/**
 * lib/llm.js —— 通用 OpenAI 兼容 Chat Completions 客户端
 *
 * 任何兼容 /v1/chat/completions 的服务都能用（OpenAI、DeepSeek、智谱、通义、Kimi、
 * Ollama /v1、vLLM、one-api 网关…），所以 base_url 和 model 全部走配置，不硬编码厂商。
 *
 * 只依赖 node 内置 http/https，不引第三方 SDK。
 */

const http = require('http');
const https = require('https');
const { getSite } = require('./site');
const SITE = getSite();

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 从模型回答里抽出代码块：优先 ```lang 围栏，其次裸围栏，最后整段当代码 */
function extractCode(text) {
  if (!text) return '';
  const s = String(text).replace(/\r\n/g, '\n');

  // 1) ```...``` 围栏（取最长的一段，模型常先给解释再给代码）
  const fences = [...s.matchAll(/```[ \t]*([A-Za-z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g)];
  if (fences.length) {
    const cpp = fences.filter(f => /^(c|cpp|c\+\+|cc|cxx|cpp14|cpp17)$/i.test(f[1]));
    const pick = (cpp.length ? cpp : fences).reduce((a, b) => (b[2].length > a[2].length ? b : a));
    return pick[2].replace(/^\n+|\n+$/g, '');
  }

  // 2) 没有围栏：如果整段看起来就是代码（含 #include / main 等），直接用
  if (/#include|int\s+main\s*\(|using\s+namespace/.test(s)) return s.trim();

  // 3) 退化：整段返回（交给编译错误暴露问题，而不是猜）
  return s.trim();
}

/** 从回答里判断模型想交的语言（行内提示），默认跟随配置 */
function guessLanguage(text, fallback) {
  const m = String(text || '').match(/```[ \t]*([A-Za-z0-9_+-]*)/);
  return m && m[1] ? m[1] : fallback;
}

class LlmClient {
  constructor({ baseUrl, apiKey, model, timeoutMs = 180000, retry = 2, temperature = 0.2, maxTokens = 8192, thinking = false, reasoningEffort = 'low', extraHeaders = {}, includeUsage = true }) {
    this.baseUrl = String(baseUrl || '').replace(/\/+$/, '');
    this.apiKey = apiKey || '';
    this.model = model || '';
    this.timeoutMs = timeoutMs;
    this.retry = retry;
    this.temperature = temperature;
    this.maxTokens = maxTokens;
    this.thinking = !!thinking;
    this.reasoningEffort = reasoningEffort || 'low';
    this.extraHeaders = extraHeaders;
    this.includeUsage = includeUsage;
  }

  get endpoint() {
    // 允许用户填 https://host 或 https://host/v1，自动补 /chat/completions
    const b = this.baseUrl;
    if (/\/chat\/completions$/.test(b)) return b;
    if (/\/v\d+$/.test(b)) return `${b}/chat/completions`;
    return `${b}/v1/chat/completions`;
  }

  /**
   * 多轮历史（审计点名的短板之一：以前每次都是全新单次调用，模型看不到「第 1 版 CE、
   * 第 2 版 WA，别再走老路」）。history 为 [{role:'user'|'assistant', content}]，
   * 插在 system 与本轮 user 之间。硬截断防上下文爆炸：
   * · 最多留最近 12 条（与 runBatch 调用方的 slice(-12) 对齐，以前是 8，会丢中间轮次）；
   * · 每条截到 20000 字符（以前 6000 —— 上一版代码超长被腰斩，模型看到半截代码没法"对着错的改"）；
   * · 总预算 80000 字符：超了从最老的开始丢，保住最近几轮完整上下文
   *   （128K 上下文下，最坏 12×20000 也不会撑爆，预算只是兜底）。
   */
  buildBody({ system, user, history, temperature, maxTokens, stream, includeUsage }) {
    const raw = Array.isArray(history) ? history : [];
    let trimmed = raw
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && m.content)
      .slice(-12)
      .map(m => ({ role: m.role, content: String(m.content).slice(0, 20000) }));
    const totalChars = () => trimmed.reduce((s, m) => s + m.content.length, 0);
    while (trimmed.length > 1 && totalChars() > 80000) trimmed = trimmed.slice(1);
    const messages = [];
    if (system) messages.push({ role: 'system', content: system });
    messages.push(...trimmed);
    messages.push({ role: 'user', content: user });
    const body = {
      model: this.model,
      messages,
      temperature: temperature === undefined ? this.temperature : temperature,
      stream: !!stream,
    };
    // 流式下用量需显式索取（OpenAI 兼容规范）；部分自建服务不认这个字段，
    // 所以留了开关，设 includeUsage:false 即可去掉。
    const wantUsage = includeUsage === undefined ? this.includeUsage : includeUsage;
    if (stream && wantUsage) body.stream_options = { include_usage: true };
    const mt = maxTokens === undefined ? this.maxTokens : maxTokens;
    if (mt) body.max_tokens = mt;
    // ★ DeepSeek V4.1-Flash（deepseek-flash）官方「思考模式默认开启」
    //   （on by default；思考态默认吃 64K max_tokens，正文走 content、思考走 reasoning_content）。
    //   不显式指定会被默认开思考吃掉额度 → content 空 → 误报"空回答/格式不对"。
    //   现在把选择权交给用户：thinking=false 显式关（快、省、适合填空）；
    //   thinking=true 显式开，并配 reasoning_effort=low 限制思考烧量，额度由 buildLlm 调大。
    //   thinking 只对支持该字段的官方域名加（DeepSeek / 智谱 GLM），避免其他家报未知参数错误。
    if (/deepseek\.com/i.test(this.baseUrl || '')) {
      body.thinking = { type: this.thinking ? 'enabled' : 'disabled' };
      if (this.thinking) body.reasoning_effort = this.reasoningEffort;
    } else if (/bigmodel\.cn/i.test(this.baseUrl || '')) {
      // ★ 智谱 GLM（GLM-4.5+ 支持 thinking，参数形状与 DeepSeek 同构：{type: enabled|disabled}）
      //   · 老模型（glm-4-plus 等非 4.5+）不认识 thinking 参数 → 一律不发；
      //   · GLM-4.7 / GLM-5.3 系是**强制思考**模型：传 disabled 会报错 → 关思考时不发参数（反正关不掉）；
      //   · reasoning_effort 只有 GLM-5.2+ 认 → 模型不匹配就不带，避免未知参数报错。
      const m = String(this.model || '').toLowerCase();
      if (/glm-(4\.[5-9]|[5-9]\.)/.test(m)) {
        if (this.thinking) {
          body.thinking = { type: 'enabled' };
          if (/glm-5\.[2-9]|glm-[6-9]\./.test(m)) body.reasoning_effort = this.reasoningEffort;
        } else if (!/glm-4\.7|glm-5\.3/.test(m)) {
          body.thinking = { type: 'disabled' };
        }
      }
    }
    return body;
  }

  /** 一次性取回完整回答（stream=false），便于 CLI 与单元测试 */
  async chat(opts = {}) {
    const body = JSON.stringify(this.buildBody(Object.assign({}, opts, { stream: false })));
    const headers = Object.assign({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }, this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}, this.extraHeaders);

    const u = new URL(this.endpoint);
    const mod = u.protocol === 'https:' ? https : http;
    const payload = Buffer.from(body, 'utf8');

    const once = () => new Promise(resolve => {
      const r = mod.request({
        hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: u.pathname + u.search, method: 'POST',
        headers: Object.assign({}, headers, { 'Content-Length': payload.length }),
      }, res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        }));
      });
      r.on('error', e => resolve({ status: 0, headers: {}, body: '', error: e.message }));
      r.setTimeout(this.timeoutMs, () => r.destroy(new Error(`大模型请求超时(${this.timeoutMs}ms)`)));
      r.write(payload);
      r.end();
    });

    let last = { status: 0, body: '', error: 'unknown' };
    const tries = Math.max(1, this.retry + 1);
    for (let i = 1; i <= tries; i++) {
      last = await once();
      if (last.status === 200) break;
      // 4xx（含 401/403/404 模型名错）是配置问题，重试无意义
      if (last.status >= 400 && last.status < 500) break;
      if (i < tries) await sleep(700 * i);
    }

    if (last.status !== 200) {
      let hint = '';
      try {
        const j = JSON.parse(last.body);
        hint = (j.error && (j.error.message || j.error.code)) || '';
      } catch { hint = String(last.body || '').slice(0, 300); }
      const err = new Error(
        last.status === 0 ? `无法连接大模型接口：${last.error}`
          : last.status === 401 ? `大模型鉴权失败(401)：API Key 不对或未填。${hint}`
            : last.status === 404 ? `大模型接口 404：base_url 或模型名不对。endpoint=${this.endpoint} ${hint}`
              : last.status === 429 ? `大模型限流(429)：稍后重试或降并发。${hint}`
                : `大模型返回 HTTP ${last.status}：${hint}`
      );
      err.status = last.status;
      throw err;
    }

    let json;
    try {
      json = JSON.parse(last.body);
    } catch (e) {
      throw new Error(`大模型返回的不是 JSON（前 200 字符）：${String(last.body).slice(0, 200)}`);
    }
    const choice = (json.choices && json.choices[0]) || {};
    const msg = choice.message || {};
    // ★ 推理模型（R1/思考版/qwen-thinking…）把答案放在 reasoning_content，
    //   content 常为空；或 max_tokens 被思考耗尽 → content 空且 finish_reason=length。
    //   两者都在这里兜底 + 标记，别让它流到 parseFillAnswer 变成误导性的"格式不对"。
    let text = msg.content || choice.text || '';
    let viaReasoning = false;
    if (!String(text).trim() && msg.reasoning_content) {
      text = msg.reasoning_content;
      viaReasoning = true;
    }
    return {
      text: String(text),
      code: extractCode(text),
      language: guessLanguage(text, ''),
      usage: json.usage || null,
      finishReason: choice.finish_reason || null,
      viaReasoning,
      empty: !String(text).trim(),
      raw: json,
    };
  }

  /** 流式（stream=true）：边出边回调，界面能看到思路 */
  async chatStream(opts = {}, onDelta = () => {}) {
    const body = JSON.stringify(this.buildBody(Object.assign({}, opts, { stream: true })));
    const headers = Object.assign({
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    }, this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}, this.extraHeaders);

    const u = new URL(this.endpoint);
    const mod = u.protocol === 'https:' ? https : http;
    const payload = Buffer.from(body, 'utf8');

    return new Promise((resolve, reject) => {
      const r = mod.request({
        hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: u.pathname + u.search, method: 'POST',
        headers: Object.assign({}, headers, { 'Content-Length': payload.length }),
      }, res => {
        if (res.statusCode !== 200) {
          const chunks = [];
          res.on('data', c => chunks.push(c));
          res.on('end', () => {
            let hint = '';
            try { hint = JSON.parse(Buffer.concat(chunks).toString('utf8')).error?.message || ''; } catch { /* 忽略 */ }
            reject(new Error(`大模型返回 HTTP ${res.statusCode}${hint ? `：${hint}` : ''}`));
          });
          return;
        }

        let buf = '';
        let text = '';
        let reasoning = '';
        let usage = null;
        let finishReason = null;

        res.on('data', chunk => {
          buf += chunk.toString('utf8');
          let idx;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line || !line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') continue;
            try {
              const j = JSON.parse(data);
              const d = j.choices && j.choices[0];
              const delta = (d && d.delta) || {};
              const piece = delta.content || (d && d.text) || '';
              if (piece) { text += piece; onDelta(piece, text); }
              // 推理模型的思考片段另存：正文为空时兜底，避免误判"格式不对"
              if (delta.reasoning_content) reasoning += delta.reasoning_content;
              if (d && d.finish_reason) finishReason = d.finish_reason;
              if (j.usage) usage = j.usage;
            } catch { /* 半个 JSON，忽略 */ }
          }
        });

        res.on('end', () => {
          let viaReasoning = false;
          if (!text.trim() && reasoning.trim()) { text = reasoning; viaReasoning = true; }
          resolve({
            text,
            code: extractCode(text),
            language: guessLanguage(text, ''),
            usage,
            finishReason,
            viaReasoning,
            empty: !text.trim(),
          });
        });
      });
      r.on('error', e => reject(new Error(`无法连接大模型接口：${e.message}`)));
      r.setTimeout(this.timeoutMs, () => r.destroy(new Error(`大模型请求超时(${this.timeoutMs}ms)`)));
      r.write(payload);
      r.end();
    });
  }
}

// ─────────────────────────── 提示词 ───────────────────────────
const DEFAULT_SYSTEM = [
  '你是竞赛程序设计助手。用户会给你一道题的题面，你要给出能通过全部测试点的完整程序。',
  '要求：',
  '1. 只输出一个 ```cpp 代码块，块内是完整可编译的 C++ 源码（含必要的 #include），不要输出解释文字。',
  '2. 必须严格按题面的输入输出格式读写，注意多组数据、数据范围与边界情况。',
  '3. 不要写任何作弊手段（读写文件、系统调用、网络、试图读取测试数据或答案）。',
  '4. 优先保证正确性；数据量大时再考虑效率（必要时用快读快写、long long）。',
].join('\n');

/**
 * 把一个"整行注释"识别成填空标记 token。
 * 只认整行就是一个裸标记的写法（//pdsu-c1、//TODO1、/*pdsu-c1*\/）；
 * 中文注释（//构造一个空的单链表L）因为含 CJK、且没有数字/关键字，会被排除。
 */
function markerTokenOfLine(line) {
  const t = String(line || '').trim();
  if (!t) return null;
  let tok = '';
  let m = t.match(/^(\/\/\s*[!-~]{2,60})$/);
  if (m) tok = m[1].replace(/\s+$/, '');
  if (!tok) {
    m = t.match(/^(\/\*\s*[!-~]{2,60}?\s*\*\/)$/);
    if (m) tok = m[1];
  }
  if (!tok) return null;
  const inner = tok.replace(/^\/\/\s*/, '').replace(/^\/\*\s*/, '').replace(/\s*\*\/$/, '').trim();
  if (!inner || !/[A-Za-z]/.test(inner)) return null;              // 排除 ==== / ---- 分隔线
  if (!/\d/.test(inner) && !/(pdsu|todo|fill|blank|begin|end|mark|here|insert|input|output)/i.test(inner)) return null;
  return tok;
}

/** 去掉标记末尾的编号，得到"家族前缀"：pdsu-c1 → pdsu-c；fill1 → fill；TODO → '' */
function markerStem(inner) {
  const m = String(inner || '').match(/^(.*?)(\d+)$/);
  return m ? m[1] : '';
}

/** 去掉标记的注释外壳：//pdsu-c1 → pdsu-c1；/*pdsu-c1*\/ → pdsu-c1 */
function markerInner(tok) {
  return String(tok || '').replace(/^\/\/\s*/, '').replace(/^\/\*\s*/, '').replace(/\s*\*\/$/, '').trim();
}

/**
 * 从题面识别"填空提交协议"：到底用哪种标记、几个空位。
 * ★ 这就是为了不再把 //pdsu-c1 写死 —— 站点可能换成别的标记
 *   （//xxx-c1、/*pdsu-c1*\/、//fill、//TODO1…），识别到哪个就用哪个拼装。
 *
 * 识别优先级：
 *   ① 题面显式声明："已经更新为 XXX 类型" / "提交格式：XXX" / "按 XXX 格式提交"
 *   ② 模板里成对出现（≥2 次）的整行注释标记
 *   ③ 整行找不到时，退一步扫行内标记（有些题面把 //pdsu-c1 写在语句行尾）
 *
 * 返回 { style, token, pattern, blanks, tokens, render(n) }；
 * style='none' 表示没识别到任何标记。
 */
/**
 * 从题面文本里抽出「样例输入 / 样例输出」。
 *
 * 为什么要单独抽：题面动辄几千字，样例被夹在"提示/代码填空"中间，模型经常
 * 眼睛一滑就按自己的习惯写（2026-11-04 那道统计字符频度的题，题面明写
 * "按照 ASCII 码从小到大的顺序"，模型还是先字母后数字 → 答案错误）。
 * 把样例单独拎出来贴在提示词末尾，并明确"逐字符核对"，命中率明显不同。
 *
 * 返回 { input, output } 或 null（抽不到就别硬编）。
 */
const SAMPLE_STOP_RE = /^\s*(?:样例\s*输入\s*\d|样例\s*输出\s*\d|样例说明|提示|代码填空|提交说明|数据范围|输入格式|输出格式|$)/;

function extractSamples(statement) {
  const s = String(statement || '').replace(/\r\n?/g, '\n');
  if (!s) return null;
  const lines = s.split('\n');
  const idxOf = re => lines.findIndex(l => re.test(l));

  const iIn = idxOf(/^\s*样例\s*输入\s*1?\s*[:：]?\s*$/);
  if (iIn < 0) return null;
  const iOut = lines.findIndex((l, i) => i > iIn && /^\s*样例\s*输出\s*1?\s*[:：]?\s*$/.test(l));
  if (iOut < 0) return null;

  const grab = (from, to) => {
    const out = [];
    for (let i = from + 1; i < to; i++) {
      if (SAMPLE_STOP_RE.test(lines[i]) && out.length) break;
      out.push(lines[i]);
    }
    while (out.length && !out[0].trim()) out.shift();
    while (out.length && !out[out.length - 1].trim()) out.pop();
    return out.join('\n');
  };

  const input = grab(iIn, iOut);
  const output = grab(iOut, Math.min(lines.length, iOut + 60));
  if (!input.trim() || !output.trim()) return null;
  if (input.length > 2000 || output.length > 2000) return null;   // 太大就不塞提示词了
  return { input, output };
}

/** 把样例渲染成提示词里的一段（没有样例时返回空串） */
function renderSampleBlock(statement) {
  const sm = extractSamples(statement);
  if (!sm) return '';
  return [
    '',
    '===== 样例（提交前必须逐行核对）=====',
    '样例输入：',
    sm.input,
    '---',
    '样例输出：',
    sm.output,
    '---',
    '要求：把你写的代码按上面"样例输入"实际跑一遍，输出必须与"样例输出"**逐字符一致**：',
    '  · 顺序要照题面（若题面写"按 ASCII 码从小到大"，那是 0-9(48-57) 在 A-Z(65-90) 之前，不是先字母后数字）；',
    '  · 大小写、半角/全角冒号、空格、分隔符、每行换行位置都不能变；',
    '  · 多组数据的题，要按输入顺序一组一组地输出。',
    '对不上就改，别交。',
  ].join('\n');
}

/**
 * 把「模板 + 各空位内容」合成一份**完整可编译程序**，用于提交前试跑样例。
 * 模板里的空位是成对标记（`//pdsu-c1` … `//pdsu-c1`），把中间替换成模型给的片段即可。
 * 标记本身保留成注释（不影响运行，也方便人工对照）。
 */
function composeFullProgram(template, parts, proto) {
  let out = String(template || '');
  if (!out.trim() || !parts || !parts.size) return out;
  const render = n => (proto && typeof proto.render === 'function') ? proto.render(n) : `//pdsu-c${n}`;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // ★ 必须"按顺序往后推进"地替换：固定标记题（所有空位都用同一对 //pdsu-c1）里，
  //   每段的 render(n) 都是同一个 token，如果每次都从头搜，第 2 段会把刚填好的
  //   第 1 段再覆盖一遍 —— 试跑用的程序就只剩最后一段答案，样例自检会误报。
  const keys = [...parts.keys()].map(Number).filter(n => Number.isFinite(n)).sort((a, b) => a - b);
  let pos = 0;
  for (const k of keys) {
    const mk = render(k);
    if (!mk) continue;
    const re = new RegExp(`${esc(mk)}[\\s\\S]*?${esc(mk)}`, 'g');
    re.lastIndex = pos;
    const m = re.exec(out);
    if (!m) continue;
    const filled = `${mk}\n${String(parts.get(String(k)) || '').trim()}\n${mk}`;
    out = out.slice(0, m.index) + filled + out.slice(m.index + m[0].length);
    pos = m.index + filled.length;
  }
  return out;
}

/** 输出比对用：只清掉行尾空白和末尾空行（空格/顺序/大小写这些有意义的都不能动） */
function normalizeSampleOutput(s) {
  return String(s || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(l => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

/** 从模型的"试跑输出"里剥掉代码块围栏和客套话 */
function extractRunOutput(text) {
  let t = String(text || '').trim();
  const fence = t.match(/```[a-zA-Z0-9+]*\n([\s\S]*?)```/);
  if (fence) t = fence[1];
  t = t.replace(/^\s*(?:程序输出|输出|output)\s*[:：]\s*/i, '');
  return normalizeSampleOutput(t);
}

const SAMPLE_CHECK_SYSTEM = [
  '你是一个严格的 C++ 程序执行器，只做一件事：如实报告给定程序在给定输入下会打印什么。',
  '',
  '规则：',
  '1. 逐行按 C++ 语义真实执行：先把变量初值写出来，再一步步更新，不要凭"这题应该是怎样"去猜；',
  '2. 特别注意数组/队列/栈的下标：某个位置从没被写过时，它的值是未定义的（不要当成 0 去用）；',
  '3. 输出必须**逐字符**还原 printf/cout 的结果：空格、换行、大小写、标点都要对；',
  '4. 只输出程序打印的内容本身，不要解释、不要代码块、不要加"输出："这样的前缀；',
  '5. 如果程序没有任何输出，就回一个空行。',
].join('\n');

function buildSampleCheckPrompt({ code, sample, language = 'C++' }) {
  return [
    `下面是一份完整的 ${language} 程序，以及一段标准输入。`,
    '',
    '===== 完整程序 =====',
    '```',
    String(code || '').trim(),
    '```',
    '===== 标准输入 =====',
    sample && sample.input ? sample.input : '',
    '',
    '===== 请回答 =====',
    '这段程序在给定输入下，屏幕上会打印出什么？只输出打印的内容本身。',
  ].join('\n');
}

function detectFillProtocol(statement, opts = {}) {
  const s = String(statement || '');
  const none = { style: 'none', token: '', pattern: '', blanks: 0, tokens: [], declared: '', render: n => `//pdsu-c${n}` };
  if (!s) return none;
  // opts.pairs：传进来的这段文本是不是**服务端模板本身**（<pre> 那份）。
  //   模板里不会有"示例"，所以可以按「成对出现次数 / 2」数空位；
  //   题面正文里常夹着示例（"你应该提交 //pdsu-c1 ///pdsu-c1 形如此类"），
  //   按次数数会把 1 个空位算成 2 个，所以正文不开这个开关。
  const pairsMode = !!opts.pairs;

  // ① 题面显式声明本次提交格式
  let declared = '';
  const declRes = [
    /已经更新为\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})[`'"]?\s*类型/,
    /提交格式\s*[：:]\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})/,
    /按\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})\s*格式提交/,
    /(?:标记|标记符|占位符)\s*[为是]\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})/,
  ];
  for (const re of declRes) {
    const m = s.match(re);
    if (m && m[1]) { declared = m[1].trim(); break; }
  }

  // ② 收集标记 token（先整行，整行一个都没有再看行内）
  const counts = new Map();
  const order = [];
  const add = tok => { if (!counts.has(tok)) order.push(tok); counts.set(tok, (counts.get(tok) || 0) + 1); };
  for (const ln of s.split(/\r?\n/)) {
    const tok = markerTokenOfLine(ln);
    if (tok) add(tok);
  }
  if (!order.length) {
    const re = /\/\/\s*([A-Za-z][!-~]{1,59})|\/\*\s*([A-Za-z][!-~]{1,59}?)\s*\*\//g;
    let m;
    while ((m = re.exec(s))) {
      const inner = (m[1] || m[2] || '').trim();
      if (!/\d/.test(inner) && !/(pdsu|todo|fill|blank|begin|end|mark|here|insert|input|output)/i.test(inner)) continue;
      add(m[0].startsWith('/*') ? `/*${inner}*/` : `//${inner}`);
    }
  }

  // ③ 选定"标记家族"：显式声明优先；其次同一词干有 ≥2 个编号；再次同一 token ≥2 次
  let family = '';
  if (declared) {
    const dStem = markerStem(markerInner(declared));
    for (const tok of order) {
      if (dStem && markerStem(markerInner(tok)) === dStem) { family = tok; break; }
    }
    if (!family) family = markerTokenOfLine(declared) || '';
  }
  if (!family) {
    // 同一词干 + ≥2 个不同编号（例如 c1/c2/c3 各出现一次）也算标记家族
    const byStem = new Map();
    for (const tok of order) {
      const ti = markerInner(tok);
      const stem = markerStem(ti);
      if (!stem || stem === ti) continue;
      const key = (tok.startsWith('/*') ? '/*' : '//') + stem;
      if (!byStem.has(key)) byStem.set(key, []);
      byStem.get(key).push(tok);
    }
    for (const toks of byStem.values()) {
      if (new Set(toks).size >= 2) { family = toks[0]; break; }
    }
    // 同一 token 出现 ≥2 次（固定标记：//fill … //fill）
    if (!family) {
      let best = 0;
      for (const tok of order) {
        const c = counts.get(tok) || 0;
        if (c >= 2 && c > best) { best = c; family = tok; }
      }
    }
    // 兜底：没有任何编号特征时，把扫到的第一个"像填空标记"的 token 当作家族。
    // ★ 不再为某个站点写特例（以前这里只认 pdsu）—— 标记由题面/模板实际出现的内容决定，
    //   站点换成 //xyz-c1、//fill… 都无需改代码（见 _探针/fill-marker-e2e.js）。
    if (!family) family = order.find(t => /(pdsu|fill|blank|mark|here|insert|input|output|begin|end)/i.test(t)) || order[0] || '';
  }
  if (!family) return none;

  // ④ 由家族 token 推出 pattern（把数字换成 %d）并数空位
  const sample = family;
  const inner = markerInner(sample);
  const stem = markerStem(inner);
  const hasNum = !!stem && stem !== inner;
  const isBlock = sample.startsWith('/*');
  const open = isBlock ? '/*' : '//';
  const close = isBlock ? '*/' : '';
  const pattern = hasNum ? `${open}${stem}%d${close}` : sample;

  const nums = new Set();
  let sameCount = 0;
  for (const tok of order) {
    const ti = markerInner(tok);
    const c = counts.get(tok) || 0;
    if (hasNum) {
      if (markerStem(ti) !== stem) continue;
      sameCount += c;
      const n = parseInt(ti.slice(stem.length), 10);
      if (n > 0) nums.add(n);
    } else if (tok === sample) {
      sameCount += c;
    }
  }

  // ★ 成对标记语义（2026-11-04 用户实测）：
  //   题面原话「组合提交代码，仅需要提交代码填空，不要把所有的都提交了，
  //   已经更新为 //pdsu-c1 类型，你应该提交 //pdsu-c1  …  //pdsu-c1 形如此类」
  //   —— 这里的 c1 不是"第 1 个空位"，而是**一个空位的一对括号**：
  //   标记 + 代码 + 同一个标记。所以空位数 = 出现次数 / 2，
  //   而不是"最大编号"（最大值恒为 1，会把 3 个空位算成 1 个）。
  let fixed = false;
  let blanks = 0;
  if (hasNum) {
    if (nums.size > 1) blanks = Math.max(...nums);
    else if (pairsMode && sameCount >= 2 && sameCount % 2 === 0) { blanks = sameCount / 2; fixed = true; }
    else blanks = nums.size ? Math.max(...nums) : 0;
  } else {
    blanks = Math.max(1, Math.round(sameCount / 2));
    fixed = true;
  }

  // ★ 题面只在文字里声明了标记（"已经更新为 XXX 类型"），但模板里的标记没被扫到
  //   （HTML 高亮把标记拆成多个节点、标记写在语句行尾、或者模板由服务端另存）。
  //   这种情况必须按声明的那一对标记认定 1 个空位，**绝不能返回 none** ——
  //   返回 none 会让上层把这道题判成"完整程序"，然后把整份代码连同 main 一起交上去，
  //   正是用户说的"把所有都提交了"。
  if (!blanks && declared) {
    const dt = markerTokenOfLine(declared);
    if (dt) {
      return { style: 'marker', token: dt, pattern: dt, blanks: 1, tokens: [dt], declared, render: () => dt };
    }
  }
  if (!blanks) return none;

  const render = fixed
    ? () => sample
    : n => (pattern.includes('%d') ? pattern.replace(/%d/g, String(n)) : pattern);
  const tokens = fixed ? [sample]
    : (hasNum ? [...nums].sort((a, b) => a - b).map(render) : [sample]);
  return { style: 'marker', token: sample, pattern, blanks, tokens, declared, fixedPair: fixed, render };
}

/**
 * 探测题面是不是本站那类「组合提交 / 代码填空」题。
 *
 * 这类题服务端不收整份程序：它拿我们提交的内容按**题面里那些标记**拼回自己那份
 * 带签名的模板，再补 main()。所以正确产出是「若干段空位内的语句」，绝不能带
 * 函数签名、#include、main。以前不管什么题都让模型输出完整程序 → 函数套函数 → CE。
 *
 * ★ 2026-11 改：不再只认 //pdsu-cN。站点可能换标记（新题可能是 //xxx-c1、
 *   /*pdsu-c1*\/、//fill…），所以空位数/标记类型统一走 detectFillProtocol 从题面识别。
 *
 * 返回 { fill:boolean, reasons:string[], blanks:number, protocol }。
 */
/**
 * 题面里"只交填空、不要交整份程序"的**硬性**说法。
 *
 * ★ 2026-11-04 用户实测：题面第一行就写着
 *   「组合提交代码，仅需要提交代码填空，不要把所有的都提交了，
 *     已经更新为 //pdsu-c1 类型，你应该提交 //pdsu-c1 … //pdsu-c1 形如此类。」
 *   工具却把整份代码（含 #include / main）交了上去。
 *   原因：这段文字里没有下划线/方块/占位注释这些"空位特征"，启发式判不出填空，
 *   于是把"怎么交"甩给大模型分类；模型读了题面仍可能答 full → 整份程序提交。
 *
 *   凡是命中这个正则的，就是老师在题面里明说了要填空 —— 这是命令，不是线索，
 *   既不需要问模型，也不允许模型推翻。
 */
const STRONG_FILL_RE = new RegExp([
  '组合提交',
  '代码填空',
  '填空\\s*代码',
  '(?:仅|只)(?:需|需要|要)?提交[^。；\\n]{0,15}填空',
  '(?:只|仅)(?:需|需要|要)?(?:填写|填入|填)[^。；\\n]{0,12}(?:空位|空白|空缺|标记)',
  '不要(?:把)?(?:所有|全部|整个|整份)[^。；\\n]{0,12}提交',
  '不要(?:提交|交)(?:完整|整份|整个|全部)',
  '(?:完整|整份|整个)(?:的)?(?:程序|代码)[^。；\\n]{0,8}(?:不要|别)[^。；\\n]{0,6}提交',
  '已经更新为\\s*[`\'"]?[/\\*]',          // 「已经更新为 //xxx 类型」
].join('|'), 'i');

/** 题面是否明确要求"只提交填空"（命中即强约束） */
function strongFillHint(statement) {
  return STRONG_FILL_RE.test(String(statement || ''));
}

/**
 * 把题面里"关于怎么提交"的原话摘出来（最多 8 行）。
 * 单独贴进提示词最前面，比把它埋在几千字题面中间可靠得多 ——
 * 模型对"题面原文里的一句要求"和"系统给它的硬约束"的服从度完全不同。
 */
function extractSubmitHint(statement) {
  const lines = String(statement || '').split(/\r?\n/);
  const out = [];
  for (const ln of lines) {
    const t = ln.trim();
    if (!t || t.length > 200) continue;
    if (!/(组合提交|代码填空|填空|提交|交付|更新为|形如此类|不要把)/.test(t)) continue;
    // 过滤掉"输入格式/输出格式/提交时间"这类无关句
    if (/^(?:输入|输出|样例|数据范围|提示|来源|时间|内存|限制)/.test(t)) continue;
    out.push(t);
    if (out.length >= 8) break;
  }
  return out;
}

function detectFillTask(statement) {
  const s = String(statement || '');
  if (!s) return { fill: false, reasons: [], blanks: 0, protocol: detectFillProtocol('') };

  const reasons = [];

  // ① 最强信号：题面模板里本身就带填空标记（不再只认 pdsu，换任何标记都能认）
  const proto = detectFillProtocol(s);
  const mb = proto.blanks;
  if (mb > 0) reasons.push(`题面带填空标记（${proto.token}，${mb} 个空位）`);

  // ② 关键词：站点/题解里对这类题的叫法
  const strong = strongFillHint(s);
  if (strong) {
    reasons.push('题面明确要求只提交代码填空（不要把整份程序交上去）');
  } else if (/组合提交|代码填空|填空[^]{0,6}题|补充代码|补全代码|完成下列|将下面|空白处/i.test(s)) {
    reasons.push('题面命中填空关键词');
  }

  // ③ 空位特征：连续下划线、方块空位
  const underscore = (s.match(/_{4,}/g) || []).length;
  const boxed = (s.match(/[>\uFF1F]\s*[\uff3f_]{2,}/g) || []).length;
  if (underscore) reasons.push(`发现 ${underscore} 处连续下划线`);
  if (boxed) reasons.push(`发现 ${boxed} 处方框空位`);

  // ④ 占位注释：以前把整段题面里所有 /* ... */ 都数进去（普通 C++ 注释也算），
  //    结果任何题面只要有两处块注释就被判成填空 —— 现在只认像"占位符"的那种。
  const placeholder = countPlaceholderComments(s);
  if (placeholder) reasons.push(`发现 ${placeholder} 处占位注释`);

  const blanks = Math.max(mb, underscore, boxed, 0) || (reasons.length ? 1 : 0);
  // 只有"标记"或"关键词+真实空位特征"才算填空，避免把普通整程序题误判成填空。
  // ★ 例外：题面**明确写了**"只提交代码填空/不要把所有的都提交"——这是命令，
  //   哪怕一个下划线都没有也必须判填空（否则会整份程序提交，见 STRONG_FILL_RE 注释）。
  const fill = mb > 0 || strong || (reasons.length >= 2 && (underscore || boxed || placeholder));
  return { fill, reasons, blanks, markerBlanks: mb, strong, protocol: proto };
}

/**
 * 数题面里的真实空位数。优先读 //pdsu-cN 标记，其次数占位符。
 * ★ 注意：以前这里直接用 `_+/g` 的匹配个数当"空位数"，
 *   题面里任何一条 `____` 分隔线、一个 `__int128` 都会被算成空位，
 *   提示词据此让模型输出 12/15/18 段 —— 段数跟真实空位对不上，拼装必 CE。
 */
function countStatementBlanks(statement) {
  const s = String(statement || '');
  const proto = detectFillProtocol(s);
  if (proto.blanks > 0) return proto.blanks;
  const underscore = (s.match(/_{4,}/g) || []).length;
  const boxed = (s.match(/[>\uFF1F]\s*[\uff3f_]{2,}/g) || []).length;
  const ph = countPlaceholderComments(s);
  return Math.max(underscore, boxed, ph);
}

/**
 * 兼容旧接口：只返回空位数（内部走通用协议识别，不再写死 pdsu）。
 * ★ 必须"只数标记"：如果这里再回退去数下划线，detectFillTask 就会
 *   把 `____` 分隔线当成标记、markerBlanks>0 成立、反过来说服自己"这是填空"，
 *   自证循环 —— 这就是 F/G/H/I 段数乱成 12/15/18 的源头。
 */
function markerBlanks(s) {
  return detectFillProtocol(s).blanks || 0;
}

/** 只认"像占位符"的块注释：内容为空/省略号/问号/TODO/待填/此处/填空 */
function countPlaceholderComments(s) {
  return ((s.match(/\/\*[ \t]*(?:\.{3}|…|\?\?|TODO|FIXME|待填|此处|填空|____)[ \t]*\*\//gi) || []).length
    + (s.match(/\/\*[ \t]*[ \t]*\*\//g) || []).length
    + (s.match(/\/\*[ \t]*\?\*\//g) || []).length);
}

/**
 * 从模型回答里抽取各段填空题答案。
 * 认四种写法：// >>>cN … // <<<cN、/* >>>cN * … * <<<cN *\/、```cN fences、
 * 以及模型直接照题面写的真实标记（//pdsu-c1 … //pdsu-c1）。
 * template：服务端模板（可选）。给了就用它识别"模型是不是把整份模板抄回来了"。
 */
function parseFillAnswer(text, blankCount = 1, template = '') {
  const s = String(text || '').replace(/\r\n/g, '\n');
  const out = new Map();

  const pats = [
    /^\s*(?:\/\/|\/\*|\/\*\s*)\s*[><]{1,2}\s*c(\d+)\s*(?:\*\/)?\s*$/m,
  ];
  void pats; // 保留可读性：下面统一用一次扫描处理

  // 成对标记写法：>cN 到 <cN（必须开 m 标志；尖括号用 + 因为常见写法是 >>> / <<<）
  const tagRe = /^\s*(?:\/\/|\/\*)\s*[><]+\s*c(\d+)\s*(?:\*\/)?\s*$/m;
  const lines = s.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(tagRe);
    if (!m) continue;
    const n = m[1];
    // 往后找到配对的 '<cN'
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].match(new RegExp(`^\\s*(?:\\/\\/|\\/\\*)\\s*[<]+\\s*c${n}\\s*(?:\\*/)?\\s*$`, 'm'))) {
        out.set(n, lines.slice(i + 1, j).join('\n').replace(/^\s+|\s+$/g, ''));
        i = j;
        break;
      }
    }
  }
  if (out.size) return { parts: out, ok: true };

  // 退化2：模型直接按题面真实标记输出（//pdsu-c1 … //pdsu-c1）时也能认。
  // 有些模型会照着题面模板写，不按我们的 // >>> cN 约定；这类不算错。
  // ★ 用栈配对（而不是"相邻两个相同"），因为固定标记题里相邻两对的标记长得一模一样：
  //     //pdsu-c1 / 空位1 / //pdsu-c1 / //pdsu-c1 / 空位2 / //pdsu-c1
  //   只有栈配对才能正确切出 2 段。
  {
    const pairs = markerPairs(s);
    if (pairs.length) {
      // 模型可能把**整份模板**抄了一遍（模板里本来就有标记对）——那样每段内容
      // 都是模板原有代码，交上去等于把整份程序重复提交一遍（用户说的"把所有都提交了"）。
      // 所以：与模板里同一位置的原有内容相同的段、含 #include/main 的段，一律丢掉。
      const tplBodies = String(template || '')
        ? new Set(markerPairs(template).map(p => squash(p.body)))
        : null;
      const parts = new Map();
      const dropped = [];
      pairs.forEach((p, idx) => {
        const body = String(p.body || '').replace(/^\s+|\s+$/g, '');
        if (!body) { dropped.push(idx + 1); return; }
        if (/#\s*include|int\s+main\s*\(|using\s+namespace/.test(body)) { dropped.push(idx + 1); return; }
        if (tplBodies && tplBodies.has(squash(body))) { dropped.push(idx + 1); return; }
        parts.set(String(parts.size + 1), body);
      });
      if (parts.size) return { parts, ok: true, dropped, paired: pairs.length };
    }
  }

  // 退化：整段按 ```cN fence 拆
  const fences = [...s.matchAll(/```[ \t]*c?(\d+)[ \t]*\n([\s\S]*?)```/g)].filter(
    m => /^\d+$/.test(m[1]) && parseInt(m[1], 10) >= 1 && parseInt(m[1], 10) <= 9
  );
  if (fences.length) {
    for (const f of fences) out.set(f[1], f[2].replace(/^\n+|\n+$/g, '').replace(/^\s+|\s+$/g, ''));
    return { parts: out, ok: true };
  }

  // 退化3：模型用多个 markdown 代码块分段（```cpp 段1``` ```cpp 段2```），
  // 不写任何 >>>cN / 站点标记 —— 这是模型最常见的另一种分段习惯。
  // ★ 护栏：只有「代码块数 == 空位数」且每块都不像整份程序时才认；
  //   否则宁可判失败让上层重问，也绝不把整份程序当空位交（历史 CE 教训）。
  if (blankCount > 1 && !out.size) {
    const blocks = [...s.matchAll(/```[ \t]*[A-Za-z0-9_+-]*[ \t]*\n([\s\S]*?)```/g)]
      .map(m => m[1].replace(/^\n+|\n+$/g, '').trim())
      .filter(Boolean);
    const whole = blocks.filter(b => /^\s*#\s*include|int\s+main\s*\(|using\s+namespace/.test(b));
    // 恰好一段整份程序 → 就是"交了整份程序"，不能当多空位拆
    const wholeOnly = blocks.length === 1 && whole.length === 1;
    if (blocks.length === blankCount && !wholeOnly && whole.length === 0) {
      blocks.forEach((b, i) => out.set(String(i + 1), b));
      return { parts: out, ok: true, via: 'fence-blocks' };
    }
  }

  // 只有一段（多数填空只有一个空）：整段去掉解释后当 c1 兜底。
  // ★ 坑：抽出来的是一整份程序（带 #include / int main）时，把它当"空位内容"
  //   包进 //pdsu-c1 交上去必然编译错误 —— 以前就这么静默提交了，
  //   表现为"生成成功 + CE"。这种直接判失败，让上层重问而不是浪费一次提交。
  if (blankCount > 1) return { parts: out, ok: false, error: '模型没按空位格式输出：既没有成对的站点标记，也没有 // >>>cN 片段' };
  const code = extractCode(s) || s.trim();
  if (/^\s*#\s*include|int\s+main\s*\(/.test(code)) {
    return { parts: out, ok: false, error: '模型交的是完整程序（含 #include/main），不能当空位内容提交' };
  }
  // ★ 2026-11-22：模型只交了一对空标记（标记之间零代码）时，走到这里会把
  //   "标记原文"整体当成 c1 内容 → buildFillSubmission 再包一层 → 标记翻倍 → 服务端拼装必 CE。
  //   空位内容里出现标记行本身就是协议噪声，一律判失败重问。
  if (/(?:^|\n)\s*(?:\/\/|\/\*)\s*[\w.-]*-c\d+\s*(?:\*\/)?\s*(?=\n|$)/.test(code)) {
    return { parts: out, ok: false, error: '模型只输出了空标记对（标记之间没有填任何代码），请把该空位的代码写在标记对之间' };
  }
  out.set('1', code);
  return { parts: out, ok: true };
}

/** 去掉所有空白，用来判断"两段代码是不是同一段" */
function squash(s) {
  return String(s || '').replace(/\s+/g, '');
}

/**
 * 把文本里所有整行标记按「栈配对」切成段。
 * 同一 token 再出现一次就是闭合（固定标记题：一对标记夹一个空位）。
 * 返回 [{ tok, open, close, body }]。
 */
function markerPairs(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const stack = [];
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const tok = markerTokenOfLine(lines[i]);
    if (!tok) continue;
    if (stack.length && stack[stack.length - 1].tok === tok) {
      const open = stack.pop();
      out.push({ tok, open: open.i, close: i, body: lines.slice(open.i + 1, i).join('\n') });
    } else {
      stack.push({ tok, i });
    }
  }
  return out;
}

/** 片段体检：一个空位里塞不下 #include / main / using namespace 这种模板级内容 */
function looksLikeTemplatePart(code) {
  return /#\s*include|int\s+main\s*\(|using\s+namespace/.test(String(code || ''));
}

/**
 * 剥掉段内容里的「整行标记」（//pdsu-c1、斜杠星号包的 xxx-c1 等各种站点标记写法）。
 * ★ 2026-11-22：模型把题面标记抄进空位内容时，包一层后标记翻倍，
 *   服务端按标记切空位必切出空段 → CE。标记行只该出现在段边界，不该在段内。
 */
function stripMarkerLines(code) {
  return String(code || '')
    .split(/\r?\n/)
    .filter(ln => !/^[ \t]*(?:\/\/|\/\*)[ \t]*[\w.-]*-c\d+[ \t]*(?:\*\/)?[ \t]*$/.test(ln))
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/\s+$/, '');
}

/**
 * 剥离"整段函数外壳"，只留函数体。
 * 填空题里模型常把空位当成一个完整函数输出（用户实测的 E 题就是三个完整函数），
 * 这种情况下模板里已经有签名，函数套函数必 CE。这里把 `T f(...){...}` 削成 `{...}` 内部。
 */
// ★ 排除控制关键字：`while (q) {` / `for (…) {` / `switch (x) {` 长得跟函数头一样，
//   以前会被当成"函数"剥壳，把它整段吞掉只留内部 —— 空位就空了。
const FUNC_HEAD_RE = /^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b)[ \t]*(?:[A-Za-z_]\w*(?:\s*[*&]+)?\s+)+(?:[A-Za-z_]\w*)\s*\([^;{}()]*\)\s*\{/;
// ★ 2026-11-04：本站模板（HUSTOJ 那套）几乎都是「函数头一行、{ 下一行」的风格，
//   上面那条 FUNC_HEAD_RE 要求 `{` 与函数头同行，于是 stripFunctionShells 对它们**从来没生效过** ——
//   模型顺手写成完整函数时签名剥不掉 → 拼进模板就是「函数套函数」/重复定义，必 CE。
//   这条只认「整行就是一个函数头」（无 {、无 ;），真正剥壳前还会确认下一行以 { 开头。
const FUNC_HEAD_LINE_RE = /^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b|return\b|struct\b|class\b|union\b|enum\b)[ \t]*(?:[A-Za-z_]\w*(?:::\w+)*(?:\s*[*&]+)?\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*$/;

/** 从第一个顶层 '{' 数到配对的 '}'，返回花括号之间的内容 */
function betweenBraces(text) {
  const open = String(text).indexOf('{');
  if (open < 0) return '';
  let depth = 0;
  for (let k = open; k < text.length; k++) {
    if (text[k] === '{') depth++;
    else if (text[k] === '}' && --depth === 0) return text.slice(open + 1, k);
  }
  return text.slice(open + 1);
}

function stripFunctionShells(code) {
  const lines = String(code || '').replace(/\r\n/g, '\n').split('\n');
  const kept = [];
  let i = 0;
  // 函数头两种写法都认：`T f(...) {`（同行）与 `T f(...)` + 下一行 `{`（本站模板风格）
  // ★ 首词守卫先于正则：FUNC_HEAD_RE/FUNC_HEAD_LINE_RE 的否定前瞻可被 [ \t]* 回溯绕过
  //   （"else if(w) { x; }" 会被误判成函数头 → 剥壳吃掉配平 → 服务端拼装全盘 CE）
  const isFuncHead = k => !FUNC_HEAD_CTRL_RE.test(lines[k])
    && (FUNC_HEAD_RE.test(lines[k])
      || (FUNC_HEAD_LINE_RE.test(lines[k]) && /^[ \t]*\{/.test(lines[k + 1] || '')));
  while (i < lines.length) {
    if (!isFuncHead(i)) { kept.push(lines[i]); i++; continue; }
    // 这一行是函数头，往下收集到花括号配平为止
    let depth = 1, j = i, buf = [];
    while (j < lines.length && depth > 0) {
      buf.push(lines[j]);
      depth += (lines[j].match(/{/g) || []).length - (lines[j].match(/}/g) || []).length;
      j++;
    }
    const inner = betweenBraces(buf.join('\n')).replace(/^\s+|\s+$/g, '');
    kept.push(inner || buf.join('\n'));
    i = j;
  }
  return kept.join('\n').replace(/^\s+|\s+$/g, '');
}

/**
 * 从一段代码里认出「函数定义/声明」的名字（不含 if/for/while 这些控制关键字）。
 * 兼容两种写法：`T f(...) {`（头尾同行）与 `T f(...)`（大括号下一行，HUSTOJ 模板常见）。
 */
// ★ 历史案例：本站模板大量写成
//     `int InitQueue(SqQueue & Q) { //构造一个空队列Q`
//   —— 大括号**后面还跟一行内注释**。原来的尾部只允许 `\)\s*\{?\s*$`，
//   这种行一律认不出来 → collectFuncNames 漏掉 InitQueue/EnQueue/DeQueue →
//   undefinedCalls 误报「模板没定义这些函数」→ solveWithLlm 白问一次，
//   还教模型「这个空位要写完整函数定义」（模板明明已有签名！）→ 模型照做就是函数套函数 → CE。
//   所以尾部要吃掉行尾注释。
const FUNC_DECL_RE = /^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b|return\b|sizeof\b)(?:[A-Za-z_]\w*(?:::\w+)*(?:\s*[*&]+)?\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{?[ \t]*(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)?[ \t]*$/;

// ★ 控制关键字首词守卫（2026-11-19，作业3358 D 题实测）：
//   FUNC_HEAD_RE / FUNC_DECL_RE 的否定前瞻 (?!if\b|else\b|...) 只在"正则走到的那一刻"
//   生效，而它前面的 [ \t]* 会回溯 —— "else if(w) { s2=s1; s1=i; }" 这种单行 else-if
//   在回溯后 else 被当成返回类型、if 被当成函数名命中"函数头"。
//   stripFunctionShells 据此剥壳会把段内 3 行换成 1 行 → 花括号配平被吃掉（delta 0→+1）
//   → 服务端拼装后整份程序全变嵌套函数 → 7 连 CE，且模型看到 CE 根本无解（它的代码没错）。
//   否定前瞻防不住回溯，必须用代码级首词判断兜底：首词是控制关键字的一律不是函数头。
const FUNC_HEAD_CTRL_RE = /^[ \t]*(?:if|else|for|while|switch|case|catch|do|return|sizeof|new|delete)\b/;

function funcNameOf(line) {
  const s = String(line || '');
  if (!s.trim()) return '';
  if (FUNC_HEAD_CTRL_RE.test(s)) return ''; // 首词守卫：先于正则判断（正则可被回溯绕过）
  const m = s.match(FUNC_DECL_RE) || s.match(/^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b|return\b)(?:[A-Za-z_]\w*(?:::\w+)*(?:\s*[*&]+)?\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{[ \t]*(?:\/\/[^\n]*)?[ \t]*$/);
  return m ? m[1] : '';
}

/**
 * 从「整段函数定义」里取函数名（不按行切）：取首个 { 之前的部分，
 * 匹配结尾的 name(参数表)。★ 2026-12-02 实录（validator-bypass-selftest S2）：
 * 模型把整个定义挤在一行 `bool Foo(int k){ return k > 0; }`，
 * funcNameOf 按行匹配要求 { 后无内容 → 返回空 → buildFillSubmission 的
 * keepdef 判定（模板缺这个函数必须保留定义）失效 → 定义被剥掉 →
 * V2 连续两轮同一诊断误触发卡死降级。stripFunctionShells 自己能剥单行壳，
 * 却报不出名字，这里补一个不依赖行切分的兜底。
 */
function defNameFromBody(body) {
  const head = String(body || '').split('{')[0];
  const m = head.match(/\b([A-Za-z_]\w*)\s*\([^)]*\)\s*$/);
  return (m && !NOT_A_FUNC_DEF.has(m[1])) ? m[1] : '';
}

/** 模板里已经定义/声明过的函数名集合 */
function collectFuncNames(code) {
  const out = new Set();
  for (const ln of String(code || '').split(/\r?\n/)) {
    // ★ 单行定义兜底（2026-12-02）：`bool Foo(int k){ return k > 0; }` 整个定义
    //   挤一行时 funcNameOf 认不出，missingFuncDefs 会永远报"缺 Foo"——
    //   同一诊断连击两轮还会误触发卡死降级。defNameFromBody 不按行切，能认出它。
    const n = funcNameOf(ln) || defNameFromBody(ln);
    if (n) out.add(n);
  }
  return out;
}

// 控制关键字 + 常见标准库/容器成员，用来把「模板里出现的 xxx(」分成"调用"和"定义"
const NOT_A_FUNC_DEF = new Set([
  'if', 'else', 'for', 'while', 'switch', 'case', 'catch', 'do', 'return', 'sizeof', 'new', 'delete',
  // ★ 2026-12-02 实录（D 题 DFS）：`(int)(x)` 强制转换 / `sizeof(int)` 里的 int 被
  //   undefinedCalls 当成「调用了但没定义的函数」——关键字永远不可能被"定义"，
  //   5 轮必然全灭。基本类型关键字全部进白名单。
  'int', 'char', 'short', 'long', 'float', 'double', 'void', 'bool', 'unsigned', 'signed',
  'wchar_t', 'auto', 'size_t', 'true', 'false', 'nullptr', 'NULL', 'typedef', 'struct', 'union', 'enum', 'const', 'static',
  'printf', 'scanf', 'puts', 'gets', 'putchar', 'getchar', 'fgets', 'fputs', 'sprintf', 'sscanf', 'snprintf',
  'strlen', 'strcpy', 'strncpy', 'strcat', 'strncat', 'strcmp', 'strncmp', 'strstr', 'strchr', 'strrchr',
  'strrev', 'memset', 'memcpy', 'memmove', 'memset_s', 'atoi', 'atol', 'atof', 'itoa', 'ltoa', 'abs', 'labs',
  'strtod', 'strtof', 'strtol', 'strtoul', 'strtoll',
  'isdigit', 'isalpha', 'isspace', 'isupper', 'islower', 'ispunct', 'toupper', 'tolower',
  'malloc', 'calloc', 'realloc', 'free', 'exit', 'qsort', 'bsearch', 'rand', 'srand', 'time', 'clock',
  'fopen', 'fclose', 'fread', 'fwrite', 'fseek', 'ftell', 'rewind',
  'sqrt', 'pow', 'fabs', 'floor', 'ceil', 'log', 'log10', 'exp', 'sin', 'cos', 'tan', 'round',
  'asin', 'acos', 'atan', 'atan2', 'fmod', 'sinh', 'cosh', 'tanh',
  'sort', 'reverse', 'swap', 'max', 'min', 'push_back', 'pop_back', 'emplace_back', 'insert', 'erase',
  'begin', 'end', 'size', 'length', 'empty', 'clear', 'resize', 'reserve', 'substr', 'c_str', 'data',
  'push', 'pop', 'front', 'back', 'top', 'at', 'find', 'count', 'accumulate', 'lower_bound', 'upper_bound',
  'binary_search', 'fill', 'copy', 'unique', 'read', 'write', 'open', 'close', 'flush', 'sync', 'tie',
  'getline', 'ignore', 'peek', 'precision', 'width', 'setf', 'unsetf', 'get',
  'make_pair', 'setw', 'setprecision', 'fixed', 'setiosflags', 'to_string', 'stoi', 'stol', 'stod',
]);

/**
 * 模板里 #define 出来的宏名（对象宏、函数宏都算）。
 * ★ 2026-11-22 实录（C 题，Leetcode 每层最大值）：模板有
 *   `#define MAX(a, b) ((a) > (b) ? (a) : (b))`，空位代码里 `MAX(a,b)` 被当成
 *   「调用了但没定义的函数」→ 校验逼模型去"定义 MAX"→ 模型真写了函数 MAX
 *   又会被宏展开成垃圾 → 编译必错 → 5 轮拦下，整题永远提交不出去。
 */
function collectMacroNames(code) {
  const out = new Set();
  for (const m of String(code || '').matchAll(/^[ \t]*#\s*define\s+([A-Za-z_]\w*)/gm)) out.add(m[1]);
  return out;
}

/**
 * 找出「模板里调用了、但没有定义」的函数名 —— 这些函数必须由某个空位补上，
 * 否则拼出来的代码必然报 `'X' was not declared in this scope`（编译错误）。
 *
 * 只看模板（题面里的那份代码），不看模型输出；返回的名字交给上层：
 *   · 模型输出里已经定义了就放过；
 *   · 没定义就带着这条信息重新问模型（而不是把 CE 交上去）。
 */
/**
 * 模板里声明过的「类型名」（struct/class/union/enum 名 + typedef 收尾别名）。
 * 这些名字后面跟 `(` 是构造函数定义/构造调用，不是函数调用：
 * ★ 2026-11-22 实录（H 题，二叉树）：模板里 `new BiTNode(ch)`、构造定义
 *   `BiTNode(char d){...}`、`} BiTNode, *BiTree;` —— BiTNode 被当成
 *   「调用了但没定义的函数」，校验拦了 5 轮 → 整题不敢提交。
 */
function collectTypeNames(code) {
  const s = String(code || '');
  const out = new Set();
  if (!s.trim()) return out;
  let m;
  const reDecl = /\b(?:struct|class|union|enum)\s+([A-Za-z_]\w*)/g;
  while ((m = reDecl.exec(s))) out.add(m[1]);
  // typedef 收尾别名：} BiTNode, *BiTree;  →  BiTNode、BiTree
  const reAlias = /\}\s*([^;{}()]*?)\s*;/g;
  while ((m = reAlias.exec(s))) {
    for (const part of m[1].split(',')) {
      const id = part.trim().replace(/^\*+\s*/, '');
      if (/^[A-Za-z_]\w*$/.test(id)) out.add(id);
    }
  }
  return out;
}

function undefinedCalls(template) {
  const tpl = String(template || '');
  if (!tpl.trim()) return [];
  const defined = collectFuncNames(tpl);
  const types = collectTypeNames(tpl);
  const macros = collectMacroNames(tpl);   // #define 的宏：模板已"定义"，调用不算缺
  const need = new Set();
  const re = /\b([A-Za-z_]\w*)\s*\(/g;
  let m;
  while ((m = re.exec(tpl))) {
    const name = m[1];
    if (name === 'main') continue;   // main 由运行环境调用、模板必带；单行定义抓不到会误报
    if (NOT_A_FUNC_DEF.has(name) || defined.has(name)) continue;
    if (types.has(name)) continue;                 // 构造函数定义 / 类型名后跟括号
    if (macros.has(name)) continue;                // 宏调用（#define MAX(a,b) 这类）
    if (/\bnew\s*$/.test(tpl.slice(Math.max(0, m.index - 4), m.index))) continue; // new X(...) 构造调用
    need.add(name);
  }
  return [...need];
}

/** 上面那些「模板缺的定义」，模型输出里有没有补上（按函数定义判，不按键名出现判） */
function missingFuncDefs(template, code) {
  const need = undefinedCalls(template);
  if (!need.length) return [];
  const got = collectFuncNames(code);
  return need.filter(n => !got.has(n));
}

/**
 * 组装成服务端认的填空提交体（标记来自题面真实协议，不再写死 //pdsu-cN）。
 *
 * ★ 历史案例：模板里 main 调 `Judge(a,op)`，
 *   但模板只给了一对 `//pdsu-c1` 空位、**没有 Judge 的函数头** —— 空位要填的是
 *   整个函数定义。模型第一次只填了函数体语句 → `'Judge' was not declared` 编译错误；
 *   而就算它写对了完整定义，旧代码的 stripFunctionShells 也会把签名剥掉 → 照样 CE。
 *   所以剥壳不能无条件：**模板里已有同名函数才剥**（模型重复写了签名），
 *   模板里没有这个名字（说明缺的就是它）就原样保留整个定义。
 */
function buildFillSubmission(parts, proto, template) {
  const ns = [...parts.keys()].map(Number).sort((a, b) => a - b);
  const chunks = [];
  const seen = [];      // 被丢掉（疑似塞了模板内容）的片段号，供上层提示
  const keptDefs = [];  // 被判定为「模板缺这个函数，必须自带定义」而保留的签名
  const defined = collectFuncNames(template || '');
  const hasTpl = !!String(template || '').trim();   // 没给模板就无从判断，维持老的「一律剥壳」行为
  const render = n => (proto && typeof proto.render === 'function') ? proto.render(n) : `//pdsu-c${n}`;
  for (const n of ns) {
    let body = String(parts.get(String(n)) || '').replace(/\s+$/, '');
    // ★ 2026-11-22 防御：段内容里混进了标记行（如模型照抄题面标记）→ 剥掉，
    //   否则包一层后标记翻倍，服务端按标记切空位时必切出空段 → CE。
    const stripped = stripMarkerLines(body);
    if (stripped !== body) body = stripped;
    if (!body.trim()) { seen.push(`c${n}`); continue; }
    // 片段整体是一个函数（含头尾花括号层）时才考虑剥壳，普通语句原样保留。
    // ★ 最多剥 3 层：模型偶尔会「模板签名 + 完整函数」套两层，剥一层还剩一层照样 CE。
    for (let k = 0; k < 3; k++) {
      const shelled = stripFunctionShells(body);
      if (shelled === body.trim()) break;                 // 没有壳可剥了
      const fn = funcNameOf(body.split(/\r?\n/).find(l => funcNameOf(l)) || '') || defNameFromBody(body);
      // 模板里没有这个函数 → 这是模板故意漏掉的定义（J 题那种），必须原样留着，不能剥
      if (fn && hasTpl && !defined.has(fn)) { keptDefs.push({ blank: `c${n}`, func: fn }); body = body.trim(); break; }
      body = shelled;
    }
    if (!body) continue;
    // 空位里不该出现模板级内容，出现了就丢掉并记下来（交给上层提示）
    if (looksLikeTemplatePart(body)) { seen.push(`c${n}`); continue; }
    const mk = render(n);
    chunks.push(`${mk}\n${body}\n${mk}`);
  }
  return {
    source: chunks.join('\n'), dropped: seen, keptDefinitions: keptDefs,
    marker: (proto && proto.token) || '//pdsu-cN',
  };
}

/** 填空题专用提示词：只要空位里的语句 */
function buildFillUserPrompt({ statement, label, pid, cid, base, language = 'C++', extra = '', template = '' }) {
  const parts = [];
  // 空位数必须来自题面真实标记；数不出来就不报数字，别编
  // （报了错数字 → 模型照着编出 12/15/18 段 → 与真实空位对不上 → 拼装必 CE）
  const proto = detectFillProtocol(statement || '');
  const blanks = proto.blanks;
  const mk = n => ((proto && typeof proto.render === 'function') ? proto.render(n) : `//pdsu-c${n}`);
  const fixedPair = !!proto.fixedPair;

  parts.push(`题目：${label || ''}（cid=${cid}, pid=${pid}）`);
  if (base) parts.push(`来源：${base}${SITE.endpoints.problem}?cid=${cid}&pid=${pid}`);
  parts.push('题型：**代码填空（组合提交）**。这道题只收空位里的代码，交整份程序一定判错。');
  parts.push('');
  // ★ 把题面里"怎么交"的原话单独拎到最前面 —— 那是老师写在题面里的命令，
  //   埋在几千字中间时模型经常当没看见（用户实测：让填 //pdsu-c1 却交了整份程序）。
  const hints = extractSubmitHint(statement);
  if (hints.length) {
    parts.push('===== 题面里对提交内容的硬性要求（原文，必须逐条照做）=====');
    for (const h of hints) parts.push('  ' + h);
    parts.push('→ 归纳成一句：只提交空位里的代码，**不要把整份程序/模板原有的代码一起交上来**。');
    parts.push('');
  }
  parts.push('===== 题面原文 =====');
  parts.push(statement || '(没有取到题面，请根据题号与常见题型推断空位)');
  parts.push('');
  // ★ 服务端拼装用的模板单独贴一份：题面正文里常把模板夹在几千字的说明中间，
  //   模型对"哪里是空位、哪里是已有代码"的边界经常看错 —— 直接给它边界清晰的模板。
  const tpl = String(template || '').trim();
  if (tpl && tpl !== String(statement || '').trim()) {
    parts.push('===== 服务端真正拼装用的模板（填空位置以这份为准）=====');
    parts.push('```cpp');
    parts.push(tpl);
    parts.push('```');
    parts.push('标记之外的每一行都是模板**已有**的代码：一个字都不要抄进你的答案里，你只补标记之间。');
    parts.push('');
  }
  parts.push('===== 你的产出格式（严格遵守）=====');
  parts.push(blanks > 0
    ? `题面模板里已经用 \`${proto.token}\` 这类标记标出了 ${blanks} 个空位${fixedPair ? `（同一种标记，成对出现，共 ${blanks} 对）` : ''}，请按它们的出现顺序逐个给出：`
    : '请只填题面模板里实际标出的空位（占位注释 / 连续下划线 / 方框），按出现顺序从 c1 开始编号：');
  parts.push('只输出每个空位里应该填的**代码片段**（语句，或该空位要求的整个函数定义）：');
  parts.push('  · 不要写 #include、using namespace、int main() —— 模板里已经有了；');
  parts.push('  · 模板里已经有签名的函数，不要再抄一遍签名；');
  parts.push('  · 每个空位用**题面里的真实标记**包起来：标记 → 代码 → 同一个标记；');
  if (blanks > 0) {
    parts.push('    照下面这个样子输出（这就是本题的真实标记，不要自己另造标记）：');
    parts.push(`      ${mk(1)}`);
    parts.push('      这里放第 1 个空位的代码');
    parts.push(`      ${mk(1)}`);
    if (blanks > 1) {
      parts.push(`      ${mk(fixedPair ? 1 : 2)}`);
      parts.push(`      这里放第 2 个空位的代码`);
      parts.push(`      ${mk(fixedPair ? 1 : 2)}`);
    }
    if (fixedPair) {
      parts.push(`    ★ 本题所有空位都用同一对 \`${proto.token}\`，${blanks > 2 ? `一共要连写 ${blanks} 段（第 3 段到第 ${blanks} 段同样处理）` : '按顺序连写即可'}。`);
    }
  } else {
    parts.push('    没有识别到标记时，用成对标记从 c1 开始编号：');
    parts.push('      // >>> c1');
    parts.push('      这里放空位1的代码');
    parts.push('      // <<< c1');
  }
  parts.push('');
  parts.push('每个空位输出**一行或多条完整语句**（以分号结尾），保证拼回模板后能编译通过。');
  parts.push(`绝对不要多填、少填或跳号：${blanks > 0 ? `题面有 ${blanks} 个空位就只输出 ${blanks} 段` : '题面有几个空位就只输出几段'}。`);
  parts.push('');
  // ★ 历史案例：模板里 main 调 `Judge(a,op)`，
  //   但整份模板找不到 Judge 的定义，只有一对空位 —— 空位要填的是**整个函数定义**。
  //   模型当时只填了函数体语句，交上去就是 'Judge' was not declared（编译错误）。
  //   所以这里先把"怎么判断空位是语句还是函数"讲明白，别让它默认只写语句。
  parts.push('===== 先判断：这个空位该填「语句」还是「整个函数」=====');
  parts.push('逐个看空位紧邻的上下文，两种情况处理方式不同：');
  parts.push('  A) 空位夹在某个函数的 `{ }` 内部 → 只写语句（不要写函数头、不要写大括号包住整函数）；');
  parts.push('  B) 空位在**全局作用域**（它前面是一个完整函数的结束 `}`，后面是另一个函数或 main）→');
  parts.push('     这说明模板故意留空的是一整个函数，你必须写出**完整定义**：返回类型 + 函数名 + 参数表 + `{ ... }`。');
  parts.push('     判据：模板里（或 main 里）**调用了某个函数，但整份模板都没定义它** —— 那个函数就是空位要补的。');
  parts.push('     例：main 里写 `if(Judge(a,op))`，模板只有 InitStack/Push/Pop/IsEmpty，那么空位里要写');
  parts.push('         `bool Judge(char a[], SqStack &S) { ... }`，而不是只写 `int i=0; while(...)...`。');
  parts.push('  写错这一层的后果就是编译错误（未声明的标识符），样例再对也没用。');
  if (blanks > 0) {
    parts.push(`（也可以改用 \`// >>> c1\` … \`// <<< c1\` 这种编号标记，工具会换成题面的 \`${proto.token}\`；`
      + '但**标记之间只能放空位代码**，不要把模板原有内容、函数签名、main 一起抄进来。）');
  }
  const sampleBlock = renderSampleBlock(statement);
  if (sampleBlock) parts.push(sampleBlock);
  if (extra) {
    parts.push('');
    parts.push('===== 额外要求 =====');
    parts.push(extra);
  }
  parts.push('');
  parts.push('请开始输出，不要输出任何解释文字。');
  return parts.join('\n');
}

/** 空壳体检：模型糊弄一个 puts("0") 之类时别拿去交 */
function looksLikeStub(code) {
  const s = String(code || '').trim();
  if (!s) return '代码为空';
  if (s.length < 10) return `代码过短（${s.length} 字符）：${s}`;
  const body = s.replace(/\s+/g, '');
  if (body.length < 30 && !/(for|while|if|return|scanf|cin|printf|cout|getchar|strlen|sort)/.test(body)) {
    return `疑似空壳（${body.length} 字符且无控制流）：${s.slice(0, 60)}`;
  }
  if (/^\s*puts?\(\s*["'].*["']\s*\)\s*;?\s*$/.test(s) && s.length < 40) {
    return `疑似空壳：${s.slice(0, 60)}`;
  }
  return '';
}

function buildUserPrompt({ statement, label, pid, cid, base, language = 'C++', extra = '' }) {
  const parts = [];
  parts.push(`题目：${label || ''}（cid=${cid}, pid=${pid}）`);
  if (base) parts.push(`来源：${base}${SITE.endpoints.problem}?cid=${cid}&pid=${pid}`);
  parts.push(`目标语言：${language}`);
  parts.push('');
  parts.push('===== 题面原文 =====');
  parts.push(statement || '(没有取到题面，请按题号/常见题型给出最可能的通用解法)');
  const sampleBlock = renderSampleBlock(statement);
  if (sampleBlock) parts.push(sampleBlock);
  if (extra) {
    parts.push('');
    parts.push('===== 额外要求 =====');
    parts.push(extra);
  }
  parts.push('');
  parts.push('请直接给出完整源码。');
  return parts.join('\n');
}

/** 填空题专用 system：压住模型"顺手写个完整程序"的冲动 */
const FILL_SYSTEM = [
  '你是竞赛填空代码的填充器。用户给你一个代码填空/组合提交的题面，题面的模板里',
  '已经有函数签名、#include 和 main()，你需要填的只是空位里的语句。',
  '硬约束：',
  '1. 只输出空位里的内容，绝对不要输出函数签名、main()、#include、或整段程序；',
  '2. 每个空位用成对标记包裹，编号从 c1 开始依次递增：// >>> cN 与 // <<< cN；',
  '3. 每个空位必须是能直接编译的语句（通常以分号结尾），不要留 TODO、不要留省略号；',
  '4. 不要输出任何解释文字，只输出标记与代码。',
  // ★ 实测（历史案例）：模型没照题面"低于均价加、高于均价减"的规则，
  //   自创了 price*=1.2 / *=1.1 的系数 → 编译没问题但答案错。所以把"以题面为准 + 对样例"钉死。
  '5. 严格按题面的题目描述、输入/输出描述来写，数值规则以题面原文为准，不要自创系数或臆造规则；',
  '6. 写完先拿题面"样例输入"在心里推演一遍输出，必须和"样例输出"逐字节一致再交。',
  '7. 只按上面的 // >>> cN / // <<< cN 输出，不要自己写 //pdsu 之类的站点标记（工具会自动替换成题面真实标记）。',
  // ★ 历史案例：
  //   E 题填空里 Judge(a,b) 调 BF(a,b)，模型把 BF 写成"在 a 里找 b"，而调用处 a=病毒(短)、b=人(长)
  //   → 变成在人里找病毒变成了在病毒里找人，整题恒输出 NO；
  //   I 题题面明写"按 ASCII 码从小到大"，模型仍先字母后数字。
  //   两条都不是编译错误，只能靠"看调用处 + 对照样例"发现，所以单列成硬规则。
  '8. 空位之间必须自洽：先看模板里每个函数**在调用处**传的是什么（谁是被搜索的主串、谁是模式串、谁会被修改），',
  '   你填的实现要和调用处对得上；不要把主串/模式串方向写反（典型症状是整题恒输出 No/NOT FOUND/0）；',
  '9. 输出格式与顺序严格按题面的"输出"说明，并直接和样例输出逐字符比对；不要凭习惯定顺序',
  '   （题面说"按 ASCII 码从小到大"时，数字 0-9 在字母 A-Z 之前，不是先字母后数字）。',
  // ★ 历史案例，三条新硬规则：
  '10. 空位不一定只填语句。若模板里 main 调用了某个函数，而整份模板都没定义它（常见于只给一对空位的题），',
  '    这个空位要填的就是**整个函数定义**：带返回类型、函数名、参数表和大括号；反之若空位在函数体内，',
  '    就只写语句、绝不能再写函数头（否则重复定义/函数套函数，必编译错误）。main 与 #include 永远不要写；',
  '11. 题面"输入描述"里的每一条约束都要落实，别只看样例：包括正负数（`-11` 是数字不是运算符）、',
  '    多位数、前导零、大小写、空行、多组数据、结束标记（如 `0 0` 表示结束）；',
  '    ★ 尤其注意"符号判断"的先后顺序：先判断"是数字"，再判断"是运算符"，不能因为首字符是 - 就直接当减号；',
  '12. 要求"非递归/用栈模拟"时，先手推一个最小样例（例如 Ack(2,1)=5、Ack(3,3)=61）确认能终止再交；',
  '    禁止用负数当哨兵或下标（`stk[top][1] = -1` 这种会在 while 里一路下推成死循环 → 时间超限）。',
  '13. 凡是要动下标/指针的题（循环队列、栈、链表、数组原地操作），动笔前先回答两个问题：',
  '    ①这个指针指向"元素本身"还是"元素的下一格空位"？②移动和取值谁在前？',
  '    这两点写反任意一个，编译能过、样例却会整体错位（典型症状：输出全是 0/垃圾值，或顺序反了）。',
  '    ★ 实录：循环队列"队头入队 + 队尾出队"，入队后 rear 仍停在 0（从没写过的空位），',
  '    出队若先取 base[rear] 再减指针，每次都在读空位 → 全错；必须先移指针再取值。',
  '    写完用 3 个元素手动走一遍，把每一步的指针值和取出的元素写出来，与样例比对。',
  // ★ 2026-11-04 用户实测：题面第一行就写「组合提交代码，仅需要提交代码填空，
  //   不要把所有的都提交了，已经更新为 //pdsu-c1 类型，你应该提交 //pdsu-c1 ///pdsu-c1 形如此类」，
  //   模型还是交了整份程序 → 必错。这条必须是命令级的，不能被"顺手写个完整程序"盖过。
  '14. 题面若出现「组合提交 / 仅需要提交代码填空 / 不要把所有的都提交了 / 已经更新为 XXX 类型」，',
  '    这是硬性规定：先通读模板，把每一处标记（如 //pdsu-c1）找出来，只在这些标记之间写代码；',
  '    模板原有代码一个字都不要抄回去，更不要交整份程序（#include / main / 原有函数全部不要）。',
  '15. 一个空位 = 一对相同标记（标记 → 该空位的代码 → 同一个标记）。题面说"形如此类"或所有空位',
  '    共用同一个标记时，就按顺序连续输出多对，不要自己发明 c1/c2 编号，标记之间只放代码。',
].join('\n');

/**
 * ★ 提交形式自动识别（2026-11）：
 *   不再把"怎么交"写死成一种。三种形式：
 *     full     —— 完整程序（含 #include / main），原样提交；
 *     fill     —— 代码填空/组合提交：只交空位语句，标记从题面识别；
 *     function —— 只交指定函数/类定义（带签名），服务端模板补 include/main。
 *
 *   判定两级：启发式（零成本）→ 拿不准时让大模型自己读题面（一次轻量 JSON 分类调用）。
 */

const SUBMIT_MODES = ['full', 'fill', 'function'];

/**
 * 第一级：启发式判定提交形式。
 * 返回 { mode, confident, protocol, blanks, reason }。
 * confident=false 表示拿不准，值得再花一次模型调用确认。
 */
function heuristicSubmitMode(statement, template = '') {
  const s = String(statement || '');
  const tpl = String(template || '');

  // ★ 模板（服务端 <pre> 里那份）里的标记才是权威口径：题面正文常夹着
  //   「你应该提交 //pdsu-c1 … //pdsu-c1 形如此类」这样的**示例**，
  //   把示例一起数会把 1 个空位算成 2 个。模板里没有示例，可以按"成对次数/2"数。
  const protoTpl = tpl ? detectFillProtocol(tpl, { pairs: true }) : null;
  const protoStmt = detectFillProtocol(s, { pairs: false });
  const proto = (protoTpl && protoTpl.blanks > 0) ? protoTpl : protoStmt;

  // 交付形态一律由「服务端模板 / 题面里真实存在的标记」确定；
  // 题面措辞只用来识别「这题不是普通整程序题」，不再用来反推提交协议。
  const strong = strongFillHint(s);

  // ① 契约优先：服务端 <pre> 模板里的标记是机器可读的权威输入。
  //    扫到就直接定，不用中文措辞、不问模型、不猜，也不写死任何标记名。
  if (proto.blanks > 0) {
    const fromTpl = !!(protoTpl && protoTpl.blanks > 0);
    return {
      mode: 'fill', confident: true, protocol: proto, blanks: proto.blanks,
      via: fromTpl ? 'template' : 'statement-marker',
      reason: `${fromTpl ? '服务端模板' : '题面'}里有标记 ${proto.token}（${proto.blanks} 个空位）`,
    };
  }

  // ② 题面说了要填空，但模板和题面里都扫不到任何标记 = 契约读不到。
  //    零人工约束下**不猜**：不硬编码 //pdsu-c1、不数下划线/占位注释凑空位数、
  //    也不让模型编一个标记出来。猜错必然 CE/WA，跳过这题更便宜。
  if (strong || /组合提交|代码填空|补充代码|补全代码|完成下列/i.test(s)) {
    return {
      mode: 'unresolved', confident: false, protocol: null, blanks: 0,
      via: 'no-contract',
      reason: '题面要求代码填空，但服务端模板/题面里没有可识别的标记；未构造提交格式，跳过本题',
    };
  }

  // ③ 明确"只交函数 / 不需要 main / 代码会被插入" → 函数模式
  if (/只(?:需|需要)?提交[^。；\n]{0,15}(?:函数|类(?:定义)?|方法)|仅(?:需|需要)?提交[^。；\n]{0,15}(?:函数|类(?:定义)?|方法)|不(?:需|需要|必)包含[^。；\n]{0,10}main|不(?:需|需要)处理输入输出|代码(?:将|会被)插入|系统(?:会)?(?:自动)?提供[^。；\n]{0,12}main|无需[^。；\n]{0,8}main/i.test(s)) {
    return { mode: 'function', confident: false, protocol: null, blanks: 0, reason: '题面提到只需提交函数/模板由系统提供' };
  }

  // ④ 什么填空信号都没有 → 完整程序（最常见默认形态，不是"猜"）
  return { mode: 'full', confident: true, protocol: null, blanks: 0, via: 'heuristic', reason: '无填空信号，按完整程序提交' };
}

/**
 * 从一个标记 token 直接构造协议（LLM 报出标记但题面正则没扫到时用）。
 * ★ 必须过 markerTokenOfLine 的校验：模型有时会把题面里的中文占位注释
 *   （`/* 这里请补充 *\/`）当成"标记"报回来 —— 那玩意儿渲染出来必然提交失败。
 *   校验不过就返回 null，由调用方退回默认标记。
 */
function protocolFromToken(tok, blanks = 1) {
  const t = markerTokenOfLine(String(tok || '').trim());
  if (!t) return null;
  const inner = markerInner(t);
  const stem = markerStem(inner);
  const hasNum = !!stem && stem !== inner;
  const isBlock = t.startsWith('/*');
  const pattern = hasNum ? `${isBlock ? '/*' : '//'}${stem}%d${isBlock ? '*/' : ''}` : t;
  const n = Math.max(1, blanks | 0);
  const render = i => (pattern.includes('%d') ? pattern.replace(/%d/g, String(i)) : pattern);
  const tokens = [];
  for (let i = 1; i <= n; i++) tokens.push(render(i));
  return { style: 'marker', token: hasNum ? render(1) : t, pattern, blanks: n, tokens, render };
}

/** 第二级：让大模型读题面判断提交形式（只在启发式拿不准时才花这一次调用） */
const FORMAT_CLASSIFY_SYSTEM = [
  '你是 OJ 提交格式分析器。用户给你一道题的题面原文，你要判断这道题要求以什么形式提交代码。',
  '只允许三种答案：',
  '- full：提交一份完整可编译程序（含 #include 和 main()），从标准输入读、向标准输出写；',
  '- fill：代码填空/组合提交。题面给出了带标记（如 //pdsu-c1）的代码模板，只需提交标记空位内的语句，不能带函数签名/main/include；',
  '- function：只提交指定函数/类的实现（带函数签名与函数体），不需要 main 和 #include，评测系统模板会补；',
  '判断依据以题面原文为准：题面给了代码模板且有标记 → fill；题面说只需提交某函数 → function；',
  '题面描述了输入输出格式/样例输入输出且没给模板 → full。',
  '只输出一行 JSON（不要任何解释）：{"mode":"full 或 fill 或 function","blanks":数字,"marker":"题面标记原文","reason":"一句话"}',
  'mode=fill 时 blanks 填空位个数、marker 填题面里空位标记的原文（如 //pdsu-c1，没有就填空串）；',
  '其余情况 blanks 填 0、marker 填空串。',
].join('\n');

/** 解析格式分类回答（防御式：抓第一个 JSON 对象，字段逐个校验） */
function parseFormatClassify(text) {
  const m = String(text || '').match(/\{[\s\S]*?\}/);
  if (!m) return null;
  let j = null;
  try { j = JSON.parse(m[0]); } catch (e) { return null; }
  if (!j || !SUBMIT_MODES.includes(String(j.mode).toLowerCase())) return null;
  const blanks = parseInt(j.blanks, 10);
  return {
    mode: String(j.mode).toLowerCase(),
    blanks: Number.isFinite(blanks) && blanks > 0 ? blanks : (String(j.mode).toLowerCase() === 'fill' ? 1 : 0),
    marker: String(j.marker || '').trim(),
    reason: String(j.reason || '').slice(0, 120),
  };
}

/**
 * 提交形式总入口：服务端模板/题面里的标记 = 机器可读的契约。
 *   ① 扫到标记 → 直接定 fill（精确，不问模型、不用中文措辞）
 *   ② 题面说要填空却扫不到标记 → mode='unresolved'，上层跳过本题，绝不硬猜
 *   ③ 其余（function/full）属语义判断，交给一次结构化模型分类
 * 返回 { mode, via, reason, blanks, protocol }；mode ∈ full | fill | function | unresolved。
 */
async function analyzeSubmissionFormat(statement, { llmClient = null, template = '' } = {}) {
  const h = heuristicSubmitMode(statement, template);

  // 契约读不到 → 直接判 unresolved：不问模型编标记、不硬编码默认标记。
  // 上层据此跳过本题、写日志、下轮自动重试；绝不产生无效提交。
  if (h.mode === 'unresolved') return Object.assign({ via: 'no-contract' }, h);
  // 模板/题面已精确定下（fill 有真实标记，或 full 无任何填空信号）→ 不花模型调用
  if (h.confident) return Object.assign({ via: h.via || 'template' }, h);
  if (!llmClient || !llmClient.baseUrl || !llmClient.model) {
    return Object.assign({ via: 'heuristic(无模型客户端)' }, h);
  }

  // 启发式拿不准：让模型读一遍题面（题面截断，分类用不了太长）
  try {
    const res = await llmClient.chat({
      system: FORMAT_CLASSIFY_SYSTEM,
      user: '===== 题面原文 =====\n' + String(statement || '').slice(0, 12000),
    });
    const c = parseFormatClassify(res.text || res.code || '');
    if (!c) return Object.assign({ via: 'heuristic(模型分类没解析出 JSON)' }, h);

    if (c.mode === 'fill') {
      // 只能用模板/题面里**实际存在**的标记构造协议。模型报的 marker 必须在原文里
      // 原样找得到；凭空编一个（哪怕是 //pdsu-c1）一律不接受 → 跳过本题。
      const inTpl = template ? detectFillProtocol(template, { pairs: true }) : null;
      const inStmt = detectFillProtocol(statement);
      let proto = (inTpl && inTpl.blanks > 0) ? inTpl
        : (inStmt.blanks > 0 && inStmt.style === 'marker' ? inStmt : null);
      if (!proto && c.marker
        && (String(template || '').includes(c.marker) || String(statement || '').includes(c.marker))) {
        proto = protocolFromToken(c.marker, c.blanks || 1);
      }
      if (!proto) {
        return {
          mode: 'unresolved', confident: false, protocol: null, blanks: 0,
          via: 'no-contract',
          reason: '模型判定为填空，但模板/题面里找不到可识别的标记；未构造提交格式，跳过本题',
        };
      }
      return { mode: 'fill', via: 'llm', confident: true, blanks: proto.blanks, protocol: proto, reason: c.reason || '模型判定为代码填空' };
    }
    // 不再用中文措辞正则否决模型的语义判断；full/function 由模型定，
    // 填空题的「标记与空位数」仍只认模板/题面里的原文。
    return {
      mode: c.mode, via: 'llm', confident: true, blanks: 0,
      protocol: null, reason: c.reason || `模型判定为${c.mode === 'function' ? '函数提交' : '完整程序'}`,
    };
  } catch (e) {
    return Object.assign({ via: `heuristic(模型分类失败:${String(e && e.message || e).slice(0, 60)})` }, h);
  }
}

/** 只交函数模式的 system */
const FUNCTION_SYSTEM = [
  '你是竞赛程序设计助手。这道题的评测模板由系统提供（已含 #include、using namespace 和 main()），',
  '你只需要提交题目要求的函数/类实现本身。',
  '硬约束：',
  '1. 只输出一个 ```cpp 代码块，块内是函数/类的完整定义（带函数签名、带花括号函数体）；',
  '2. 绝对不要写 main()、#include、using namespace std（模板里已经有了）；',
  '3. 函数名、参数类型、返回类型必须与题面给出的声明逐字一致；',
  '4. 严格按题面的题目描述来写，写完拿样例在心里推演一遍；',
  '5. 题面里若还有别的函数调用你的实现，先看清调用处各个实参是什么再动手，别把主串/模式串搞反；',
  '6. 输出顺序/大小写/分隔符严格照题面的输出说明与样例输出，别凭习惯；',
  '7. 不要输出任何解释文字。',
].join('\n');

/** 只交函数模式的 user 提示词 */
function buildFunctionUserPrompt({ statement, label, pid, cid, base, language = 'C++', extra = '' }) {
  const parts = [];
  parts.push(`题目：${label || ''}（cid=${cid}, pid=${pid}）`);
  if (base) parts.push(`来源：${base}${SITE.endpoints.problem}?cid=${cid}&pid=${pid}`);
  parts.push(`目标语言：${language}`);
  parts.push('题型：**函数提交**。评测系统模板会补 #include 与 main()，你只提交需要的函数/类定义。');
  parts.push('');
  parts.push('===== 题面原文 =====');
  parts.push(statement || '(没有取到题面)');
  const sampleBlock = renderSampleBlock(statement);
  if (sampleBlock) parts.push(sampleBlock);
  if (extra) {
    parts.push('');
    parts.push('===== 额外要求 =====');
    parts.push(extra);
  }
  parts.push('');
  parts.push('请直接给出函数/类定义（一个 ```cpp 代码块，不要 main、不要 #include）。');
  return parts.join('\n');
}

module.exports = {
  LlmClient, extractCode, guessLanguage, buildUserPrompt,
  DEFAULT_SYSTEM, FILL_SYSTEM, FUNCTION_SYSTEM,
  detectFillTask, parseFillAnswer, buildFillSubmission, buildFillUserPrompt,
  looksLikeStub, stripFunctionShells,
  countStatementBlanks, looksLikeTemplatePart,
  detectFillProtocol, markerTokenOfLine, markerStem, markerInner, protocolFromToken,
  strongFillHint, extractSubmitHint, STRONG_FILL_RE, markerPairs, squash,
  heuristicSubmitMode, analyzeSubmissionFormat, parseFormatClassify,
  buildFunctionUserPrompt, FORMAT_CLASSIFY_SYSTEM, SUBMIT_MODES,
  extractSamples, renderSampleBlock,
  composeFullProgram, normalizeSampleOutput, extractRunOutput,
  SAMPLE_CHECK_SYSTEM, buildSampleCheckPrompt,
  funcNameOf, collectFuncNames, collectTypeNames, undefinedCalls, missingFuncDefs,
  stripMarkerLines,
};
