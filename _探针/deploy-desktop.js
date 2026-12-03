'use strict';
/**
 * 把当前工程构建好的 app.asar（以及便携 exe）推到桌面上那份「实际在用」的拷贝。
 *
 * 为什么需要这个脚本：工程在 C:\oj-tool，但日常双击运行的是
 * C:\Users\Your Name\Desktop\OJ自动化破解\win-unpacked\ —— 两份是独立快照。
 * 2026-11-04 就因为只重建了工程那份，桌面上那份还是旧的，报错一模一样，白查了半天。
 *
 * 用法：node _探针/deploy-desktop.js [目标目录]
 *  目标默认 C:\Users\<用户>\Desktop\pdsu减负助手1.4.7（日常实际运行的拷贝）
 *  也可用环境变量 OJ_DESKTOP_DIR 覆盖；命令行参数优先。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const SRC_ASAR = path.join(ROOT, 'dist', 'win-unpacked', 'resources', 'app.asar');
const SRC_EXE = path.join(ROOT, 'dist', `OJ批量提交器-${PKG_VERSION}.exe`);
const DEST_DIR = process.argv[2] || process.env.OJ_DESKTOP_DIR
  || path.join(process.env.USERPROFILE, 'Desktop', 'pdsu减负助手1.4.7');
const DEST_ASAR = path.join(DEST_DIR, 'win-unpacked', 'resources', 'app.asar');

const log = m => console.log(m);

/** 复制前先确认包内确实带着今天的关键改动，避免把半成品推过去 */
function assertFresh(file) {
  const asar = require('@electron/asar');
  const get = f => { try { return asar.extractFile(file, f).toString('utf8'); } catch { return ''; } };
  const checks = [
    // 版本必须与 package.json 一致（大更新漏 bump/漏打包会在这里拦住）
    [`包内版本 = ${PKG_VERSION}`, (() => {
      try { return JSON.parse(get('package.json')).version === PKG_VERSION; } catch { return false; }
    })()],
    ['preload 有 listContestProblems', get('electron\\preload.js').includes('listContestProblems')],
    ['preload 有 appInfo', get('electron\\preload.js').includes('appInfo')],
    ['main 注册 list-contest-problems', get('electron\\main.js').includes("'list-contest-problems'")],
    ['main 注册 app-info', get('electron\\main.js').includes("'app-info'")],
    ['ojcore 过滤停用题', get('lib\\ojcore.js').includes('PROBLEM_DISABLED_RE')],
    ['llm 有格式判别', get('lib\\llm.js').includes('analyzeSubmissionFormat')],
    ['llm 有填空强提示识别', get('lib\\llm.js').includes('strongFillHint')],
    ['llm 有填空提示词摘录', get('lib\\llm.js').includes('extractSubmitHint')],
    ['renderer 有 refill 日志', get('electron\\renderer\\app.js').includes("phase === 'refill'")],
    ['renderer 有运行位置日志', get('electron\\renderer\\app.js').includes('运行位置')],
    // 2026-11-11：单实例锁 + 轮询归因修复
    ['main 有单实例锁', get('electron\\main.js').includes('requestSingleInstanceLock')],
    ['main 有 second-instance 聚焦', get('electron\\main.js').includes('second-instance')],
    ['ojcore 有本轮状态行水位', get('lib\\ojcore.js').includes('roundFloor')],
    ['ojcore 有已见源码指纹', get('lib\\ojcore.js').includes('isSeen')],
    ['renderer 有复用会话提示', get('electron\\renderer\\app.js').includes('r.reused')],
    // 2026-11-18：填空题空位花括号配平体检（拦 CE）
    ['ojcore 有花括号净差函数', get('lib\\ojcore.js').includes('braceDeltaOf')],
    ['ojcore 有花括号不配平提示', get('lib\\ojcore.js').includes('花括号不配平')],
    // 2026-11-19：Test Run 样例自检 + 思考模式 + 提交前护栏透传
    ['ojcore 有 Test Run 自检', get('lib\\ojcore.js').includes('testRun')],
    ['ojcore 有每题尝试次数参数', get('lib\\ojcore.js').includes('maxVerifyRetry')],
    ['llm 有 GLM 思考分支', get('lib\\llm.js').includes('bigmodel\\.cn')],
    ['main 有思考模式透传', get('electron\\main.js').includes('thinking')],
    // 2026-12-03 白屏实录：运行中的实例被 deploy 抽走 asar → 渲染层加载失败 → 白屏。
    //   四个新模块少一个都不许上桌面（rebuild-asar 曾有"新目录静默跳过"的坑）。
    ['site 适配层已打入', (() => { const s = get('lib\\site\\index.js'); return s.includes('getSite') && s.includes('register'); })()],
    ['srcnorm 二级指纹已打入', get('lib\\srcnorm.js').includes('hashNorm')],
    ['ceparse CE 提取已打入', get('lib\\ceparse.js').includes('extractUndeclared')],
    ['verify 裁决器已打入', get('lib\\verify\\arbiter.js').includes('arbitrate')],
  ];
  let bad = 0;
  for (const [name, ok] of checks) { log(`  ${ok ? '✓' : '✗'} ${name}`); if (!ok) bad++; }
  return bad === 0;
}

