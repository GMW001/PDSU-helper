'use strict';
/**
 * 把工作区里最新的源码塞回已打包好的 win-unpacked\resources\app.asar。
 * 比整轮 electron-builder 快得多（不重下 electron、不重打 exe）。
 * 只覆盖本项目自己写的 .js（lib/、electron/、submit_all.js），不动三方依赖。
 */
const fs = require('fs');
const path = require('path');
const asar = require('@electron/asar');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, '_探针', 'app-src');
const ARCHIVE = path.join(ROOT, 'dist', 'win-unpacked', 'resources', 'app.asar');
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

const log = m => console.log(m);

// 1) 解包现有 asar
if (fs.existsSync(SRC)) fs.rmSync(SRC, { recursive: true, force: true });
fs.mkdirSync(SRC, { recursive: true });
asar.extractAll(ARCHIVE, SRC);
log(`已解包到 ${SRC}`);

// 2) 用工作区最新代码覆盖（软链/忽略读不出来的跳过）
const targets = [
  ['lib', 'lib'],
  ['electron', 'electron'],
  ['submit_all.js', 'submit_all.js'],
  // ★ package.json 也要同步：deploy 的 assertFresh 校验"包内版本 === package.json 版本"，
  //   不拷的话 bump 版本后 deploy 永远卡在 ①。
  ['package.json', 'package.json'],
];
let copied = 0;
for (const [fromDir, toDir] of targets) {
  const a = path.join(ROOT, fromDir);
  if (!fs.existsSync(a)) continue;
  const b = path.join(SRC, toDir);
  if (!fs.existsSync(b)) { log(`跳过：包内没有 ${toDir}`); continue; }
  // ★ 必须"同名映射到同名子目录"：以前是固定拷到 b 的根（扁平），
  //   renderer/app.js 被写成了 electron/app.js，包里的 electron/renderer/app.js
  //   于是停留在旧版本 —— 主窗口加载的是 renderer/index.html，引用的正是那份旧的。
  const walk = (dir, dstRoot) => {
    const st = fs.statSync(dir);
    if (st.isFile()) { // 目标本身是个单文件
      if (/\.(js|html|json)$/i.test(dir) && fs.existsSync(dstRoot)) {
        fs.copyFileSync(dir, dstRoot); copied++; log(`  覆盖 ${path.relative(ROOT, dstRoot)}`);
      }
      return;
    }
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const src = path.join(dir, e.name);
      if (e.isDirectory()) {
        const dst = path.join(dstRoot, e.name);
        // ★ 必须创建缺失的子目录，不能跳过：以前"包里没有就跳过"，
        //   新增的 lib/site/、lib/verify/ 会静默进不了包 → 主进程 require 失败 →
        //   桌面版白屏 + 默认菜单（2026-12-03 白屏排查中确认的隐患）。
        if (!fs.existsSync(dst)) { fs.mkdirSync(dst, { recursive: true }); log(`  + 新建目录 ${path.relative(SRC, dst)}`); }
        walk(src, dst);
        continue;
      }
      // 只覆盖 .js / .html / .json，跳过 asar 内已存在的其他类型
      if (!/\.(js|html|json)$/i.test(e.name)) continue;
      const dst = path.join(dstRoot, e.name);
      try {
        fs.copyFileSync(src, dst);
        copied++;
        log(`  覆盖 ${path.relative(ROOT, dst)}`);
      } catch (err) {
        log(`  ! 跳过 ${e.name}：${err.message}`);
      }
    }
  };
  walk(a, b);
}

