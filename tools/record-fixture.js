'use strict';
/**
 * 录制语料（F1）：跑当前解析，把结果写进 expect.json。
 *
 *   node tools/record-fixture.js --list
 *   node tools/record-fixture.js --all
 *   node tools/record-fixture.js fill-1blank-marker
 *
 * 注意：录制 ≠ 认可。expect.json 写完后仍要人工看一遍，
 * 把 meta.json 里的 verified 改成 true 才会参与 npm test 断言。
 */
const lib = require('./fixture-lib');

(async () => {
  const args = process.argv.slice(2);
  if (args.includes('--list') || !args.length) {
    for (const id of lib.listFixtures()) {
      const m = lib.loadMeta(id);
      console.log(`${id}\tverified=${m.verified === true}\t${m.title || ''}`);
    }
    return;
  }
  const ids = args.includes('--all') ? lib.listFixtures() : args.filter(a => !a.startsWith('--'));
  for (const id of ids) {
    try {
      const actual = await lib.compute(id);
      lib.writeExpect(id, actual);
      const m = lib.loadMeta(id);
      console.log(`录制 ${id}（verified=${m.verified === true}）`);
      console.log('  ' + JSON.stringify({
        mode: actual.formatMode, via: actual.formatVia, blanks: actual.blanks,
        marker: actual.marker, samples: !!actual.samples, missingFuncs: actual.missingFuncs,
        sha: actual.submitBodySha.slice(0, 12),
      }));
    } catch (e) {
      console.log(`失败 ${id}：${e.message}`);
      process.exitCode = 1;
    }
  }
})().catch(e => { console.error(e); process.exit(1); });
