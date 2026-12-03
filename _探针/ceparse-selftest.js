'use strict';
/** A3 自测：从 gcc/clang 的 CE 原文提取"未声明的符号"。 */
const { extractUndeclared } = require('../lib/ceparse');

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const gcc = [
  'main.cpp:12:5: error: ‘add’ was not declared in this scope',
  '   12 |     add(a, b);',
  '      |     ^~~',
  'main.cpp:13:5: error: ‘SqStack’ has not been declared',
].join('\n');
ok('① gcc 引号提取', JSON.stringify(extractUndeclared(gcc)) === '["add","SqStack"]', JSON.stringify(extractUndeclared(gcc)));

ok('② ASCII 引号也能提', JSON.stringify(extractUndeclared("a.cpp:1:1: error: 'foo' was not declared in this scope")) === '["foo"]');

ok('③ clang 措辞', JSON.stringify(extractUndeclared('a.cpp:1:1: error: use of undeclared identifier \'bar\'')) === '["bar"]');

ok('④ unknown type name', JSON.stringify(extractUndeclared("a.cpp:1:1: error: unknown type name 'Node'")) === '["Node"]');

ok('⑤ 去重且保序', JSON.stringify(extractUndeclared("error: ‘a’ was not declared in this scope\nerror: ‘a’ was not declared in this scope\nerror: ‘b’ was not declared in this scope")) === '["a","b"]');

ok('⑥ 空/无匹配返回空数组', extractUndeclared('').length === 0 && extractUndeclared('Compilation OK').length === 0);

ok('⑦ 上限生效', extractUndeclared(Array.from({ length: 20 }, (_, i) => `error: ‘f${i}’ was not declared in this scope`).join('\n'), 3).length === 3);

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