// 3) 清掉包内历史残留：electron/ 根下那些「工作区里已不存在」的文件。
//    来由：早期扁平复制 bug 把 renderer/app.js、renderer/index.html 拷成了
//    electron/app.js、electron/index.html，一直躺在包里没人管。
//    主窗口入口是 electron/renderer/index.html，这些副本是死文件，
//    留着只会让以后改错文件（改了根目录那份、界面却纹丝不动）。
const electronInPkg = path.join(SRC, 'electron');
if (fs.existsSync(electronInPkg)) {
  for (const e of fs.readdirSync(electronInPkg, { withFileTypes: true })) {
    if (!e.isFile()) continue;
    if (!fs.existsSync(path.join(ROOT, 'electron', e.name))) {
      fs.rmSync(path.join(electronInPkg, e.name), { force: true });
      log(`  清理残留 electron/${e.name}`);
    }
  }
}

// 4) 校验包内确实是新代码，再重新封包
// ★ 先校验、后封包：以前是先 createPackage 再查关键词，失败时 exit(1)，
//   但损坏/缺内容的 asar 已经落盘，下次双击直接白屏。现在源头拦截。
const probe = fs.readFileSync(path.join(SRC, 'lib', 'llm.js'), 'utf8');
const preKws = ['detectFillTask', 'buildFillSubmission', 'looksLikeStub', 'FILL_SYSTEM', 'strongFillHint', 'extractSubmitHint'];
const preMissing = preKws.filter(k => !probe.includes(k));
if (preMissing.length) { log(`✗ 包内 llm.js 缺 ${preMissing.join('、')}，构建失败（未写 asar）`); process.exit(1); }
// 新模块必须进了包（site/srcnorm/ceparse/verify —— 缺任何一个主进程 require 即崩）
const modProbe = [
  ['lib/site/index.js', ['getSite', 'register']],
  ['lib/srcnorm.js', ['hashNorm']],
  ['lib/ceparse.js', ['extractUndeclared']],
  ['lib/verify/arbiter.js', ['arbitrate']],
];
for (const [f, ks] of modProbe) {
  let txt = '';
  try { txt = fs.readFileSync(path.join(SRC, ...f.split('/')), 'utf8'); } catch { }
  const miss = ks.filter(k => !txt.includes(k));
  if (!txt || miss.length) { log(`✗ 包内缺模块 ${f}（${miss.length ? '缺 ' + miss.join('/') : '文件不存在'}），构建失败（未写 asar）`); process.exit(1); }
}
const pkg = JSON.parse(fs.readFileSync(path.join(SRC, 'package.json'), 'utf8'));
log(`包内版本：${pkg.version}（workspace ${PKG_VERSION}）`);

// 解包解出来的 node_modules 是构建期依赖，运行时用不到（项目代码零外部 require），
// 留着会把 asar 撑到 4.8MB，去掉回到 ~230KB
const nm = path.join(SRC, 'node_modules');
if (fs.existsSync(nm)) { fs.rmSync(nm, { recursive: true, force: true }); log(`已剔除 node_modules（${fs.statSync(ARCHIVE).size} → 见下）`); }

// ★ createPackage 是**异步**的（返回 Promise）：以前不 await 就直接读文件校验，
//   读到的是封包前的旧大小，日志写着"封包完成 258550 字节"、实际文件已经 278639 ——
//   这种误导正是"改了没生效"的温床。现在等它落盘再校验，缺任何一个关键词就报错退出。
(async () => {
  log(`重新封包 → ${ARCHIVE}`);
  await asar.createPackage(SRC, ARCHIVE);
  const s = fs.readFileSync(ARCHIVE, 'utf8');
  log(`封包完成：${fs.statSync(ARCHIVE).size} 字节`);
  const kws = ['detectFillTask', 'looksLikeStub', 'FILL_SYSTEM', 'nostatement',
    'strongFillHint', 'extractSubmitHint', 'markerPairs',
    'getSite', 'hashNorm', 'extractUndeclared', 'arbitrate'];
  const missing = kws.filter(k => !s.includes(k));
  for (const kw of kws) log(`新包含 ${kw}：${!missing.includes(kw)}`);
  log(`共覆盖 ${copied} 个文件`);
  if (missing.length) { log(`✗ 包里缺 ${missing.join('、')}，构建失败`); process.exit(1); }
})();
