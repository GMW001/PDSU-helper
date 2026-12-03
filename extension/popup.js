'use strict';
const DEFAULT_OJ_BASE = 'http://39.106.228.241';

/** 打开 OJ 站点；view='panel' → 展开面板，view='ball' → 只显示小球 */
async function openOJ(view) {
  const cfg = await new Promise(r => chrome.storage.local.get(['base'], r));
  const base = String(cfg.base || DEFAULT_OJ_BASE).replace(/\/+$/, '');
  await new Promise(r => chrome.storage.local.set({
    ojfHidden: false,
    ojfForceView: view === 'ball' ? 'ball' : 'panel',
  }, r));
  // 优先当前窗口里已经在 OJ 的标签页（host 可能带端口/协议差异，用前缀匹配）
  const tabs = await chrome.tabs.query({});
  let host = '';
  try { host = new URL(base).host; } catch (_) { /* base 不合法就用前缀匹配 */ }
  const hit = tabs.find(t => t.url && t.url.startsWith(base))
    || (host ? tabs.find(t => t.url && t.url.includes(host)) : null);
  if (hit) {
    await chrome.tabs.update(hit.id, { active: true });
    await chrome.tabs.reload(hit.id); // 重新注入悬浮助手
  } else {
    await chrome.tabs.create({ url: base });
  }
  window.close();
}

document.getElementById('open').addEventListener('click', () => openOJ('panel'));
document.getElementById('show').addEventListener('click', () => openOJ('ball'));

// 检测是否已在 OJ 站点登录：读 cookies API。
// 注意 popup 里用 chrome.cookies 需要 cookies 权限 + host_permissions（manifest 已声明）。
(async () => {
  const dot = document.getElementById('loginDot');
  const txt = document.getElementById('loginTxt');
  try {
    const cfg = await new Promise(r => chrome.storage.local.get(['base', 'ojfHidden'], r));
    const base = (cfg.base || DEFAULT_OJ_BASE).replace(/\/+$/, '');
    let host = base;
    try { host = new URL(base).origin; } catch (_) {}
    const c = await chrome.cookies.get({ url: host + '/', name: 'PHPSESSID' });
    if (c && c.value) {
      dot.style.background = '#16a34a';
      txt.textContent = `已登录 OJ（会话已就绪）`;
    } else {
      dot.style.background = '#f59e0b';
      txt.textContent = '未登录 OJ —— 先打开站点登录';
    }
    // 上次点过 ×（退出）→ 露出"显示悬浮助手"按钮
    if (cfg.ojfHidden) document.getElementById('show').style.display = 'block';
  } catch (e) {
    dot.style.background = '#d1d5db';
    txt.textContent = '登录态检测失败，工作台里可重试';
  }
})();
