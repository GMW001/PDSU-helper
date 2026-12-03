'use strict';
/**
 * 版本号同步自测：package.json 是唯一事实源，
 * manifest / dashboard / floating 必须与它一致（以后每次大更新都要先 bump）。
 */
const v = require('../tools/version');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const cur = v.current();
ok('① package.json 版本是 x.y.z', v.SEMVER.test(cur), cur);

const rows = v.inspect();
for (const r of rows) {
  ok(`② ${r.file} 与 package.json 一致`, r.ok, r.found ? `文件里是 ${r.version}` : '文件里没找到版本号位置');
}

ok('③ 版本号至少 4 个同步点', rows.length === 4, String(rows.length));

console.log(`\n当前版本 ${cur}`);
console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
