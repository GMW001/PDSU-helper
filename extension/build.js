'use strict';
/**
 * 把桌面版 lib/ 打包成浏览器可用的 extension/core.js。
 *   节点模块替换：http/https → fetch shim；crypto → aes-js；Buffer/process → polyfill。
 * 用法：node extension/build.js
 */
const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SHIM = path.join(__dirname, 'shim');
const ENTRY = path.join(__dirname, 'src', 'entry.js');
const OUT = path.join(__dirname, 'core.js');

const result = esbuild.buildSync({
  entryPoints: [ENTRY],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: ['chrome110', 'firefox115', 'safari16'],
  logLevel: 'warning',
  // Node 内置模块 → 浏览器 shim
  alias: {
    http: path.join(SHIM, 'http.js'),
    https: path.join(SHIM, 'https.js'),
    crypto: path.join(SHIM, 'crypto.js'),
    // lib/memory.js（判决落盘）在浏览器里降级：fs/os 用空壳占位，存储走 localStorage
    fs: path.join(SHIM, 'fs-stub.js'),
    os: path.join(SHIM, 'os-stub.js'),
  },
  // 给未声明的 Buffer / process 自动注入 polyfill
  inject: [
    path.join(SHIM, 'buffer-global.js'),
    path.join(SHIM, 'process-global.js'),
  ],
  define: {
    // 打包期固定为浏览器平台，避免把 win32 分支代码带进来
    'process.platform': JSON.stringify('browser'),
  },
  legalComments: 'none',
});

const code = result.outputFiles[0].text;
fs.writeFileSync(OUT, code, 'utf8');
const md5 = crypto.createHash('md5').update(code).digest('hex');
console.log(`[build] core.js ${Buffer.byteLength(code)} bytes, md5 ${md5}`);

// 关键词断言：防止 lib 改动后打包产物缺关键能力却无人发现
const must = [
  'OJCore', 'makeAceKey', 'detectFillProtocol', 'strongFillHint',
  'runBatch', 'solveWithLlm', 'retryFeedback', 'parseStatus',
  'createCipheriv', 'credentials', 'redirect',
  // 判决落盘（跨轮记忆）确实进了产物
  'hashSource', 'historyHint', 'recordVerdict',
];
const missing = must.filter(k => !code.includes(k));
if (missing.length) {
  console.error('[build] ✗ 产物缺少关键词：' + missing.join(', '));
  process.exit(1);
}
console.log('[build] ✓ 关键词校验通过（' + must.length + ' 项）');
