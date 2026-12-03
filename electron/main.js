'use strict';
/**
 * electron/main.js —— 桌面版主进程
 * 只做三件事：开窗口、把 IPC 桥给渲染进程、跑 lib/ojcore 的批量流程。
 * 网络/文件全都留在主进程，渲染进程沙箱化（contextIsolation + 无 nodeIntegration）。
 */

const { app, BrowserWindow, ipcMain, dialog, shell, session } = require('electron');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { DEFAULT_OJ_BASE } = require('../lib/config');

const core = require('../lib/ojcore');
const SITE = require('../lib/site').getSite();
const cookies = require('../lib/cookies');
const { LlmClient, DEFAULT_SYSTEM } = require('../lib/llm');

let win = null;
let running = false;
let stopFlag = false;
let loginWin = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'PDSU减负助手',
    backgroundColor: '#10141c',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => { win = null; });
}

// ★ 单实例锁：多开时几个实例共用同一 userData 与 persist:oj-login 分区，
//   互相清 cookie、互相抢会话，表现就是登录窗口「开了就关」（看似闪退）。
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => {
    stopFlag = true;
    if (process.platform !== 'darwin') app.quit();
  });
}

const send = (channel, payload) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
};

/** 只读用的 OjClient（列作业、取状态等，不需要会话也能跑） */
const coreOj = (cfg = {}) => new core.OjClient({
  base: cfg.base || DEFAULT_OJ_BASE,
  sid: cfg.sid || '',
  cid: Number(cfg.cid) || 0,
  retry: Number(cfg.retry ?? 1),
  timeoutMs: 20000,
});

// ─────────────────────── IPC ───────────────────────

ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: '选择源码目录', properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('pick-file', async (_e, defaultPath) => {
  const r = await dialog.showOpenDialog(win, {
    title: '选择源码文件',
    defaultPath: defaultPath || undefined,
    properties: ['openFile'],
    filters: [{ name: 'C++ 源码', extensions: ['cpp', 'cc', 'cxx', 'c'] }, { name: '所有文件', extensions: ['*'] }],
  });
  return r.canceled ? null : r.filePaths[0];
});

/** 读文件 + 探测状态（GUI 的“源码就绪”预检，不动网络） */
ipcMain.handle('read-file', async (_e, filePath) => {
  try {
    const [buf, st] = await Promise.all([fsp.readFile(filePath), fsp.stat(filePath)]);
    return { ok: true, size: st.size, mtime: st.mtimeMs, text: buf.toString('utf8') };
  } catch (e) {
    return { ok: false, error: e.code === 'ENOENT' ? '文件不存在' : e.message };
  }
});

ipcMain.handle('stat-file', async (_e, filePath) => {
  try {
    const st = await fsp.stat(filePath);
    return { ok: true, size: st.size };
  } catch (e) {
    return { ok: false, error: e.code === 'ENOENT' ? '文件不存在' : e.message };
  }
});

ipcMain.handle('open-path', async (_e, p) => {
  if (p && fs.existsSync(p)) shell.showItemInFolder(p);
});

// ─────────────── 作业选择 ───────────────

