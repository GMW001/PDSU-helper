'use strict';
/**
 * 全工程唯一的站点地址来源。
 *
 * 以前这个地址在 submit_all.js / electron/main.js / electron/renderer/app.js
 * 三处各写一遍（其中两处在打包产物内），改站点必须同步三处，否则就会出现
 * “工程改了、桌面版还在用旧地址”的 Q7 型不同步。现在只改这一处即可，
 * 另外两个文件与渲染进程默认值都从这里取（支持用环境变量 OJ_BASE 覆盖）。
 */
const DEFAULT_OJ_BASE = String(process.env.OJ_BASE || 'http://39.106.228.241').replace(/\/+$/, '');

module.exports = { DEFAULT_OJ_BASE };
