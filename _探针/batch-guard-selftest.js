'use strict';
/**
 * 批处理护栏自测（P0-4 / P1-6 / P0-3）：
 *   ① 会话中途失效（submit.php 500/0 字节）→ 立即停批，不把剩下的题记成"提交失败"；
 *   ② autoRetry 默认值统一为 2（以前 CLI 是 0，等于没有提交后重试）；
 *   ③ 提交页有隐藏 csrf/vcode 时优先用站点真值；没有时回落常量并告警一次；
 *   ④ 提交被拒时把响应正文当"失败原因"（以前 error 恒为空，界面只显示"提交失败"）。
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const rowHtml = r => `<tr><td>${r.id}</td><td>u</td>`
  + `<td><a href="problem.php?cid=1&pid=${r.pid}">P${r.pid}</a></td>`
  + `<td><span class="hidden">result=${r.code}</span>${r.code === 4 ? '正确' : '答案错误'}</td>`
  + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-12-02 19:00:00</td></tr>`;

function startServer(opts = {}) {
  let nextId = 7001;
  let dead = false;
  const rows = [];
  const tracker = { posts: [] };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && u.pathname === '/submit.php') {
      if (opts.sessionDies && dead) { res.writeHead(500); res.end(); return; }   // 本站匿名/失效签名：500 + 0 字节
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
      const hidden = opts.hiddenFields
        ? '<input type="hidden" name="csrf" value="REALTOKEN01"><input type="hidden" name="vcode" value="8888">'
        : '';
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><form>' + hidden + '</form></body></html>');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        tracker.posts.push(body);
        if (opts.sessionDies && dead) { res.writeHead(500); res.end(); return; }
        if (opts.fail200) {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<html><body><div class="error">提交失败：验证码错误</div></body></html>');
          return;
        }
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        const code = opts.verdictQueue && opts.verdictQueue.length ? opts.verdictQueue.shift() : 6;
        rows.push({ id: nextId++, pid, code });
        if (opts.sessionDies) dead = true;   // 交完这一发就掉登录
        res.writeHead(302, { Location: '/status.php' });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/status.php') {
      const html = rows.slice().sort((a, b) => b.id - a.id).map(rowHtml).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + html + '</table></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, tracker })));
}

async function scenario(name, opts, cfgExtra = {}) {
  const { srv, tracker } = await startServer(opts);
  const port = srv.address().port;
  const events = [];
  let n = 0;
  const obtainSource = async () => ({ source: `int main(){return ${n++};}`, meta: { submitRaw: true } });
  let out;
  try {
    out = await core.runBatch(Object.assign({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
      submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 0,
      cooldownMs: 1, fillMode: 'none', obtainSource,
      dryRun: false, shouldStop: () => false, remember: false,
    }, cfgExtra), ev => events.push(ev));
  } finally {
    srv.close();
  }
  console.log(`\n── ${name} ──`);
  return { out, events, tracker };
}

(async () => {
  // ① 会话中途失效：交完第一发就掉登录，后面不能再交、不能继续轮询
  {
    const { out, events, tracker } = await scenario('① 会话中途失效 → 立即停批', { sessionDies: true }, {
      targets: [
        { label: 'A', pid: 0, scope: 'contest' },
        { label: 'B', pid: 1, scope: 'contest' },
        { label: 'C', pid: 2, scope: 'contest' },
      ],
    });
    ok('① 只发出 2 次提交（第 2 次被 500 拒后停）', tracker.posts.length === 2, String(tracker.posts.length));
    ok('① 发出 auth-expired 事件', events.some(e => e.type === 'auth-expired'));
    ok('① 整批标记 fatal 并说明原因', out.fatal === true && /会话/.test(String(out.reason || '')), JSON.stringify({ fatal: out.fatal, reason: out.reason }));
  }

  // ② 默认 autoRetry=2：WA 之后应该自动再交一版（以前 CLI 默认 0，一错就停）
  {
    const { out, tracker } = await scenario('② 默认重试 2 次', { verdictQueue: [6, 4] });
    ok('② 默认会重试（交 2 次）', tracker.posts.length === 2, String(tracker.posts.length));
    ok('② 第二版判 AC', out.ac === 1, JSON.stringify(out.items.map(i => i.verdict)));
  }

  // ③ 隐藏字段：有就优先用站点真值
  {
    const { tracker } = await scenario('③ 隐藏字段优先用站点真值', { hiddenFields: true, verdictQueue: [4] });
    ok('③ 提交体里带站点给的真 csrf', /csrf=REALTOKEN01/.test(tracker.posts[0] || ''), String(tracker.posts[0] || '').slice(0, 160));
    ok('③ 提交体里带站点给的真 vcode', /vcode=8888/.test(tracker.posts[0] || ''));
  }

  // ④ 提交被拒：响应正文要变成可见原因
  {
    const { out, events } = await scenario('④ 被拒时给出可见原因', { fail200: true });
    ok('④ 整批 fatal', out.fatal === true, JSON.stringify(out && out.reason));
    ok('④ 原因里带站点原文', /验证码错误/.test(String(out.reason || '')), String(out.reason));
    ok('④ 发出 formfields 告警（站点没给隐藏字段）', events.some(e => e.type === 'formfields'));
  }

  // ⑤ 纯函数单测
  {
    const f = core.extractHiddenFields('<form><input type="hidden" name="csrf" value="abc&amp;d">'
      + '<input name="x" value="y"></form>');
    ok('⑤ extractHiddenFields 只取 hidden 且解实体', f.csrf === 'abc&d' && f.x === undefined, JSON.stringify(f));
    ok('⑤ pageErrorText 去标签压缩', /提交失败：\s*验证码错误/.test(core.pageErrorText('<p>提交失败：<b>验证码错误</b></p>')), core.pageErrorText('<p>提交失败：<b>验证码错误</b></p>'));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
