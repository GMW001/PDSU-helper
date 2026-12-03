'use strict';
/**
 * 全局 POST 闸门自测（B1）：
 *   ① 同一 key 的 POST 串行且间隔 ≥ cooldown（FIFO）；
 *   ② submit 与 testRun 共用闸门：testRun 之后立即 submit 也会等满冷却
 *      （旧实现只有 testRun 等冷却，submit 直接发——这是本轮修正的行为）；
 *   ③ 429：闸门全局暂停后重试一次，请求不丢；
 *   ④ dead：后续 POST 直接抛 auth-expired，reset 后恢复；
 *   ⑤ 每批重置：runBatch 开始时会清掉上一批留下的 dead。
 */
const http = require('http');
const core = require('../lib/ojcore.js');
const gate = require('../lib/ojgate.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function startServer(tracker) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST') {
      tracker.posts.push({ at: Date.now(), path: u.pathname + u.search });
      req.resume();
      if (u.pathname === '/submit.php' && u.search === '?ajax') {
        res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('900001'); return;
      }
      res.writeHead(302, { Location: '/status.php' }); res.end(); return;
    }
    if (u.pathname === '/status.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table></table></body></html>'); return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('ace.js文件错误。请勿修改文件');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

(async () => {
  // ① FIFO + 间隔
  {
    const key = 'http://fifo.local|1';
    const hits = [];
    const at = [];
    await Promise.all([0, 1, 2].map(i => gate.runThrough(key, 60, async () => {
      hits.push(i); at.push(Date.now());
    })));
    ok('① FIFO 顺序保持', hits.join(',') === '0,1,2', hits.join(','));
    const gaps = at.slice(1).map((t, i) => t - at[i]);
    ok('① 相邻间隔 ≥ cooldown', gaps.every(g => g >= 55), gaps.join(','));
  }

  // ② submit 与 testRun 共用冷却
  {
    const tracker = { posts: [] };
    const srv = await startServer(tracker);
    const port = srv.address().port;
    try {
      const c = new core.OjClient({ base: `http://127.0.0.1:${port}`, sid: 'x', cid: 1, cooldownMs: 80 });
      await c.testRun({ pid: 0, source: '//pdsu-c1\nx\n//pdsu-c1', scope: 'contest' });
      await c.submit({ pid: 0, source: '//pdsu-c1\nx\n//pdsu-c1', scope: 'contest', fillMode: 'none' });
    } finally { srv.close(); }
    const posts = tracker.posts;
    ok('② 两次 POST 都发生了', posts.length === 2, JSON.stringify(posts.map(p => p.path)));
    const gap = posts.length === 2 ? posts[1].at - posts[0].at : 0;
    ok('② submit 等满了 testRun 之后的冷却', gap >= 70, `${gap}ms`);
  }

  // ③ 429：暂停 + 重试一次
  {
    let posts = 0;
    const c = new core.OjClient({
      base: 'http://retry.local', sid: 'x', cid: 2, cooldownMs: 1,
      inject: {
        request: async (method) => {
          if (method === 'POST') {
            posts++;
            if (posts === 1) return { status: 429, headers: { 'retry-after': '0' }, body: '' };
            return { status: 302, headers: { location: '/status.php' }, body: '' };
          }
          return { status: 200, headers: {}, body: 'ok' };
        },
      },
    });
    const r = await c.submit({ pid: 0, source: 'int x;', scope: 'contest', fillMode: 'none' });
    ok('③ 429 后重试并成功', r.status === 302 && posts === 2, JSON.stringify({ status: r.status, posts }));
  }

  // ④ dead 熔断 + reset
  {
    const key = 'http://dead.local|3';
    gate.markDead(key, '测试掉登录');
    let err = null;
    try { await gate.runThrough(key, 1, async () => 1); } catch (e) { err = e; }
    ok('④ dead 时抛 auth-expired', !!err && err.code === 'auth-expired', err && err.message);
    gate.resetGate(key);
    const v = await gate.runThrough(key, 1, async () => 42);
    ok('④ reset 后恢复', v === 42);
  }

  // ⑤ 每批重置：先毒化闸门，runBatch 应能正常跑
  {
    const tracker = { posts: [] };
    const rows = [];
    let nextId = 3001;
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      if (req.method === 'POST' && u.pathname === '/submit.php') {
        req.resume();
        req.on('end', () => {
          rows.push({ id: nextId++, code: 4 });
          res.writeHead(302, { Location: '/status.php' }); res.end();
        });
        return;
      }
      if (u.pathname === '/status.php') {
        const html = rows.map(r => `<tr><td>${r.id}</td><td>u</td><td><a href="problem.php?cid=1&pid=0">P</a></td>`
          + `<td><span class="hidden">result=${r.code}</span>正确</td><td>1</td><td>1</td><td>C++</td><td>1B</td><td>2026</td></tr>`).join('\n');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><table>' + html + '</table></body></html>'); return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('ace.js文件错误。请勿修改文件');
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    gate.markDead(gate.gateKey(`http://127.0.0.1:${port}`, 1), '上一批留下的 dead');
    let out;
    try {
      out = await core.runBatch({
        base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
        targets: [{ label: 'A', pid: 0, scope: 'contest' }],
        submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 0, cooldownMs: 1,
        fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false, autoRetry: 0,
        validateTargets: false,
        obtainSource: async () => ({ source: 'int main(){return 0;}', meta: { submitRaw: true } }),
      }, () => {});
    } finally { srv.close(); }
    ok('⑤ 新批次清掉旧 dead 并正常 AC', out.ac === 1 && !out.fatal, JSON.stringify({ ac: out.ac, fatal: out.fatal }));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
