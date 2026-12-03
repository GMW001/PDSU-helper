'use strict';
/**
 * _探针/gui-smoke.js —— GUI 冒烟：真启 Electron，跑完整「AI 出题解 → 提交 → 判决」
 * 分阶段落盘，任何一步失败都能定位到具体阶段。全离线（本地 mock OJ + mock 大模型）。
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

const TRACE = path.join(__dirname, 'smoke-trace.log');
fs.writeFileSync(TRACE, '', 'utf8');
const trace = (msg) => { fs.appendFileSync(TRACE, `[${new Date().toTimeString().slice(0, 8)}] ${msg}\n`, 'utf8'); };

process.on('uncaughtException', e => {
  trace('NODE uncaughtException: ' + (e && e.stack || e));
  try { app.exit(9); } catch { process.exit(9); }
});
process.on('unhandledRejection', e => {
  trace('NODE unhandledRejection: ' + (e && e.stack || e));
});

trace('require main.js');
require(path.join(__dirname, '..', 'electron', 'main.js'));
trace('main.js loaded');

const OUT = path.join(__dirname, '..');
const errors = [];
const rec = { submits: [], statements: 0, llmCalls: [], verdicts: [] };

// ───── mock OJ ─────
// 作业需要密码：未解锁时 contest.php 返回密码表单；POST 正确密码后授权记在会话(PHPSESSID)上
const PW = '作业密码123';
const unlockedSessions = new Set();
const LOCKED_HTML = `<html><body><div class="container">
  <h2>比赛尚未开始或私有，不能查看题目。</h2>
  <a href='contestrank.php?cid=3071'>点击这里查看做题排名。</a>
  <form method=post action='contest.php?cid=3071'>竞赛&作业 密码:<input class=input-mini type=password name=password><input class=btn type=submit></form>
</div></body></html>`;

const PLAN = { 3: [6, 4], 4: [4] };
const served = { 3: 0, 4: 0 };
let nextId = 7000;
const rows = [];
const statusRow = ({ id, pid, result }) => {
  const btn = result === 4
    ? `<span class='btn btn-success' title='答案正确，请再接再厉。'>*正确</span><span class='btn-info'>1280426</span>`
    : `<span class='btn btn-danger'>*答案错误</span><span class='btn-info'>50%</span>`;
  return `<tr class='evenrow'><td>${id}</td><td><a href='contestrank.php?cid=3071&user_id=1#1'>tester</a></td>` +
    `<td><div class=center><a href='problem.php?cid=3071&pid=${pid}'>${String.fromCharCode(64 + pid)}</div></a></td>` +
    `<td><span class='hidden' style='display:none' result='${result}' ></span>${btn}</td>` +
    `<td class='hidden-xs'>----</td><td class='hidden-xs'>----</td><td class='hidden-xs'>----</td>` +
    `<td class='hidden-xs'>----</td><td>2026-09-30 12:00:00</td><td class='hidden-xs'>admin</td></tr>`;
};

const ojServer = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  const body = [];
  req.on('data', c => body.push(c));
  req.on('end', () => {
    const raw = Buffer.concat(body).toString('utf8');
    if (p === '/submit.php' && req.method === 'GET') { res.writeHead(302, { Location: '/status.php' }); return res.end(); }
    if (p === '/contest.php') {
      // 会话级密码：未解锁返回密码表单，POST 正确密码后记在该 PHPSESSID 上
      const sidM = (req.headers.cookie || '').match(/PHPSESSID=([^;]+)/);
      const sidVal = sidM ? sidM[1] : '(无)';
      if (req.method === 'POST' && u.searchParams.get('cid')) {
        const f = new URLSearchParams(raw);
        rec.passwordPosts = rec.passwordPosts || [];
        rec.passwordPosts.push({ sid: sidVal, password: f.get('password') });
        if (f.get('password') === PW) unlockedSessions.add(sidVal);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
        return res.end(unlockedSessions.has(sidVal) ? '<html><body>已解锁：题目列表</body></html>' : LOCKED_HTML);
      }
      // 作业列表页（选择器用）：表头 ID|Name|Status|Private|Creator，id 在 contest.php?cid= 里
      if (!u.searchParams.get('cid')) {
        const rows = [
          ['7001', '测试班-链表作业-DS', '运行中 剩余 10天1小时2分3秒', '私有', '4345'],
          ['7002', '测试班-顺序表作业-DS', '运行中 剩余 12天3小时4分5秒', '私有', '4345'],
          ['6999', '已结束的老作业', '已结束@2026-09-01 21:00:00', '公开', '4345'],
        ];
        res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
        return res.end(`<html><body><table>
          <tr class='toprow'><th>ID</th><th>Name</th><th>Status</th><th>Private</th><th>Creator</th></tr>
          ${rows.map(r => `<tr><td>${r[0]}</td><td><a href='contest.php?cid=${r[0]}'>${r[1]}</a></td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('')}
        </table></body></html>`);
      }
      // 带 cid 的作业页：看会话是否已解锁
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end(unlockedSessions.has(sidVal) ? '<html><body>已解锁：题目列表</body></html>' : LOCKED_HTML);
    }
    if (p === '/problem.php') {
      rec.statements++;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end(`<html><body><div id="problem-content"><h2>A+B Problem</h2>
        <p>输入两个整数 a 和 b（|a|,|b| &le; 10^9），输出它们的和。</p>
        <b>输入样例</b><pre>1 2</pre><b>输出样例</b><pre>3</pre></div>
        <div id="other">XYZ_SHOULD_NOT_APPEAR</div></body></html>`);
    }
    if (p === '/submitpage.php') { res.writeHead(200); return res.end('<html>form</html>'); }
    // 供「浏览器登录」测试用：一个会设置 PHPSESSID 的假登录页
    if (p === '/loginpage.php' || p === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end(`<html><body><h2>假登录页</h2>
        <button id="dologin" onclick="document.cookie='PHPSESSID=SID_FROM_LOGIN_WINDOW_9f3a; path=/';document.title='LOGGED_IN'">登录</button>
        </body></html>`);
    }
    if (p === '/submit.php' && req.method === 'POST') {
      const f = new URLSearchParams(raw);
      const pid = Number(f.get('pid'));
      rec.submits.push({ pid, aceKey: f.get('ace_key') || '', cid: f.get('cid'), src: Buffer.from(f.get('source') || '', 'base64').toString('utf8') });
      const idx = served[pid] || 0;
      const plan = PLAN[pid] || [4];
      const result = plan[Math.min(idx, plan.length - 1)];
      served[pid] = idx + 1;
      rec.verdicts.push({ pid, result });
      rows.unshift({ id: nextId++, pid, result });
      res.writeHead(302, { Location: '/status.php' });
      return res.end();
    }
    if (p === '/status.php') {
      const head = `<tr class='toprow'><th>提交编号</th><th>用户</th><th>问题</th><th>结果</th>` +
        `<th class='hidden-xs'>内存</th><th class='hidden-xs'>耗时</th><th class='hidden-xs'>语言</th>` +
        `<th class='hidden-xs'>代码长度</th><th>提交时间</th><th class='hidden-xs'>判题机</th></tr>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end(`<html><body><table>${head}${rows.map(statusRow).join('')}</table></body></html>`);
    }
    res.writeHead(404); res.end('nf');
  });
});

// ───── mock 大模型 ─────
const llmServer = http.createServer((req, res) => {
  const body = [];
  req.on('data', c => body.push(c));
  req.on('end', () => {
    const j = JSON.parse(Buffer.concat(body).toString('utf8'));
    const user = j.messages[j.messages.length - 1].content;
    rec.llmCalls.push({
      model: j.model, stream: !!j.stream,
      hasStatement: /A\+B Problem/.test(user), hasSample: /1 2/.test(user),
      hasFeedback: /上一次提交判决/.test(user), polluted: /XYZ_SHOULD_NOT_APPEAR/.test(user),
    });
    const code = /上一次提交判决/.test(user)
      ? '#include <cstdio>\nint main(){long long a,b;if(scanf("%lld %lld",&a,&b)!=2)return 0;printf("%lld\\n",a+b);return 0;}'
      : 'int main(){return 0;}';
    const answer = `思路：求和。\n\n\`\`\`cpp\n${code}\n\`\`\`\n`;
    if (j.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      for (const piece of answer.match(/[\s\S]{1,19}/g) || []) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
      }
      if (j.stream_options && j.stream_options.include_usage) {
        res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 300, completion_tokens: 90, total_tokens: 390 } })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: answer }, finish_reason: 'stop' }], usage: { prompt_tokens: 300, completion_tokens: 90, total_tokens: 390 } }));
  });
});

app.disableHardwareAcceleration();

/** 在渲染进程里跑一段代码，带错误捕获，永远返回对象而不是 reject */
async function evalSafe(win, code, tag) {
  try {
    const wrapped = `(async () => { try { return { ok: true, value: await (${code}) }; }
      catch (e) { return { ok: false, error: String(e && e.stack || e) }; } })()`;
    const r = await win.webContents.executeJavaScript(wrapped);
    trace(`${tag}: ${r.ok ? 'ok' : 'FAIL ' + r.error}`);
    if (!r.ok) errors.push(`${tag}: ${r.error}`);
    return r;
  } catch (e) {
    trace(`${tag}: EXEC-THROW ${e && e.message || e}`);
    errors.push(`${tag}: ${e && e.message || e}`);
    return { ok: false, error: String(e && e.message || e) };
  }
}

