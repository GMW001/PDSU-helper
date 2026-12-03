'use strict';
/**
 * 插件版 core 打包入口：把桌面版那套 lib 原样暴露到浏览器全局。
 * 之所以能"原样"，靠的是 shim 层替换了 Node 专有的 http/https/crypto/process/Buffer。
 * 任何一侧改动 lib 都同时作用于桌面版与插件版 —— 不会再出现两边逻辑分叉。
 */
const ojcore = require('../../lib/ojcore.js');
const llm = require('../../lib/llm.js');
const retry = require('../../lib/retry.js');
const providers = require('../../lib/providers.js');

const OJCore = Object.assign({}, ojcore, llm, retry, providers);
globalThis.OJCore = OJCore;
if (typeof window !== 'undefined') window.OJCore = OJCore;
