'use strict';
/**
 * 单一测试入口：npm test。
 * 把 _探针/ 下所有 *-selftest.js / *-e2e.js 跑一遍，任一个非零退出即整体失败。
 * 这样「有没有回归」一个命令就知道，不用再手动挨个跑十几个文件（见 Q10）。
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '_探针');
const files = fs.readdirSync(DIR)
  .filter(f => /-(selftest|e2e)\.js$/.test(f))
  .sort();

let ok = 0, bad = 0, skipped = 0;
const failed = [], skippedFiles = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(DIR, f)], {
    encoding: 'utf8',
    // 自测不产生 perf 落盘（perf-selftest 自己用临时文件验证落盘）
    env: Object.assign({}, process.env, { OJ_PERF_LOG: '0' }),
  });
  const exit = r.status === null ? 1 : r.status;
  const tail = (r.stdout || '').trim().split('\n').slice(-1)[0] || '';
  // exit 2 = 测试自身判定「环境不可用」（如真站作业未解锁 / 测试运行接口 5xx），
  // 按约定明确跳过并点名，不算代码回归 —— 真站 e2e 不能因站点状态漂移污染门禁。
  if (exit === 2) {
    skipped++;
    skippedFiles.push(f);
    console.log(`  ⚠ ${f}  跳过（环境不可用）  ${tail}`);
  } else if (exit === 0) { ok++; console.log(`  ✓ ${f}  ${tail}`); }
  else { bad++; failed.push(f); console.log(`  ✗ ${f} (exit ${exit})  ${tail}`); }
}

console.log(`\n自测汇总：${ok} 通过 / ${bad} 失败 / ${skipped} 跳过 / 共 ${files.length} 个`);
if (skipped) console.log('跳过项（环境原因，非代码回归）：', skippedFiles.join(', '));
if (bad) {
  console.log('失败项：', failed.join(', '));
  process.exit(1);
}
console.log('全部通过 ✓');
