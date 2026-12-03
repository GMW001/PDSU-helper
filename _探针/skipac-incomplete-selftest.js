'use strict';
/**
 * P1/P2 相关：
 *   ① 已 AC 列表没读全 → skipac-unavailable、不跳过（用户未证实时也不跳）
 *   ② 首次提交经 302 的 user_id 证实账号后 → 后续已 AC 题正常跳过
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function row(id, pid, code) {
  return `<tr><td>${id}</td><td>u</td><td><a href="problem.php?cid=1&pid=${pid}">P</a></td>`
    + `<td><span class="hidden">result=${code}</span>正确</td><td>1</td><td>1</td><td>C++</td><td>1B</td><td>2026</td></tr>`;
}

function startServer(mode) {
  const rows = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        rows.push({ id: 4964200, pid, code: 4 });
        res.writeHead(302, { Location: '/status.php?user_id=u&cid=1' }); res.end();
      });
      return;
    }
    if (u.pathname === '/status.php') {
      const top = u.searchParams.get('top');
      if (top) {
        if (mode === 'page2-fail') { res.writeHead(500, { 'Content-Type': 'text/html' }); res.end(); return; }
        const page2 = [row(4964080, 0, 4), row(4964079, 5, 4)];
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><table>' + page2.join('\n') + '</table></body></html>'); return;
      }
      const page1 = [];
      for (let i = 0; i < 20; i++) page1.push(row(4964100 - i, 10 + i, 4));
      for (const r of rows) page1.unshift(row(r.id, r.pid, r.code));
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + page1.join('\n') + '</table></body></html>'); return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(u.pathname === '/submit.php' ? 'ace.js文件错误。请勿修改文件' : '<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function run(mode, targets, throwSource) {
  const srv = await startServer(mode);
  const port = srv.address().port;
  const events = [];
  let obtained = 0, out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets, submitGap: 1, pollInterval: 8, timeoutSec: 3, retry: 0, cooldownMs: 1,
      fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false,
      autoRetry: 0, skipAc: true, validateTargets: false,
      obtainSource: async () => {
        obtained++;
        if (throwSource) throw new Error('__TEST_NO_SUBMIT__');
        return { source: 'int main(){return 0;}', meta: { submitRaw: true } };
      },
    }, ev => events.push(ev));
  } finally { srv.close(); }
  return { out, events, obtained };
}

(async () => {
  {
    const { out, events, obtained } = await run('page2-fail', [{ label: 'A', pid: 0, scope: 'contest' }], true);
    const item = (out.items || [])[0] || {};
    ok('① 发出 skipac-unavailable', events.some(e => e.type === 'skipac-unavailable'));
    ok('① 账号未证实 + 列表不完整 → 不跳过', !item.skippedAc && obtained === 1, JSON.stringify({ skipped: item.skippedAc, obtained }));
  }
  {
    const { out, events, obtained } = await run('complete', [
      { label: 'A', pid: 1, scope: 'contest' },
      { label: 'B', pid: 0, scope: 'contest' },
    ], false);
    const a = (out.items || []).find(i => i.label === 'A') || {};
    const b = (out.items || []).find(i => i.label === 'B') || {};
    ok('② 首题经 302 证实账号后提交成功', a.verdict === '正确', JSON.stringify(a.verdict));
    ok('② 第二题（已 AC）被跳过', b.skippedAc === true, JSON.stringify(b.verdict));
    ok('② 只为第一题生成过源码', obtained === 1, String(obtained));
    ok('② 不误发 skipac-unavailable', !events.some(e => e.type === 'skipac-unavailable'));
  }
  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
