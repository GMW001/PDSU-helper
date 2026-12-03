'use strict';
/**
 * MV3 service worker：只做轻活。
 * 批量提交这种长任务（含分钟级轮询）绝不放这里 —— SW 空闲 30 秒会被浏览器杀掉。
 *
 * 真正的执行在 chrome.offscreen 隐藏文档（dashboard.html?offscreen=1）：
 * 独立于任何网页存活，OJ 页面刷新/关闭不影响任务；SW 睡着也不影响它跑。
 * 面板（OJ 页内容脚本）发 {type:'oj-ensure'} 让这里创建引擎文档；
 * 引擎事件（oj-event/oj-state/oj-task/oj-reply）由本 worker 转发到各标签页里的面板。
 */
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['base'], cfg => {
    if (!cfg.base) chrome.storage.local.set({ base: 'http://39.106.228.241' });
  });
});

const PANEL_TYPES = new Set(['oj-event', 'oj-state', 'oj-task', 'oj-reply', 'state']);
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return;

  // 面板请求创建/复用 offscreen 引擎文档
  if (msg.type === 'oj-ensure') {
    ensureOffscreen().then(ok => sendResponse({ ok })).catch(() => sendResponse({ ok: false }));
    return true; // 异步 sendResponse
  }

  // offscreen 文档里没有 chrome.cookies（offscreen 只开放 runtime 消息 API），
  // 引擎读 PHPSESSID 必须经这里代读 —— SW 有完整 cookies 权限。
  if (msg.type === 'oj-sid') {
    try {
      chrome.cookies.get({ url: msg.url, name: 'PHPSESSID' }, c => {
        void chrome.runtime.lastError;
        sendResponse({ sid: (c && c.value) || '' });
      });
    } catch (e) {
      sendResponse({ sid: '', error: String(e && e.message || e) });
    }
    return true; // 异步 sendResponse
  }

  if (!PANEL_TYPES.has(msg.type)) return; // 其他消息不处理（oj-engine 直达 offscreen，不经此）
  // 广播给所有标签页（面板可能开在任意 OJ 标签页；收不到的 tab 会报"无接收者"，静默即可）
  chrome.tabs.query({}, tabs => {
    for (const t of tabs) {
      try { chrome.tabs.sendMessage(t.id, msg, () => { void chrome.runtime.lastError; }); }
      catch (_) { /* 标签页可能已关闭 */ }
    }
  });
});

// ── offscreen 引擎文档管理：全局只允许一个，已存在则复用 ──
async function ensureOffscreen() {
  if (!chrome.offscreen || !chrome.offscreen.createDocument) return false; // Chrome 太旧，面板会回退 iframe
  try {
    if (chrome.offscreen.hasDocument && await chrome.offscreen.hasDocument()) return true;
    await chrome.offscreen.createDocument({
      url: 'dashboard.html?offscreen=1',
      reasons: ['DOM_SCRAPING'],
      justification: '任务引擎需要隐藏页面持续运行跨域 AI 请求与判题轮询',
    });
    return true;
  } catch (e) {
    // 并发创建/已存在：视为成功
    if (/already\s+exist/i.test(String(e && e.message || e))) return true;
    return false;
  }
}
