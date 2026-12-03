// 验证「已 AC 跳过」三条纪律（2026-11-22 修复）：
//  ① AC 集完整性：该服务端 status.php 的 page 参数失效，必须用 top=<sid> 翻页；
//     全部 15 个 pid 的 AC 都在「最新 20 行」窗口之外，仍要全部认出来 → 跳过不重交。
//  ② 防御：user_id 过滤被服务端忽略（状态页混进同学行）→ AC 集不可信，宁可不跳过也不误跳。
//  ③ 跳过口径：整批都是跳过时不误报 fatal「全部提交被拒」；skippedAc 单独计数、不计入 ac；
//     跳过题 verdict 明说「未提交」。
//  ④ whoami 验证：账号留空时，状态页里同学的行必须验证不过 → 不启用「已 AC 跳过」。
// mock 刻意复刻真实服务端行为：page 参数无效、top=<sid> 恒有效（含端点）。
const http = require('http');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function rowHtml(id, user, pid, code) {
  return `<tr><td>${id}</td><td>${user}</td>`
    + `<td><a href="problem.php?cid=1&pid=${pid}">P${pid}</a></td>`
    + `<td><span class="hidden">result=${code}</span>${code === 4 ? '正确' : '答案错误'}</td>`
    + `<td>2084</td><td>3</td><td>----</td><td>----B</td><td>2026-11-22 11:00:00</td></tr>`;
}

/**
 * rows: [{id,user,pid,res}] 已按新→旧排列。
 * opts.filterBroken=true → user_id 过滤被服务端忽略（复刻真实风险场景）。
 * opts.ignorePage=true   → page 参数无效（复刻真实服务端）；top=<id> 恒有效（含端点）。
 */
function startServer(rows, opts = {}) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && u.pathname === '/status.php') {
      let list = rows.slice();
      const uid = u.searchParams.get('user_id');
      if (uid && !opts.filterBroken) list = list.filter(r => r.user === uid);
      const top = u.searchParams.get('top');
      if (top != null) {
        list = list.filter(r => r.id <= parseInt(top, 10));   // 实测：top 含端点
      } else {
        list = list.slice(0, 20);                             // 无 top（或 page 被忽略）→ 最新 20 行
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + list.map(r => rowHtml(r.id, r.user, r.pid, r.res)).join('\n') + '</table></body></html>');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        const m = body.match(/(?:^|&)pid=(\d+)/);
        rows.unshift({ id: 4746300 - rows.length, user: 'stu', pid: m ? parseInt(m[1], 10) : 0, res: 4 });
        // P1：302 的 Location 带 user_id —— 首题提交用它证实配置的 user
        res.writeHead(302, { Location: '/status.php?user_id=stu&cid=1' });
        res.end();
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function run(name, rows, opts, cfg, assertFn) {
  const srv = await startServer(rows.slice(), opts);
  const port = srv.address().port;
  const events = [];
  let out = null;
  try {
    out = await core.runBatch(Object.assign({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1,
      targets: [], submitGap: 1, pollInterval: 15, timeoutSec: 8, retry: 1,
      autoRetry: 0, fillMode: 'none', dryRun: false, shouldStop: () => false,
    }, cfg), ev => events.push(ev));
  } finally { srv.close(); }
  console.log(`\n── ${name} ──`);
  assertFn({ out, events });
}

(async () => {
  // stu 的 45 行：最新 30 行全 WA；最老 15 行（sid 4746114..4746100，全部在「最新 20 行」
  // 窗口之外）把 15 个 pid 全部 AC 一遍。
  const stuRows = [];
  for (let i = 0; i < 45; i++) {
    const id = 4746144 - i;
    const pid = i >= 30 ? (i - 30) % 15 : i % 15;
    const res = i >= 30 ? 4 : 6;
    stuRows.push({ id, user: 'stu', pid, res });
  }
  // 同学的 8 行 AC（sid 比 stu 全部更新，混在无过滤状态页的最前面）
  const clsRows = [];
  for (let k = 0; k < 8; k++) clsRows.push({ id: 4746190 - k, user: 'cls', pid: k % 15, res: 4 });

  const targets = [];
  for (let p = 0; p < 15; p++) targets.push({ label: String.fromCharCode(65 + p), pid: p, scope: 'contest' });

  // ── 场景1：page 参数失效 + 15 个 AC 全在窗口外 → top 翻页全部认出 ──
  //   P1 起：配置的 user 需要一次真实提交（302 的 user_id）证实后，才允许按 AC 列表跳过。
  //   所以先放一题未 AC 的 Z 用来证身，后面 15 题全部跳过。
  const verifyTarget = { label: 'Z', pid: 99, scope: 'contest' };
  await run('1 page失效时窗口外AC仍全部识别并跳过',
    stuRows, { ignorePage: true },
    {
      user: 'stu', targets: [verifyTarget].concat(targets), skipAc: true,
      obtainSource: async () => ({ source: 'int main(){return 0;}', meta: { submitRaw: true } }),
    }, ({ out, events }) => {
      const skips = events.filter(e => e.type === 'skipac');
      ok('1: 15 题全部触发已AC跳过', skips.length === 15, String(skips.length));
      ok('1: 只提交了证身那一题', events.filter(e => e.type === 'submit' && e.accepted).length === 1,
        String(events.filter(e => e.type === 'submit' && e.accepted).length));
      ok('1: 整批跳过不误报 fatal', out && out.fatal !== true, JSON.stringify(out && out.reason || ''));
      ok('1: skippedAc 单独计数 = 15', out && out.skippedAc === 15, String(out && out.skippedAc));
      ok('1: 跳过题 verdict 明说未提交', out && out.items.filter(i => i.skippedAc).every(i => /未提交/.test(i.verdict)),
        out && out.items[0] && out.items[0].verdict);
    });

  // ── 场景2：user_id 过滤被忽略（同学行混进"我的"查询）→ AC 集不可信，放弃 → 不误跳 ──
  await run('2 user过滤被忽略时放弃AC集',
    stuRows.concat(clsRows).sort((a, b) => b.id - a.id), { filterBroken: true },
    { user: 'stu', targets, skipAc: true }, ({ out, events }) => {
      const skips = events.filter(e => e.type === 'skipac');
      ok('2: 不可信 AC 集下不误跳（0 个跳过）', skips.length === 0, String(skips.length));
    });

  // ── 场景3：账号留空 + 无过滤状态页里有同学的 AC 行 → whoami 验证不过不采用 ──
  await run('3 whoami 学到未验证名字时不跳过',
    stuRows.concat(clsRows).sort((a, b) => b.id - a.id), { filterBroken: true },
    {
      user: '', targets: [targets[0]], skipAc: true,
      obtainSource: async () => ({ source: 'int main(){return 0;}', meta: { submitRaw: true } }),
    },
    ({ out, events }) => {
      const who = events.filter(e => e.type === 'solve' && e.phase === 'whoami');
      ok('3: 没有学到未验证的账号', who.every(e => (e.source === 'submit-location' ? e.verified === true : !e.user)),
        JSON.stringify(who.map(e => e.user || e.error || '')));
      const skips = events.filter(e => e.type === 'skipac');
      ok('3: 未验证账号不触发已AC跳过', skips.length === 0, String(skips.length));
    });

  console.log(`\n结果：${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
