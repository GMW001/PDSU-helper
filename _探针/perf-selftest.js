'use strict';
/**
 * E1 perf 自测：阶段耗时 / token / 真编译调用次数 / 提交与判决等待，都要被记账。
 *
 *   A. solveWithLlm：meta.perf + done 事件里的 perf（statement/format/generate/verify/tokens/proofCalls）
 *   B. runBatch：把各次 solve 的 perf 汇总，并补上 submitMs（HTTP）与 verdictMs（提交→终判）
 */
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};
const isNum = v => typeof v === 'number' && Number.isFinite(v);

const STMT = ['题目描述：补全函数，返回两数之和。', '//pdsu-c1', '//pdsu-c1', '',
  '样例输入：', '2 3', '', '样例输出：', '5'].join('\n');

function mockLlm() {
  return {
    baseUrl: 'http://fake', model: 'fake', maxTokens: 8192,
    async chat(req) {
      const sys = String(req.system || '');
      if (/OJ 提交格式分析器/.test(sys)) {
        return { text: '{"mode":"fill","blanks":1,"marker":"//pdsu-c1","reason":"成对空位"}', code: '', usage: {}, finishReason: 'stop' };
      }
      return { text: '//pdsu-c1\nreturn a + b;\n//pdsu-c1', code: '', usage: { completion_tokens: 12 }, finishReason: 'stop' };
    },
    async chatStream(req, onDelta) { const r = await this.chat(req); if (onDelta) onDelta(r.text); return r; },
  };
}

// ── B 用的 mock OJ ──
const rowHtml = r => `<tr><td>${r.id}</td><td>u</td><td><a href="problem.php?cid=1&pid=${r.pid}">P</a></td>`
  + `<td><span class="hidden">result=${r.code}</span>${r.code === 4 ? '正确' : '答案错误'}</td>`
  + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-12-02 19:00:00</td></tr>`;

function startServer(verdictQueue) {
  let nextId = 9001;
  const rows = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && (u.pathname === '/submit.php' || u.pathname === '/contest.php' || u.pathname === '/submitpage.php')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body>ok</body></html>');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        const pid = parseInt((body.match(/(?:^|&)pid=(\d+)/) || [])[1] || '0', 10);
        const code = verdictQueue.length ? verdictQueue.shift() : 6;
        rows.push({ id: nextId++, pid, code });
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
    res.writeHead(200); res.end('ok');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

(async () => {
  // ── A. solveWithLlm 记账 ──
  {
    const events = [];
    const res = await core.solveWithLlm({ label: 'A', pid: 0, scope: 'contest' }, {
      llmClient: mockLlm(), emit: (n, p) => { if (n === 'solve' && p.phase === 'done') events.push(p); },
      statementMode: 'manual', manualStatement: STMT, selfCheck: false, maxVerifyRetry: 0,
    });
    const p = res.meta && res.meta.perf;
    ok('A: meta.perf 存在', !!p, JSON.stringify(res.meta && Object.keys(res.meta)));
    ok('A: 各阶段耗时都是数字',
      p && isNum(p.statementMs) && isNum(p.formatMs) && isNum(p.generateMs) && isNum(p.verifyMs) && isNum(p.totalMs),
      p && JSON.stringify(p));
    ok('A: token 计数（mock 每次 12）', p && p.tokens === 12, p && String(p.tokens));
    ok('A: 自检关闭时 proofCalls=0', p && p.proofCalls === 0, p && String(p.proofCalls));
    ok('A: 轮次=1', p && p.rounds === 1, p && String(p.rounds));
    ok('A: done 事件带同一份 perf', events.length === 1 && events[0].perf && events[0].perf.tokens === 12,
      JSON.stringify(events.map(e => e.perf)));
  }

  // ── B. runBatch 汇总 ──
  {
    const srv = await startServer([6, 4]);   // 第一次 WA，重试后 AC
    const port = srv.address().port;
    const fakePerf = { totalMs: 120, tokens: 34, proofCalls: 2, generateMs: 80, rounds: 1, statementMs: 5, formatMs: 1, verifyMs: 20 };
    const logFile = path.join(os.tmpdir(), `perf-selftest-${Date.now()}.json`);
    let n = 0;
    const obtainSource = async () => ({
      source: `int main(){return ${n++};}`,
      meta: { submitRaw: true, perf: fakePerf },
    });
    let out;
    try {
      out = await core.runBatch({
        base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
        targets: [{ label: 'A', pid: 0, scope: 'contest' }],
        submitGap: 1, pollInterval: 8, timeoutSec: 4, retry: 0, cooldownMs: 1,
        fillMode: 'none', obtainSource, dryRun: false, shouldStop: () => false, remember: false,
        autoRetry: 2, perfLog: logFile,
      }, () => {});
    } finally { srv.close(); }

    const p = out.perf;
    ok('B: out.perf 存在', !!p, JSON.stringify(Object.keys(out)));
    ok('B: solveMs 累加两次（120×2）', p && p.solveMs === 240, p && String(p.solveMs));
    ok('B: tokens 累加（34×2）', p && p.tokens === 68, p && String(p.tokens));
    ok('B: proofCalls 累加（2×2）', p && p.proofCalls === 4, p && String(p.proofCalls));
    ok('B: submitMs 有记账', p && isNum(p.submitMs) && p.submitMs >= 0, p && String(p.submitMs));
    ok('B: verdictMs 有记账', p && isNum(p.verdictMs) && p.verdictMs >= 0, p && String(p.verdictMs));
    ok('B: totalMs 有记账', p && isNum(p.totalMs) && p.totalMs >= 0, p && String(p.totalMs));
    const item = (out.items || [])[0] || {};
    ok('B: 单题带 submitMs/verdictMs', isNum(item.submitMs) && isNum(item.verdictMs),
      JSON.stringify({ submitMs: item.submitMs, verdictMs: item.verdictMs }));
    ok('B: 单题保留求解侧 perf', item.perf && item.perf.tokens === 34, JSON.stringify(item.perf));
    // E2 决策用：perf 落盘 + 每次 solve 的记录
    let rec = null;
    try { rec = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch (e) { rec = null; }
    ok('B: perf 落盘成功', !!rec && rec.cid === 1, logFile);
    const it0 = (rec && rec.items && rec.items[0]) || {};
    ok('B: 落盘含每次 solve（2 次）', (it0.perfList || []).length === 2, JSON.stringify((it0.perfList || []).length));
    ok('B: 落盘含 generateMs 字段', (it0.perfList || []).every(p => isNum(p.generateMs)), JSON.stringify(it0.perfList));
    try { fs.unlinkSync(logFile); } catch (e) { /* 清理失败无妨 */ }
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
