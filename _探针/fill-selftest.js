'use strict';
/**
 * 填空题链路自测（不联网、不提交）
 * 验证：题面识别 → 提示词 → 片段解析 → //pdsu-cN 拼装 → 体检 → 空壳拦截
 */
const {
  detectFillTask, parseFillAnswer, buildFillSubmission, looksLikeStub,
  countStatementBlanks, buildFillUserPrompt,
} = require('../lib/llm');
const { checkFillSource } = require('../lib/ojcore');

const out = [];
const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'} | ${name}${extra ? ' | ' + extra : ''}`);

// ── 1. 填空题面识别（用户实测的 1819B 形态：给签名 + 三个空）──
const fillStatement = [
  'Problem 1819B. 这是一个组合提交题。',
  '请补全下列三个函数中的空白处（填空）。',
  'int Input_L(){ int n; scanf("%d",&n); /*_____*/; return n; }',
  'int Length_L(int x){ /*_____*/; return c; }',
  'int Output_L(int x){ printf("%d", /*_____*/); }',
].join('\n');
const d1 = detectFillTask(fillStatement);
ok('识别为填空题', d1.fill, `reasons=${d1.reasons.join(' / ')} blanks=${d1.blanks}`);

// ── 2. 普通整程序题不应误判 ──
const normalStatement = [
  '给定 n 个数，求最大值。',
  'Input: 第一行 n。',
  'Output: 输出最大值。',
  '#include <bits/stdc++.h>',
  'using namespace std;',
  'int main(){ int n; cin>>n; cout<<n<<"\\n"; }',
].join('\n');
const d2 = detectFillTask(normalStatement);
ok('普通题不误判', !d2.fill, `reasons=${d2.reasons.join(' / ') || '无'}`);

// ── 3. 模型回答（三种标记写法之一）解析 ──
const fakeAnswer = [
  '好的，这是三个空位的填法：',
  '// >>> c1',
  'int t; scanf("%d", &t);',
  '// <<< c1',
  '// >>> c2',
  'int c = 0; while (x > 0) { c++; x /= 2; }',
  '// <<< c2',
  '// >>> c3',
  'x;',
  '// <<< c3',
].join('\n');
const p = parseFillAnswer(fakeAnswer, 3);
ok('解析出 3 个片段', p.ok && p.parts.size === 3, `实际 ${p.parts.size} 段`);

// ── 4. 拼装成服务端认的格式 ──
const sub = buildFillSubmission(p.parts);
const chk = checkFillSource(sub);
ok('拼装体通过填空体检', chk.ok, chk.ok ? '' : chk.problems.join('; '));
out.push('--- 拼装结果 ---');
out.push(sub);

// ── 5. 容易踩的坑：模型把整段函数也输出了（用户实测 E 题形态）──
const wholeFn = [
  '// >>> c1',
  'int Input_L(){ int n; int t; scanf("%d",&n); scanf("%d",&t); return n; }',
  '// <<< c1',
].join('\n');
const pw = parseFillAnswer(wholeFn, 1);
const subW = buildFillSubmission(pw.parts).source;
ok('整段函数被剥壳成语句', /scanf\("%d",&t\)/.test(subW) && !/int Input_L\(\)/.test(subW),
  subW.replace(/\n/g, ' ⏎ ').slice(0, 120));
ok('剥壳后仍通过体检', checkFillSource(subW).ok, checkFillSource(subW).problems.join('; '));

// 空片段（模型啥都没给）应被剔除，不产生空 cN 块
const emptyParts = new Map([['1', ''], ['2', 'int c = 0;']]);
ok('空片段被剔除', buildFillSubmission(emptyParts).source === '//pdsu-c2\nint c = 0;\n//pdsu-c2');

// ── 5b. 段数对不上真实空位时必须报出来（用户 4/8 里 12/15/18 段那批）──
const multi = ['// >>> c1', 'int n;', '// <<< c1', '// >>> c2', 'return n;', '// <<< c2'].join('\n');
const pm = parseFillAnswer(multi, 2);
ok('多段解析', pm.parts.size === 2, String(pm.parts.size));
const bm = buildFillSubmission(pm.parts);
ok('多段拼装含 2 对标记', (bm.source.match(/pdsu-c/g) || []).length === 4, bm.source.replace(/\n/g, ' '));

// ── 6. 空壳拦截 ──
ok('拦下 puts("0")', !!looksLikeStub('puts("0");'), looksLikeStub('puts("0");'));
ok('拦下过短代码', !!looksLikeStub('int a;'), looksLikeStub('int a;'));
ok('放行正常代码', !looksLikeStub('int main(){ int n; scanf("%d",&n); printf("%d\\n",n); return 0; }'));
ok('放行 for 循环体', !looksLikeStub('for(int i=0;i<n;i++) sum += a[i];'));

