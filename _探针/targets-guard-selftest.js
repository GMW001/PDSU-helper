'use strict';
/**
 * 目标题号交叉校验自测（P0-2）：
 *   ① 合法 pid → 发出 targets 事件（题表数量）并正常提交；
 *   ② pid 不在作业题表里 → 开批即拦下，**一次提交都不发**；
 *   ③ validateTargets:false → 跳过校验（大作业可关）；
 *   ④ 题表拿不到（未解锁/无题）→ 只告警不拦，继续跑。
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const problemHtml = (pid, label) => `<html><body><div id="problem-content"><h2>问题 ${label}: 第 ${pid} 题</h2>`
  + `<p>题目描述：读入两个整数，输出它们的和。样例输入 1 2，样例输出 3。请补全函数。</p></div></body></html>`;

function startServer(opts = {}) {
  let nextId = 4001;
  const rows = [];
  const tracker = { posts: [], problemHits: [] };
  const valid = new Set(opts.validPids || []);
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && u.pathname === '/submit.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('ace.js文件错误。请勿修改文件');
      return;
    }
    if (req.method === 'GET' && u.pathname === '/contest.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body>作业页面</body></html>');
      return;
    }
    if (req.method === 'GET' && u.pathname === '/submitpage.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><form></form></body></html>');
      return;
    }
    if (req.method === 'GET' && u.pathname === '/problem.php') {
      const pid = parseInt(u.searchParams.get('pid') || '-1', 10);
      tracker.problemHits.push(pid);
      if (valid.has(pid)) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(problemHtml(pid, String.fromCharCode(65 + pid)));
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><p>No Such Problem</p></body></html>');
      }
      return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        tracker.posts.push(body);
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        rows.push({ id: nextId++, pid, code: 4 });
        res.writeHead(302, { Location: '/status.php' });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/status.php') {
      const html = rows.slice().sort((a, b) => b.id - a.id).map(r =>
        `<tr><td>${r.id}</td><td>u</td><td><a href="problem.php?cid=1&pid=${r.pid}">P</a></td>`
        + `<td><span class="hidden">result=${r.code}</span>正确</td><td>1</td><td>1</td><td>C++</td><td>10B</td><td>2026-12-02</td></tr>`
      ).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + html + '</table></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, tracker })));
}

async function scenario(name, opts, cfg) {
  const { srv, tracker } = await startServer(opts);
  const port = srv.address().port;
  const events = [];
  let n = 0;
  const obtainSource = async () => ({ source: `int main(){return ${n++};}`, meta: { submitRaw: true } });
  let out;
  try {
    out = await core.runBatch(Object.assign({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 0, cooldownMs: 1,
      fillMode: 'none', obtainSource, dryRun: false, shouldStop: () => false, remember: false,
      autoRetry: 0,
    }, cfg), ev => events.push(ev));
  } finally { srv.close(); }
  console.log(`\n── ${name} ──`);
  return { out, events, tracker };
}

(async () => {
  // ① 合法 pid
  {
    const { out, events, tracker } = await scenario('① 合法题号 → 正常跑', { validPids: [0, 1, 2] }, {
      targets: [{ label: 'A', pid: 0, scope: 'contest' }, { label: 'B', pid: 1, scope: 'contest' }],
    });
    const t = events.find(e => e.type === 'targets' && e.ok);
    ok('① 发出 targets 事件并带题表数量', !!t && t.count === 3, JSON.stringify(events.filter(e => e.type === 'targets')));
    ok('① 两题都提交了', tracker.posts.length === 2, String(tracker.posts.length));
    ok('① 结果为 AC×2', out.ac === 2, JSON.stringify(out.items && out.items.map(i => i.verdict)));
  }

  // ② 非法 pid → 开批即拦下，零提交
  {
    const { out, events, tracker } = await scenario('② 非法题号 → 拦下', { validPids: [0, 1, 2] }, {
      targets: [{ label: 'A', pid: 0, scope: 'contest' }, { label: 'Z', pid: 9, scope: 'contest' }],
    });
    ok('② 整批 fatal', out.fatal === true, JSON.stringify(out.reason));
    ok('② 原因点名非法题号', /Z:9/.test(String(out.reason)), String(out.reason));
    ok('② 一次提交都没发', tracker.posts.length === 0, String(tracker.posts.length));
  }

  // ③ 关闭校验 → 非法 pid 也照常提交（用户自担）
  {
    const { out, events, tracker } = await scenario('③ 关闭校验 → 跳过', { validPids: [0, 1, 2] }, {
      targets: [{ label: 'Z', pid: 9, scope: 'contest' }], validateTargets: false,
    });
    ok('③ 没有 targets 事件', !events.some(e => e.type === 'targets'));
    ok('③ 照常提交', tracker.posts.length === 1, String(tracker.posts.length));
    ok('③ 不 fatal', out.fatal !== true, JSON.stringify(out.reason));
  }

  // ④ 题表拿不到（这里用空作业模拟）→ 只告警不拦
  {
    const { out, events, tracker } = await scenario('④ 题表拿不到 → 告警继续', { validPids: [] }, {
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
    });
    const warn = events.find(e => e.type === 'targets' && !e.ok);
    ok('④ 发出 targets 告警', !!warn && !!warn.warn, JSON.stringify(events.filter(e => e.type === 'targets')));
    ok('④ 不拦，照常提交', out.fatal !== true && tracker.posts.length === 1, String(tracker.posts.length));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
