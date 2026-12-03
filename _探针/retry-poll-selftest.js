// 验证「WA 之后不再无脑重复提交」的三个场景（用本地 mock OJ 完整跑 runBatch）：
//  ① 状态行延迟出现时，pollOnce 会等本轮新行，不拿上一轮已判完的 WA 秒退；
//  ② 新提交 AC 后立即停止，不因为旧 WA 还挂在状态页而继续交；
//  ③ 去重比的是该题「历史所有已交版本」，模型换回第一版也会被拦。
//
// 修复前的表现：重试轮 byLabel 保留旧 WA → pending=0 立刻返回 → 每轮 autoRetry 都交一份；
//               去重只比上一版 → 换个版本重复也会被放行。
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const V1 = '//pdsu-c1\nif(BF(a,b))return 1;\n//pdsu-c1';
const V2 = '//pdsu-c1\nif(BF(b,a))return 1;\n//pdsu-c1';
const V3 = '//pdsu-c1\nif(BF(a,b))return 2;\n//pdsu-c1';

function rowHtml(id, pid, code, verdictText) {
  return `<tr><td>${id}</td><td>u</td>`
    + `<td><a href="problem.php?cid=1&pid=${pid}">P${pid}</a></td>`
    + `<td><span class="hidden">result=${code}</span>${verdictText}</td>`
    + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-11-11 19:00:00</td></tr>`;
}

/**
 * delayPolls：提交产生的状态行要再过几次 status.php 请求才「可见」，
 * 用来复现 OJ 提交 302 之后状态页尚未刷出新行的那段窗口期。
 */
function startServer(verdictQueue, tracker, delayPolls) {
  let nextId = 1001;
  let statusHits = 0;
  const allRows = [];   // { id, html, showAt }，真实 status.php 是新的在前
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
        const id = nextId++;
        const pid = parseInt(u.searchParams.get('pid') || '0', 10) || tracker.pid;
        allRows.push({
          id,
          html: rowHtml(id, pid, code, code === 4 ? '正确' : '答案错误'),
          showAt: statusHits + delayPolls,
        });
        tracker.posts.push(body);
        res.writeHead(302, { Location: '/status.php' });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/status.php') {
      statusHits++;
      const html = allRows
        .filter(r => r.showAt <= statusHits)
        .sort((a, b) => b.id - a.id)   // 新的在前，与真实站点一致
        .map(r => r.html).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + html + '</table></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function scenario(name, { answers, verdicts, autoRetry = 2, delayPolls = 2 }, assertFn) {
  const tracker = { posts: [], pid: 0 };
  const srv = await startServer(verdicts.slice(), tracker, delayPolls);
  const port = srv.address().port;
  const events = [];
  const calls = [];
  const obtainSource = async (t, opts) => {
    calls.push({ feedback: opts.feedback || '', attempt: opts.attempt || 0 });
    return { source: answers[Math.min(calls.length - 1, answers.length - 1)], meta: { submitRaw: true } };
  };
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets: [{ label: 'E', pid: 0, scope: 'contest' }],
      submitGap: 1, pollInterval: 12, timeoutSec: 8, retry: 1, cooldownMs: 1,
      autoRetry, fillMode: 'none', obtainSource,
      dryRun: false, shouldStop: () => false,
    }, ev => events.push(ev));
  } finally {
    srv.close();
  }
  console.log(`\n── ${name} ──`);
  assertFn({ out, events, calls, tracker });
}

(async () => {
  // 场景①：状态行延迟出现 + 第二次提交就 AC
  // 修复前会在二交后秒退看到旧 WA → 再交第三份；修复后只交 2 次。
  await scenario('① 延迟窗口不重复提交', {
    answers: [V1, V2, V3], verdicts: [6, 4], autoRetry: 2, delayPolls: 2,
  }, ({ out, tracker }) => {
    ok('① 只提交了 2 次（没有第 3 份重复提交）', tracker.posts.length === 2, String(tracker.posts.length));
    ok('① 最终判为 AC', out && out.ac === 1, JSON.stringify(out && out.items && out.items.map(i => i.verdict)));
    ok('① 第 2 次提交的是修正版', !!(tracker.posts[1] && tracker.posts[1].includes('BF')), '');
  });

  // 场景②：连续两次 WA，第三次才 AC —— 中间不能因为延迟多交
  await scenario('② 多轮 WA 后 AC 立即收手', {
    answers: [V1, V2, V3, V2], verdicts: [6, 6, 4], autoRetry: 3, delayPolls: 3,
  }, ({ out, tracker }) => {
    ok('② 一共只交 3 次', tracker.posts.length === 3, String(tracker.posts.length));
    ok('② AC 后没有第 4 次提交', tracker.posts.length === 3, String(tracker.posts.length));
    ok('② 最终 ac=1', out && out.ac === 1, JSON.stringify(out && out.items && out.items.map(i => i.verdict)));
  });

  // 场景③：第三次生成「换回第一版」，与上一版不同但与历史重复
  // 修复前只比上一版会放行 → 交出重复代码；修复后触发 dupsame 并跳过。
  await scenario('③ 历史版本重复也被拦下', {
    answers: [V1, V2, V1, V2], verdicts: [6, 6], autoRetry: 2, delayPolls: 0,
  }, ({ out, events, tracker }) => {
    ok('③ 触发 dupsame 加码重问', events.some(e => e.type === 'solve' && e.phase === 'dupsame'));
    ok('③ 重复代码没被交出去（仍只有 2 次提交）', tracker.posts.length === 2, String(tracker.posts.length));
    ok('③ 结果里写明跳过原因', !!(out && out.items.some(i => /相同/.test(i.error || '') && /跳过/.test(i.error || ''))),
      JSON.stringify(out && out.items && out.items.map(i => i.error)));
  });

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
