'use strict';
/**
 * 归属自测（P0-1）：判决/记忆只能归到"确认过的本人账号"。
 *
 * 修复前的洞：用户没填昵称时，pollOnce 用 fetchStatusRows('') 抓全站状态页，
 * 再把"本轮新增、pid 匹配"的第一条当成自己的 —— 同学同时交同一题就会串号，
 * AC 集和判决全错，还会经 recordVerdict 写进跨轮记忆污染下一批。
 *
 * 三个场景（本地 mock OJ，不连真站）：
 *   ① 未填昵称 + 服务端不认 user_id 过滤 → 学不到本人账号 → 不归属、不写记忆、明确告警；
 *   ② 填了昵称 + 服务端不认过滤 + 同学有 AC → 只认自己的 WA，不认领别人的 AC；
 *   ③ 未填昵称 + 过滤正常 + 自己的提交 AC → whoami 学到并归属，正常判 AC。
 */
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const rowHtml = r => `<tr><td>${r.id}</td><td>${r.user}</td>`
  + `<td><a href="problem.php?cid=1&pid=${r.pid}">P${r.pid}</a></td>`
  + `<td><span class="hidden">result=${r.code}</span>${r.code === 4 ? '正确' : '答案错误'}</td>`
  + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-12-02 19:00:00</td></tr>`;

/**
 * honorFilter=true  → status.php 老实按 user_id 过滤（正常站点）
 * honorFilter=false → 无视 user_id，永远返回全站行（过滤失效/被忽略的情形）
 */
function startServer({ honorFilter, verdictQueue, otherUser }) {
  let nextId = 5001;
  const rows = [];
  const tracker = { posts: [], statusUserIds: [] };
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
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        tracker.posts.push(body);
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        const code = verdictQueue.length ? verdictQueue.shift() : 6;
        rows.push({ id: nextId++, user: 'u', pid, code });
        if (otherUser) rows.push({ id: nextId++, user: otherUser, pid, code: 4 }); // 同学同一题 AC
        res.writeHead(302, { Location: '/status.php' });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/status.php') {
      const uid = u.searchParams.get('user_id');
      tracker.statusUserIds.push(uid);
      let list = rows.slice();
      if (honorFilter && uid) list = list.filter(r => r.user === uid);
      const html = list.sort((a, b) => b.id - a.id).map(rowHtml).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + html + '</table></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, tracker })));
}

async function scenario(name, { honorFilter, verdictQueue = [], otherUser = '', user = '', targets }) {
  const { srv, tracker } = await startServer({ honorFilter, verdictQueue: verdictQueue.slice(), otherUser });
  const port = srv.address().port;
  const events = [];
  let n = 0;
  const obtainSource = async () => ({ source: `int main(){return ${n++};}`, meta: { submitRaw: true } });
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user,
      targets, submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 1,
      cooldownMs: 1, fillMode: 'none', obtainSource,
      dryRun: false, shouldStop: () => false, remember: false,
    }, ev => events.push(ev));
  } finally {
    srv.close();
  }
  console.log(`\n── ${name} ──`);
  return { out, events, tracker };
}

(async () => {
  // ① 未填昵称 + 过滤失效 ← 修复前会把同学的 AC 认成自己的
  {
    const { out, events } = await scenario('① 未填昵称+过滤失效：不归属、不认领', {
      honorFilter: false, otherUser: 'other', verdictQueue: [],
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
    });
    const item = (out.items || [])[0] || {};
    ok('① 不把同学的 AC 算成自己的', out.ac === 0, `ac=${out.ac} verdict=${item.verdict}`);
    ok('① 结果标成"归属未知"', item.unattributed === true && /未归属/.test(String(item.verdict)),
      JSON.stringify({ unattributed: item.unattributed, verdict: item.verdict }));
    ok('① 发出 ownership-unknown 告警', events.some(e => e.type === 'ownership-unknown'));
    ok('① 汇总计数 unattributed=1', out.unattributed === 1, String(out.unattributed));
    ok('① 真的提交了（不是没交）', (out.items || []).every(i => i.accepted !== false), JSON.stringify(out.items.map(i => i.accepted)));
  }

  // ② 填了昵称 + 过滤失效 + 同学 AC：只认自己的 WA
  {
    const { out, tracker } = await scenario('② 填了昵称+过滤失效：不认领别人的 AC', {
      honorFilter: false, otherUser: 'other', verdictQueue: [6], user: 'u',
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
    });
    ok('② 别人的 AC 没被算成自己的', out.ac === 0, `ac=${out.ac}`);
    ok('② 轮询带了 user_id 过滤参数', tracker.statusUserIds.includes('u'), JSON.stringify(tracker.statusUserIds.slice(-3)));
    ok('② 自己的判决是答案错误', /答案错误/.test(JSON.stringify(out.items.map(i => i.verdict))),
      JSON.stringify(out.items.map(i => i.verdict)));
  }

  // ③ 未填昵称 + 过滤正常 + 自己 AC：whoami 学到 → 正常归属
  {
    const { out, events } = await scenario('③ 未填昵称+过滤正常：学到账号后正常判 AC', {
      honorFilter: true, verdictQueue: [4], user: '',
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
    });
    ok('③ whoami 学到本人账号', events.some(e => e.type === 'solve' && e.phase === 'whoami' && e.verified));
    ok('③ 自己的 AC 正常计数', out.ac === 1, `ac=${out.ac} items=${JSON.stringify(out.items.map(i => i.verdict))}`);
    ok('③ 没有 ownership-unknown 告警', !events.some(e => e.type === 'ownership-unknown'));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
