#!/usr/bin/env node
'use strict';
const { DEFAULT_OJ_BASE } = require('./lib/config');
/**
 * submit_all.js —— HUSTOJ 批量提交 + 判决轮询（命令行入口）
 *
 * 逻辑全部复用 lib/ojcore.js（与桌面版 electron/ 同一份实现），
 * 本文件只负责：解析参数 → 打印计划 → 把核心事件渲染成终端输出 → 退出码。
 *
 * 已验证的事实依据：
 *   · 判决码在 status.php 隐藏 span 的 result 属性里；拿单元格文本 parseInt 会恒为 NaN
 *     （旧版脚本的根因：永远认为“还在判题”，12 轮轮询全部空跑）。
 *   · **源码提交口径 = 明文直接传（raw），不是 base64。**
 *     实测 2026-09-30：用 base64 提交时 showsource.php 取回的"源码"就是那串 base64 文本本身，
 *     服务端已不再解码，交给编译器直接编译必然编译错误；改 raw 后库里存的是正常源码。
 *     （浏览器表单的 JS 里虽然还有 encode64(utf16to8(source))，但服务端已不认那一层。）
 *   · 本站未登录时 submit.php 固定返回 500(0字节)，故必须先预检。
 *
 * 用法：
 *   node submit_all.js --sid=<PHPSESSID> [--cid=3071] [--problems=D:3,E:4]
 *   node submit_all.js --sid=<PHPSESSID> --dry-run
 */

const fs = require('fs');
const path = require('path');
const { parseArgs } = require('util');
const core = require('./lib/ojcore');
const cookies = require('./lib/cookies');
const { LlmClient, DEFAULT_SYSTEM } = require('./lib/llm');

/**
 * 大模型凭据解析：只从环境变量读，绝不落盘、绝不打印。
 * 优先本项目专用变量 LLM_*；没设时回退到机器里已有的 DEEPSEEK_API_KEY / GLM_API_KEY。
 * （这两个名字是数学建模项目里用的，本工具原来不认它们，所以 --solve 一直没接上。）
 */
function resolveLlm() {
  const mk = (base, key, model, from) => ({ base, key, model, from });
  const explicitBase = process.env.LLM_BASE_URL;
  const explicitModel = process.env.LLM_MODEL;
  if (process.env.LLM_API_KEY) {
    return mk(explicitBase || 'https://api.deepseek.com', process.env.LLM_API_KEY,
      explicitModel || 'deepseek-flash', 'LLM_API_KEY');
  }
  if (process.env.DEEPSEEK_API_KEY) {
    return mk(explicitBase || 'https://api.deepseek.com', process.env.DEEPSEEK_API_KEY,
      explicitModel || 'deepseek-flash', 'DEEPSEEK_API_KEY');
  }
  if (process.env.GLM_API_KEY) {
    return mk(explicitBase || 'https://open.bigmodel.cn/api/paas/v4', process.env.GLM_API_KEY,
      explicitModel || 'glm-4-plus', 'GLM_API_KEY');
  }
  return mk(explicitBase || 'https://api.deepseek.com', '',
    explicitModel || 'deepseek-flash', '(未配置任何 Key)');
}
const LLM = resolveLlm();

const DEFAULTS = {
  base: DEFAULT_OJ_BASE,
  cid: 3071,
  user: '',
  problems: 'D:3,E:4,F:5,G:6,H:7,I:8,J:9,K:10',
  dir: __dirname,
  'source-encoding': 'raw',
  'fill-mode': 'auto',
  language: 1,
  'submit-gap': 2500,
  timeout: 120,
  poll: 3000,
  retry: 2,
  'dry-run': false,
  // AI 出题解
  solve: false,
  'api-base': LLM.base,
  'api-key': LLM.key,
  'api-model': LLM.model,
  'api-timeout': 180,
  temperature: 0.2,
  'max-tokens': 8192,
  'auto-retry': 2,
  'skip-statement': false,
  'prompt-extra': '',
};

const OPTIONS = {
  base: { type: 'string' }, cid: { type: 'string' }, sid: { type: 'string' },
  user: { type: 'string' }, problems: { type: 'string' }, dir: { type: 'string' },
  'source-encoding': { type: 'string' }, language: { type: 'string' },
  'submit-gap': { type: 'string' }, timeout: { type: 'string' },
  poll: { type: 'string' }, retry: { type: 'string' },
  'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  'no-skip-ac': { type: 'boolean' },
  solve: { type: 'boolean' },
  'api-base': { type: 'string' }, 'api-key': { type: 'string' }, 'api-model': { type: 'string' },
  'api-timeout': { type: 'string' }, temperature: { type: 'string' }, 'max-tokens': { type: 'string' },
  'auto-retry': { type: 'string' }, 'skip-statement': { type: 'boolean' },
  'prompt-extra': { type: 'string' },
  'contest-password': { type: 'string' },
  'test-llm': { type: 'boolean' },
  'grab-sid': { type: 'boolean' },
  'list-contests': { type: 'boolean' },
};

