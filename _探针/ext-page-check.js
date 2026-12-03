// 用本地 HTTP 服务 serve extension 目录 + headless Chrome + CDP，
// 验证 dashboard.html 的 DOM/脚本能在浏览器环境跑起来：
//   ① core.js 加载后 window.OJCore 就绪、API 齐全
//   ② 无 console error（浏览器脚本层）
//   ③ 界面元素齐全、事件绑定不报错
// 说明：扩展专有的 manifest/chrome.* API 需在真实浏览器"加载已解压扩展"验证；
//       这里验证的是与浏览器兼容的核心 JS（已避开 content-verifier 的 headless 限制）。
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXT = path.join(__dirname, '..', 'extension');
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.png':'image/png', '.css':'text/css' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/dashboard.html';
  const fp = path.join(EXT, p);
  if (!fp.startsWith(EXT) || !fs.existsSync(fp)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  res.end(fs.readFileSync(fp));
});

function getJson(urlPath) {
  return new Promise((resolve, reject) => {
    http.get({ host:'127.0.0.1', port:9224, path:urlPath }, res => {
      let b=''; res.on('data',d=>b+=d); res.on('end',()=>{try{resolve(JSON.parse(b));}catch(e){reject(e);}});
    }).on('error', reject);
  });
}

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const { spawn } = require('child_process');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const udd = path.join(require('os').tmpdir(), 'oj-page-' + Date.now());
  const chrome = spawn(chromePath, [
    '--headless=new','--disable-gpu','--no-sandbox','--no-first-run',
    '--remote-debugging-port=9224', `--user-data-dir=${udd}`,
    `http://127.0.0.1:${port}/dashboard.html`,
  ], { stdio:'ignore' });

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let targets = [];
  for (let i=0;i<30;i++) { await sleep(300); try { targets = await getJson('/json/list'); if (targets.some(t=>t.type==='page' && t.url.includes('dashboard'))) break; } catch(_){} }
  const page = targets.find(t => t.type==='page' && t.url.includes('dashboard'));
  if (!page) { chrome.kill(); server.close(); console.error('没找到 dashboard target'); process.exit(1); }

  const WebSocket = global.WebSocket;
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq=0; const pending=new Map(); const errs=[];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method==='Runtime.consoleAPICalled' && m.params.type==='error')
      errs.push((m.params.args||[]).map(a=>a.value||a.description||'').join(' '));
    if (m.method==='Runtime.exceptionThrown')
      errs.push('EX: '+((m.params.exceptionDetails.exception||{}).description||m.params.exceptionDetails.text));
  });
  const send=(method,params={})=>new Promise(res=>{const id=++seq;pending.set(id,res);ws.send(JSON.stringify({id,method,params}));});
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  await send('Runtime.enable');
  await sleep(1500); // dashboard.js 的异步 IIFE（loadCfg 走 chrome.storage 会失败但被兜住）

  const expr = `JSON.stringify({
    core: !!window.OJCore,
    apiCount: window.OJCore ? Object.keys(window.OJCore).length : 0,
    hasRunBatch: !!(window.OJCore && typeof window.OJCore.runBatch==='function'),
    hasLlm: !!(window.OJCore && typeof window.OJCore.LlmClient==='function'),
    title: document.title,
    btnStart: !!document.getElementById('btnStart'),
    logLen: (document.getElementById('log')||{}).textContent ? document.getElementById('log').textContent.length : 0,
    aceWorks: !!(window.OJCore && window.OJCore.makeAceKey('PHPSESSID=x; lastlang=1').length===64)
  })`;
  const r = await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  const state = JSON.parse(r.result.result.value);
  console.log('浏览器页面状态:', JSON.stringify(state,null,2));

  let pass=0,fail=0; const t=(n,c)=>{if(c){pass++;console.log('PASS '+n);}else{fail++;console.log('FAIL '+n);}};
  t('core.js 在浏览器加载成功', state.core);
  t('API 齐全(>70)', state.apiCount>70);
  t('runBatch 可用', state.hasRunBatch);
  t('LlmClient 可用', state.hasLlm);
  t('makeAceKey 浏览器内可用', state.aceWorks);
  t('界面渲染(按钮存在)', state.btnStart);
  t('无浏览器脚本错误', errs.length===0, errs.slice(0,3).join(' | '));
  if (errs.length) console.log('  错误:', errs.slice(0,5).join(' | '));

  // ── 悬浮窗（float-test.html：假 OJ 页 + floating.js） ──
  await send('Page.navigate',{url:`http://127.0.0.1:${port}/float-test.html`});
  await sleep(1500);
  const expr2 = `JSON.stringify({
    ready: !!window.__ojPanelReady,
    panel: !!document.getElementById('ojfPanel'),
    head: !!document.getElementById('ojfHead'),
    startBtn: !!document.getElementById('ojfStart'),
    stopBtn: !!document.getElementById('ojfStop'),
    logBox: ((document.getElementById('ojfLog')||{}).textContent||'').length,
    pct: (document.getElementById('ojfPct')||{}).textContent,
    tabs: document.querySelectorAll('.ojf-tab').length,
    ball: !!document.getElementById('ojfBall')
  })`;
  const r2 = await send('Runtime.evaluate',{expression:expr2,returnByValue:true});
  const fp = JSON.parse(r2.result.result.value);
  console.log('悬浮窗页面状态:', JSON.stringify(fp,null,2));
  t('悬浮窗渲染(面板/顶栏/球)', fp.ready && fp.panel && fp.head && fp.ball);
  t('悬浮窗控件(开始/停止/日志/配置/进度/标签)', fp.startBtn && fp.stopBtn && fp.tabs===4 && typeof fp.pct==='string');
  t('悬浮窗预览日志已写入', fp.logBox>0);
  t('悬浮窗无脚本错误', errs.length===0, errs.slice(0,3).join(' | '));

  // ── 展开状态持久化回归：收起→刷新仍是小球；点球展开→刷新仍是面板 ──
  const evalVal = async expression => JSON.parse((await send('Runtime.evaluate', { expression, returnByValue:true })).result.result.value);
  await evalVal(`(function(){document.getElementById('ojfMin').click();return '1';})()`);
  const collapsed = await evalVal(`JSON.stringify({
    ls: localStorage.getItem('ojfCollapsed'),
    hidden: document.getElementById('ojfPanel').classList.contains('ojf-hidden'),
    ballOn: document.getElementById('ojfBall').classList.contains('on')
  })`);
  t('收起：写入 ojfCollapsed=1', collapsed.ls === '1', 'ls='+collapsed.ls);
  t('收起：面板隐藏 + 小球显示', collapsed.hidden && collapsed.ballOn);

  await send('Page.reload'); await sleep(1500);
  const afterReload1 = await evalVal(`JSON.stringify({
    hidden: document.getElementById('ojfPanel').classList.contains('ojf-hidden'),
    ballOn: document.getElementById('ojfBall').classList.contains('on')
  })`);
  t('刷新后仍保持小球状态', afterReload1.hidden && afterReload1.ballOn,
    `hidden=${afterReload1.hidden} ballOn=${afterReload1.ballOn}`);

  await evalVal(`(function(){document.getElementById('ojfBall').click();return '1';})()`);
  const expanded = await evalVal(`JSON.stringify({
    ls: localStorage.getItem('ojfCollapsed'),
    hidden: document.getElementById('ojfPanel').classList.contains('ojf-hidden'),
    ballOn: document.getElementById('ojfBall').classList.contains('on')
  })`);
  t('展开：写入 ojfCollapsed=0', expanded.ls === '0', 'ls='+expanded.ls);

  await send('Page.reload'); await sleep(1500);
  const afterReload2 = await evalVal(`JSON.stringify({
    hidden: document.getElementById('ojfPanel').classList.contains('ojf-hidden'),
    ballOn: document.getElementById('ojfBall').classList.contains('on')
  })`);
  t('刷新后仍保持展开状态', !afterReload2.hidden && !afterReload2.ballOn,
    `hidden=${afterReload2.hidden} ballOn=${afterReload2.ballOn}`);

  ws.close(); chrome.kill(); server.close();
  console.log(`\n== 扩展页面浏览器自检：${pass} passed / ${fail} failed ==`);
  process.exit(fail?1:0);
}
main().catch(e=>{console.error('异常:',e);process.exit(1);});
