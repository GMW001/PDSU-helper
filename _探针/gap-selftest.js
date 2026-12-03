'use strict';
/**
 * 提交间隔是「用户自己设置」的值，必须满足两件事：
 *   ① 填 0 真的是 0（不等待），不能被 || 默认值吞掉；
 *   ② 清空输入框 / NaN / 负数 / 超大值回落默认，否则 sleep(NaN) 会悄悄取消间隔。
 * 桌面版、CLI、插件版共用 lib/ojcore.js 的这一处归一化。
 */
const assert = require('assert');
const { normalizeGapMs, parseIntervalMs, formatInterval } = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('PASS ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' → ' + e.message); }
};

ok('不传值 → 默认 2500', () => assert.strictEqual(normalizeGapMs(undefined), 2500));
ok('null → 默认 2500（Number(null) 是 0，不能当成用户填了 0）', () => assert.strictEqual(normalizeGapMs(null), 2500));
ok('清空输入框 "" → 默认 2500', () => assert.strictEqual(normalizeGapMs(''), 2500));
ok('空白串 "  " → 默认 2500', () => assert.strictEqual(normalizeGapMs('   '), 2500));
ok('数字 0 → 0（不等待，合法值）', () => assert.strictEqual(normalizeGapMs(0), 0));
ok('字符串 "0" → 0（界面/插件传来的就是字符串）', () => assert.strictEqual(normalizeGapMs('0'), 0));
ok('正常值 1500 → 1500', () => assert.strictEqual(normalizeGapMs(1500), 1500));
ok('字符串 "2500" → 2500', () => assert.strictEqual(normalizeGapMs('2500'), 2500));
ok('负数 -1 → 默认 2500', () => assert.strictEqual(normalizeGapMs(-1), 2500));
ok('NaN → 默认 2500', () => assert.strictEqual(normalizeGapMs(NaN), 2500));
ok('Infinity → 默认 2500', () => assert.strictEqual(normalizeGapMs(Infinity), 2500));
ok('非数字 "abc" → 默认 2500', () => assert.strictEqual(normalizeGapMs('abc'), 2500));
ok('超大值 → 封顶 3600000（1小时）', () => assert.strictEqual(normalizeGapMs(999999999), 3600000));
ok('自定义 fallback 生效', () => assert.strictEqual(normalizeGapMs(null, 3000), 3000));

// ── 分秒写法解析：用户写「5分20秒」这种直观格式 ──
ok('5分20秒 → 320000ms', () => assert.strictEqual(parseIntervalMs('5分20秒'), 320000));
ok('5分钟20秒 → 320000ms', () => assert.strictEqual(parseIntervalMs('5分钟20秒'), 320000));
ok('5m20s → 320000ms', () => assert.strictEqual(parseIntervalMs('5m20s'), 320000));
ok('5M20S 大小写不敏感', () => assert.strictEqual(parseIntervalMs('5M20S'), 320000));
ok('5:20 → 320000ms', () => assert.strictEqual(parseIntervalMs('5:20'), 320000));
ok('1:05:20 → 3920000ms', () => assert.strictEqual(parseIntervalMs('1:05:20'), 3920000));
ok('1小时5分20秒 → 3920000ms', () => assert.strictEqual(parseIntervalMs('1小时5分20秒'), 3920000));
ok('2.5秒 → 2500ms', () => assert.strictEqual(parseIntervalMs('2.5秒'), 2500));
ok('20秒 → 20000ms', () => assert.strictEqual(parseIntervalMs('20秒'), 20000));
ok('带空格「5 分 20 秒」→ 320000ms', () => assert.strictEqual(parseIntervalMs('5 分 20 秒'), 320000));
ok('纯数字 2500 → 2500ms（旧配置零破坏）', () => assert.strictEqual(parseIntervalMs('2500'), 2500));
ok('纯数字 0 → 0ms（不等待）', () => assert.strictEqual(parseIntervalMs('0'), 0));
ok('分秒写法空值 → null', () => assert.strictEqual(parseIntervalMs(''), null));
ok('分秒写法乱码 → null', () => assert.strictEqual(parseIntervalMs('abc'), null));
ok('分:秒 中秒数越界 → null', () => assert.strictEqual(parseIntervalMs('5:60'), null));

// ── 回显：毫秒 → 人话，且回显结果必须能被自己解析回去 ──
ok('回显 320000 → 5分20秒', () => assert.strictEqual(formatInterval(320000), '5分20秒'));
ok('回显 2500 → 2.5秒', () => assert.strictEqual(formatInterval(2500), '2.5秒'));
ok('回显 0 → 0（可被再次解析）', () => assert.strictEqual(formatInterval(0), '0'));
ok('回显 60000 → 1分', () => assert.strictEqual(formatInterval(60000), '1分'));
ok('回显 500 → 500毫秒', () => assert.strictEqual(formatInterval(500), '500毫秒'));
ok('回显→解析往返一致（5分20秒）', () => assert.strictEqual(parseIntervalMs(formatInterval(320000)), 320000));
ok('回显→解析往返一致（2.5秒）', () => assert.strictEqual(parseIntervalMs(formatInterval(2500)), 2500));
ok('回显→解析往返一致（0）', () => assert.strictEqual(parseIntervalMs(formatInterval(0)), 0));

console.log(`\ngap-selftest: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