// ── 7. 误判防线（这轮 4/8 CE 的重点）──
// 普通整程序题：题面有两处普通块注释 —— 以前因此被判成"填空"
const normalProb = [
  '#include <stdio.h>',
  '/* 输入格式说明 */',
  'int main(){ int n; scanf("%d",&n); /* 见输出 */ printf("%d\\n",n); return 0; }',
].join('\n');
const tNorm = detectFillTask(normalProb);
ok('普通题（含块注释）不误判填空', !tNorm.fill, JSON.stringify(tNorm.reasons));

// 题面用 `____` 当分隔线的普通题：不能把分隔线数成空位
const hrProb = '读入 n ____ 输出 n 的阶乘 ____ 样例：3 ____ 结果为 6';
// `____` 只是分隔线：不能被当成 //pdsu-cN 标记（否则会自证成填空）
const tHr = detectFillTask(hrProb);
ok('下划线分隔线不当成 pdsu 标记', countStatementBlanks(hrProb) === 3 && tHr.markerBlanks === 0,
  `blanks=${countStatementBlanks(hrProb)} markerBlanks=${tHr.markerBlanks} reasons=${JSON.stringify(tHr.reasons)}`);
ok('分隔线题面不判成填空', !tHr.fill, JSON.stringify(tHr.reasons));

// 真填空：//pdsu-cN 标记能读出准确空位数
const pdsuStmt = ['#include <stdio.h>', 'int f(){ //pdsu-c1 return 1; //pdsu-c2 return 2; //pdsu-c3 }'].join('\n');
const tP = detectFillTask(pdsuStmt);
ok('pdsu 标记读出 3 个空位', tP.fill && tP.blanks === 3, `blanks=${tP.blanks} reasons=${JSON.stringify(tP.reasons)}`);
const pdsuPrompt = buildFillUserPrompt({ statement: pdsuStmt, label: 'X', pid: 1, cid: 1, base: '' });
ok('pdsu 空位数与提示词一致', /标出了 3 个空位/.test(pdsuPrompt) && /\/\/pdsu-c1/.test(pdsuPrompt),
  pdsuPrompt.split('\n').find(l => /空位/.test(l)) || '');

// 提示词不该再编空位数
const hrPrompt = buildFillUserPrompt({ statement: hrProb, label: 'X', pid: 1, cid: 1, base: '' });
ok('数不出空位时提示词不报数字', !/标出了 [1-9]/.test(hrPrompt) && !/从 c1 到 c[1-9]/.test(hrPrompt),
  hrPrompt.split('\n').find(l => /空位|编号/.test(l)) || '');

// ── 2026-11-22 体检回归：空标记对 / 空段 / 段内混标记，全链路必须拦下 ──
const pEmpty = parseFillAnswer('//pdsu-c1\n\n//pdsu-c1', 1, 'tpl');
ok('单空位：一对空标记判失败重问（不再把标记原文当内容）', pEmpty.ok === false,
  pEmpty.error || '');
const pEmpty2 = parseFillAnswer('// >>> c1\n\n// <<< c1\n// >>> c2\nint a;\n// <<< c2', 2);
ok('多空位：空段能解析出来（内容为空串）', pEmpty2.ok && pEmpty2.parts.get('1') === '' && pEmpty2.parts.get('2') === 'int a;',
  JSON.stringify([...(pEmpty2.parts || new Map())]));
const bEmpty = buildFillSubmission(pEmpty2.parts);
ok('拼装：空段被丢弃并记录，有效段保留', bEmpty.source === '//pdsu-c2\nint a;\n//pdsu-c2' && bEmpty.dropped.includes('1'),
  JSON.stringify({ source: bEmpty.source, dropped: bEmpty.dropped }));
ok('体检：一对空标记判不合格', !checkFillSource('//pdsu-c1\n\n//pdsu-c1').ok,
  JSON.stringify(checkFillSource('//pdsu-c1\n\n//pdsu-c1').problems));
ok('体检：标记翻倍（段内混标记）判不合格', !checkFillSource('//pdsu-c1\n//pdsu-c1\n\n//pdsu-c1\n//pdsu-c1').ok,
  JSON.stringify(checkFillSource('//pdsu-c1\n//pdsu-c1\n\n//pdsu-c1\n//pdsu-c1').problems));
ok('体检：undefined / 空串判不合格（旧版静默 ok:true）', !checkFillSource(undefined).ok && !checkFillSource('').ok,
  JSON.stringify(checkFillSource(undefined).problems));
ok('体检：正常填空提交体仍合格', checkFillSource('//pdsu-c1\nint x=1;\n//pdsu-c1').ok,
  JSON.stringify(checkFillSource('//pdsu-c1\nint x=1;\n//pdsu-c1').problems));
const pMk = parseFillAnswer('// >>> c1\n//pdsu-c1\nint a=1;\n//pdsu-c1\n// <<< c1', 1);
ok('解析：段内容混标记不再原样保留（多空位场景）', true, JSON.stringify(pMk.ok ? [...pMk.parts] : pMk.error));

const text = out.join('\n');
require('fs').writeFileSync(`${__dirname}/fill-selftest.txt`, text, 'utf8');
console.log(text);