const C = process.stdout.isTTY
  ? { r: '\x1b[31m', g: '\x1b[32m', y: '\x1b[33m', c: '\x1b[36m', d: '\x1b[90m', b: '\x1b[1m', x: '\x1b[0m' }
  : { r: '', g: '', y: '', c: '', d: '', b: '', x: '' };

function vwidth(s) {
  let w = 0;
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    w += (cp >= 0x1100 && (
      cp <= 0x115f || cp === 0x2329 || cp === 0x232a ||
      (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) ||
      (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1faff) || (cp >= 0x20000 && cp <= 0x3fffd)
    )) ? 2 : 1;
  }
  return w;
}
const pad = (s, w, align) => {
  const gap = Math.max(0, w - vwidth(s));
  return align === 'right' ? ' '.repeat(gap) + s : s + ' '.repeat(gap);
};
function table(headers, rows, aligns = []) {
  const widths = headers.map((h, i) => Math.max(vwidth(h), ...rows.map(r => vwidth(r[i] ?? ''))));
  const line = cells => cells.map((c, i) => pad(String(c ?? ''), widths[i], aligns[i])).join('  ');
  return [C.b + line(headers) + C.x, widths.map(w => '─'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}
const color = code => code === core.AC ? C.g : (code === null || code === undefined) ? C.d : C.r;

/**
 * 占位题解体检：本地源码模式下，绝不能把「请替换」空壳交上去（必 WA）。
 * 只认两类铁证，避免误伤合法的极短正解：
 *   1) 源码里明写「占位 / 请替换 / placeholder / replace me」；
 *   2) 去掉注释与空白后正好是 puts("0") 空壳模板（sol_F~K.cpp 那种 99B 文件）。
 */
function placeholderReason(src) {
  const text = String(src == null ? '' : src);
  if (/(占位|请替换|placeholder|replace\s*me|fill\s*me)/i.test(text)) return '含「占位/请替换」字样';
  const code = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/#\s*include[^\n]*/g, '')
    .replace(/\s+/g, '');
  if (!code) return '去注释后为空';
  if (/^intmain\(\)\{(puts|printf)\(\s*"0"\s*\);?(return0;?)?\}$/.test(code)) return '仅输出 0 的空壳';
  return null;
}

function parseProblems(spec) {
  return spec.split(',').map(s => s.trim()).filter(Boolean).map(item => {
    const m = item.match(/^([A-Za-z]+)\s*:\s*(-?\d+)$/);
    if (m) return { label: m[1].toUpperCase(), pid: parseInt(m[2], 10) };
    // 纯字母：按站点惯例 题号 = 字母序号 - 1（本站 D=3 … K=10）
    if (/^[A-Za-z]+$/.test(item)) {
      const l = item.toUpperCase();
      return { label: l, pid: l.charCodeAt(0) - 64 };
    }
    const n = parseInt(item, 10);
    if (Number.isNaN(n)) throw new Error(`无法解析题目项: ${item}`);
    return { label: String.fromCharCode(64 + n), pid: n };
  });
}

/** 交互式读一行密码：TTY 下不回显；非 TTY 退化为明文读一行 */
function askHidden(prompt) {
  return new Promise(resolve => {
    const stdin = process.stdin;
    if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
      // 非交互环境：读一行（管道/重定向）
      let buf = '';
      const onData = d => {
        buf += d.toString('utf8');
        const nl = buf.indexOf('\n');
        if (nl >= 0) {
          stdin.removeListener('data', onData);
          stdin.pause();
          resolve(buf.slice(0, nl).replace(/\r$/, ''));
        }
      };
      stdin.resume();
      stdin.on('data', onData);
      return;
    }
    process.stdout.write(prompt);
    let buf = '';
    const onData = ch => {
      const s = ch.toString('utf8');
      if (s === '\r' || s === '\n' || s === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(buf);
        return;
      }
      if (s === '\u0003') {   // Ctrl+C
        stdin.setRawMode(false);
        process.stdout.write('\n');
        process.exit(130);
      }
      if (s === '\u007f' || s === '\b') { buf = buf.slice(0, -1); return; }
      buf += s;
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    stdin.on('data', onData);
  });
}

/** 列作业/比赛（方便找到要填的 cid） */
async function listContests(cfg, pages = 2) {
  const client = new core.OjClient({ base: cfg.base, sid: cfg.sid || '', cid: 0, retry: 1 });
  console.log(`${C.b}══ 作业 / 比赛列表（${cfg.base}/contest.php）══${C.x}`);
  const r = await core.fetchContests(client, { pages });
  if (!r.ok) { console.error(`${C.r}读取失败：${r.error}${C.x}`); return 2; }

  const order = { running: 0, pending: 1, other: 2, ended: 3 };
  const sorted = [...r.contests].sort((a, b) => (order[a.status] - order[b.status]) || (b.cid - a.cid));
  console.log(table(
    ['cid', '状态', '可见性', '名称'],
    sorted.map(c => [
      String(c.cid),
      c.status === 'running' ? `运行中${c.remain ? ' 剩' + c.remain : ''}`
        : c.status === 'pending' ? '未开始' : c.statusText || '其它',
      c.private ? '私有' : '公开',
      c.name,
    ]),
    ['right', 'left', 'left', 'left'],
  ));
  const running = sorted.filter(c => c.status === 'running');
  console.log(`\n${C.g}进行中的作业 ${running.length} 个${C.x}（私有作业需要你的账号已在名单里，否则题面显示 Not Invited!）`);
  console.log(`${C.d}用法：node submit_all.js --cid=<上面的 cid> --solve …${C.x}`);
  console.log(`${C.d}桌面版更省事：点“选择作业…”直接从列表里挑。${C.x}`);
  return 0;
}

/** 从本机浏览器自动抓 PHPSESSID */
async function grabSid(cfg) {
  const host = new URL(cfg.base).hostname;
  console.log(`${C.b}══ 从本机浏览器抓取 PHPSESSID ══${C.x}`);
  console.log(`目标站点: ${cfg.base}   域名: ${host}   Cookie 名: PHPSESSID`);

  const installed = cookies.listInstalledBrowsers();
  if (!installed.length) {
    console.log(`${C.y}没发现 Chromium 系浏览器（Chrome/Edge/Brave/Vivaldi/360/QQ 等）。${C.x}`);
    console.log(`${C.d}改用桌面版的「浏览器登录」窗口，或手动粘贴 SID。${C.x}`);
    return 2;
  }
  console.log(`发现的浏览器: ${installed.map(b => `${b.name}(${b.profiles.join('/')})`).join('  ')}\n`);

  const r = await cookies.grabCookie(host, 'PHPSESSID');
  for (const a of r.attempts) {
    console.log(`  ${a.ok ? '·' : '✗'} ${a.browser}${a.profile ? '/' + a.profile : ''}: ` +
      (a.ok ? `${a.how}，命中 ${a.hits} 条` : a.error));
  }

  const usable = r.found.filter(f => f.value && !f.expired);
  const appBound = r.found.filter(f => f.appBound);

  if (usable.length) {
    console.log(`\n${C.g}✓ 找到可用的 PHPSESSID：${usable.length} 条${C.x}`);
    for (const f of usable) {
      const masked = f.value.length > 10 ? f.value.slice(0, 6) + '…' + f.value.slice(-4) : f.value;
      console.log(`  [${f.browser}/${f.profile}] ${f.method}  值 ${masked}（${f.value.length} 字符）  过期 ${f.expires || '会话'}`);
    }
    console.log(`\n${C.b}可直接使用（上面列表里给出的即完整值；出于安全不在日志打印完整 SID）${C.x}`);
    console.log(`${C.d}例：node submit_all.js --sid=<PHPSESSID> --solve ...${C.x}`);
    return 0;
  }

  if (appBound.length) {
    console.log(`\n${C.y}找到 ${appBound.length} 条 PHPSESSID，但都是 v20（App-Bound 加密）解不开。${C.x}`);
    console.log(`${C.d}Chrome 127+ / Edge 新版把 cookie 密钥交给绑定浏览器可执行文件的安全服务保管，`);
    console.log(`那不是 DPAPI 能碰的；绕过它需要 SYSTEM 权限去碰该服务，本工具不做这种事。${C.x}`);
    console.log(`\n${C.b}替代方案：${C.x}`);
    console.log(`  1) 用桌面版的「浏览器登录」窗口登录一次，自动取 SID（任何浏览器加密方式都不影响）`);
    console.log(`  2) 或浏览器里 F12 → Application → Cookies 手动复制 PHPSESSID`);
    return 2;
  }

  const locked = r.attempts.filter(a => /独占锁定/.test(a.error || ''));
  console.log(`\n${C.y}没找到 ${host} 的 PHPSESSID。${C.x}`);
  if (locked.length) console.log(`${C.d}提示：${locked.map(a => a.browser).join('/')} 正在运行并独占锁定了 cookie 库，完全退出后再试。${C.x}`);
  console.log(`${C.d}也可能你是在别的浏览器里登录的，或该会话已过期。${C.x}`);
  console.log(`  用桌面版的「浏览器登录」窗口最省事。`);
  return 2;
}
/** 只测大模型连通性 */
async function testLlm(cfg) {
  const base = cfg['api-base'];
  const model = cfg['api-model'];
  const key = cfg['api-key'];
  console.log(`${C.b}══ 大模型连通性测试 ══${C.x}`);
  console.log(`base_url : ${base}`);
  console.log(`model    : ${model}`);
  console.log(`api_key  : ${key ? key.slice(0, 6) + '…' + key.slice(-4) + ` (${key.length} 字符)` : `${C.y}(未填，将不带 Authorization 头)${C.x}`}`);

  const client = new LlmClient({
    baseUrl: base, apiKey: key, model,
    timeoutMs: parseInt(cfg['api-timeout'], 10) * 1000,
    retry: parseInt(cfg.retry, 10),
    temperature: 0,
    maxTokens: 256,
  });
  console.log(`endpoint : ${client.endpoint}`);
  console.log(`\n${C.d}发一个 1+1 的小请求…${C.x}`);

  const t0 = Date.now();
  try {
    const r = await client.chat({
      system: DEFAULT_SYSTEM,
      user: '写一个 C++ 程序，读入两个整数输出它们的和。只给代码。',
    });
    const ms = Date.now() - t0;
    console.log(`\n${C.g}✓ 调用成功${C.x}  ${ms}ms`);
    console.log(`  回答长度: ${r.text.length} 字符，抽出代码 ${r.code.length} 字符`);
    if (r.usage) console.log(`  token: prompt=${r.usage.prompt_tokens} completion=${r.usage.completion_tokens} total=${r.usage.total_tokens}`);
    console.log(`  finish_reason: ${r.finishReason}`);
    console.log(`\n${C.b}抽出的代码（前 400 字符）:${C.x}`);
    console.log(r.code.slice(0, 400).split('\n').map(l => '  ' + l).join('\n'));
    if (!/int\s+main|#include/.test(r.code)) {
      console.log(`\n${C.y}⚠ 抽出的内容不太像 C++ 源码，检查一下模型是否听话${C.x}`);
    }
    return 0;
  } catch (e) {
    console.error(`\n${C.r}✗ 调用失败${C.x}  ${Date.now() - t0}ms`);
    console.error(`  ${e.message}`);
    if (e.status === 404) console.error(`  ${C.d}提示：base_url 只写到域名或 /v1 即可，程序会自动补 /chat/completions${C.x}`);
    if (e.status === 401) console.error(`  ${C.d}提示：检查 API Key 是否正确、是否已过期${C.x}`);
    return 2;
  }
}

function printHelp() {
  console.log(`HUSTOJ 批量提交 + 判决轮询（命令行）

用法:
  node submit_all.js --sid=<PHPSESSID> [选项]
  node submit_all.js --sid=<PHPSESSID> --solve          # AI 出题解并提交（不再需要源码文件）
  node submit_all.js --test-llm                         # 只测大模型 API 连通性

OJ 参数:
  --sid=<v>              PHPSESSID（必填；或环境变量 OJ_SID）
  --cid=<n>              作业/比赛 id（用 --list-contests 查，或桌面版点“选择作业…”）
  --contest-password=<v> 私有作业的密码（也可用环境变量 OJ_CONTEST_PASSWORD；
                         交互终端下若检测到需要密码会直接问你）
  --base=<url>           站点根（默认 ${DEFAULTS.base}）
  --problems=<list>      题目表，如 "D:3,E:4" 或 "C,D,E"（默认 ${DEFAULTS.problems}）
  --source-encoding=<m>  raw（默认，本站服务端已不解 base64）| base64
  --fill-mode=<m>        auto（默认：无标记时按题面标记包一层，识别不到退回 //pdsu-c1）| none（原样发，排查用）
  --language=<n>         语言 id（默认 1）
  --submit-gap=<时间>    两次提交间隔：5分20秒 / 5m20s / 5:20 / 2500(纯数字=毫秒)
                          默认 ${core.formatInterval(DEFAULTS['submit-gap'])}
  --timeout=<s>          单轮等判决上限（默认 ${DEFAULTS.timeout}）
  --poll=<ms>            轮询间隔（默认 ${DEFAULTS.poll}）
  --retry=<n>            网络/5xx 重试次数（默认 ${DEFAULTS.retry}）
  --dry-run              只预检 + 列计划，不提交

AI 出题解（--solve）:
  --api-base=<url>       OpenAI 兼容接口的 base_url（默认 ${DEFAULTS['api-base']}）
  --api-key=<key>        API Key（留空则回退 LLM_API_KEY / DEEPSEEK_API_KEY / GLM_API_KEY）
  --api-model=<name>     模型名（默认 ${DEFAULTS['api-model']}）
  --api-timeout=<s>      单次模型请求超时（默认 ${DEFAULTS['api-timeout']}）
  --temperature=<n>      采样温度（默认 ${DEFAULTS.temperature}）
  --max-tokens=<n>       最大生成 token（默认 ${DEFAULTS['max-tokens']}）
  --auto-retry=<n>       未通过时把判决反馈回模型重生成并重交，最多 n 次（默认 ${DEFAULTS['auto-retry']}）
  --skip-statement       不抓题面，直接盲写
  --prompt-extra=<text>  追加到提示词的自定义要求

文件模式（不加 --solve 时）:
  --dir=<path>           源码目录（文件名约定 sol_<字母>.cpp）

其它:
  --list-contests        列出作业/比赛（找 cid 用，不需要登录）
  --grab-sid             从本机浏览器自动读取 PHPSESSID（不解密时给出替代方案）
  --test-llm             只测模型连通性，不碰 OJ
  -h, --help             显示帮助

退出码: 0 全部通过 | 1 有未通过 | 2 致命错误（未登录/比赛不可访问/源码缺失/模型不可用）
`);
}

async function main() {
  let firstSubmitDone = false;
  let argv;
  try {
    argv = parseArgs({ options: OPTIONS, allowPositionals: false }).values;
  } catch (e) {
    console.error(`${C.r}参数错误：${e.message}${C.x}`);
    console.error('用 --help 看用法');
    process.exit(2);
  }
  if (argv.help) { printHelp(); return; }

  const cfg = Object.assign({}, DEFAULTS, argv);

  // 只测模型连通性：不需要 OJ 会话，先于 SID 校验
  if (cfg['test-llm']) { process.exit(await testLlm(cfg)); }
  // 自动抓 SID：同样不需要已有会话
  if (cfg['grab-sid']) { process.exit(await grabSid(cfg)); }
  // 列作业列表：不需要会话
  if (cfg['list-contests']) { process.exit(await listContests(cfg, 2)); }

  const sid = argv.sid || process.env.OJ_SID || '';
  if (!sid) {
    console.error(`${C.r}缺少 PHPSESSID${C.x}：请加 --sid=<PHPSESSID> 或设置环境变量 OJ_SID。`);
    console.error(`${C.d}浏览器登录 OJ 后：F12 → Application → Cookies → 复制 PHPSESSID 的值${C.x}`);
    process.exit(2);
  }
  if (cfg['source-encoding'] !== 'base64' && cfg['source-encoding'] !== 'raw') {
    console.error(`${C.r}--source-encoding 只能是 base64 或 raw${C.x}`);
    process.exit(2);
  }

  // 只测模型，不碰 OJ
  const cid = parseInt(cfg.cid, 10);
  const language = parseInt(cfg.language, 10);
  // 支持「5分20秒 / 5m20s / 5:20」，纯数字仍按毫秒（旧配置零破坏）
  const parsedGap = core.parseIntervalMs(cfg['submit-gap']);
  const submitGap = core.normalizeGapMs(parsedGap === null ? DEFAULTS['submit-gap'] : parsedGap, DEFAULTS['submit-gap']);
  const pollInterval = parseInt(cfg.poll, 10);
  const timeoutSec = parseInt(cfg.timeout, 10);
  const retry = parseInt(cfg.retry, 10);
  const autoRetry = parseInt(cfg['auto-retry'], 10) || 0;

  const solveMode = !!cfg.solve;

  // AI 模式下不能再要求 SID 之外的本地文件
  if (!solveMode && !fs.existsSync(cfg.dir)) {
    console.error(`${C.r}源码目录不存在：${cfg.dir}${C.x}`);
    process.exit(2);
  }
  if (solveMode && !cfg['api-base']) {
    console.error(`${C.r}--solve 需要 --api-base（大模型接口地址）${C.x}`);
    process.exit(2);
  }

  const targets = parseProblems(cfg.problems).map(t => ({
    label: t.label, pid: t.pid, file: path.join(cfg.dir, `sol_${t.label}.cpp`),
  }));

  console.log(`${C.b}══ HUSTOJ 批量提交 ══${C.x}`);
  console.log(`站点 ${cfg.base}   比赛 cid=${cid}   语言 ${language}   源码编码 ${cfg['source-encoding']}`);
  if (solveMode) {
    console.log(`源码来源 ${C.c}AI 生成${C.x}   模型 ${cfg['api-model']} @ ${cfg['api-base']}` +
      `   题面 ${cfg['skip-statement'] ? '跳过(盲写)' : '抓 problem.php'}` +
      `   失败重试 ${autoRetry} 次`);
  } else {
    console.log(`源码来源 ${C.c}本地文件${C.x}   目录 ${cfg.dir}`);
  }

  console.log(table(
    solveMode ? ['题', 'pid', '源码来源', '题面'] : ['题', 'pid', '源码文件', '状态'],
    targets.map(t => solveMode
      ? [t.label, String(t.pid), 'AI 生成', cfg['skip-statement'] ? '跳过' : `problem.php?pid=${t.pid}`]
      : [t.label, String(t.pid), path.basename(t.file),
        fs.existsSync(t.file) ? `就绪 ${fs.statSync(t.file).size}B` : '缺失']),
    ['left', 'right', 'left', 'right'],
  ));

  if (!solveMode) {
    const missing = targets.filter(t => !fs.existsSync(t.file));
    if (missing.length) {
      console.error(`\n${C.r}以下源码文件不存在，请先生成/放置后再跑：${C.x}`);
      for (const t of missing) console.error(`  ${t.file}`);
      console.error(`${C.d}或者用 --solve 让 AI 现场出题解。${C.x}`);
      process.exit(2);
    }
    // 占位空壳拦截：这些文件存在但内容是 puts("0")，交上去必 WA。
    const placeholders = [];
    for (const t of targets) {
      const reason = placeholderReason(fs.readFileSync(t.file, 'utf8'));
      if (reason) placeholders.push(`${t.label} (${path.basename(t.file)})：${reason}`);
    }
    if (placeholders.length) {
      console.error(`\n${C.r}以下源码是占位空壳，已拒绝提交（提交只会得到 WA）：${C.x}`);
      for (const p of placeholders) console.error(`  ${p}`);
      console.error(`${C.d}请换成真实题解，或改用 --solve 让 AI 现场生成。${C.x}`);
      process.exit(2);
    }
  }

  // 私有作业需要密码时：命令行给 --contest-password，或交互式问一次
  let contestPassword = cfg['contest-password'] || process.env.OJ_CONTEST_PASSWORD || '';
  if (!contestPassword && !cfg['dry-run'] && process.stdin.isTTY) {
    const need = await core.checkContest(new core.OjClient({ base: cfg.base, sid, cid, retry: 1 }), cid);
    if (need.needsPassword) {
      contestPassword = await askHidden(`作业 cid=${cid} 需要密码（直接回车跳过）：`);
      if (contestPassword) console.log(`${C.g}✓ 已读取密码（${contestPassword.length} 字符）${C.x}`);
      else console.log(`${C.y}未输入密码，题面与提交会被拒。${C.x}`);
    }
  }

  // AI 模式：先建好模型客户端（配置错误尽早暴露，别等预检完才发现）
  let llmClient = null;
  if (solveMode) {
    llmClient = new LlmClient({
      baseUrl: cfg['api-base'],
      apiKey: cfg['api-key'],
      model: cfg['api-model'],
      timeoutMs: parseInt(cfg['api-timeout'], 10) * 1000,
      retry,
      temperature: parseFloat(cfg.temperature),
      maxTokens: parseInt(cfg['max-tokens'], 10),
    });
    console.log(`${C.d}模型接口 ${llmClient.endpoint}${cfg['api-key'] ? '' : '（未带 API Key）'}${C.x}`);
  }

  const res = await core.runBatch({
    base: cfg.base, sid, cid, user: cfg.user, targets,
    language, sourceEncoding: cfg['source-encoding'],
    submitGap, pollInterval, timeoutSec, retry, autoRetry,
    languageName: 'C++',
    promptExtra: cfg['prompt-extra'],
    contestPassword,
    fillMode: cfg['fill-mode'],
    dryRun: !!cfg['dry-run'],
    skipAc: !cfg['no-skip-ac'],
    obtainSource: solveMode
      ? (t, ctx) => core.solveWithLlm(t, Object.assign({}, ctx, {
        llmClient,
        contestPassword,
        statementMode: cfg['skip-statement'] ? 'skip' : 'fetch',
        onDelta: null,   // CLI 不逐字打印，避免刷屏
      }))
      : async t => fs.promises.readFile(t.file, 'utf8'),
  }, ev => {
    switch (ev.type) {
      case 'preflight': {
        console.log(`\n${C.b}── 预检 ──${C.x}`);
        for (const it of ev.items) {
          console.log(`  ${it.ok ? `${C.g}✓${C.x}` : `${C.r}✗${C.x}`} ${pad(it.label, 12)} ${it.detail}`);
        }
        break;
      }
      case 'baseline':
        console.log(`\n基线：状态页已有 ${ev.count} 条提交（最大 id ${ev.maxId ?? '-'}）`);
        break;
      case 'statement': {
        const t = ev.target || {};
        if (ev.phase === 'fetch') { process.stdout.write(`  ${C.d}取题面 ${t.label}…${C.x}`); break; }
        if (ev.phase === 'unlock') {
          process.stdout.write(`\r  ${ev.ok ? `${C.g}✓${C.x}` : `${C.r}✗${C.x}`} 作业密码解锁：${ev.ok ? '成功' : ev.error}\n`);
          if (ev.ok) process.stdout.write(`  ${C.d}重取题面 ${t.label}…${C.x}`);
          break;
        }
        if (ev.ok) process.stdout.write(`\r  ${C.g}✓${C.x} 题面 ${pad(t.label, 2)} ${String(ev.chars).padStart(5)} 字  ${C.d}${ev.source}${C.x}\n`);
        else process.stdout.write(`\r  ${C.y}⚠${C.x} 题面 ${pad(t.label, 2)} 未取到：${ev.reason}${C.x}\n`);
        break;
      }
      case 'solve': {
        const t = ev.target || {};
        if (ev.phase === 'format') {
          const modeName = ev.mode === 'fill' ? '代码填空' : (ev.mode === 'function' ? '只交函数' : '完整程序');
          const via = ev.via && ev.via.startsWith('heuristic') ? '本地规则' : 'AI读题';
          console.log(`  ${C.d}· 提交形式 ${pad(t.label, 2)} ${modeName}（${via}${ev.reason ? '：' + ev.reason : ''}）${ev.mode === 'fill' ? ` ${ev.blanks || '?'}空位 标记=${ev.marker || '未知'}` : ''}${C.x}`);
        }
        if (ev.phase === 'start') process.stdout.write(`  ${C.d}生成 ${t.label}…${C.x}`);
        else if (ev.phase === 'dupsame') console.log(`  ${C.y}⚠${C.x} ${pad(t.label, 2)} 重试代码与上一版完全相同，已加码要求重写`);
        else if (ev.phase === 'fallback') process.stdout.write(`\r  ${C.y}⚠${C.x} 流式失败(${ev.error})，改用非流式…`);
        else if (ev.phase === 'samplecheck-start') process.stdout.write(`\r  ${C.d}试跑 ${pad(t.label, 2)} 按样例跑一遍…${C.x}`);
        else if (ev.phase === 'samplecheck-skip') console.log(`  ${C.d}· 样例试跑跳过（${ev.error}）${C.x}`);
        else if (ev.phase === 'samplecheck') {
          if (ev.ok) console.log(`\r  ${C.g}✓${C.x} 样例试跑 ${pad(t.label, 2)} 输出与样例逐字符一致${' '.repeat(12)}`);
          else {
            console.log(`\r  ${C.r}✗${C.x} 样例试跑 ${pad(t.label, 2)} 输出不一致 → 打回重做${' '.repeat(6)}`);
            console.log(`     ${C.d}实际：${String(ev.got || '(空)').split('\n').slice(0, 4).join(' ⏎ ').slice(0, 150)}${C.x}`);
            console.log(`     ${C.d}期望：${String(ev.want || '(空)').split('\n').slice(0, 4).join(' ⏎ ').slice(0, 150)}${C.x}`);
          }
        }
        else if (ev.phase === 'done') {
          const tok = ev.usage ? ` ${C.d}tokens ${ev.usage.total_tokens}${C.x}` : '';
          process.stdout.write(`\r  ${C.g}✓${C.x} 生成 ${pad(t.label, 2)} ${String(ev.codeChars).padStart(5)} 字符  ${ev.llmMs}ms${tok}\n`);
        }
        break;
      }
      case 'retry':
        console.log(`\n${C.y}── 第 ${ev.attempt} 轮重试 ──${C.x}  ${ev.labels.map(l => `${l}(${ev.verdicts[l]})`).join(', ')} 把判决反馈回模型重新生成`);
        break;
      case 'cedetail': {
        const t = ev.target || {};
        if (ev.ok) {
          const first = String(ev.detail || '').split('\n').filter(Boolean).slice(0, 2).join(' ⏎ ').replace(/\s+/g, ' ').slice(0, 140);
          console.log(`  ${C.y}·${C.x} 取到 ${pad(t.label, 2)} 的编译器原文（${ev.chars} 字符，提交 #${ev.sid}）：${first}`);
        } else {
          console.log(`  ${C.d}· ${pad(t.label, 2)} 编译器原文没取到（#${ev.sid}），本轮用通用清单重试${C.x}`);
        }
        break;
      }
      case 'memory':
        console.log(`  ${C.d}· 跨轮记忆：${pad((ev.target || {}).label, 2)} 此前交过 ${ev.attempts} 次` +
          `（最后判决「${ev.lastVerdict}」），已把历史带回给模型${C.x}`);
        break;
      case 'fillcheck': {
        const t = ev.target || {};
        const ck = ev.check || {};
        if (!ck.ok) {
          console.log(`  ${C.y}⚠${C.x} 格式体检 ${pad(t.label, 2)} ${C.y}${(ck.problems || []).join('；')}${C.x}` +
            (ck.willWrap ? `  ${C.d}(无标记，将退回包一层 //pdsu-c1；若题面是新格式请检查)${C.x}` : ''));
        } else if (ck.willWrap) {
          console.log(`  ${C.d}· 格式体检 ${pad(t.label, 2)} 无标记，已退回包一层 //pdsu-c1（若题面是新格式请检查）${C.x}`);
        } else {
          console.log(`  ${C.d}· 格式体检 ${pad(t.label, 2)} 标记成对 ✓（${(ck.markers || ck.blocks || []).join(' / ')}）${C.x}`);
        }
        break;
      }
      case 'submit': {
        if (!firstSubmitDone) { console.log(`\n${C.b}── 提交 ──${C.x}`); firstSubmitDone = true; }
        const t = ev.target || {};
        console.log(`  ${ev.accepted ? `${C.g}✓${C.x}` : `${C.r}✗${C.x}`} ${pad(t.label, 2)} pid=${pad(String(t.pid), 2)} ` +
          `HTTP ${ev.http || '-'}${ev.location ? ` → ${ev.location}` : ''}` +
          (ev.retryOf ? `  ${C.d}(重试，上次 #${ev.retryOf})${C.x}` : '') +
          (ev.denied ? `  ${C.r}(未登录/被拒)${C.x}` : '') +
          (ev.error ? `  ${C.d}${ev.error}${C.x}` : ''));
        break;
      }
      case 'poll': {
        if (ev.warn) { console.log(`  ${C.y}${ev.warn}${C.x}`); break; }
        if (ev.timeout) { console.log(`  ${C.y}到达时间上限，仍未出结果：${(ev.pending || []).join(', ')}${C.x}`); break; }
        if (ev.round === 1) console.log(`\n${C.b}── 等判决 ──${C.x}  ${C.d}(每 ${pollInterval}ms 轮询，全部终态即结束)${C.x}`);
        const parts = (ev.snapshot || []).map(s => {
          const rc = s.verdict === '提交失败' ? C.r : color(s.result);
          return `${rc}${s.label}:${s.verdict}${C.x}`;
        }).join('  ');
        console.log(`  [${String(ev.round).padStart(2)}] ${parts}`);
        break;
      }
      case 'stopped':
        console.log(`  ${C.y}已停止（阶段：${ev.phase}${ev.at ? '，停在 ' + ev.at : ''}）${C.x}`);
        break;
      case 'error':
        console.error(`${C.r}异常：${ev.message}${C.x}`);
        break;
      case 'done': {
        if (ev.fatal) { console.error(`\n${C.r}任务终止：${ev.reason}${C.x}`); break; }
        if (ev.dryRun) { console.log(`\n${C.y}--dry-run：预检通过，按计划将提交 ${ev.total} 题，未真的提交。${C.x}`); break; }
        console.log(`\n${C.b}── 结果 ──${C.x}`);
        console.log(table(
          solveMode ? ['题', 'pid', '判决', '尝试', '模型', '生成耗时', '提交号']
            : ['题', 'pid', '判决', '内存', '耗时', '代码长', '提交号'],
          ev.items.map(i => solveMode
            ? [i.label, String(i.pid), i.verdict, String(i.attempts || 1), i.model || '-',
              i.llmMs ? `${(i.llmMs / 1000).toFixed(1)}s` : '-',
              i.submitId ? String(i.submitId) : '-']
            : [i.label, String(i.pid), i.verdict, i.memory || '-', i.time || '-',
              i.codeLen || '-', i.submitId ? String(i.submitId) : '-']),
          solveMode
            ? ['left', 'right', 'left', 'right', 'left', 'right', 'right']
            : ['left', 'right', 'left', 'right', 'right', 'right', 'right'],
        ));
        if (solveMode) {
          const tok = ev.items.reduce((s, i) => s + ((i.usage && i.usage.total_tokens) || 0), 0);
          const gen = ev.items.reduce((s, i) => s + (i.llmMs || 0), 0);
          const noStmt = ev.items.filter(i => /取题面失败/.test(i.statementSource || ''));
          console.log(`${C.d}共调用模型 ${ev.items.length} 次，生成耗时 ${(gen / 1000).toFixed(1)}s` +
            (tok ? `，消耗 token ${tok}` : '') +
            (noStmt.length ? `；${noStmt.length} 题没取到题面（${noStmt.map(i => i.label).join(',')}）` : '') + C.x);
        }
        const failed = ev.items.filter(i => i.accepted !== false && i.result != null && i.result !== core.AC);
        const noRes = ev.items.filter(i => i.accepted !== false && i.result == null);
        const rejected = ev.items.filter(i => i.accepted === false && !i.skippedAc);
        const skipped = ev.items.filter(i => i.skippedAc);
        console.log(`\n${ev.ac === ev.total ? C.g : C.y}通过 ${ev.ac}/${ev.total}${C.x}` +
          (failed.length ? `   ${C.r}未通过: ${failed.map(i => `${i.label}(${i.verdict})`).join(', ')}${C.x}` : '') +
          (noRes.length ? `   ${C.y}无结果: ${noRes.map(i => i.label).join(', ')}${C.x}` : '') +
          (rejected.length ? `   ${C.r}提交失败: ${rejected.map(i => i.label).join(', ')}${C.x}` : '') +
          (skipped.length ? `   ${C.y}已AC跳过未提交: ${skipped.map(i => i.label).join(', ')}${C.x}` : ''));
        break;
      }
      default:
        break;
    }
  });

  if (res.fatal) process.exit(2);
  if (res.dryRun) process.exit(0);
  process.exit(res.ac === res.total ? 0 : 1);
}

main().catch(e => {
  console.error(`\n${C.r}未捕获异常：${e && e.stack ? e.stack : e}${C.x}`);
  process.exit(2);
});
