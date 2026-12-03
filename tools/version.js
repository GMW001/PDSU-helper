'use strict';
/**
 * 版本号单一事实源 = package.json 的 version。
 *
 * 用法：
 *   node tools/version.js              # 打印当前版本与各文件是否一致
 *   node tools/version.js --check      # 不一致时 exit 1（npm test 会跑）
 *   node tools/version.js 1.5.0        # 同步改到指定版本
 *   node tools/version.js patch|minor|major
 *
 * 会改的文件（缺一不可）：
 *   package.json                 version
 *   extension/manifest.json      version
 *   extension/dashboard.html     浏览器版 vX.Y.Z
 *   extension/floating.js        ojf-ver">vX.Y.Z
 *
 * 桌面 exe 名由 electron-builder 的 artifactName 用 ${version} 生成，
 * deploy-desktop.js 也从 package.json 读版本，不写死。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SEMVER = /^\d+\.\d+\.\d+$/;

const TARGETS = [
  {
    file: 'package.json',
    re: /("version"\s*:\s*")([^"]+)(")/,
  },
  {
    file: 'extension/manifest.json',
    re: /("version"\s*:\s*")([^"]+)(")/,
  },
  {
    file: 'extension/dashboard.html',
    re: /(浏览器版\s*v)(\d+\.\d+\.\d+)/,
  },
  {
    file: 'extension/floating.js',
    re: /(ojf-ver">v)(\d+\.\d+\.\d+)/,
  },
];

function readPkg() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
}

function current() {
  return readPkg().version;
}

/** 返回 [{file, found, ok}]；found=false 表示正则没匹配到 */
function inspect() {
  const want = current();
  return TARGETS.map(t => {
    const p = path.join(ROOT, t.file);
    const text = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
    const m = text.match(t.re);
    return { file: t.file, found: !!m, version: m ? m[2] : '', ok: !!m && m[2] === want };
  });
}

function bump(next) {
  if (!SEMVER.test(next)) throw new Error(`版本号格式要 x.y.z：${next}`);
  const results = [];
  for (const t of TARGETS) {
    const p = path.join(ROOT, t.file);
    const text = fs.readFileSync(p, 'utf8');
    if (!t.re.test(text)) throw new Error(`${t.file} 里没找到版本号位置（正则不匹配）`);
    const out = text.replace(t.re, (_m, a, _old, b) => `${a}${next}${t.file.endsWith('.json') ? b : ''}`);
    fs.writeFileSync(p, out, 'utf8');
    results.push(t.file);
  }
  return results;
}

function nextVersion(kind) {
  const [maj, min, pat] = current().split('.').map(Number);
  if (kind === 'major') return `${maj + 1}.0.0`;
  if (kind === 'minor') return `${maj}.${min + 1}.0`;
  if (kind === 'patch') return `${maj}.${min}.${pat + 1}`;
  return kind;
}

if (require.main === module) {
  const arg = process.argv[2] || '';
  if (arg === '--check') {
    const bad = inspect().filter(x => !x.ok);
    if (bad.length) {
      console.error('✗ 版本号不一致（以 package.json 为准 ' + current() + '）：');
      for (const b of bad) console.error(`  ${b.file}: ${b.found ? b.version : '未找到版本号位置'}`);
      process.exit(1);
    }
    console.log(`✓ 版本号一致：${current()}（package.json / manifest / dashboard / floating）`);
  } else if (arg) {
    const next = nextVersion(arg);
    const files = bump(next);
    console.log(`✓ 版本号 ${current()} → ${next}`);
    for (const f of files) console.log(`  更新 ${f}`);
  } else {
    console.log('当前版本：' + current());
    for (const x of inspect()) console.log(`  ${x.ok ? '✓' : '✗'} ${x.file}${x.found ? '：' + x.version : '：未找到'}`);
  }
}

module.exports = { current, inspect, bump, nextVersion, TARGETS, SEMVER };
