'use strict';
/** 浏览器端 os 占位（lib/memory.js 仅在 Node 下用到 homedir）。 */
module.exports = { homedir() { return '/'; }, tmpdir() { return '/tmp'; }, EOL: '\n' };
