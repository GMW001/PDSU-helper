'use strict';
/**
 * electron/preload.js —— 最小 IPC 白名单桥
 * 渲染进程拿不到 require / fs / net，只能用这里显式列出的方法。
 * 批量流程的进度通过 onBatchEvent 订阅（主进程 → 渲染进程单向推送）。
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('oj', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  pickFile: defaultPath => ipcRenderer.invoke('pick-file', defaultPath),
  readFile: filePath => ipcRenderer.invoke('read-file', filePath),
  statFile: filePath => ipcRenderer.invoke('stat-file', filePath),
  openPath: p => ipcRenderer.invoke('open-path', p),

  // 作业选择
  listContests: cfg => ipcRenderer.invoke('list-contests', cfg),
  pickContest: cfg => ipcRenderer.invoke('pick-contest', cfg),
  unlockContest: cfg => ipcRenderer.invoke('unlock-contest', cfg),
  listContestProblems: cfg => ipcRenderer.invoke('list-contest-problems', cfg),

  // 自报家门：当前跑的是哪一份程序（用来识别「改了工程却点开旧拷贝」）
  appInfo: () => ipcRenderer.invoke('app-info'),

  // 站点默认地址：单一来源 lib/config.js，避免打包产物里散落硬编码（见 Q11）
  getDefaultBase: () => require('../lib/config').DEFAULT_OJ_BASE,

  // 大模型服务商预设：单一来源 lib/providers.js，三端共用（初学者「选服务商」用）
  getProviders: () => require('../lib/providers').LLM_PROVIDERS,
  matchProvider: (baseUrl, model) => require('../lib/providers').matchProvider(baseUrl, model),

  // 提交间隔的解析/回显：与 CLI、插件共用 lib/ojcore.js 的同一份口径
  parseIntervalMs: text => require('../lib/ojcore').parseIntervalMs(text),
  formatInterval: ms => require('../lib/ojcore').formatInterval(ms),

  // PHPSESSID 获取
  grabSid: cfg => ipcRenderer.invoke('grab-sid', cfg),
  browserLogin: cfg => ipcRenderer.invoke('browser-login', cfg),
  clearLoginSession: () => ipcRenderer.invoke('clear-login-session'),

  preflight: cfg => ipcRenderer.invoke('preflight', cfg),
  testLlm: cfg => ipcRenderer.invoke('test-llm', cfg),
  runBatch: cfg => ipcRenderer.invoke('run-batch', cfg),
  stopBatch: () => ipcRenderer.invoke('stop-batch'),
  isRunning: () => ipcRenderer.invoke('is-running'),

  saveLog: text => ipcRenderer.invoke('save-log', text),

  onBatchEvent: handler => {
    const listener = (_e, payload) => handler(payload);
    ipcRenderer.on('batch:event', listener);
    return () => ipcRenderer.removeListener('batch:event', listener);
  },
});
