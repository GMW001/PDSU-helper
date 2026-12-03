'use strict';
/**
 * 填空题「空位花括号配平」体检自测（离线，不联网不提交）
 *
 * 背景：2026-11-18 题 3024 连续 6 次编译错误，根因都是 c2 空位里 `{` 比 `}` 多 1，
 * 吃掉模板自带的闭合 }，使 Select_min 外层函数没关上。本自测用真实提交的片段
 * 复现该场景，确保 checkFillSource 能在提交前拦住。
 */
const { checkFillSource } = require('../lib/ojcore');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) pass++; else fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'} | ${name}${extra ? ' | ' + extra : ''}`);
};
const hasBraceProblem = r => r.problems.some(p => /花括号不配平/.test(p));
const seg = (n, body) => `//pdsu-c${n}\n${body}\n//pdsu-c${n}`;

// 真实提交 #4747017（16:11:25 CE）：else 的 { 没闭合，还有残留的 s2=i
const CE_LATE = [
  's1=0;s2=0;',
  'for(int i=1;i<=n;i++)',
  '{',
  '    if(HT[i].parent==0)',
  '    {',
  '        if(s1==0) s1=i;',
  '        else if(s2==0) s2=i;',
  '        else',
  '        {',
  '            if(HT[i].weight<HT[s1].weight)',
  '            {',
  '                s2=s1;s1=i;',
  '            }',
  's2=i;',
  '    }',
  '}',
  'if(s1>s2){int t=s1;s1=s2;s2=t;}',
].join('\n');

// 真实提交 #4746984（16:07:21 CE）：for/if 两个 { 只关了一个
const CE_EARLY = [
  's1=0;s2=0;',
  'for(int i=1;i<=n;i++){',
  '    if(HT[i].parent==0){',
  '        if(s1==0||HT[i].weight<HT[s1].weight){s2=s1;s1=i;}',
  's2=i;',
  '}',
].join('\n');

// 真实提交 #4747027（16:12:24 AC）的 c2
const AC_C2 = [
  's1=0;s2=0;',
  'for(int i=1;i<=n;i++)',
  '{',
  '    if(HT[i].parent==0)',
  '    {',
  '        if(s1==0||HT[i].weight<HT[s1].weight) {s2=s1;s1=i;}',
  '        else if(s2==0||HT[i].weight<HT[s2].weight) s2=i;',
  '    }',
  '}',
].join('\n');

const rCeLate = checkFillSource(seg(2, CE_LATE));
ok('① 真实 CE(#4747017) 的 c2 被拦下', !rCeLate.ok && hasBraceProblem(rCeLate),
  rCeLate.problems.join('; '));
ok('① 报出 { 比 } 多 1', rCeLate.problems.some(p => /\{ 比 \} 多 1 个/.test(p)),
  rCeLate.problems.find(p => /花括号/.test(p)) || '');

const rCeEarly = checkFillSource(seg(2, CE_EARLY));
ok('② 真实 CE(#4746984) 的 c2 被拦下', !rCeEarly.ok && hasBraceProblem(rCeEarly),
  rCeEarly.problems.join('; '));

const rAc = checkFillSource(seg(2, AC_C2));
ok('③ 真实 AC(#4747027) 的 c2 通过', rAc.ok, rAc.problems.join('; '));

const rExtraClose = checkFillSource(seg(1, 'int x=0; }'));
ok('④ 多一个 }（净 -1）也被拦下', !rExtraClose.ok && hasBraceProblem(rExtraClose),
  rExtraClose.problems.join('; '));

const rComment = checkFillSource(seg(1, 'int x=0; /* { */\n// }'));
ok('⑤ 注释里的花括号不误报', rComment.ok, rComment.problems.join('; '));

const rLiteral = checkFillSource(seg(1, 'if(ch==\'{\') { cout<<"{{{" ; }'));
ok('⑥ 字符串/字符字面量里的花括号不误报', rLiteral.ok, rLiteral.problems.join('; '));

const rMulti = checkFillSource(
  seg(1, 'int x=0;') + '\n' + seg(2, CE_LATE) + '\n' + seg(3, 'return x;'));
ok('⑦ 多空位中准确指出是 c2 第 1 段不配平',
  !rMulti.ok && rMulti.problems.some(p => /^\/\/pdsu-c2 第 1 段花括号不配平/.test(p)),
  rMulti.problems.join('; '));

const rNoMark = checkFillSource('#include <iostream>\nint main(){ return 0; }');
ok('⑧ 非填空源码不产生括号问题', !hasBraceProblem(rNoMark), rNoMark.problems.join('; '));

const rUnclosed = checkFillSource('//pdsu-c1\nint x=0;\n');
ok('⑨ 标记未闭合时仍报原问题且不崩', !rUnclosed.ok && /未闭合|必须成对/.test(rUnclosed.problems.join(';')),
  rUnclosed.problems.join('; '));

const rEmpty = checkFillSource(seg(1, ''));
ok('⑩ 空片段不算括号问题', !hasBraceProblem(rEmpty), rEmpty.problems.join('; '));

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