/** 拉作业/比赛列表（未登录也能看，方便先找到该选哪个） */
ipcMain.handle('list-contests', async (_e, cfg) => {
  try {
    const client = coreOj(cfg);
    const r = await core.fetchContests(client, { pages: Number(cfg.pages) || 3 });
    if (!r.ok) return { ok: false, error: r.error };
    const running = r.contests.filter(c => c.status === 'running');
    const pending = r.contests.filter(c => c.status === 'pending');
    return { ok: true, contests: r.contests, running, pending, ended: r.contests.filter(c => c.status === 'ended') };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
});

/** 弹一个原生选择框让用户挑作业（默认只列"运行中"的；列表过长时分两批） */
ipcMain.handle('pick-contest', async (_e, cfg) => {
  try {
    const client = coreOj(cfg);
    const r = await core.fetchContests(client, { pages: Number(cfg.pages) || 3 });
    if (!r.ok) return { ok: false, error: r.error };

    const MAX = 8;   // 原生对话框按钮过多会溢出，超出就只给前 N 个 + "显示更多"
    const label = c => {
      const st = c.status === 'running' ? `运行中${c.remain ? '·剩' + c.remain : ''}`
        : c.status === 'pending' ? '未开始' : (c.statusText || '已结束');
      const name = c.name.length > 30 ? c.name.slice(0, 29) + '…' : c.name;
      return `${c.private ? '🔒' : '　'} [${c.cid}] ${name} — ${st}`;
    };

    const ask = async (list, title, message) => {
      const MORE = `显示更多（还有 ${list.length - MAX} 个）`;
      const CANCEL = '取消';
      const shown = list.slice(0, MAX);
      const buttons = [...shown.map(label), ...(list.length > MAX ? [MORE] : []), CANCEL];
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        title,
        message,
        detail: '🔒 = 私有作业：需要你的账号已在名单里，否则题面会显示 Not Invited!。\n列表来自 /contest.php，未登录也能读。',
        buttons,
        defaultId: 0,
        cancelId: buttons.length - 1,
        noLink: true,
      });
      if (response < shown.length) return { picked: shown[response] };
      if (list.length > MAX && response === shown.length) return { more: true };
      return { canceled: true };
    };

    // 第一批：运行中 + 未开始（跑得动的作业）
    const active = r.contests.filter(c => c.status !== 'ended');
    if (!active.length) {
      // 一个进行中的都没有，退而列全部
      const all = r.contests.slice(0, MAX);
      const res = await ask(all, '选择作业 / 比赛', '当前没有进行中的作业，下面是最近的比赛');
      return res.picked ? { ok: true, contest: res.picked } : { ok: false, canceled: true };
    }

    const first = await ask(active, '选择作业 / 比赛', `选择一个作业（进行中/未开始共 ${active.length} 个）`);
    if (first.picked) return { ok: true, contest: first.picked };
    if (first.canceled) return { ok: false, canceled: true };

    // 第二批：全部（含已结束，方便查历史）
    const all = r.contests.slice().sort((a, b) => b.cid - a.cid);
    const second = await ask(all, '全部作业 / 比赛', `共 ${all.length} 个（含已结束）`);
    return second.picked ? { ok: true, contest: second.picked } : { ok: false, canceled: true };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
});

