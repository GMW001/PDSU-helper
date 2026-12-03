'use strict';
/** P3：只有 1 题在途时，允许认领 pid 缺失的无名状态行；多题在途时不认领。 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function nullRow(id) {
  return `<tr><td>${id}</td><td>u</td><td><a href="problem.php?cid=1">P</a></td>`
    + `<td><span class="hidden">result=4</span>正确</td><td>1</td><td>1</td><td>C++</td><td>1B</td><td>2026</td></tr>`;
}

function start() {
  const rows = [];
  let nextId = 4965000;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      req.resume();
      req.on('end', () => { rows.push(nullRow(nextId++)); res.writeHead(302, { Location: '/status.php' }); res.end(); });
      return;
    }
    if (u.pathname === '/status.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + rows.join('\n') + '</table></body></html>'); return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(u.pathname === '/submit.php' ? 'ace.js文件错误。请勿修改文件' : '<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function run(targets) {
  const srv = await start();
  const port = srv.address().port;
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets, submitGap: 1, pollInterval: 8, timeoutSec: 3, retry: 0, cooldownMs: 1,
      fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false,
      autoRetry: 0, skipAc: false, validateTargets: false,
      obtainSource: async () => ({ source: 'int main(){return 0;}', meta: { submitRaw: true } }),
    }, () => {});
  } finally { srv.close(); }
  return out;
}

(async () => {
  {
    const out = await run([{ label: 'A', pid: 0, scope: 'contest' }]);
    const a = (out.items || [])[0] || {};
    ok('① 单题在途：认领无名行并判 AC', a.verdict === '正确', JSON.stringify(a.verdict));
    ok('① statusId 已填', !!a.statusId, String(a.statusId));
  }
  {
    const out = await run([
      { label: 'A', pid: 0, scope: 'contest' },
      { label: 'B', pid: 1, scope: 'contest' },
    ]);
    const items = out.items || [];
    ok('② 多题在途：不认领无名行', items.every(i => !i.statusId), JSON.stringify(items.map(i => i.verdict)));
    ok('② 判决保持"未出结果"', items.every(i => i.verdict === '未出结果'), JSON.stringify(items.map(i => i.verdict)));
  }
  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
