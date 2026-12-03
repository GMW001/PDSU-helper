'use strict';
/**
 * 悬浮助手默认态/退出语义的源码级护栏（UI 行为没法在 Node 里点，先把关键结构钉住）：
 *   ① 默认收起：没有保存过 ojfCollapsed 时必须按 true 处理
 *   ② × = 退出：运行中先 confirm，确认后 stop + 记住 ojfHidden + 移除面板
 *   ③ 退出后下次注入不再出现（hidden 分支 root.remove）
 *   ④ popup 提供「显示悬浮助手」并把 ojfHidden 清掉
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const floating = fs.readFileSync(path.join(root, 'extension', 'floating.js'), 'utf8');
const popupJs = fs.readFileSync(path.join(root, 'extension', 'popup.js'), 'utf8');
const popupHtml = fs.readFileSync(path.join(root, 'extension', 'popup.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

ok('① 默认小球：sessionStorage 无记录时按收起',
  /sessionStorage\.getItem\(COLLAPSED_KEY\)/.test(floating)
  && /let collapsed = true/.test(floating)
  && /v == null \? true|if \(v != null\) collapsed = v === '1'/.test(floating),
  '默认收起分支不对');
ok('① 展开/收起记在 sessionStorage（同标签页刷新保留、新标签页默认小球）',
  /sessionStorage\.setItem\(COLLAPSED_KEY/.test(floating)
  && !/chrome\.storage\.local\.set\(\{ \[COLLAPSED_KEY\]/.test(floating),
  '仍在把展开状态写进 chrome.storage');
ok('② × 运行中先确认', /confirm\(/.test(floating) && /任务正在运行/.test(floating));
ok('② × 确认后停止任务', /engine\.send\('stop'\)/.test(floating));
ok('② × 记住 ojfHidden', /HIDDEN_KEY\]\s*:\s*true|setItem\(HIDDEN_KEY,\s*'1'\)/.test(floating));
ok('② × 不改本标签页的收起状态', !/sessionStorage\.setItem\(COLLAPSED_KEY,\s*'1'\)/.test(floating),
  '× 仍然重置了 sessionStorage');
ok('② popup 两个按钮语义分开（打开=panel / 显示=ball）',
  /getElementById\('open'\).*openOJ\('panel'\)/.test(popupJs)
  && /getElementById\('show'\).*openOJ\('ball'\)/.test(popupJs),
  '按钮没有分别绑定 panel/ball');
ok('② popup 写入 ojfForceView', /ojfForceView:\s*view\s*===\s*'ball'\s*\?\s*'ball'\s*:\s*'panel'/.test(popupJs),
  '没有写 ojfForceView');
ok('② 注入时消费 ojfForceView（panel 展开 / ball 收起）',
  /forceView === 'panel'\)\s*collapsed = false/.test(floating)
  && /forceView === 'ball'\)\s*collapsed = true/.test(floating)
  && /ojfForceView:\s*''/.test(floating),
  '没有消费 ojfForceView');
ok('② × 移除面板', /root\.remove\(\)/.test(floating));
ok('③ 注入时 hidden → 不出现', /if\s*\(hidden\)\s*\{\s*root\.remove\(\)/.test(floating));
ok('④ popup 有「显示悬浮助手」按钮', /id="show"/.test(popupHtml) && /显示悬浮助手/.test(popupHtml));
ok('④ popup 恢复时清掉 ojfHidden', /ojfHidden:\s*false/.test(popupJs));
ok('④ popup 在退出态露出按钮', /cfg\.ojfHidden/.test(popupJs) && /show'\)\.style\.display\s*=\s*'block'/.test(popupJs));

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
