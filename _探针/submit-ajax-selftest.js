'use strict';
/**
 * A1 自测：提交走 ajax 回退链 + 用 solution_id 精确归属。
 *   ① ?ajax 回纯数字 → accepted + submitId，判决按 sid 精确匹配（不被同 pid 的新行带偏）
 *   ② ?ajax 302     → accepted，无 sid，按 pid 匹配
 *   ③ ?ajax 200 非数字 → 回退旧端点，accepted
 *   ④ 无 sid + 有 pid=null 的行 → 不再"按顺序兜底认领"，不会被别人的 AC 顶掉
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function startServer(mode) {
  const tracker = { ajax: 0, legacy: 0 };
  let rows = [];
  let nextId = 1000;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const isPost = req.method === 'POST';
    if (isPost) {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        const isAjax = u.pathname === '/submit.php' && u.search === '?ajax';
        if (isAjax) {
          tracker.ajax++;
          if (mode === 'ajax-sid') {
            const id = 12345;
            rows.push({ id, pid, user: 'u', code: 4 });
            // 同 pid 的更新行（判决不同）：用 sid 归属时必须忽略它
            rows.push({ id: id + 1, pid, user: 'u', code: 6 });
            res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end(String(id)); return;
          }
          if (mode === 'ajax-302') {
            const id = 20001;
            rows.push({ id, pid, user: 'u', code: 4 });
            res.writeHead(302, { Location: '/status.php' }); res.end(); return;
          }
          if (mode === 'retry-sid-clear') {
            tracker.ajax++;
            if (tracker.ajax === 1) {
              rows.push({ id: 12345, pid, user: 'u', code: 6 });      // 第一次：WA，有 sid
              res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('12345'); return;
            }
            rows.push({ id: 12350, pid, user: 'u', code: 4 });        // 重试：AC，但只回 302（无 sid）
            res.writeHead(302, { Location: '/status.php' }); res.end(); return;
          }
          // ajax-html-fallback / nullpid-trap（前者不进队，回退旧端点）
          if (mode === 'ajax-html-fallback') {
            res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html>unsupported</html>'); return;
          }
          const id = 40001;
          rows.push({ id, pid, user: 'u', code: 6 });
          rows.push({ id: 40002, pid: null, user: 'u', code: 4 });   // 别人的/无法归属的行，且是最新
          res.writeHead(302, { Location: '/status.php' }); res.end(); return;
        }
        // legacy /submit.php
        tracker.legacy++;
        const id = nextId++;
        rows.push({ id, pid, user: 'u', code: mode === 'ajax-html-fallback' ? 6 : 4 });
        res.writeHead(302, { Location: '/status.php' }); res.end();
      });
      return;
    }
    if (u.pathname === '/status.php') {
      const html = rows.map(r => {
        const link = r.pid == null
          ? '<a href="problem.php?cid=1">P</a>'
          : `<a href="problem.php?cid=1&pid=${r.pid}">P</a>`;
        return `<tr><td>${r.id}</td><td>${r.user}</td><td>${link}</td>`
          + `<td><span class="hidden">result=${r.code}</span>正确</td><td>1</td><td>1</td><td>C++</td><td>1B</td><td>2026</td></tr>`;
      }).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + html + '</table></body></html>'); return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('ace.js文件错误。请勿修改文件');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, tracker })));
}

async function run(mode, opts = {}) {
  const { srv, tracker } = await startServer(mode);
  const port = srv.address().port;
  let n = 0;
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
      submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 0, cooldownMs: 1,
      fillMode: 'none', dryRun: false, shouldStop: () => false, remember: false,
      autoRetry: opts.autoRetry || 0, validateTargets: false,
      obtainSource: async () => ({ source: `int main(){return ${n++};}`, meta: { submitRaw: true } }),
    }, () => {});
  } finally { srv.close(); }
  return { out, tracker, item: (out.items || [])[0] || {} };
}

(async () => {
  {
    const { out, item, tracker } = await run('ajax-sid');
    ok('① ajax 回数字：提交成功', out.ac === 1, JSON.stringify({ ac: out.ac, verdict: item.verdict }));
    ok('① item.submitId 落的是服务端 sid', item.submitId === '12345', JSON.stringify(item.submitId));
    ok('① 判决按 sid 精确归属（没被同 pid 的新行带偏）', item.verdict === '正确', item.verdict);
    ok('① 只发了一次 ajax、没走旧端点', tracker.ajax === 1 && tracker.legacy === 0, JSON.stringify(tracker));
    ok('① 兼容字段 id 等于 statusId（工作台"提交ID"列）', item.id === item.statusId && item.id === 12345,
      JSON.stringify({ id: item.id, statusId: item.statusId }));
  }
  {
    const { out, item } = await run('ajax-302');
    ok('② ajax 回 302：仍然算提交成功', out.ac === 1, JSON.stringify({ ac: out.ac, verdict: item.verdict }));
    ok('② 没有 sid 时 submitId 为空', item.submitId === null, JSON.stringify(item.submitId));
  }
  {
    const { out, item, tracker } = await run('ajax-html-fallback');
    ok('③ ajax 回非数字：回退旧端点后仍提交成功', item.accepted === true && tracker.legacy === 1, JSON.stringify({ accepted: item.accepted, tracker }));
    ok('③ 旧端点路径也能出判决', item.verdict === '答案错误', item.verdict);
    ok('③ 回退时没有 sid', item.submitId === null, JSON.stringify(item.submitId));
  }
  {
    const { item } = await run('nullpid-trap');
    ok('④ 无 sid 时按 pid 匹配（不认领 pid=null 的 AC 行）', item.verdict === '答案错误', item.verdict);
    ok('④ result 是 WA 而不是别人的 AC', item.result === 6, String(item.result));
    ok('④ submitId 为空', item.submitId === null, JSON.stringify(item.submitId));
  }
  {
    const { out, item, tracker } = await run('retry-sid-clear', { autoRetry: 1 });
    ok('⑤ 重试确实发生了', tracker.ajax >= 2, String(tracker.ajax));
    ok('⑤ 重试后不认领旧 sid 的行（最终 AC 来自新行）',
      out.ac === 1 && item.verdict === '正确', JSON.stringify({ ac: out.ac, verdict: item.verdict }));
    ok('⑤ 第二轮无 sid → submitId 为空', item.submitId === null, JSON.stringify(item.submitId));
    ok('⑤ 归属到重试产生的新行', item.statusId === 12350, JSON.stringify(item.statusId));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
