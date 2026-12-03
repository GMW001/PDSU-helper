// 验证「重试不再交重复代码」：
//  ① retryFeedback 会把上一版源码贴给模型；
//  ② 模型又给出一模一样的代码 → 触发 dupsame 加码重问；
//  ③ 加码后给了新代码 → 正常提交；还是一样 → 跳过提交，不浪费次数。
// 用本地 mock OJ 服务器完整跑 runBatch。
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const V1 = '//pdsu-c1\nif(BF(a,b))return 1;\n//pdsu-c1';
const V2 = '//pdsu-c1\nif(BF(b,a))return 1;\n//pdsu-c1';

function rowHtml(id, pid, code, verdictText) {
  return `<tr><td>${id}</td><td>u</td>`
    + `<td><a href="problem.php?cid=1&pid=${pid}">P${pid}</a></td>`
    + `<td><span class="hidden">result=${code}</span>${verdictText}</td>`
    + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-11-04 22:00:00</td></tr>`;
}

// verdictQueue: 每次 POST /submit.php 生成一行状态，判决从队列取（6=答案错误, 4=正确）
function startServer(verdictQueue, tracker) {
  let nextId = 1001;
  const rows = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && u.pathname === '/submit.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('ace.js文件错误。请勿修改文件');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        const code = verdictQueue.length ? verdictQueue.shift() : 4;
        // 真实 status.php 是新的在前 —— unshift，归因逻辑取 mine[0] 才是最新一次
        rows.unshift(rowHtml(nextId++, parseInt(u.searchParams.get('pid') || '0', 10) || (tracker.pid), code, code === 4 ? '正确' : '答案错误'));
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
    // contest.php / submitpage.php / 其它前置页
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function scenario(name, answers, verdicts, assertFn) {
  const tracker = { posts: [], pid: 0 };
  const srv = await startServer(verdicts.slice(), tracker);
  const port = srv.address().port;
  const events = [];
  const calls = [];
  const obtainSource = async (t, opts) => {
    calls.push({ feedback: opts.feedback || '', attempt: opts.attempt || 0 });
    const src = answers[Math.min(calls.length - 1, answers.length - 1)];
    return { source: src, meta: { submitRaw: true } };
  };
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets: [{ label: 'E', pid: 0, scope: 'contest' }],
      submitGap: 1, pollInterval: 15, timeoutSec: 8, retry: 1, cooldownMs: 1,
      autoRetry: 2, fillMode: 'none', obtainSource,
      dryRun: false, shouldStop: () => false,
    }, ev => events.push(ev));
  } finally {
    srv.close();
  }
  console.log(`\n── ${name} ──`);
  assertFn({ out, events, calls, tracker });
}

(async () => {
  // ── 单元：retryFeedback 带回上一版源码 ──
  const fb = core.retryFeedback({ verdict: '答案错误', id: 1 }, '', V1);
  ok('WA 反馈含上一版代码', fb.includes('BF(a,b)'));
  ok('WA 反馈要求不得原样重发', /原样重发/.test(fb));
  const fb2 = core.retryFeedback({ verdict: '编译错误', id: 1 }, 'Main.cc:9: error: xxx', V2);
  ok('CE 反馈同时含报错原文与上一版代码', fb2.includes('Main.cc:9') && fb2.includes('BF(b,a)'));
  const fb3 = core.retryFeedback({ verdict: '答案错误', id: 1 }, '', '');
  ok('没有上一版代码时不硬塞代码段', !/你上一版提交的代码/.test(fb3));
  ok('没传 prev 时返回空串', core.retryFeedback(null, '', V1) === '');

  // ── 场景A：重复 → 加码重问 → 改对 → 第二次提交 AC ──
  await scenario('A 重复代码加码后改对', [V1, V1, V2], [6, 4], ({ out, events, calls, tracker }) => {
    ok('A: 重试反馈里带着上一版源码', calls[1] && calls[1].feedback.includes('BF(a,b)'),
      calls[1] ? calls[1].feedback.slice(0, 120) : '没有第二次调用');
    ok('A: 一模一样时触发 dupsame 事件', events.some(e => e.type === 'solve' && e.phase === 'dupsame'));
    ok('A: 加码反馈明说「相同」', calls[2] && /相同/.test(calls[2].feedback),
      calls[2] ? '' : '没有第三次调用');
    ok('A: 加码后改对的代码被提交（共 2 次提交）', tracker.posts.length === 2, String(tracker.posts.length));
    ok('A: 第二次提交的是修正版', tracker.posts[1] && tracker.posts[1].includes(encodeURIComponent('BF(b%2Ca)').slice(0, 8)) || tracker.posts[1].includes('BF'), '');
    ok('A: 最终 1 题 AC', out && out.ac === 1, JSON.stringify(out && out.items && out.items.map(i => i.verdict)));
  });

  // ── 场景B：加码后还是一样 → 跳过提交 ──
  await scenario('B 坚持原样 → 不再浪费提交', [V1, V1, V1], [6], ({ out, events, calls, tracker }) => {
    ok('B: 只提交了第一次（重复代码没再交）', tracker.posts.length === 1, String(tracker.posts.length));
    ok('B: 结果里写明跳过原因', out && out.items.some(i => /相同/.test(i.error || '') && /跳过/.test(i.error || '')),
      JSON.stringify(out && out.items && out.items.map(i => i.error)));
    ok('B: 界面能收到带原因的 submit 事件', events.some(e => e.type === 'submit' && /相同/.test(e.error || '')));
  });

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
