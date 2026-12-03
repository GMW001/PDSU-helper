// 浏览器插件版端到端自测：加载打包后的 extension/core.js（浏览器 shim），
// 用本地 mock OJ 服务器跑 runBatch，验证：
//   ① fetch shim 能发 GET/POST（含 body）
//   ② submit.php 的 302 被识别为"提交成功"（accepted）
//   ③ 轮询拿到判决、结果汇总正确
//   ④ 失败重试链路（dupsame/加码）在浏览器版同样工作
//   ⑤ ace_key 与桌面版一致（另测）
const http = require('http');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

// ── 加载打包产物（模拟浏览器：需要 window 全局）──
global.window = global;
require('../extension/core.js');
const core = global.OJCore;
ok('core.js 暴露 OJCore', !!core);
ok('关键 API 齐全', ['runBatch','solveWithLlm','OjClient','makeAceKey','parseStatus'].every(k => typeof core[k] === 'function'));

// ── ace_key 与桌面版一致 ──
const desktop = require('../lib/ojcore.js');
const cookie = 'PHPSESSID=abc123def456; lastlang=1';
ok('ace_key 与桌面版字节一致', desktop.makeAceKey(cookie, 1700000000123) === core.makeAceKey(cookie, 1700000000123));

function rowHtml(id, pid, code, verdictText) {
  return `<tr><td>${id}</td><td>u</td>`
    + `<td><a href="problem.php?cid=1&pid=${pid}">P${pid}</a></td>`
    + `<td><span class="hidden">result=${code}</span>${verdictText}</td>`
    + `<td>2084</td><td>3</td><td>C++</td><td>100B</td><td>2026-11-18 22:00:00</td></tr>`;
}
function startServer(verdictQueue, tracker) {
  let nextId = 1001;
  const rows = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && u.pathname === '/submit.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('ace.js文件错误。请勿修改文件');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/submit.php') {
      let body = '';
      req.on('data', d => (body += d));
      req.on('end', () => {
        const code = verdictQueue.length ? verdictQueue.shift() : 4;
        rows.unshift(rowHtml(nextId++, tracker.pid, code, code === 4 ? '正确' : '答案错误'));
        tracker.posts.push(body);
        res.writeHead(302, { Location: '/status.php' });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/status.php') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><table>' + rows.join('\n') + '</table></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>ok</body></html>');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function run(verdicts, answers) {
  const tracker = { posts: [], pid: 0 };
  const srv = await startServer(verdicts.slice(), tracker);
  const port = srv.address().port;
  const events = [];
  const calls = [];
  const obtainSource = async (t, opts) => {
    calls.push(opts);
    return { source: answers[Math.min(calls.length - 1, answers.length - 1)], meta: { submitRaw: true } };
  };
  let out;
  try {
    out = await core.runBatch({
      base: `http://127.0.0.1:${port}`, sid: 'fake', cid: 1, user: 'u',
      targets: [{ label: 'A', pid: 0, scope: 'contest' }],
      submitGap: 1, pollInterval: 20, timeoutSec: 8, retry: 1, autoRetry: 2,
      fillMode: 'none', skipAc: false, obtainSource,
    }, ev => events.push(ev));
  } finally {
    srv.close();
  }
  return { out, events, tracker, calls };
}

const GOOD = 'int main(){return 0;}';
const BAD = 'int main(){return 1;}';

(async () => {
  // 场景 A：一次 AC —— 验证提交成功判定 + 轮询
  {
    const { out, events, tracker } = await run([4], [GOOD]);
    ok('A: submit.php 收到 POST', tracker.posts.length === 1, `posts=${tracker.posts.length}`);
    ok('A: POST _body 含 source 明文', tracker.posts[0] && tracker.posts[0].includes('source='));
    ok('A: POST 带 ace_key', tracker.posts[0] && tracker.posts[0].includes('ace_key='));
    const submitEv = events.find(e => e.type === 'submit');
    ok('A: 302 被识别为提交成功(accepted)', !!(submitEv && submitEv.accepted), submitEv ? ('http='+submitEv.http) : 'no submit event');
    ok('A: 终判 AC', out.ac === 1, 'ac=' + out.ac);
    const done = events.find(e => e.type === 'done');
    ok('A: done 事件带结果', !!(done && done.items && done.items.length === 1));
  }

  // 场景 B：先 WA 再 AC —— 验证浏览器版重试链路
  {
    const { out, events, calls } = await run([6, 4], [BAD, GOOD]);
    ok('B: 触发了重试', calls.length >= 2, 'calls=' + calls.length);
    ok('B: 重试 feedback 带上一版判决', calls.length >= 2 && /答案错误|上一次提交/.test(calls[1].feedback || ''), calls[1] && calls[1].feedback);
    ok('B: 重试后 AC', out.ac === 1, 'ac=' + out.ac);
  }

  // 场景 C：shim 协议判定 —— lib/llm.js 调 mod.request 不传 agent，
  // https.request 必须恒走 https:（否则 LLM 请求全发成明文 http，2026-11-18 真实踩过）
  {
    const httpsShim = require('../extension/shim/https.js');
    const httpShim = require('../extension/shim/http.js');
    const seen = [];
    globalThis.fetch = async url => {
      seen.push(String(url));
      return { status: 200, type: 'basic', headers: { get: () => '', forEach: () => {} }, arrayBuffer: async () => new ArrayBuffer(0), body: null };
    };
    const ask = (mod) => new Promise(r => {
      const q = mod.request({ hostname: 'api.deepseek.com', path: '/v4/chat/completions', method: 'POST', headers: {} }, () => {});
      q.on('error', () => {});
      q.end();
      setTimeout(r, 30);
    });
    await ask(httpsShim);
    ok('C: https.request 恒走 https（不传 agent 的 LLM 调用）', seen[0] && seen[0].startsWith('https://'), seen[0]);
    await ask(httpsShim);
    ok('C: https.request + agent 也走 https', seen[1] && seen[1].startsWith('https://'), seen[1]);
    await ask(httpShim);
    ok('C: http.request 恒走 http', seen[2] && /^http:\/\//.test(seen[2]), seen[2]);
    delete globalThis.fetch; // 还原，避免影响后续场景
  }

  console.log(`\n== 浏览器插件版 e2e：${pass} passed / ${fail} failed ==`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('E2E 异常：', e); process.exit(1); });
