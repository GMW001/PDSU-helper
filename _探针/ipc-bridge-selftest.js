'use strict';
/**
 * IPC 桥自测：渲染进程调用的每个 window.oj.xxx 都必须在 preload 的
 * contextBridge 白名单里，否则运行时报「xxx is not a function」。
 *
 * 背景（2026-11-04）：「检查全部题数」按钮点了报
 *   window.oj.listContestProblems is not a function
 * 原因：main.js 加了 ipcMain.handle('list-contest-problems')，renderer 也调了，
 *       但 preload.js 的白名单漏了这一行 —— 主进程与渲染进程都「通」，
 *       中间那道门没开，所以 invoke 根本发不出去。
 * 这个自测就是盯着那道门。
 *
 * 做法：用假的 electron 模块加载 preload.js，拿到真正 exposeInMainWorld 的对象，
 * 再和 app.js 里出现的 window.oj.* 逐个比对。
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '..');
const ok = [], bad = [];
const t = (name, cond, extra) => (cond ? ok : bad).push(name + (cond ? '' : `（${extra}）`));

// 1) 假 electron：捕获 exposeInMainWorld 的第二个参数
let exposed = null;
const fakeElectron = {
  contextBridge: { exposeInMainWorld: (key, api) => { if (key === 'oj') exposed = api; } },
  ipcRenderer: { invoke: async () => ({}), on() {}, removeListener() {} },
};
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === 'electron') return fakeElectron;
  return origLoad.call(this, req, parent, isMain);
};
delete require.cache[require.resolve(path.join(ROOT, 'electron', 'preload.js'))];
require(path.join(ROOT, 'electron', 'preload.js'));
Module._load = origLoad;

t('preload 成功 expose window.oj', !!exposed, '没捕获到 exposeInMainWorld("oj")');

// 2) 渲染进程实际用到的方法
const appSrc = fs.readFileSync(path.join(ROOT, 'electron', 'renderer', 'app.js'), 'utf8');
const used = Array.from(new Set((appSrc.match(/window\.oj\.([A-Za-z0-9_]+)/g) || [])
  .map(s => s.replace('window.oj.', '')))).sort();
t('app.js 里至少看到一个 window.oj.* 调用', used.length > 0, '没匹配到');

const keys = exposed ? Object.keys(exposed) : [];
for (const m of used) {
  t(`桥接存在：window.oj.${m}`, typeof exposed?.[m] === 'function', 'preload 没暴露这个方法');
}

// 3) 反向检查：preload 暴露了但没人用（只提示，不算失败）
const unused = keys.filter(k => !used.includes(k));

// 4) 每个 ipcRenderer.invoke 的频道，主进程都必须有 ipcMain.handle
const preloadSrc = fs.readFileSync(path.join(ROOT, 'electron', 'preload.js'), 'utf8');
const handled = new Set((fs.readFileSync(path.join(ROOT, 'electron', 'main.js'), 'utf8')
  .match(/ipcMain\.handle\(\s*'([^']+)'/g) || []).map(s => s.replace(/.*'([^']+)'.*/, '$1')));
const channels = Array.from(new Set((preloadSrc.match(/ipcRenderer\.invoke\(\s*'([^']+)'/g) || [])
  .map(s => s.replace(/.*'([^']+)'.*/, '$1')))).sort();
t('preload 里有 invoke 频道', channels.length > 0, '没匹配到');
for (const ch of channels) {
  t(`主进程已注册 handler：${ch}`, handled.has(ch), 'main.js 里找不到 ipcMain.handle');
}

// 5) 关键回归点：检查题数这条链路三元齐全
t('回归：preload 暴露 listContestProblems', typeof exposed?.listContestProblems === 'function', '又被漏掉了');
t('回归：main 注册 list-contest-problems', handled.has('list-contest-problems'), 'handler 丢了');
t('回归：app.js 调用 listContestProblems', used.includes('listContestProblems'), '渲染层没在调');

console.log('─'.repeat(60));
for (const s of ok) console.log('  PASS  ' + s);
for (const s of bad) console.log('  FAIL  ' + s);
if (unused.length) console.log('  NOTE  preload 暴露但 app.js 未使用：' + unused.join(', '));
console.log('─'.repeat(60));
console.log(`${ok.length}/${ok.length + bad.length} PASS`);
process.exit(bad.length ? 1 : 0);
