'use strict';
/**
 * 语料回归（F1）：把 _探针/fixtures/<case>/ 里的题面 + 模型输出喂给解析函数，
 * 逐字段断言 expect.json。
 *
 * 规则：
 *   · meta.verified !== true → 只记 TODO，不算失败（录制 ≠ 认可）；
 *   · 没有 expect.json → TODO；
 *   · 末尾跑一次"变异自检"：故意把一个字段改错，比对器必须能发现。
 */
const lib = require('../tools/fixture-lib');

let pass = 0, fail = 0, todo = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

(async () => {
  const ids = lib.listFixtures();
  if (!ids.length) { console.log('没有语料：_探针/fixtures 为空'); process.exit(1); }

  const coverage = {};
  let firstVerified = null;

  for (const id of ids) {
    const meta = lib.loadMeta(id);
    if (meta.verified !== true) { todo++; console.log(`TODO ${id}（verified=false，仅记录，不参与断言）`); continue; }
    const expect = lib.loadExpect(id);
    if (!expect) { todo++; console.log(`TODO ${id}（还没有 expect.json，先跑 tools/record-fixture.js）`); continue; }
    const actual = await lib.compute(id);
    const diffs = lib.compare(expect, actual);
    ok(`${id}`, diffs.length === 0, diffs.join('；'));
    if (!firstVerified) firstVerified = { id, expect, actual };
    for (const k of lib.FIELDS) if (expect[k] !== undefined && expect[k] !== null) coverage[k] = (coverage[k] || 0) + 1;
  }

  // 变异自检：比对器必须能抓到"期望与实际不一致"
  if (firstVerified) {
    const broken = Object.assign({}, firstVerified.actual, { blanks: (firstVerified.actual.blanks || 0) + 1 });
    const diffs = lib.compare(firstVerified.expect, broken);
    ok('变异自检：改错一个字段必须被比对器发现', diffs.length > 0, '比对器没抓到（门禁失效）');
  } else {
    ok('变异自检：至少有一份 certified 语料', false, '没有 verified=true 的语料，无法自检');
  }

  console.log('\n字段覆盖：' + Object.entries(coverage).map(([k, v]) => `${k}×${v}`).join('，'));
  console.log(`\n${pass} 通过 / ${fail} 失败 / ${todo} TODO`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
