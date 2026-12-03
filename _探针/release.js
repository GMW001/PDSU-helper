'use strict';
/**
 * 一键发布统筹脚本（npm run deploy 的入口）。
 *
 * 2026-11-18 起桌面 C:\Users\Your Name\Desktop\OJ自动化破解\ 是唯一正式版，
 * 工程里的 dist\ 只是构建产物 —— 允许随时整目录删除以释放空间。
 * 为此本脚本在 dist\win-unpacked 缺失时会先用 electron-builder --win dir
 * 全量重建一次（只在删除后第一次发生，之后改代码仍走秒级 rebuild-asar）。
 *
 * 步骤：
 *   0)（可选）dist\win-unpacked 缺主 exe → electron-builder --win dir --x64
 *   1) rebuild-asar.js     ：解包 dist 里的 asar → 覆盖最新源码 → 重封包
 *   2) electron-builder portable --prepackaged dist/win-unpacked → 单文件 exe
 *   3) deploy-desktop.js   ：校验 + 备份 + 推到桌面正式版 + 复核
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const UNPACKED_EXE = path.join(ROOT, 'dist', 'win-unpacked', 'OJ批量提交器.exe');

const sh = (cmd, args) => {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: true, cwd: ROOT });
  if (r.status !== 0) {
    console.error(`✗ 命令失败（exit ${r.status}），中止发布`);
    process.exit(r.status || 1);
  }
};

if (!fs.existsSync(UNPACKED_EXE)) {
  console.log('dist\\win-unpacked 不存在（此前清理过构建产物），先全量重建 ——');
  console.log('只有删除后的第一次发布需要这步（约几分钟），之后仍走秒级 rebuild-asar。');
  sh('npx', ['electron-builder', '--win', 'dir', '--x64']);
}

sh('node', [path.join('_探针', 'rebuild-asar.js')]);
sh('npx', ['electron-builder', '--win', 'portable', '--x64', '--prepackaged', 'dist/win-unpacked']);
sh('node', [path.join('_探针', 'deploy-desktop.js')].concat(process.argv.slice(2)));

console.log('\n发布完成：桌面 pdsu减负助手 目录为正式版（目标可用参数或 OJ_DESKTOP_DIR 覆盖）。');
console.log('dist\\ 是构建产物，随时可整目录删除释放空间（下次 npm run deploy 会自动重建）。');
