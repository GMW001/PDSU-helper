'use strict';
/**
 * 验证"填空提交协议"不再写死 //pdsu-c1：
 *   · 旧格式 //pdsu-c1
 *   · 新标记 //hustoj-c1
 *   · 题面显式声明"已经更新为 XXX 类型"
 *   · 块注释 /*pdsu-c1*\/
 *   · 固定标记 //fill 重复
 *   · 模型直接按真实标记输出
 *   · 普通整程序题不误判
 * 全程离线，不联网、不提交。
 */
const path = require('path');
const llm = require(path.join(__dirname, '..', 'lib', 'llm.js'));
const core = require(path.join(__dirname, '..', 'lib', 'ojcore.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS | ${name}${extra ? ` | ${extra}` : ''}`); }
  else { fail++; console.log(`FAIL | ${name}${extra ? ` | ${extra}` : ''}`); }
}

// 1) 旧格式：//pdsu-c1 / c2 成对
const s1 = [
  'int Input_L(linkList &L)', '{//链表的输入', '//pdsu-c1', '//pdsu-c1', '}',
  'int Length_L(linkList &L)', '{//求表长', '//pdsu-c2', '//pdsu-c2', '}',
].join('\n');
const p1 = llm.detectFillProtocol(s1);
ok('旧格式 pdsu 多空位', p1.blanks === 2 && p1.token === '//pdsu-c1' && p1.pattern === '//pdsu-c%d',
  JSON.stringify({ token: p1.token, pattern: p1.pattern, blanks: p1.blanks }));

// 2) 新标记：//hustoj-c1
const s2 = ['int f(){', '//hustoj-c1', '//hustoj-c1', '}'].join('\n');
const p2 = llm.detectFillProtocol(s2);
ok('新标记 hustoj-c1', p2.blanks === 1 && p2.token === '//hustoj-c1', JSON.stringify(p2));

// 3) 题面显式声明优先："已经更新为//newfill-c1类型"
const s3 = [
  'int f(){', '//newfill-c1', '//newfill-c1', '}',
  '提示：组合提交代码，已经更新为//newfill-c1类型，你应该提交',
  '//newfill-c1', '//newfill-c1', '形如此类',
].join('\n');
const p3 = llm.detectFillProtocol(s3);
ok('显式声明优先', p3.blanks >= 1 && p3.token === '//newfill-c1', JSON.stringify(p3));

// 4) 块注释标记 /*pdsu-c1*/
const s4 = ['int f(){', '/*pdsu-c1*/', '/*pdsu-c1*/', '}'].join('\n');
const p4 = llm.detectFillProtocol(s4);
ok('块注释标记', p4.blanks === 1 && p4.token === '/*pdsu-c1*/' && p4.render(2) === '/*pdsu-c2*/',
  JSON.stringify({ token: p4.token, pattern: p4.pattern, blanks: p4.blanks }));

// 5) 固定标记 //fill 重复 4 次 = 2 个空
const s5 = ['int f(){', '//fill', '//fill', '}', 'int g(){', '//fill', '//fill', '}'].join('\n');
const p5 = llm.detectFillProtocol(s5);
ok('固定标记 //fill', p5.blanks === 2 && p5.token === '//fill', JSON.stringify(p5));

// 6) 拼装用真实标记（不是 pdsu）
const parts = new Map([['1', 'int n; scanf("%d",&n);'], ['2', 'return n;']]);
const built2 = llm.buildFillSubmission(parts, p2);
ok('拼装用新标记', built2.source.includes('//hustoj-c1') && built2.source.includes('//hustoj-c2') && !/pdsu/.test(built2.source),
  built2.source.replace(/\n/g, ' ⏎ '));

// 7) 体检认新标记
const ck = core.checkFillSource(built2.source);
ok('体检认新标记', ck.hasMarkers && ck.ok && ck.markers.includes('//hustoj-c1'), JSON.stringify(ck));

// 8) 兜底包裹用协议标记
const fz = core.fillifySource('int n;', 'auto', p2);
ok('兜底包裹用协议标记', fz.source.startsWith('//hustoj-c1') && fz.source.endsWith('//hustoj-c1'), JSON.stringify(fz.source));

// 9) 模型直接输出真实标记也能解析
const parsed = llm.parseFillAnswer('//hustoj-c1\nint n;\n//hustoj-c1', 1);
ok('模型直接输出真实标记可解析', parsed.ok && parsed.parts.size === 1, JSON.stringify([...parsed.parts]));

// 10) 普通整程序题不误判
const p10 = llm.detectFillProtocol('#include <stdio.h>\nint main(){ printf("hi"); return 0; }');
ok('普通题无标记', p10.style === 'none' && p10.blanks === 0, JSON.stringify(p10));

// 11) 旧格式回归：行内 pdsu 仍读出 3 空
const s11 = '#include <stdio.h>\nint f(){ //pdsu-c1 return 1; //pdsu-c2 return 2; //pdsu-c3 }';
const d11 = llm.detectFillTask(s11);
ok('pdsu 回归 3 空', d11.fill && d11.blanks === 3 && d11.protocol.token === '//pdsu-c1', JSON.stringify(d11));

// 12) 端到端：模型给 // >>> cN，拼装后变成题面真实标记
const parsedTag = llm.parseFillAnswer('// >>> c1\nint n;\n// <<< c1', 1);
const builtTag = llm.buildFillSubmission(parsedTag.parts, p2);
ok('模型 cN → 真实标记', /^\/\/hustoj-c1\nint n;\n\/\/hustoj-c1$/.test(builtTag.source), JSON.stringify(builtTag.source));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
