'use strict';
/**
 * 浏览器端 fs 占位：lib/memory.js 在 Node 下用 fs 落盘判决，
 * 浏览器没有文件系统 → 全部 API 为空函数，memory.js 会自动降级到 localStorage。
 */
module.exports = {
  mkdirSync() {}, readFileSync() { throw new Error('no fs in browser'); },
  writeFileSync() {}, renameSync() {}, rmSync() {}, existsSync() { return false; },
};
