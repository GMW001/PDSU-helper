'use strict';
/**
 * 轮询/限流效率自测（E3）：
 *   ① Test Run 判决轮询改成退避：首跳 150ms 起（旧实现固定 700ms），判题快时明显更早拿到结果；
 *   ② 429 限流：pollVerdict 会多等再问，而不是把这次轮询直接丢/放弃；
 *   ③ request 对 429 按退避重试（旧实现把 4xx 当确定性错误直接放弃）；
 *   ④ runBatch 首跳按 pollInterval/3 起步：pollInterval=3000 时，判题快也不等满 3 秒。
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

(async () => {
  // ① pollVerdict 首跳快 + 拿到终判即返回
  {
    const hits = [];
    const client = new core.OjClient({
      base: 'http://fake', sid: 'x', cid: 1,
      inject: {
        request: async () => {
          hits.push(Date.now());
          return { status: 200, body: hits.length < 3 ? '1,0,0,u' : '4,1,0,u', headers: {} };
        },
      },
    });
    const t0 = Date.now();
    const v = await client.pollVerdict(777);
    const dt = Date.now() - t0;
    ok('① 拿到 AC 终判', v.done === true && v.code === 4, JSON.stringify(v));
    ok('① 前 3 跳在 1.2s 内（旧实现 700ms×3≈2.1s）', dt < 1200, `${dt}ms`);
  }

  // ② pollVerdict 遇到 429 会继续问（不放弃）
  {
    const seen = [];
    const client = new core.OjClient({
      base: 'http://fake', sid: 'x', cid: 1,
      inject: {
        request: async () => {
          seen.push(1);
          if (seen.length === 1) return { status: 429, body: '', headers: {} };
          return { status: 200, body: '4,1,0,u', headers: {} };
        },
      },
    });
    const v = await client.pollVerdict(778);
    ok('② 429 后仍能拿到终判', v.done === true && v.code === 4, JSON.stringify({ v, hits: seen.length }));
  }

  // ③ request 对 429 重试
  {
    let hits = 0;
    const srv = http.createServer((req, res) => {
      hits++;
      if (hits === 1) { res.writeHead(429, { 'Retry-After': '0' }); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    let r;
    try {
      r = await core.request('GET', `http://127.0.0.1:${port}/x`, { retry: 1, timeoutMs: 3000 });
    } finally { srv.close(); }
    ok('③ 429 被重试并最终成功', r.status === 200 && hits >= 2, JSON.stringify({ status: r.status, hits }));
  }

  // ④ runBatch 首跳不等满 pollInterval
  {
    let nextId = 8001;
    const rows = [];
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      if (req.method === 'GET' && u.pathname === '/submit.php') {
        res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('ace'); return;
      }
      if (req.method === 'GET' && (u.pathname === '/contest.php' || u.pathname === '/submitpage.php')) {
        res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><body>ok</body></html>'); return;
      }
      if (req.method === 'POST' && u.pathname === '/submit.php') {
        req.resume();
        req.on('end', () => {
          rows.push({ id: nextId++, code: 4 });
          res.writeHead(302, { Location: '/status.php' }); res.end();
        });
        return;
      }
      if (req.method === 'GET' && u.pathname === '/status.php') {
        const html = rows.map(r => `<tr><td>${r.id}</td><td>u</td><td><a href="problem.php?cid=1&pid=0">P</a></td>`
          + `<td><span class="hidden">result=${r.code}</span>正确</td><td>1</td><td>1</td><td>C++</td><td>1B</td><td>2026</td></tr>`).join('\n');
        res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><body><table>' + html + '</table></body></html>');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><body>ok</body></html>');
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    let out;
    const t0 = Date.now();
    try {
      out = await core.runBatch({
        base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
        targets: [{ label: 'A', pid: 0, scope: 'contest' }],
        submitGap: 1, pollInterval: 3000, timeoutSec: 6, retry: 0, cooldownMs: 1,
        fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false, autoRetry: 0,
        validateTargets: false,
        obtainSource: async () => ({ source: 'int main(){return 0;}', meta: { submitRaw: true } }),
      }, () => {});
    } finally { srv.close(); }
    const dt = Date.now() - t0;
    ok('④ 判题即时出结果时不等待整个 pollInterval', out.ac === 1 && dt < 2500, `${dt}ms ac=${out.ac}`);
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
