'use strict';
/**
 * 被拦下的题必须出现在结果里（回归：结果表"只显示正确的"）。
 *
 * 修复前：验证拦下的题在 runBatch 里直接 continue，既不在 sent 也不在 out.items，
 * 结果表/进度卡整题消失，用户看到的是"只显示正确的"。
 * 修复后：作为 accepted=false + blocked=true 的结果保留（不参与轮询/重试）。
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function startServer() {
  let nextId = 6001;
  const rows = [];
  const tracker = { posts: [] };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && u.pathname === '/submit.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('ace.js文件错误。请勿修改文件'); return;
    }
    if (req.method === 'GET' && (u.pathname === '/contest.php' || u.pathname === '/submitpage.php')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><body>ok</body></html>'); return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        tracker.posts.push(body);
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        rows.push({ id: nextId++, pid, code: 4 });
        res.writeHead(302, { Location: '/status.php' }); res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/status.php') {
      const html = rows.map(r => `<tr><td>${r.id}</td><td>u</td><td><a href="problem.php?cid=1&pid=${r.pid}">P</a></td>`
        + `<td><span class="hidden">result=${r.code}</span>正确</td><td>1</td><td>1</td><td>C++</td><td>1B</td><td>2026</td></tr>`).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + html + '</table></body></html>'); return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, tracker })));
}

function blockedError() {
  const e = new Error('__SAMPLE_CHECK_FAILED__ 样例自检 3 轮仍未通过：样例跑不过');
  e.code = 'verification-blocked';
  e.blockReason = '样例自检 3 轮仍未通过，已拦下未提交：样例跑不过';
  return e;
}

async function scenario(name, blockedLabels, targets) {
  const { srv, tracker } = await startServer();
  const port = srv.address().port;
  const events = [];
  let n = 0;
  const obtainSource = async (t) => {
    if (blockedLabels.includes(t.label)) throw blockedError();
    return { source: `int main(){return ${n++};}`, meta: { submitRaw: true } };
  };
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets, submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 0, cooldownMs: 1,
      fillMode: 'none', obtainSource, dryRun: false, shouldStop: () => false, remember: false,
      autoRetry: 0, validateTargets: false,
    }, ev => events.push(ev));
  } finally { srv.close(); }
  console.log(`\n── ${name} ──`);
  return { out, events, tracker };
}

(async () => {
  const targets = [
    { label: 'A', pid: 0, scope: 'contest' },
    { label: 'B', pid: 1, scope: 'contest' },
  ];

  // ① 一个被拦 + 一个正常：两条都要出现在结果里
  {
    const { out, events, tracker } = await scenario('① 拦下题也进结果表', ['A'], targets);
    const items = out.items || [];
    ok('① 结果里两题都在', items.length === 2, `len=${items.length}`);
    const a = items.find(i => i.label === 'A') || {};
    const b = items.find(i => i.label === 'B') || {};
    ok('① 被拦题标成未提交而不是消失', a.blocked === true && /^未提交：/.test(String(a.verdict)), JSON.stringify({ blocked: a.blocked, verdict: a.verdict }));
    ok('① 被拦题没有 result/AC', a.result === null, String(a.result));
    ok('① 正常题照常 AC', b.verdict === '正确' && out.ac === 1, JSON.stringify({ verdict: b.verdict, ac: out.ac }));
    ok('① total 按题目数而不是提交数', out.total === 2, String(out.total));
    ok('① 只提交了没被拦的那题', tracker.posts.length === 1, String(tracker.posts.length));
    ok('① blocked 计数 = 1', out.blocked === 1, String(out.blocked));
    ok('① 有 blocked 事件（日志可见）', events.some(e => e.type === 'solve' && e.phase === 'blocked' && e.reason));
  }

  // ② 全部被拦：不能误报成"全部提交被拒/会话失效"
  {
    const { out, tracker } = await scenario('② 全部被拦不误报 fatal', ['A', 'B'], targets);
    ok('② 不是 fatal', out.fatal !== true, JSON.stringify(out.reason));
    ok('② 没有发出提交', tracker.posts.length === 0, String(tracker.posts.length));
    ok('② 两题都以未提交出现', out.total === 2 && (out.items || []).every(i => i.blocked), JSON.stringify((out.items || []).map(i => i.verdict)));
    ok('② AC=0', out.ac === 0, String(out.ac));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