app.whenReady().then(async () => {
  trace('app ready');
  await new Promise(r => ojServer.listen(0, '127.0.0.1', r));
  await new Promise(r => llmServer.listen(0, '127.0.0.1', r));
  const ojBase = `http://127.0.0.1:${ojServer.address().port}`;
  const llmBase = `http://127.0.0.1:${llmServer.address().port}`;
  trace(`mock OJ ${ojBase} / mock LLM ${llmBase}`);

  await new Promise(r => setTimeout(r, 900));
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { trace('FATAL main.js 没建窗口'); app.exit(3); return; }
  trace('window ok');

  win.webContents.on('console-message', (...a) => {
    const e = a[0];
    const msg = (e && typeof e === 'object' && 'message' in e) ? e.message : a[2];
    const level = (e && typeof e === 'object' && 'level' in e) ? e.level : a[1];
    if (level === 'error' || level === 3) { errors.push('console: ' + msg); trace('CONSOLE-ERROR ' + msg); }
  });
  win.webContents.on('preload-error', (_e, p, err) => { errors.push('preload: ' + err.message); trace('PRELOAD-ERROR ' + err.message); });

  await new Promise(r => setTimeout(r, 1000));

  // ★ 关键：清掉上次运行留在 localStorage 里的配置，再重载页面。
  // 否则主窗口会带着上一次的 mock 端口启动（那些临时服务早就关了），测试结果被污染。
  {
    const cleared = await win.webContents.executeJavaScript(
      `(() => { const n = Object.keys(localStorage).length; localStorage.clear(); return n; })()`);
    trace('清掉 localStorage 键数: ' + cleared);
    await win.webContents.reload();
    await new Promise(r => setTimeout(r, 1200));
  }

  // ── 阶段 A：DOM 就绪 ──
  const dom = await evalSafe(win, `(() => {
    const ids = [...document.querySelectorAll('[id]')].map(n => n.id);
    return { hasApiBase: ids.includes('apiBase'), hasDir: ids.includes('dir'), idCount: ids.length,
             title: document.title, bridge: typeof window.oj };
  })()`, 'A-dom');
  if (!dom.ok || !dom.value.hasApiBase) { trace('FATAL DOM 不对'); app.exit(4); return; }

  // ── 阶段 B：配置 + 测试接口 ──
  const tLlm = await evalSafe(win, `(async () => {
    const q = s => document.querySelector(s);
    const set = (s, v) => { const n = q(s); n.value = v; n.dispatchEvent(new Event('change')); };
    set('#apiBase', ${JSON.stringify(llmBase)});
    set('#apiModel', 'mock-model');
    set('#apiKey', 'sk-mock');
    const cb = q('#aiEnabled'); cb.checked = true; cb.dispatchEvent(new Event('change'));
    const before = document.querySelectorAll('#log > div').length;
    q('#btnTestLlm').click();
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) { await new Promise(r => setTimeout(r, 250)); if (!q('#btnTestLlm').disabled) break; }
    return { statusText: q('#statusText').textContent, aiState: q('#aiState').textContent,
             aiStream: q('#aiStream').textContent.slice(0, 200),
             newLogs: [...document.querySelectorAll('#log > div')].slice(before).map(n => n.textContent.trim()) };
  })()`, 'B-test-llm');

  // ── 阶段 C：完整流程（AI 出题解 → 提交 → 判决 → 重试）──
  // 注意：mock 的作业需要密码，所以这里必须带上密码（真实用法也是先解锁再跑）
  const flow = await evalSafe(win, `(async () => {
    const q = s => document.querySelector(s);
    const set = (s, v) => { const n = q(s); if (!n) throw new Error('缺元素 ' + s); n.value = v; n.dispatchEvent(new Event('change')); };
    set('#base', ${JSON.stringify(ojBase)});
    set('#cid', '3071');
    set('#sid', 'mocksid');
    set('#contestPassword', ${JSON.stringify(PW)});
    set('#autoRetry', '1');
    set('#submitGap', '30');
    set('#pollInterval', '60');
    set('#timeoutSec', '20');
    const tbody = q('#targets');
    while (tbody.children.length > 2) tbody.lastElementChild.querySelector('button').click();
    await new Promise(r => setTimeout(r, 200));
    const logBefore = document.querySelectorAll('#log > div').length;
    q('#btnRun').click();
    const during = { runDisabled: q('#btnRun').disabled, stopEnabled: !q('#btnStop').disabled };
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) { await new Promise(r => setTimeout(r, 300)); if (!q('#btnRun').disabled) break; }
    return {
      during, elapsedMs: Date.now() - t0, runDisabledAfter: q('#btnRun').disabled,
      statusText: q('#statusText').textContent, dotClass: q('#dot').className,
      summary: q('#summary').innerText.replace(/\\n/g, ' '), roundPill: q('#roundPill').textContent,
      resultRows: [...document.querySelectorAll('#results tr')].map(tr => [...tr.children].map(td => td.textContent.trim())),
      aiStreamLen: q('#aiStream').textContent.length,
      aiStreamTail: q('#aiStream').textContent.slice(-200),
      checkEls: [...q('#checks').children].map(n => n.textContent.trim()),
      newLogs: [...document.querySelectorAll('#log > div')].slice(logBefore).map(n => n.textContent.trim()),
    };
  })()`, 'C-full-flow');

  // ── 阶段 D：几何 ──
  const geo = await evalSafe(win, `(() => {
    const q = s => document.querySelector(s);
    const vis = s => { const n = q(s); if (!n) return null; const st = getComputedStyle(n);
      return st.display !== 'none' && st.visibility !== 'hidden' && n.getBoundingClientRect().height > 0; };
    return { viewport: { w: innerWidth, h: innerHeight }, dpr: devicePixelRatio,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      visible: { ai: vis('#apiBase'), targets: vis('#targets'), run: vis('#btnRun'), results: vis('#results'),
                 aiStream: vis('#aiStream'), browserLoginBtn: vis('#btnBrowserLogin'), grabBtn: vis('#btnGrabSid') },
      removedFileUI: !q('#dir') && !q('#btnPickDir') };
  })()`, 'D-geometry');

  // ── 阶段 E：「浏览器登录」窗口真能取到 SID ──
  // 注意：登录成功后主进程会关闭子窗口；若在渲染进程里 await 一个长 Promise，
  // 窗口销毁会把这个 Promise 一起带走（结果变 undefined）。所以改成触发 + 主进程侧轮询。
  trace('E-login: 触发点击');
  await evalSafe(win, `(() => {
    const q = s => document.querySelector(s);
    q('#base').value = ${JSON.stringify(ojBase)};
    q('#base').dispatchEvent(new Event('change'));
    q('#sid').value = '';
    q('#btnBrowserLogin').click();
    return 'clicked';
  })()`, 'E-trigger');

  let loginWinSeen = false;
  let sidValue = '';
  for (let i = 0; i < 100; i++) {
    await new Promise(r => setTimeout(r, 250));
    const sub = BrowserWindow.getAllWindows().find(w => w !== win && !w.isDestroyed());
    if (sub && !loginWinSeen) {
      loginWinSeen = true;
      trace('E-login: 登录子窗口出现，标题=' + sub.getTitle());
      try {
        const r = await sub.webContents.executeJavaScript(
          `document.getElementById('dologin') ? (document.getElementById('dologin').click(), 'clicked') : 'no-button'`
        );
        trace('E-login: 点击假登录按钮 → ' + r);
      } catch (e) { trace('E-login: 点击失败 ' + e.message); }
    }
    const after = await evalSafe(win, `document.querySelector('#sid').value`, 'E-poll');
    if (after.ok && after.value) { sidValue = after.value; break; }
  }
  trace('E-login: 结果 sid=' + (sidValue ? 'GOT(' + sidValue.slice(0, 12) + '…)' : 'MISSING'));

  const loginFlow = await evalSafe(win, `(() => {
    const q = s => document.querySelector(s);
    return { sid: q('#sid').value, statusText: q('#statusText').textContent,
             hints: [...document.querySelectorAll('#log > div')].slice(-8).map(n => n.textContent.trim()) };
  })()`, 'E-final');

  // ── 阶段 F：作业选择器（listContests 真走一遍）──
  const contests = await evalSafe(win, `(async () => {
    const r = await window.oj.listContests({ base: ${JSON.stringify(ojBase)}, pages: 1 });
    return { ok: r.ok, total: r.contests ? r.contests.length : 0,
             running: r.running ? r.running.map(c => ({ cid: c.cid, name: c.name, remain: c.remain, private: c.private })) : [],
             pending: r.pending ? r.pending.length : 0,
             ended: r.ended ? r.ended.map(c => c.cid) : [] };
  })()`, 'F-contest-list');

  // 点“选择作业…”会弹原生对话框，测试里不点（会阻塞），只验证按钮存在且可用
  const pickerBtn = await evalSafe(win, `(() => {
    const b = document.querySelector('#btnPickContest');
    return { exists: !!b, text: b ? b.textContent : '', enabled: b ? !b.disabled : false,
             cidInput: !!document.querySelector('#cid'), namePill: document.querySelector('#contestName') ? document.querySelector('#contestName').textContent : null };
  })()`, 'F-picker-btn');

  // ── 阶段 G：私有作业密码（错密码 → 正确密码 → 解锁后预检通过）──
  const pwFlow = await evalSafe(win, `(async () => {
    const q = s => document.querySelector(s);
    const set = (s, v) => { const n = q(s); if (!n) throw new Error('缺元素 ' + s); n.value = v; n.dispatchEvent(new Event('change')); };
    const wait = async (btn) => { const t0 = Date.now(); while (Date.now() - t0 < 20000) { await new Promise(r => setTimeout(r, 200)); if (!q(btn).disabled) break; } };
    set('#base', ${JSON.stringify(ojBase)});
    set('#cid', '3071');
    set('#sid', 'mocksid');
    const out = {};

    // 1) 不带密码预检 → 应明确报“需要密码”
    const before = [...document.querySelectorAll('#log > div')].length;
    q('#contestPassword').value = '';
    q('#contestPassword').dispatchEvent(new Event('change'));
    q('#btnTest').click(); await wait('#btnTest');
    out.withoutPassword = {
      checks: [...q('#checks').children].map(n => n.textContent.trim()),
      logs: [...document.querySelectorAll('#log > div')].slice(before).map(n => n.textContent.trim()),
    };

    // 2) 错密码解锁 → 应失败
    set('#contestPassword', '错的密码');
    const b2 = [...document.querySelectorAll('#log > div')].length;
    q('#btnUnlock').click(); await wait('#btnUnlock');
    out.wrongPassword = {
      status: q('#statusText').textContent,
      logs: [...document.querySelectorAll('#log > div')].slice(b2).map(n => n.textContent.trim()),
    };

    // 3) 正确密码解锁 → 应成功，并自动跑一遍测试登录
    set('#contestPassword', ${JSON.stringify(PW)});
    const b3 = [...document.querySelectorAll('#log > div')].length;
    q('#btnUnlock').click(); await wait('#btnUnlock');
    out.rightPassword = {
      status: q('#statusText').textContent,
      checks: [...q('#checks').children].map(n => n.textContent.trim()),
      logs: [...document.querySelectorAll('#log > div')].slice(b3).map(n => n.textContent.trim()),
    };
    return out;
  })()`, 'G-password');

  const report = {
    dom: dom.value, testLlm: tLlm.value, flow: flow.value, geo: geo.value,
    login: {
      loginWinSeen, sidValue,
      windowGone: !BrowserWindow.getAllWindows().some(w => w !== win),
      flow: loginFlow.value,
    },
    contests: contests.value, pickerBtn: pickerBtn.value,
    passwordFlow: pwFlow.value,
    rec, errors,
  };
  fs.writeFileSync(path.join(__dirname, 'gui-probe.json'), JSON.stringify(report, null, 2), 'utf8');
  try {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(__dirname, 'gui-screenshot.png'), img.toPNG());
    trace('截图已存');
  } catch (e) { trace('截图失败: ' + e.message); }

  trace('DONE errors=' + errors.length);
  console.log('SMOKE_DONE errors=' + errors.length);
  app.exit(errors.length ? 1 : 0);
}).catch(e => {
  trace('FATAL ' + (e && e.stack || e));
  console.error('SMOKE_FATAL ' + (e && e.message || e));
  app.exit(2);
});
