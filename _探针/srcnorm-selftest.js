'use strict';
/** A2 二级指纹自测：注释/局部变量名不算改动，字面量与成员/函数名必须算改动。 */
const { normalizeSource, hashNorm, stripComments } = require('../lib/srcnorm');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};
const same = (a, b) => hashNorm(a) === hashNorm(b);

const BASE = 'int solve(int n) { int x = 0; for (int i = 0; i < n; i++) x += i; return x; }';

// ① 加注释 / 改空白 → 等价
ok('① 加注释仍算同一版', same(BASE, '// 新注释\n/* 块注释 */\n' + BASE));
ok('① 改空白仍算同一版', same(BASE, BASE.replace(/ /g, '  ').replace(/\n/g, '\n\n')));

// ② 局部变量改名 → 等价
ok('② 局部变量改名算同一版', same(BASE, 'int solve(int n) { int y = 0; for (int j = 0; j < n; j++) y += j; return y; }'));

// ③ 参数名改名也算局部（同一函数内的形参）
ok('③ 形参改名算同一版', same('int f(int a){ return a + 1; }', 'int f(int b){ return b + 1; }'));

// ④ 数字/字符串不能归一
ok('④ 100→200 必须算不同', !same('if (n > 100) return 1;', 'if (n > 200) return 1;'));
ok('④ 输出字符串改一个字符必须算不同', !same('cout << "AC";', 'cout << "WA";'));

// ⑤ 成员名/函数名/类型名/运算符不能归一
ok('⑤ push_back→pop_back 必须算不同', !same('v.push_back(x);', 'v.pop_back();'));
ok('⑤ assign→emplace 必须算不同', !same('v.assign(3, 0);', 'v.emplace(1);'));
ok('⑤ 函数名改名必须算不同', !same('int Foo(){ return 1; }', 'int Bar(){ return 1; }'));
ok('⑤ 比较符 > → >= 必须算不同', !same('if (a > b) x++;', 'if (a >= b) x++;'));
ok('⑤ 类型名（非局部变量）不重映射', !same('Node* p = head;', 'Tree* p = head;'));

// ⑥ 注释里的假代码不能影响指纹（stripComments 要认字符串）
ok('⑥ 字符串里的 // 不被当注释', stripComments('s = "http://x"; // c').includes('http://x'));
ok('⑥ 去注释后代码语义保留', /x\+\+/.test(stripComments('// c\nx++;')));

// ⑦ 局部变量重命名是可逆的（两次归一结果一致）
ok('⑦ 归一幂等', normalizeSource(normalizeSource(BASE)) === normalizeSource(BASE));

// ⑧ 写进跨轮记忆的 nhash 可被读回
{
  const os = require('os');
  const path = require('path');
  const fs = require('fs');
  const dir = path.join(os.tmpdir(), `oj-srcnorm-${Date.now()}`);
  process.env.OJ_VERDICT_DIR = dir;
  delete require.cache[require.resolve('../lib/memory.js')];
  const memory = require('../lib/memory.js');
  memory.recordVerdict('http://x', 9, { pid: 1, label: 'A', verdict: '答案错误', source: BASE });
  const rec = memory.loadVerdicts('http://x', 9).pids['1'];
  ok('⑧ 落盘带 nhash', !!(rec && rec.attempts[0] && rec.attempts[0].nhash), JSON.stringify(rec && rec.attempts[0]));
  ok('⑧ seenNormHashes 含该指纹', memory.seenNormHashes(rec).has(hashNorm(BASE)));
  ok('⑧ 改名版能被 seenNormHashes 认出', memory.seenNormHashes(rec).has(hashNorm('int solve(int n) { int y = 0; for (int j = 0; j < n; j++) y += j; return y; }')));
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* 清理失败无妨 */ }
  delete process.env.OJ_VERDICT_DIR;
}

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
