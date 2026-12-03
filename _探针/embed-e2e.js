'use strict';
/**
 * 内嵌引擎协议探针（HTTP 环境）：
 * 起本地服务，开一个父页面 iframe dashboard.html?embedded=1，
 * 验证 postMessage 握手：ready → providers → getstate → state。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const os = require('os');

const EXT = path.join(process.cwd(), 'extension');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/host') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<!DOCTYPE html><html><body><h1>host</h1><script>window.addEventListener("message",e=>{if(e.data&&e.data.__ojEmb){window.__emb=e.data;}});<\/script></body></html>'); }
  const fp = path.join(EXT, p);
  if (!fp.startsWith(EXT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  res.end(fs.readFileSync(fp));
});
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const udd = path.join(os.tmpdir(), 'oj-emb-' + Date.now());
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--remote-debugging-port=9233',
      '--user-data-dir=' + udd, '--window-size=900,700', `http://127.0.0.1:${port}/host`], { stdio: 'ignore' });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let targets = [];
  for (let i = 0; i < 30; i++) {
    await sleep(300);
    try { targets = await new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: 9233, path: '/json/list' }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(JSON.parse(b))); }).on('error', rej); }); if (targets.some(t => t.type === 'page')) break; } catch (_) {}
  }
  const page = targets.find(t => t.type === 'page' && t.url.includes('/host'));
  if (!page) { console.log('FAIL no page'); chrome.kill(); server.close(); process.exit(1); }
  const WebSocket = require('ws');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const evalJs = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
  await sleep(1500);

  let pass = 0, fail = 0;
  const t = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (d ? ' — ' + d : '')); } };

  // 注入 iframe 引擎 + 握手收集器
  await evalJs(`(async () => {
    const f = document.createElement('iframe');
    f.src = 'http://127.0.0.1:${port}/dashboard.html?embedded=1';
    f.style.cssText = 'width:2px;height:2px;opacity:0;position:fixed';
    document.body.appendChild(f);
    window.__msgs = [];
    window.addEventListener('message', e => { if (e.data && e.data.__ojEmb) window.__msgs.push(e.data); });
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 250));
      if (window.__msgs.some(m => m.type === 'ready')) break;
    }
    return window.__msgs.map(m => m.type).join(',');
  })()`).then(v => t('引擎 ready 握手', /ready/.test(v || ''), v));

  const types = await evalJs('window.__msgs.map(m=>m.type).join(",")');
  t('providers 预设已推送', /providers/.test(types), types);

  // getstate → state 往返
  await evalJs(`(async () => {
    const f = document.querySelector('iframe');
    f.contentWindow.postMessage({ __ojEmb: true, type: 'getstate' }, '*');
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 250));
      if (window.__msgs.some(m => m.type === 'state')) break;
    }
    const s = window.__msgs.find(m => m.type === 'state');
    return s ? JSON.stringify({ running: s.running, logged: s.logged, hasCfg: !!s.cfg, keys: Object.keys(s.cfg || {}).length }) : 'NO-STATE';
  })()`).then(v => {
    let ok = v && v !== 'NO-STATE';
    let info = v;
    try { const j = JSON.parse(v); ok = ok && j.hasCfg && j.keys >= 10 && j.running === false; } catch (_) {}
    t('getstate → state 往返（cfg 完整）', ok, info);
  });

  // savecfg → saved 往返（写内存存储）
  await evalJs(`(async () => {
    const f = document.querySelector('iframe');
    f.contentWindow.postMessage({ __ojEmb: true, type: 'savecfg', payload: { cfg: { cid: '9999', targets: 'A:0,B:1', base: 'http://127.0.0.1:${port}' } } }, '*');
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 250));
      if (window.__msgs.some(m => m.type === 'saved')) break;
    }
    return window.__msgs.some(m => m.type === 'saved') ? 'saved' : 'NO-SAVED';
  })()`).then(v => t('savecfg → saved 往返', v === 'saved', v));

  // 保存后再 getstate，验证 cid/targets 已进引擎 DOM
  await evalJs(`(async () => {
    const f = document.querySelector('iframe');
    f.contentWindow.postMessage({ __ojEmb: true, type: 'getstate' }, '*');
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 250));
      const s = window.__msgs.filter(m => m.type === 'state').pop();
      if (s && s.cfg && s.cfg.cid === '9999') return 'APPLIED:' + s.cfg.cid + '/' + s.cfg.targets;
    }
    const s = window.__msgs.filter(m => m.type === 'state').pop();
    return s ? 'STATE:' + s.cfg.cid : 'NO-STATE';
  })()`).then(v => t('面板配置已应用到引擎（cid=9999）', /APPLIED:9999/.test(v || ''), v));

  ws.close(); chrome.kill(); server.close();
  console.log(`\\n== 内嵌引擎协议探针：${pass} passed / ${fail} failed ==`);
  try { fs.rmSync(udd, { recursive: true, force: true }); } catch (_) {}
  process.exit(fail ? 1 : 0);
});
