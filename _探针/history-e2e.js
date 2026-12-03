// 验证「跨轮记忆 + 多轮对话 + 实测数据回喂」整条链路（mock OJ，完整跑 runBatch）：
//  ① retryFeedback 带上实测耗时/内存（WA 点明"程序正常跑完"、TLE 点明"复杂度"）；
//  ② 第一轮运行终判落盘 verdicts/（判决 + 耗时 + 源码指纹 + 失败源码）；
//  ③ 第二轮运行首次生成就能看到历史摘要 + 上一轮失败源码（多轮 history）；
//  ④ 模型交出与上一轮失败版相同的代码 → 跨轮 dupsame 加码重问 → 改对才提交；
//  ⑤ 坚持原样 → 0 次提交跳过，不再浪费提交次数。
'use strict';
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oj-hist-'));
process.env.OJ_VERDICT_DIR = tmp;   // 必须在 require 之前
const core = require('../lib/ojcore.js');
const memory = require('../lib/memory.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const V1 = '//pdsu-c1\nif(BF(a,b))return 1;\n//pdsu-c1';
const V2 = '//pdsu-c1\nif(BF(b,a))return 1;\n//pdsu-c1';

// verdict 文本列内容只影响显示，真实判决码在隐藏 span
function rowHtml(id, pid, code) {
  return `<tr><td>${id}</td><td>u</td>`
    + `<td><a href="problem.php?cid=1&pid=${pid}">P${pid}</a></td>`
    + `<td><span class="hidden">result=${code}</span>${code === 4 ? '正确' : '答案错误'}</td>`
    + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-11-18 17:20:00</td></tr>`;
}

// 单一服务器 + 可清空的状态行：三个场景共用同一 base/cid，才能读到同一份 verdicts/
let rows = [];
const tracker = { posts: [] };
let verdictQueue = [];
let nextId = 1001;
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/submit.php') {
    let body = '';
    req.on('data', d => (body += d));
    req.on('end', () => {
      const code = verdictQueue.length ? verdictQueue.shift() : 4;
      // 真实 status.php 新的在前
      rows.unshift(rowHtml(nextId++, parseInt(u.searchParams.get('pid') || '0', 10) || 0, code));
      tracker.posts.push(body);
      res.writeHead(302, { Location: '/status.php' });
      res.end();
    });
    return;
  }
  if (req.method === 'GET' && u.pathname === '/status.php') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body><table>' + rows.join('\n') + '</table></body></html>');
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end('<html><body>ok</body></html>');
});

async function run(answers) {
  const events = [];
  const calls = [];
  const obtainSource = async (t, opts) => {
    calls.push({
      feedback: opts.feedback || '', attempt: opts.attempt || 0,
      history: opts.history || [], historyHint: opts.historyHint || '',
    });
    const src = answers[Math.min(calls.length - 1, answers.length - 1)];
    return { source: src, meta: { submitRaw: true, genSource: 'AI' } };
  };
  const out = await core.runBatch({
    base: BASE, sid: 'fake', cid: 321, user: 'u',
    targets: [{ label: 'E', pid: 0, scope: 'contest' }],
    submitGap: 1, pollInterval: 15, timeoutSec: 8, retry: 1, cooldownMs: 1,
    autoRetry: 0, fillMode: 'none', obtainSource,
    dryRun: false, shouldStop: () => false,
  }, ev => events.push(ev));
  return { out, events, calls };
}

let BASE = '';
(async () => {
  // ── 单元：retryFeedback 实测数据回喂 ──
  const fbWA = core.retryFeedback({ verdict: '答案错误', id: 1, time: 3, memory: 2084 }, '', V1);
  ok('WA 反馈带实测耗时/内存', fbWA.includes('3ms') && fbWA.includes('2084KB'));
  ok('WA 反馈点明"完整跑完是逻辑错"', fbWA.includes('完整跑完') || fbWA.includes('输出内容'));
  const fbTLE = core.retryFeedback({ verdict: '时间超限', id: 1, time: 1200 }, '', V1);
  ok('TLE 反馈点明复杂度问题', fbTLE.includes('1200ms') && fbTLE.includes('复杂度'));
  const fbNoData = core.retryFeedback({ verdict: '答案错误', id: 1 }, '', V1);
  ok('没有实测数据时不出【本次实测】段', !fbNoData.includes('【本次实测】'));

  await new Promise(r => srv.listen(0, '127.0.0.1', () => r()));
  BASE = `http://127.0.0.1:${srv.address().port}`;

  // ── 场景A：首轮运行，WA，终判落盘 ──
  rows = []; verdictQueue = [6]; tracker.posts.length = 0;
  let { out } = await run([V1]);
  ok('A: 提交 1 次', tracker.posts.length === 1, String(tracker.posts.length));
  ok('A: 最终判决答案错误', out.items[0].verdict === '答案错误', out.items[0].verdict);
  const stored = memory.loadVerdicts(BASE, 321).pids['0'];
  ok('A: 判决已落盘', stored && stored.attempts.length === 1, JSON.stringify(stored && stored.attempts));
  ok('A: 落盘含实测数据', stored.attempts[0].time === 3 && stored.attempts[0].memory === 2084);
  ok('A: 落盘含失败源码', (stored.lastSource || '').includes('BF(a,b)'));

  // ── 场景B：第二轮运行。模型先交出与上一轮失败版相同的 V1 → 跨轮加码 → 改对 V2 ──
  rows = []; verdictQueue = [6]; tracker.posts.length = 0;
  const runB = await run([V1, V2]);
  out = runB.out;
  ok('B: 首次生成即带历史摘要', runB.calls[0].historyHint.includes('历史提交记录') && runB.calls[0].historyHint.includes('答案错误'),
    runB.calls[0].historyHint.slice(0, 120));
  ok('B: 首次生成即带上一轮失败源码（assistant 回合）',
    runB.calls[0].history.some(m => m.role === 'assistant' && m.content.includes('BF(a,b)')));
  ok('B: 触发跨轮 dupsame（至少 2 次生成调用）', runB.calls.length >= 2, String(runB.calls.length));
  ok('B: dupsame 事件带 crossRun 标记',
    runB.events.some(e => e.type === 'solve' && e.phase === 'dupsame' && e.crossRun === true));
  ok('B: 加码重问的 feedback 含最后通牒', /相同/.test(runB.calls[1].feedback || ''),
    (runB.calls[1].feedback || '').slice(0, 100));
  ok('B: 只提交了改对后的 1 次', tracker.posts.length === 1, String(tracker.posts.length));
  ok('B: 提交的是新版本 V2', tracker.posts[0] && decodeURIComponent(tracker.posts[0]).includes('BF(b,a)'));
  const stored2 = memory.loadVerdicts(BASE, 321).pids['0'];
  ok('B: 两轮历史都已落盘（共 2 次）', stored2.attempts.length === 2, String(stored2.attempts.length));

  // ── 场景C：模型坚持原样 → 0 次提交，不浪费 ──
  rows = []; verdictQueue = []; tracker.posts.length = 0;
  const runC = await run([V1, V1]);
  out = runC.out;
  ok('C: 加码重问发生过（共 2 次生成调用）', runC.calls.length === 2, String(runC.calls.length));
  ok('C: 一次都没提交', tracker.posts.length === 0, String(tracker.posts.length));
  ok('C: 结果写明跳过原因', out.items.some(i => /相同/.test(i.error || '') && /跳过/.test(i.error || '')),
    JSON.stringify(out.items.map(i => i.error)));
  ok('C: done 是 fatal 且原因指向重复而非会话失效', out.fatal === true && /全部未能提交/.test(out.reason || ''), out.reason);

  srv.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e && e.stack || e); process.exit(1); });
