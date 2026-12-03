'use strict';
/** P1：配置的 user 与服务端 302 的 user_id 不一致 → 首题提交后立即停批，不继续。 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/submit.php') {
    req.resume();
    req.on('end', () => {
      res.writeHead(302, { Location: '/status.php?user_id=REAL_USER&cid=1' }); res.end();
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(u.pathname === '/status.php' ? '<html><body><table></table></body></html>'
    : (u.pathname === '/submit.php' ? 'ace.js文件错误。请勿修改文件' : '<html><body>ok</body></html>'));
});

srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port;
  const events = [];
  let obtained = 0, out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'WRONG_USER',
      targets: [{ label: 'A', pid: 0, scope: 'contest' }, { label: 'B', pid: 1, scope: 'contest' }],
      submitGap: 1, pollInterval: 8, timeoutSec: 3, retry: 0, cooldownMs: 1,
      fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false,
      autoRetry: 0, skipAc: true, validateTargets: false,
      obtainSource: async () => { obtained++; return { source: 'int main(){return 0;}', meta: { submitRaw: true } }; },
    }, ev => events.push(ev));
  } finally { srv.close(); }

  ok('① 判定为 fatal', out.fatal === true, JSON.stringify(out.reason));
  ok('① 原因点名两个账号', /WRONG_USER/.test(out.reason || '') && /REAL_USER/.test(out.reason || ''), out.reason);
  ok('① 发出 user-mismatch 事件', events.some(e => e.type === 'user-mismatch' && e.actual === 'REAL_USER'));
  ok('① 只提交了第一题就停', obtained === 1, String(obtained));
  ok('① 第二题没有提交', !(out.items || []).some(i => i.label === 'B' && i.accepted), JSON.stringify((out.items || []).map(i => i.label)));
  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
});