/** 用密码解锁作业（HUSTOJ 把授权记在会话里，之后题面/提交就都通了） */
ipcMain.handle('unlock-contest', async (_e, cfg) => {
  try {
    const client = coreOj(cfg);
    const r = await core.unlockContest(client, Number(cfg.cid), cfg.password || '');
    if (r.ok) return { ok: true, already: !!r.alreadyUnlocked };
    return { ok: false, needsPassword: !!r.needsPassword, error: r.error || '解锁失败' };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
});

// ─────────────── PHPSESSID 获取 ───────────────

/** 从浏览器 cookie 库抓（Chromium v10/v11 可解；v20 会如实说明解不开） */
ipcMain.handle('grab-sid', async (_e, { base, cookieName = SITE.auth.cookieName }) => {
  let host;
  try { host = new URL(base).hostname; } catch { return { ok: false, error: '站点地址不合法' }; }
  try {
    const installed = cookies.listInstalledBrowsers();
    const r = await cookies.grabCookie(host, cookieName);
    const usable = r.found.filter(f => f.value && !f.expired);
    return {
      ok: usable.length > 0,
      host, installed, found: r.found, attempts: r.attempts, summary: r.summary,
      nodeSqlite: r.nodeSqlite,
      sid: usable.length ? usable[0].value : '',
      error: usable.length ? '' : (r.found.some(f => f.appBound)
        ? '浏览器里的 cookie 是 v20（App-Bound 加密），无法解密 —— 请用“浏览器登录”方式'
        : '没找到 PHPSESSID'),
    };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
});

/**
 * 验证一个 PHPSESSID 是否"真的登录了"。
 *
 * ★ 关键坑（实测）：本站对每个访客都会立刻下发一个 PHPSESSID（匿名会话），
 *   所以"cookie 存在"完全不能说明已登录 —— 只看 cookie 会导致登录窗口开窗即关（闪退）。
 *   判据只能用 submit.php：302 跳转 = 已登录；500(0字节) = 匿名会话。
 */
async function probeSession(base, sid) {
  if (!sid) return { ok: false, reason: '没有 cookie' };
  try {
    const r = await core.request('GET', `${String(base).replace(/\/+$/, '')}${SITE.endpoints.submit}`, {
      headers: { Cookie: `${SITE.auth.cookieName}=${sid}; lastlang=1`, Referer: `${String(base).replace(/\/+$/, '')}/` },
      retry: 0, timeoutMs: 15000,
    });
    // 本站口径（实测 2026-09-30）：有效会话 → submit.php 返回 200（正文 ace.js 提示），并非 3xx；
    // 匿名会话 → 500 且 0 字节。早期只认 3xx，导致登录成功也检测不到、窗口永不自动关闭。
    const anonymous = r.status === 500 && !r.body.length;
    const loggedIn = !anonymous && r.status >= 200 && r.status < 400;
    return {
      ok: loggedIn, http: r.status,
      anonymous,
      reason: loggedIn ? '已登录' : (anonymous ? '匿名会话（未登录）' : `HTTP ${r.status}`),
    };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

/**
 * 应用内登录窗口：用 Electron 自己的会话打开 OJ 页面，用户正常登录，
 * 登录后自动从该会话读走 PHPSESSID。
 * 这条路与系统浏览器的 cookie 加密方式无关，永远可用。
 */
ipcMain.handle('browser-login', async (_e, { base, cookieName = SITE.auth.cookieName, timeoutSec = 300 }) => {
  if (loginWin && !loginWin.isDestroyed()) { loginWin.focus(); return { ok: false, error: '登录窗口已打开' }; }

  let origin;
  try { origin = new URL(base); } catch { return { ok: false, error: '站点地址不合法' }; }

  const part = session.fromPartition('persist:oj-login');

  // 先清掉分区里可能残留的匿名/过期会话，避免"一开窗就命中旧 cookie"
  let clearedStale = 0;
  try {
    const stale = await part.cookies.get({ name: cookieName });
    for (const c of stale) {
      const url = `${c.secure ? 'https' : 'http'}://${String(c.domain).replace(/^\./, '')}${c.path || '/'}`;
      try { await part.cookies.remove(url, c.name); clearedStale++; } catch { /* 忽略单个失败 */ }
    }
  } catch { /* 忽略 */ }

  return await new Promise(resolve => {
    const openedAt = Date.now();
    let settled = false;
    let cleared = 0;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      clearTimeout(killTimer);
      try { if (loginWin && !loginWin.isDestroyed()) loginWin.close(); } catch { /* 忽略 */ }
      loginWin = null;
      resolve(payload);
    };

    loginWin = new BrowserWindow({
      width: 1000,
      height: 760,
      parent: win || undefined,
      modal: false,
      title: `登录 ${origin.host} —— 登录成功后会提示并自动关闭`,
      autoHideMenuBar: true,
      webPreferences: {
        partition: 'persist:oj-login',
        contextIsolation: true,
        nodeIntegration: false,
        userAgent: core.UA,
      },
    });

    // ── 临时探针（2026-09-30）：追"验证码图用的会话"和"登录 POST 用的会话"是否一致 ──
    // 打包版运行在 asar 里，app.asar 是只读的，日志必须写到可写目录（userData），
    // 否则打包版里探针会静默失效。源码模式下同一个路径也能用。
    const TRACE = path.join(app.getPath('userData'), 'login-trace.log');
    const trace = (msg) => { try { fs.appendFileSync(TRACE, `[${new Date().toISOString()}] ${msg}\n`); } catch { /* 忽略 */ } };
    try {
      trace(`══════ 开新登录窗口 base=${base} ══════`);
      trace(`══ 日志文件：${TRACE} ══`);
      loginWin.webContents.session.webRequest.onBeforeSendHeaders(
        { urls: [...SITE.auth.vcodePaths, ...SITE.auth.loginPaths].map(p => `*://*${p}*`) },
        (details, cb) => {
          const ck = (details.requestHeaders && details.requestHeaders.Cookie) || '(无 Cookie)';
          trace(`REQ  ${details.method} ${details.url}\n     Cookie: ${ck}`);
          cb({ requestHeaders: details.requestHeaders });
        });
      loginWin.webContents.session.webRequest.onCompleted(
        { urls: [...SITE.auth.vcodePaths, ...SITE.auth.loginPaths].map(p => `*://*${p}*`) },
        (d) => trace(`RESP ${d.method} ${d.url} → HTTP ${d.statusCode}`));
    } catch { /* 探针失败不影响主流程 */ }

    /**
     * 取当前会话里的 cookie 并「验证它是否真的登录了」。
     * 不能只看 cookie 存在：站点一开页就发匿名 PHPSESSID，那样会立刻误判成功并关窗。
     */
    let probing = false;
    const probe = async (navUrl) => {
      if (probing || settled) return false;
      probing = true;
      try {
        const list = await part.cookies.get({ name: cookieName });
        const cand = list.find(c => c.value && String(c.value).length >= 8);
        if (!cand) return false;
        const v = await probeSession(base, cand.value);
        if (v.ok) {
          finish({ ok: true, sid: cand.value, domain: cand.domain, secure: cand.secure, session: cand.session, verified: true, reused: Date.now() - openedAt < 2000, clearedStale, clearedAnonymous: cleared });
          return true;
        }
        // 匿名/过期会话：清掉继续等登录。
        // ★ 但绝不能删"登录页正在用的会话"——删了会连带把用户眼前的验证码作废，
        //   那就成了"一直验证码错误"。所以只在非登录页上清理。
        //
        // ★★★ 真实根因（2026-09-30 实测）：navUrl 未必可靠。
        //   setInterval(probe, 2000) 是**不带参数**调用的，此时 navUrl === undefined，
        //   于是 onLoginPage 恒为 false，定时器就会在用户对着验证码打字的那段时间里，
        //   把登录页正在用的会话 cookie 删掉 → 随后的 POST 变成无 Cookie →
        //   服务端新开会话并用新会话的验证码来比对 → 必然 Verify Code Wrong!。
        //   因此必须取窗口的**实时 URL**，不能只信传参。
        let curUrl = String(navUrl || '');
        if (!curUrl && loginWin && !loginWin.isDestroyed()) {
          try { curUrl = loginWin.webContents.getURL(); } catch { /* 页面已销毁 */ }
        }
        const onLoginPage = new RegExp(SITE.auth.loginPaths.map(p => p.slice(1).replace(/\./g, '\\.')).join('|'), 'i').test(curUrl);
        if (v.anonymous && !onLoginPage) {
          const ckUrl = `${cand.secure ? 'https' : 'http'}://${String(cand.domain).replace(/^\./, '')}${cand.path || '/'}`;
          try {
            trace(`DEL  清理匿名会话 ${cand.value.slice(0, 8)}…  当时URL=${curUrl || '(空)'}`);
            await part.cookies.remove(ckUrl, cand.name); cleared++;
          } catch { /* 忽略 */ }
        } else if (v.anonymous && onLoginPage) {
          trace(`SKIP 保留登录页会话 ${cand.value.slice(0, 8)}…  当前停留=${curUrl}`);
        }
      } catch { /* 忽略 */ } finally { probing = false; }
      return false;
    };

    loginWin.webContents.on('did-navigate', (_e, url) => { probe(url); });
    loginWin.webContents.on('did-navigate-in-page', (_e, url) => { probe(url); });
    loginWin.webContents.on('did-finish-load', () => { probe(); });

    /**
     * ★ 验证码刷新修正（实测六版）：
     * 本站 vcode.php 每次请求都换新验证码，登录失败时服务端 alert('Verify Code Wrong!') 后
     * history.go(-1)，页面缓存恢复后显示旧验证码图 → 再输必错 → 死循环。
     * 最可靠的钩子是「form 提交」：提交后回到登录页时，把旧码清掉并换一张新图。
     * 若登录成功会直接离开登录页，这个延迟刷新就是无害的空操作。
     */
    const installCaptchaRecovery = async () => {
      try {
        await loginWin.webContents.executeJavaScript(`(() => {
          if (window.__captchaRecoveryInstalled) return;
          window.__captchaRecoveryInstalled = true;

          // ① 放大验证码图 + 加提示（原图 60x24 太小，HiDPI 下更糊，是输错的主因）
          const img = document.querySelector('img[src*="vcode"]');
          if (img) {
            img.style.width = '150px';
            img.style.height = '60px';
            img.style.imageRendering = 'pixelated';
            img.style.cursor = 'pointer';
            img.title = '看不清就点击换一张';
            const tip = document.createElement('div');
            tip.style.cssText = 'color:#c00;font-size:12px;margin-top:2px';
            tip.textContent = '↑ 验证码已放大。看不清就点图换一张；区分大小写、0/O、1/l/I。';
            img.parentNode.insertBefore(tip, img.nextSibling);
          }

          // ② 登录失败回到登录页时，自动换一张新图（站点每次请求都会换新验证码，
          //    失败后页面缓存恢复显示的仍是旧图，照着输必再错）
          const form = document.querySelector('#login') || document.querySelector('form');
          if (!form) return;
          form.addEventListener('submit', function () {
            const input = document.querySelector('input[name=vcode]');
            const hadCode = input && String(input.value || '').length > 0;
            if (!hadCode) return;
            setTimeout(function () {
              const im = document.querySelector('img[src*="vcode"]');
              const inp = document.querySelector('input[name=vcode]');
              if (!im || !inp) return;
              inp.value = '';
              im.src = 'vcode.php?r=' + Date.now();
              inp.focus();
            }, 600);
          });
        })()`);
      } catch { /* 页面切换中，忽略 */ }
    };
    loginWin.webContents.on('dom-ready', () => setTimeout(installCaptchaRecovery, 300));

    loginWin.on('closed', () => {
      loginWin = null;
      if (!settled) { settled = true; clearInterval(timer); clearTimeout(killTimer); resolve({ ok: false, error: '登录窗口被关闭（未检测到已登录的会话）' }); }
    });

    const timer = setInterval(probe, 2000);
    const killTimer = setTimeout(() => finish({ ok: false, error: `等待登录超时（${timeoutSec}s）` }), timeoutSec * 1000);

    loginWin.loadURL(base, { userAgent: core.UA }).catch(e => finish({ ok: false, error: '打开登录页失败: ' + e.message }));
  });
});

/** 清掉登录窗口会话（换账号时用） */
ipcMain.handle('clear-login-session', async () => {
  try {
    const part = session.fromPartition('persist:oj-login');
    await part.clearStorageData({ storages: ['cookies'] });
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

/**
 * 大模型凭据解析（与 submit_all.js 的 resolveLlm 同一套回退顺序）。
 * 界面手动填了 Key → 用界面的；否则依次回退 LLM_API_KEY → DEEPSEEK_API_KEY → GLM_API_KEY。
 * 回退时 base/model 也一并按所选 Key 决定，避免界面默认的 deepseek 地址配到 GLM key 上。
 */
function resolveAiCredentials(ai) {
  if (ai.apiKey) {
    return { baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model, from: '界面配置' };
  }
  const envBase = process.env.LLM_BASE_URL;
  const envModel = process.env.LLM_MODEL;
  if (process.env.LLM_API_KEY) {
    return { baseUrl: envBase || 'https://api.deepseek.com', apiKey: process.env.LLM_API_KEY,
      model: envModel || 'deepseek-flash', from: 'LLM_API_KEY' };
  }
  if (process.env.DEEPSEEK_API_KEY) {
    return { baseUrl: envBase || 'https://api.deepseek.com', apiKey: process.env.DEEPSEEK_API_KEY,
      model: envModel || 'deepseek-flash', from: 'DEEPSEEK_API_KEY' };
  }
  if (process.env.GLM_API_KEY) {
    return { baseUrl: envBase || 'https://open.bigmodel.cn/api/paas/v4', apiKey: process.env.GLM_API_KEY,
      model: envModel || 'glm-4-plus', from: 'GLM_API_KEY' };
  }
  return { baseUrl: ai.baseUrl, apiKey: '', model: ai.model, from: '(未配置 Key)' };
}

/** 按界面配置建大模型客户端 */
function buildLlm(ai) {
  const cred = resolveAiCredentials(ai);
  const thinking = !!ai.thinking;
  return new LlmClient({
    baseUrl: cred.baseUrl,
    apiKey: cred.apiKey,
    model: cred.model,
    timeoutMs: (Number(ai.timeoutSec) || 180) * 1000,
    temperature: ai.temperature === undefined ? 0.2 : Number(ai.temperature),
    // 思考开关联动额度：思考也吃 max_tokens，开思考给至少 32768（与插件工作台同款），
    // 配 reasoning_effort=low 限制思考烧量，既不空转也不憋死正文。
    maxTokens: thinking ? Math.max(32768, Number(ai.maxTokens) || 8192) : (Number(ai.maxTokens) || 8192),
    thinking,
    reasoningEffort: 'low',
    retry: 2,
  });
}

/** 只测大模型接口（界面“测试接口”按钮） */
ipcMain.handle('test-llm', async (_e, ai) => {
  const t0 = Date.now();
  try {
    if (!ai.baseUrl || !ai.model) return { ok: false, error: '接口地址或模型名没填' };
    const cred = resolveAiCredentials(ai);
    const client = buildLlm(ai);
    const stream = !!ai.stream;
    let res;
    if (stream) {
      res = await client.chatStream({
        system: DEFAULT_SYSTEM,
        user: '写一个 C++ 程序，读入两个整数输出它们的和。只给代码，不要解释。',
      }, piece => send('batch:event', { type: 'ai-delta', text: piece, at: Date.now() }));
    } else {
      res = await client.chat({
        system: DEFAULT_SYSTEM,
        user: '写一个 C++ 程序，读入两个整数输出它们的和。只给代码，不要解释。',
      });
    }
    return {
      ok: true, ms: Date.now() - t0, chars: (res.text || '').length,
      code: res.code || '', usage: res.usage || null, finishReason: res.finishReason || null,
      endpoint: client.endpoint, model: client.model,
      apiKeySet: !!client.apiKey, keyFrom: cred.from,
    };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e), ms: Date.now() - t0 };
  }
});

/** 只做预检（不发提交）；需要密码的作业会用 cfg.contestPassword 自动解锁 */
ipcMain.handle('preflight', async (_e, cfg) => {
  const t0 = Date.now();
  const res = await core.preflight({
    base: cfg.base, sid: cfg.sid, cid: Number(cfg.cid),
    retry: Number(cfg.retry ?? 2), timeoutMs: Number(cfg.timeoutMs ?? 20000),
    contestPassword: cfg.contestPassword || '',
  });
  return { ok: res.ok, items: res.items, ms: Date.now() - t0 };
});

/** 自报家门：渲染进程用它把「当前跑的是哪一份程序」写进日志 */
ipcMain.handle('app-info', () => ({
  appPath: app.getAppPath(),
  exe: process.execPath,
  version: app.getVersion(),
  packaged: app.isPackaged,
  electron: process.versions.electron,
}));

/** 一次性检查作业/比赛里有多少题，并列出每题的 pid 与标题 */
ipcMain.handle('list-contest-problems', async (_e, cfg) => {
  const client = new core.OjClient({
    base: cfg.base, sid: cfg.sid, cid: Number(cfg.cid),
    retry: Number(cfg.retry ?? 2), timeoutMs: Number(cfg.timeoutMs ?? 20000),
  });
  // 会话失效时 problem.php 会把人当成未登录的访客（Not Invited / 登录页），
  // 直接枚举会报一个误导性的原因。先用 submit.php 判一手：未登录 = HTTP 500。
  const s = await client.get(SITE.endpoints.submit, { Referer: `${client.base}/` });
  if (s.status === 500) {
    return { ok: false, reason: '会话已失效（submit.php 返回 500）：请重新点「浏览器登录」，或粘贴新的 PHPSESSID' };
  }
  if (cfg.contestPassword) {
    const u = await core.unlockContest(client, Number(cfg.cid), cfg.contestPassword);
    if (!u.ok) return { ok: false, reason: `解锁失败：${u.error || '密码不对或会话失效'}` };
  }
  const r = await core.listContestProblems(client, { maxPid: Number(cfg.maxPid) || 40, grace: 3 });
  return r;
});

/** 跑完整批量流程，进度通过 batch:event 推给渲染进程 */
ipcMain.handle('run-batch', async (_e, cfg) => {
  if (running) return { ok: false, error: '已有一个任务在跑' };
  running = true;
  stopFlag = false;

  const ai = cfg.ai || {};
  const aiOn = !!ai.enabled;
  const aiCred = aiOn ? resolveAiCredentials(ai) : null;
  const llm = aiOn ? buildLlm(ai) : null;

  if (aiOn) {
    send('batch:event', {
      type: 'ai-config', at: Date.now(),
      endpoint: llm.endpoint, model: llm.model,
      apiKeySet: !!llm.apiKey, keyFrom: aiCred && aiCred.from,
      statementMode: ai.statementMode || 'fetch',
      autoRetry: ai.autoRetry || 0,
    });
  }

  try {
    const out = await core.runBatch({
      base: cfg.base,
      sid: cfg.sid,
      cid: Number(cfg.cid),
      user: cfg.user || '',
      targets: cfg.targets,
      language: Number(cfg.language ?? 1),
      sourceEncoding: cfg.sourceEncoding || 'raw',
      submitGap: Number(cfg.submitGap ?? 2500),
      pollInterval: Number(cfg.pollInterval ?? 3000),
      timeoutSec: Number(cfg.timeoutSec ?? 120),
      retry: Number(cfg.retry ?? 2),
      autoRetry: aiOn ? (Number(ai.autoRetry) || 0) : 0,
      // 提交前校验护栏：每题尝试次数（0=不重做）/ 每题 token 预算（0=不限），AI 关闭时不生效
      maxVerifyRetry: aiOn ? Number(ai.maxVerifyRetry ?? 5) : 5,
      maxTokensPerProblem: aiOn ? (Number(ai.maxTokensPerProblem) || 0) : 0,
      // 验证策略（P3）：无真编译时是否拦下 / 校验器与编译器冲突时是否拦下
      verify: (ai && ai.verify) || cfg.verify || undefined,
      languageName: cfg.languageName || 'C++',
      promptExtra: ai.promptExtra || '',
      contestPassword: cfg.contestPassword || '',
      skipAc: cfg.skipAc !== false,
      dryRun: !!cfg.dryRun,
      shouldStop: () => stopFlag,
      // 源码来源：AI 现场生成，或读本地文件
      obtainSource: aiOn
        ? (t, ctx) => core.solveWithLlm(t, Object.assign({}, ctx, {
          llmClient: llm,
          // systemPrompt 不传（默认 DEFAULT_SYSTEM）；填空题在 core 内部会切到 FILL_SYSTEM
          statementMode: ai.statementMode || 'fetch',
          manualStatement: t.manualStatement || '',
          contestPassword: cfg.contestPassword || '',
          selfCheck: ai.selfCheck !== false,
          onDelta: ai.stream
            ? piece => send('batch:event', {
              type: 'ai-delta', at: Date.now(),
              label: t.label, text: piece,
            })
            : null,
        }))
        : async t => fsp.readFile(t.file, 'utf8'),
    }, ev => send('batch:event', ev));
    return { ok: true, result: out };
  } catch (e) {
    send('batch:event', { type: 'error', message: e && e.message ? e.message : String(e), stack: e && e.stack });
    return { ok: false, error: e && e.message ? e.message : String(e) };
  } finally {
    running = false;
  }
});

ipcMain.handle('stop-batch', async () => { stopFlag = true; return { ok: true }; });
ipcMain.handle('is-running', async () => running);

ipcMain.handle('save-log', async (_e, text) => {
  const r = await dialog.showSaveDialog(win, {
    title: '导出日志', defaultPath: `oj提交日志-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`,
  });
  if (r.canceled || !r.filePath) return { ok: false };
  await fsp.writeFile(r.filePath, text, 'utf8');
  return { ok: true, filePath: r.filePath };
});
