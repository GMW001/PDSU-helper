'use strict';
/**
 * 对单个题目标号（problem id）跑「填空 → 模型 → 拼装」离线校验，不登录、不提交。
 * 用法： node _探针/dry-one.js 2943 [可选第二个 id …]
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const core = require('../lib/ojcore.js');
const llm = require('../lib/llm.js');
const { detectFillTask, countStatementBlanks, parseFillAnswer, buildFillSubmission,
  buildFillUserPrompt, FILL_SYSTEM, looksLikeStub } = llm;

const BASE = 'http://39.106.228.241';
const SID = fs.readFileSync(path.join(__dirname, 'session.txt'), 'utf8').trim();
const ids = process.argv.slice(2).filter(Boolean).map(Number);

const PROVIDERS = [
  { name: 'DeepSeek', env: 'DEEPSEEK_API_KEY', base: 'https://api.deepseek.com', model: 'deepseek-chat' },
  { name: 'GLM', env: 'GLM_API_KEY', base: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-plus' },
];

function get(p) {
  return new Promise(r => {
    const u = new URL(p, BASE);
    const q = http.request({ hostname: u.hostname, port: 80, path: u.pathname + u.search, method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0', Cookie: SID, Referer: `${BASE}/problem.php?id=1` }, timeout: 25000 },
      res => { const c = []; res.on('data', d => c.push(d)); res.on('end', () => r(Buffer.concat(c).toString('utf8'))); });
    q.on('timeout', () => { q.destroy(); r(''); });
    q.on('error', () => r(''));
    q.end();
  });
}

function toPlain(html) {
  return html
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .split('\n').map(s => s.replace(/\s+$/g, '')).filter(s => s.trim()).join('\n');
}

/** 只取「题目描述」到「提示/来源」之间的正文，丢掉导航、页脚 */
function pickStatement(plain) {
  const lines = plain.split('\n');
  let start = lines.findIndex(s => s.includes('题目描述'));
  if (start < 0) start = 0;
  let end = lines.findIndex((s, i) => i > start && (s.includes('来源') || s.includes('提交') ) && lines[i + 1] && lines[i + 1].includes('状态'));
  if (end <= start) end = lines.length;
  return lines.slice(start, end).join('\n');
}

(async () => {
  const prov = PROVIDERS.find(p => process.env[p.env]) || PROVIDERS[PROVIDERS.length - 1];
  const client = new llm.LlmClient({
    baseUrl: prov.base, apiKey: process.env[prov.env] || '', model: prov.model,
    timeoutMs: 180000, retry: 0, temperature: 0.2,
  });
  console.log(`模型: ${prov.name} (${prov.env})  ${prov.base} / ${prov.model}\n`);

  for (const id of ids) {
    console.log(`════════ problem id=${id} ════════`);
    const html = await get(`/every_do_problem.php?id=${id}`);
    if (!html) { console.log('抓取失败\n'); continue; }
    const raw = path.join(__dirname, `prob${id}_full.html`);
    fs.writeFileSync(raw, html, 'utf8');
    const stmt = pickStatement(toPlain(html));
    if (!stmt) { console.log('题面正文为空\n'); continue; }

    const d = detectFillTask(stmt);
    const n = countStatementBlanks(stmt);
    console.log(`识别: fill=${d.fill}  空位数=${d.blanks}(实算${n})`);

    if (!d.fill) {
      console.log('  → 未判定为填空，跳过模型调用\n');
      continue;
    }
    const user = buildFillUserPrompt({ statement: stmt, label: 'F', pid: id, cid: 'id' + id });
    let text = '';
    try { text = (await client.chat({ system: FILL_SYSTEM, user })).text || ''; }
    catch (e) { console.log('  模型调用失败: ' + e.message + '\n'); continue; }

    const parsed = parseFillAnswer(text, n);
    if (!parsed.ok) { console.log(`  ✗ 解析失败: ${parsed.error}\n`); continue; }
    const built = buildFillSubmission(parsed.parts);
    console.log(`  段数=${parsed.parts.size}  拼装体 ${built.source.length} 字节  dropped=${JSON.stringify(built.dropped)}`);
    console.log('  ---- 将提交给服务端的内容 ----');
    console.log(built.source.split('\n').map(l => l.replace(/\t/g, '    ')).join('\n'));
    console.log('  ------------------------------');
    const stub = looksLikeStub(built.source);
    if (stub) console.log(`  ⚠ 空壳体检: ${stub}`);
    if (parsed.parts.size !== n) console.log(`  ⚠ 段数(${parsed.parts.size}) != 空位数(${n})`);
    console.log('');
  }
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