if (!fs.existsSync(SRC_ASAR)) { log(`✗ 没有找到构建产物：${SRC_ASAR}（先在工程里跑 rebuild-asar.js）`); process.exit(1); }
if (!fs.existsSync(DEST_ASAR)) { log(`✗ 目标里没有 app.asar：${DEST_ASAR}`); process.exit(1); }

log('① 校验源包：');
if (!assertFresh(SRC_ASAR)) { log('✗ 源包里缺东西，停止部署'); process.exit(2); }

log('② 结束运行中的实例：');
// ★ 2026-12-03 白屏实录：实例开着时覆盖 app.asar，等于把文件从进程脚下抽走，
//   渲染层后续读取失败 → 白窗口 + 默认菜单。以前只靠最后一句"请先关掉窗口"提示，
//   纯属靠人记。现在部署前自动结束所有本应用实例（零人工原则）。
const { execSync } = require('child_process');
let killedAny = false;
for (const name of ['OJ批量提交器.exe', `OJ批量提交器-${PKG_VERSION}.exe`]) {
  try {
    execSync(`taskkill /F /T /IM "${name}"`, { stdio: 'pipe' });
    killedAny = true;
    log(`  已结束 ${name}`);
  } catch (e) { /* 没有该进程时 taskkill 非零退出，属正常 */ }
}
if (!killedAny) log('  没有运行中的实例');
// 进程退出和文件句柄释放要一点时间，别急着动 asar
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 800);

log('③ 备份目标旧包：');
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const bak = `${DEST_ASAR}.bak-${stamp}`;
fs.copyFileSync(DEST_ASAR, bak);
log(`  旧包 → ${path.basename(bak)}（${fs.statSync(bak).size} 字节）`);

log('④ 覆盖目标 asar：');
fs.copyFileSync(SRC_ASAR, DEST_ASAR);
log(`  ${DEST_ASAR}（${fs.statSync(DEST_ASAR).size} 字节）`);

log('⑤ 复核目标：');
if (!assertFresh(DEST_ASAR)) { log('✗ 复制后校验失败'); process.exit(3); }

// 便携 exe 是另一条入口，顺手同步（它内部自带一份 asar）
if (fs.existsSync(SRC_EXE)) {
  const dstExe = path.join(DEST_DIR, path.basename(SRC_EXE));
  try {
    fs.copyFileSync(SRC_EXE, dstExe);
    log(`⑥ 便携 exe 已同步：${dstExe}（${fs.statSync(dstExe).size} 字节）`);
  } catch (e) {
    log(`⑥ 便携 exe 同步失败（可能正在运行）：${e.message}`);
  }
} else {
  log('⑥ 工程里没有便携 exe，跳过');
}

log('\n部署完成。请用桌面那份的「启动桌面版.bat」重新打开（先关掉所有已开窗口）。');
