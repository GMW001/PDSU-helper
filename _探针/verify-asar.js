'use strict';
const fs = require('fs');
const crypto = require('crypto');
const asar = require('@electron/asar');
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const pkg = process.argv[2] || 'dist/win-unpacked/resources/app.asar';
const get = f => { try { return asar.extractFile(pkg, f); } catch (e) { return null; } };
const pairs = [
  ['lib\\site\\hustoj.js', 'lib/site/hustoj.js'],
  ['lib\\verify\\collect.js', 'lib/verify/collect.js'],
  ['lib\\ojcore.js', 'lib/ojcore.js'],
  ['lib\\site\\index.js', 'lib/site/index.js'],
  ['electron\\main.js', 'electron/main.js'],
];
let bad = 0;
for (const [a, b] of pairs) {
  const inBuf = get(a);
  const ws = fs.readFileSync('C:/oj-tool/' + b);
  const same = inBuf && sha(inBuf) === sha(ws);
  if (!same) bad++;
  console.log(`${b}: 包内=${inBuf ? sha(inBuf) : '缺失'}(${inBuf ? inBuf.length : 0}) 工作区=${sha(ws)}(${ws.length}) ${same ? '一致' : '不一致'}`);
}
console.log(`\n${bad ? '❌ 有 ' + bad + ' 个文件不一致' : '✅ 全部一致'}`);
process.exit(bad ? 1 : 0);
