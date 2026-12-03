'use strict';
/**
 * 列出某 cid 下每一题的「标签(Problem A/B/C…) + pid + 标题 + 你的提交状态」。
 * 用法： node _探针/label-map.js [3085]
 */
const fs = require('fs');
const path = require('path');
const { request } = require('../lib/ojcore.js');

const BASE = 'http://39.106.228.241';
const SID = String(process.env.OJ_SID || fs.readFileSync(path.join(__dirname, 'session.txt'), 'utf8') || '').replace(/^PHPSESSID=/, '');
const CID = process.argv[2] || '3085';

function strip(s) {
  return String(s).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

(async () => {
  if (!SID) { console.log('缺 OJ_SID'); return; }
  const H = { Cookie: `PHPSESSID=${SID}; lastlang=1`, Referer: `${BASE}/`, 'User-Agent': 'Mozilla/5.0' };
  let r = await request('GET', `${BASE}/contest.php?cid=${CID}`, { headers: H, retry: 1, timeoutMs: 25000 });
  let body = r.body;
  if (/<input[^>]*type=['"]?password/i.test(body)) {
    console.log('需要密码，尝试环境变量 OJ_CONTEST_PASSWORD …');
    r = await request('POST', `${BASE}/contest.php?cid=${CID}`, {
      headers: Object.assign({}, H, { Referer: `${BASE}/contest.php?cid=${CID}`, Origin: BASE, 'Content-Type': 'application/x-www-form-urlencoded' }),
      body: `password=${process.env.OJ_CONTEST_PASSWORD || ''}`, retry: 1, timeoutMs: 25000,
    });
    body = r.body;
  }
  console.log(`cid=${CID} HTTP ${r.status} ${body.length}B  含密码框=${/<input[^>]*password/i.test(body)}  含"Not Invited"=${/Not Invited/i.test(body)}`);

  fs.writeFileSync(path.join(__dirname, `contest${CID}.html`), body, 'utf8');

  // 表格行：<tr ...> ... <a href="problem.php?cid=..&pid=N">Problem X</a> ... 状态单元格
  const rows = [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
  const out = [];
  for (const row of rows) {
    const pm = /problem\.php\?cid=\d+&pid=(\d+)/i.exec(row);
    if (!pm) continue;
    const label = (/Problem\s+([A-Za-z0-9]+)/i.exec(row) || [])[1] || '?';
    const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => strip(m[1])).filter(Boolean);
    out.push({ pid: pm[1], label, cells });
  }
  console.log(`\n题目 ${out.length} 道：`);
  for (const o of out) {
    console.log(`  ${('Problem ' + o.label).padEnd(12)} pid=${o.pid.padEnd(6)} ${o.cells.join(' | ').slice(0, 90)}`);
  }
  fs.writeFileSync(path.join(__dirname, `labels${CID}.txt`), out.map(o => `${o.label}\t${o.pid}\t${o.cells.join(' | ')}`).join('\n'), 'utf8');
})().catch(e => console.log('ERR ' + e.message));
