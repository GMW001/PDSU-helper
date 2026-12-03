'use strict';
/**
 * 「空位=整个函数定义」链路的离线自测（不联网、不提交）。
 *
 * 背景（2026-11-04，cid=3145 J 题 / problem 2973）：
 *   模板里 main 调 `Judge(a,op)`，但整份模板没有 Judge 的定义，只给了一对空位。
 *   模型第一次只填函数体语句 → 'Judge' was not declared（编译错误）。
 *   更坑的是：就算模型写对了完整定义，旧版 buildFillSubmission 里的 stripFunctionShells
 *   也会无条件把函数签名剥掉，照样 CE。
 *
 * 覆盖：
 *   ① 从模板里认出已定义的函数名 / 找出「被调用但没定义」的函数
 *   ② 模板缺的函数，模型没补 → missingFuncDefs 报出来（上层据此重问，不交 CE）
 *   ③ 模板缺的函数，模型补了 → 拼装时**保留**整个定义（不剥壳）
 *   ④ 模板本来就有的函数，模型重复写签名 → 仍然剥壳（避免重复定义）
 *
 * 用法：node _探针/funcdef-selftest.js
 */
const fs = require('fs');
const path = require('path');
const L = require('../lib/llm.js');

let ok = 0, bad = 0;
const t = (name, cond, extra) => {
  if (cond) { ok++; console.log('  PASS  ' + name); }
  else { bad++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')); }
};

// ── 真实模板（原样抄自站点，用来保证判据是真题面能过的） ──
const TPL_J = `#include <iostream>
#define MAXSIZE 100
#define OK 1
#define ERROR 0
#define OVERFLOW -2
using namespace std;
typedef struct
{
    char *base;
    char *top;
    int stacksize;
}SqStack;
int InitStack(SqStack &S)
{//初始化栈
S.base=new char[MAXSIZE];
if(!S.base) return OVERFLOW;
S.top=S.base;
S.stacksize=MAXSIZE;
return OK;
}
int Push(SqStack &S)
{//入栈
S.top++;
return OK;
}
int Pop(SqStack &S)
{//出栈
S.top--;
}
int IsEmpty(SqStack S)
{//判断栈是否为空，空返回1，否则返回0
return S.top==S.base;
}

//pdsu-c1


//pdsu-c1

int main()
{
    char a[100];
    while(cin>>a)
    {
        if(a[0]=='0') break;
        SqStack op;
        InitStack(op);
        if(Judge(a,op)) cout<<"TRUE"<<endl;
        else cout<<"FALSE"<<endl;
    }
    return 0;
}`;

const TPL_A = `#include<iostream>
#include<stdlib.h>
#include<cstring>
using namespace std;
bool isNumber(char* token)
{//判断token是否为操作数
    //pdsu-c1
    //pdsu-c1
}
int evalRPN(char** tokens, int tokensSize)
{//求逆波兰表达式的值
   //pdsu-c2
  //pdsu-c2
}
int main()
{
    char s[20][20];
    char* tokens[20];
    int res;
    int tokensSize = 0;
    do {
        cin >> s[tokensSize];
        tokens[tokensSize] = s[tokensSize];
        tokensSize++;
    } while (getchar() != '\\n');
    res = evalRPN(tokens, tokensSize);
    cout << "表达式值为：\\n";
    cout << res;
}`;

const TPL_L = `#include<iostream>
using namespace std;
#define MAXSIZE 100
int Ack(int m,int n)
{//Ackermann函数的非递归求值
//pdsu-c1

//pdsu-c1

}
int main()
{
int m,n;
while(cin>>m>>n)
    {
        if(m==0&&n==0) break;
        cout<<Ack(m,n)<<endl;
    }
return 0;
}`;

const TPL_E = fs.existsSync(path.join(__dirname, 'tpl-E-3241p4.txt'))
  ? fs.readFileSync(path.join(__dirname, 'tpl-E-3241p4.txt'), 'utf8')
  : '';

// ── 模型可能给出的两种输出 ──
const J_FULL = [
  'bool Judge(char a[],SqStack &S)',
  '{',
  '    int i=0;',
  '    while(a[i]!=\'\\0\')',
  '    {',
  '        if(a[i]==\'I\') Push(S);',
  '        else if(a[i]==\'O\')',
  '        {',
  '            if(IsEmpty(S)) return false;',
  '            Pop(S);',
  '        }',
  '        else return false;',
  '        i++;',
  '    }',
  '    return IsEmpty(S);',
  '}',
].join('\n');

const J_BARE = [
  'int i=0;',
  'while(a[i]!=\'\\0\'){',
  '  if(a[i]==\'I\') Push(S);',
  '  else if(a[i]==\'O\'){ if(IsEmpty(S)) return false; Pop(S); }',
  '  else return false;',
  '  i++;',
  '}',
  'return IsEmpty(S);',
].join('\n');

const protoJ = L.detectFillProtocol(TPL_J);
const protoA = L.detectFillProtocol(TPL_A);
const protoE = L.detectFillProtocol(TPL_E || '');

console.log('─'.repeat(64));
console.log('① collectFuncNames / undefinedCalls');
const fj = L.collectFuncNames(TPL_J);
t('J 模板认出 InitStack', fj.has('InitStack'));
t('J 模板认出 Push', fj.has('Push'));
t('J 模板认出 Pop', fj.has('Pop'));
t('J 模板认出 IsEmpty', fj.has('IsEmpty'));
t('J 模板认出 main', fj.has('main'));
t('J 模板里没有 Judge 定义', !fj.has('Judge'));

const uj = L.undefinedCalls(TPL_J);
t('J 模板的「未定义调用」= Judge', uj.length === 1 && uj[0] === 'Judge', JSON.stringify(uj));
t('A 模板没有未定义调用（atoi/getchar 在白名单）', L.undefinedCalls(TPL_A).length === 0, JSON.stringify(L.undefinedCalls(TPL_A)));
t('L 模板没有未定义调用', L.undefinedCalls(TPL_L).length === 0, JSON.stringify(L.undefinedCalls(TPL_L)));
if (TPL_E) t('E 模板没有未定义调用（BF/Revolve/Judge 都在模板里）', L.undefinedCalls(TPL_E).length === 0, JSON.stringify(L.undefinedCalls(TPL_E)));

console.log('─'.repeat(64));
console.log('② missingFuncDefs：模型没补定义就该报出来');
const mBare = L.missingFuncDefs(TPL_J, J_BARE);
t('只写函数体语句 → 报缺 Judge', mBare.length === 1 && mBare[0] === 'Judge', JSON.stringify(mBare));
const mFull = L.missingFuncDefs(TPL_J, J_FULL);
t('写了完整定义 → 不报', mFull.length === 0, JSON.stringify(mFull));
t('非填空的 A 模板不会误报', L.missingFuncDefs(TPL_A, 'int stack[20];\nreturn 0;').length === 0);

console.log('─'.repeat(64));
console.log('③ buildFillSubmission：模板缺的函数要保留整个定义');
const builtJ = L.buildFillSubmission(new Map([['1', J_FULL]]), protoJ, TPL_J);
t('J 拼装结果含 bool Judge( 签名', /bool\s+Judge\s*\(/.test(builtJ.source), builtJ.source.slice(0, 80));
t('J 拼装结果含函数体结尾 return', /return\s+IsEmpty\(S\)/.test(builtJ.source));
t('J 记录了 keptDefinitions', builtJ.keptDefinitions.length === 1 && builtJ.keptDefinitions[0].func === 'Judge', JSON.stringify(builtJ.keptDefinitions));
t('J 拼装结果标记成对', /\/\/pdsu-c1[\s\S]*bool Judge[\s\S]*\/\/pdsu-c1/.test(builtJ.source));

console.log('─'.repeat(64));
console.log('④ 模板本来就有的函数，模型重复写签名仍要剥壳');
const eFull = [
  'int BF(char a[],char b[])',
  '{',
  '    int i=0,j=0;',
  '    return 0;',
  '}',
].join('\n');
if (TPL_E) {
  const builtE = L.buildFillSubmission(new Map([['1', eFull]]), protoE, TPL_E);
  t('E 拼装结果不含 int BF( 签名（已剥壳）', !/int\s+BF\s*\(/.test(builtE.source), builtE.source.slice(0, 80));
  t('E 保留了函数体语句', /int i=0,j=0/.test(builtE.source));
  t('E 没有 keptDefinitions', builtE.keptDefinitions.length === 0);
} else {
  console.log('  SKIP  E 模板文件缺失（先跑抓取脚本）');
}
// 不带模板（老调用）时行为不变：仍然剥壳
const builtNoTpl = L.buildFillSubmission(new Map([['1', J_FULL]]), protoJ);
t('不传模板时退化为剥壳（向后兼容）', !/bool\s+Judge\s*\(/.test(builtNoTpl.source), builtNoTpl.source.slice(0, 60));

console.log('─'.repeat(64));
console.log('⑤ 提示词里把「空位可能是整个函数」讲清楚了');
const pJ = L.buildFillUserPrompt({ statement: TPL_J, label: 'J', pid: 9, cid: 3145 });
t('填空提示词含「整个函数」判断段', pJ.includes('先判断：这个空位该填'));
t('填空提示词举了 Judge 的例子', /Judge\(char a\[\]/.test(pJ));
t('FILL_SYSTEM 有第 10 条（空位可能是函数定义）', /^10\./m.test(L.FILL_SYSTEM));
t('FILL_SYSTEM 有第 11 条（正负数等输入约束）', /^11\./m.test(L.FILL_SYSTEM));
t('FILL_SYSTEM 有第 12 条（非递归先手推样例）', /^12\./m.test(L.FILL_SYSTEM));
t('FILL_SYSTEM 提醒符号判断顺序', /先判断"是数字"，再判断"是运算符"/.test(L.FILL_SYSTEM));
t('FILL_SYSTEM 禁止负数哨兵', /禁止用负数当哨兵/.test(L.FILL_SYSTEM));
t('FILL_SYSTEM 有第 13 条（指针移动方向/顺序）', /^13\./m.test(L.FILL_SYSTEM));
t('FILL_SYSTEM 点名「指向元素还是空位」', /元素的下一格空位/.test(L.FILL_SYSTEM));

console.log('─'.repeat(64));
console.log('⑥ 重试反馈按判决类型分派（CE 说定义，TLE 说死循环）');
const core = require('../lib/ojcore.js');
const fbCE = core.retryFeedback({ verdict: '编译错误' });
const fbTLE = core.retryFeedback({ verdict: '时间超限' });
const fbWA = core.retryFeedback({ verdict: '答案错误' });
t('CE 反馈提「完整的函数定义」', /完整的函数定义/.test(fbCE), fbCE.slice(0, 80));
t('CE 反馈提「未声明的标识符」', /未声明的标识符/.test(fbCE));
t('CE 反馈提醒别重复写签名', /重复定义/.test(fbCE));
t('CE 反馈不说样例（与 WA 区分）', !/样例输出"逐字符一致/.test(fbCE));
t('TLE 反馈提死循环', /死循环/.test(fbTLE));
t('TLE 反馈提复杂度', /复杂度/.test(fbTLE));
t('TLE 反馈不谈函数定义', !/完整的函数定义/.test(fbTLE));
t('WA 反馈仍讲样例与调用关系', /逐字符一致/.test(fbWA) && /主串\/模式串/.test(fbWA));
t('WA 反馈补了「每条约束」提醒', /正负数/.test(fbWA));
t('无判决时返回空串', core.retryFeedback(null) === '');

console.log('─'.repeat(64));
console.log('⑦ 3242 型：int** 双星号返回类型 + 模板已有签名 → 必须剥壳');
// 现场：cid=3242 A（problem 3942 重塑矩阵），模板已有 int** matrixReshape(...)，
// 模型把整个函数定义塞进空位 → CE。根因是函数头正则只允许一个 '*'，认不出双星号返回类型。
t('funcNameOf 认 int** 返回类型', L.funcNameOf('int** matrixReshape(int** mat, int matSize, int* matColSize, int r, int c, int* returnSize, int** returnColumnSizes)') === 'matrixReshape');
t('funcNameOf 认 char** 返回类型', L.funcNameOf('char** split(char* s, int* n)') === 'split');
t('funcNameOf 认 int* 返回类型', L.funcNameOf('int* twoSum(int* nums, int numsSize, int target, int* returnSize)') === 'twoSum');
t('funcNameOf 不认 while', L.funcNameOf('while (q) {') === '');
t('funcNameOf 不认 if', L.funcNameOf('if (a > b)') === '');
t('funcNameOf 不认 return', L.funcNameOf('return x;') === '');
t('collectFuncNames 认出模板里的双星号函数', L.collectFuncNames('int** f(int** a)\n{\n}\nint main()\n{\n}\n').has('f'));

const TPL_3242 = [
  '#include<iostream>',
  'int** matrixReshape(int** mat, int matSize, int* matColSize, int r, int c, int* returnSize, int** returnColumnSizes)',
  '{//重塑矩阵',
  '\t//pdsu-c1',
  '\t//pdsu-c1',
  '}',
  'int main()',
  '{',
  '\treturn 0;',
  '}',
].join('\n');
const BODY_3242 = [
  'int** matrixReshape(int** mat, int matSize, int* matColSize, int r, int c, int* returnSize, int** returnColumnSizes)',
  '{',
  '    int m = matSize;',
  '    int n = matColSize[0];',
  '    int** res = (int**)malloc(r * sizeof(int*));',
  '    return res;',
  '}',
].join('\n');
const b3242 = L.buildFillSubmission(new Map([['1', BODY_3242]]), L.detectFillProtocol(TPL_3242), TPL_3242);
t('3242 型：签名被剥掉', !/int\*\* matrixReshape/.test(b3242.source), b3242.source.split('\n')[1] || '');
t('3242 型：函数体保留', /int m = matSize;/.test(b3242.source));
t('3242 型：不当作「模板缺定义」', b3242.keptDefinitions.length === 0);

// 反向：模板确实没有该函数（J 型）→ 必须保留整个定义
const TPL_J2 = '#include<iostream>\nint main()\n{\n\t//pdsu-c1\n\t//pdsu-c1\n}\n';
const bJ = L.buildFillSubmission(new Map([['1', 'bool Judge(char a[])\n{\n    return a[0]==1;\n}']]), L.detectFillProtocol(TPL_J2), TPL_J2);
t('J 型：模板没这个函数 → 保留完整定义', /bool Judge\(char a\[\]\)/.test(bJ.source));
t('J 型：记录 keptDefinitions', bJ.keptDefinitions.length === 1 && bJ.keptDefinitions[0].func === 'Judge');

// 套两层也要剥干净
const dbl = ['int** matrixReshape(int** a, int b, int* c, int d, int e, int* f, int** g)', '{', BODY_3242, '}'].join('\n');
const bDbl = L.buildFillSubmission(new Map([['1', dbl]]), L.detectFillProtocol(TPL_3242), TPL_3242);
t('套两层：剥到只剩语句', !/matrixReshape/.test(bDbl.source), bDbl.source.slice(0, 60));

console.log('─'.repeat(64));
console.log('⑧ 编译错误详情回喂');
const fbCE2 = core.retryFeedback({ verdict: '编译错误' }, "Main.cc:9:1: error: a function-definition is not allowed here before '{' token");
t('CE 反馈带上 OJ 原文', /Main\.cc:9:1/.test(fbCE2));
t('CE 反馈保留排查清单', /完整的函数定义/.test(fbCE2));
t('CE 反馈标明带行号', /带行号/.test(fbCE2));
t('无原文时不出现「OJ 判定原文」', !/OJ 判定原文/.test(core.retryFeedback({ verdict: '编译错误' })));
t('实体解码 &lsquo; → 单引号', core.decodeHtmlEntities('&lsquo;int&rsquo;') === "'int'", core.decodeHtmlEntities('&lsquo;int&rsquo;'));
t('实体解码 &lt; &gt;', core.decodeHtmlEntities('a&lt;b&gt;c') === 'a<b>c');
t('实体解码数字实体', core.decodeHtmlEntities('&#039;x&#39;') === "'x'");

console.log('─'.repeat(64));
console.log('⑨ 大括号后带行内注释的函数头（本站模板的常见写法）');
// 现场：cid=3146 D 循环队列，模板写的是
//     int InitQueue(SqQueue & Q) { //构造一个空队列Q
// 旧正则尾部只允许 `\)\s*\{?\s*$`，这种行一律认不出 →
// undefinedCalls 误报「模板没定义 InitQueue/EnQueue/DeQueue」→ 白问一次 refill，
// 还教模型「这个空位要写完整函数定义」（模板明明有签名）→ 模型照做就是函数套函数 → CE。
t('认 `{` 后跟 // 注释的函数头', L.funcNameOf('int InitQueue(SqQueue & Q) { //构造一个空队列Q') === 'InitQueue');
t('认 `{` 后跟 /* */ 注释', L.funcNameOf('void f(int a) /* 注释 */') === 'f');
t('认普通同行大括号', L.funcNameOf('int main() {') === 'main');
t('仍不认 while', L.funcNameOf('while (cin >> n && n != 0) {') === '');
t('仍不认 for', L.funcNameOf('for (int i = 0; i < n; i++) {') === '');
t('仍不认 if', L.funcNameOf('if (x) { // xx') === '');
t('不把三目表达式当函数', L.funcNameOf('int a = b ? c : d;') === '');

const TPL_3146D = [
  '#include<iostream>',
  'using namespace std;',
  '#define MAXSIZE 100',
  'int InitQueue(SqQueue & Q) { //构造一个空队列Q',
  '  Q.front = Q.rear = 0;',
  '  return OK;',
  '}',
  'int EnQueue(SqQueue & Q, int e) { //在Q的队头插入新元素e',
  '  //pdsu-c1',
  '  //pdsu-c1',
  '}',
  'int DeQueue(SqQueue & Q) { //删除Q的队尾元素，用e返回其值',
  '  //pdsu-c2',
  '  //pdsu-c2',
  '}',
  'int main() {',
  '  EnQueue(Q, x);',
  '  cout << DeQueue(Q);',
  '}',
].join('\n');
t('3146D 模板认出全部四个函数',
  ['InitQueue', 'EnQueue', 'DeQueue', 'main'].every(n => L.collectFuncNames(TPL_3146D).has(n)),
  [...L.collectFuncNames(TPL_3146D)].join(','));
t('3146D 模板不再误报「缺函数定义」', L.undefinedCalls(TPL_3146D).length === 0,
  JSON.stringify(L.undefinedCalls(TPL_3146D)));
t('3146D 模板不会误触发 refill', L.missingFuncDefs(TPL_3146D, '').length === 0);

console.log('─'.repeat(64));
console.log('⑩ 提交前样例试跑：合成完整程序 + 输出归一化');
const FULL_3146D = L.composeFullProgram(TPL_3146D, new Map([['1', 'Q.base[Q.front] = e;'], ['2', 'return Q.base[Q.rear];']]), L.detectFillProtocol(TPL_3146D));
t('合成程序里空位被替换', /Q\.base\[Q\.front\] = e;/.test(FULL_3146D) && /return Q\.base\[Q\.rear\];/.test(FULL_3146D));
t('合成程序保留 #include 与 main', /#include/.test(FULL_3146D) && /int main/.test(FULL_3146D));
t('输出归一化去行尾空白与末尾空行', L.normalizeSampleOutput('1 2 3  \r\n4 5\n\n\n') === '1 2 3\n4 5');
t('输出归一化不清除行内空格', L.normalizeSampleOutput('a  b') === 'a  b');
t('从代码块里抽输出', L.extractRunOutput('输出：\n```\n重塑矩阵为：\n1 2 3 4\n```') === '重塑矩阵为：\n1 2 3 4');
t('自检系统提示强调未定义下标', /未定义/.test(L.SAMPLE_CHECK_SYSTEM));
t('自检提示词含完整程序与标准输入', /完整程序/.test(L.buildSampleCheckPrompt({ code: 'int main(){}', sample: { input: '1 2' } })));

console.log('─'.repeat(64));
console.log('⑪ else-if 单行花括号：正则回溯绕过否定前瞻的回归（2026-11-19 作业3358 D 题）');
// 现场：模型段里有一行 `else if(w) { s2=s1; s1=i; }` —— FUNC_HEAD_RE 的否定前瞻
// (?!if\b|else\b|...) 被它前面的 [ \t]* 回溯绕过（前瞻在空格中间位置检查通过），
// else 被当成返回类型、if 被当成函数名 → stripFunctionShells 误剥壳，
// 把 3 行换成 1 行，段内配平 0→+1 → 服务端拼装后全部函数变嵌套 → 7 连 CE。
// 修复：isFuncHead / funcNameOf 先过 FUNC_HEAD_CTRL_RE 首词守卫（代码级，防不住回溯的正则不可依赖）。
const SEG_ELSEIF = [
  's1=0; s2=0;',
  'for(int i=1;i<=n;i++)',
  '{',
  '    if(HT[i].parent==0)',
  '    {',
  '        if(s1==0) s1=i;',
  '        else if(HT[i].weight<HT[s1].weight) { s2=s1; s1=i; }',
  '        else if(s2==0) s2=i;',
  '    }',
  '}',
].join('\n');
const deltaOf = txt => {
  const s = String(txt || '')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  return (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;
};
t('funcNameOf 不认单行 else-if（回溯绕过前瞻的回归）', L.funcNameOf('    else if(w>0) { s2=s1; s1=i; }') === '');
t('funcNameOf 不认单行 if-花括号', L.funcNameOf('if (a > b) { t = a; }') === '');
t('funcNameOf 仍认真函数头（void f(...)）', L.funcNameOf('void Select_min(HuffmanTree HT,int n,int &s1,int &s2)') === 'Select_min');
{
  const proto = { token: '//pdsu-c1', pattern: '//pdsu-c%d', blanks: 1, render: n => `//pdsu-c${n}` };
  const built = L.buildFillSubmission(new Map([['1', SEG_ELSEIF]]), proto, '');
  t('buildFillSubmission 不改动含单行 else-if 的段（配平保持 0）', deltaOf(built.source) === 0,
    `delta=${deltaOf(built.source)} 输出:\n${built.source.slice(0, 200)}`);
  t('else-if 行原样保留', /else if\(HT\[i\]\.weight<HT\[s1\]\.weight\) \{ s2=s1; s1=i; \}/.test(built.source));
}

console.log('─'.repeat(64));

// ── 2026-11-22 回归（H 题实录）：类型名/构造函数不再是「未定义函数」 ──
// 模板里 new BiTNode(ch)、构造定义 BiTNode(char d){...}、} BiTNode, *BiTree;
// 曾把 BiTNode 当成「调用了但没定义的函数」拦 5 轮 → 整题不提交。
{
  const TPL_BI = `#include <stdio.h>
typedef struct BiTNode {
    char data;
    struct BiTNode *lchild, *rchild;
} BiTNode, *BiTree;
BiTree CreateBiTree(char s[]);
int main() {
    BiTree T = new BiTNode(65);
    T = CreateBiTree(s);
    return 0;
}`;
  const types = L.collectTypeNames(TPL_BI);
  t('collectTypeNames：typedef 收尾别名 BiTNode/BiTree 都认出', types.has('BiTNode') && types.has('BiTree'),
    [...types].join(','));
  t('undefinedCalls：new BiTNode(...) 不再被当成未定义函数', !L.undefinedCalls(TPL_BI).includes('BiTNode'),
    L.undefinedCalls(TPL_BI).join(','));
  t('undefinedCalls：真正缺定义的 CreateBiTree 仍被报出', L.undefinedCalls(TPL_BI).includes('CreateBiTree'));
}
{
  const TPL_CTOR = `#include <iostream>
struct BiTNode {
    char data;
    BiTNode *lchild, *rchild;
    BiTNode(char d) : data(d) { lchild = rchild = NULL; }
};
int main() { BiTNode *p = new BiTNode('x'); return 0; }`;
  t('undefinedCalls：struct 内构造定义 + new 调用均不报', L.undefinedCalls(TPL_CTOR).length === 0,
    L.undefinedCalls(TPL_CTOR).join(','));
}
{
  // 老场景不回退：普通函数被调用但没定义，仍必须报
  const TPL_MISS = `#include <iostream>
int main() { printf("%d", Judge(a, 3)); return 0; }`;
  t('undefinedCalls：Judge 仍被报出（老场景不回退）', L.undefinedCalls(TPL_MISS).includes('Judge'));
  t('undefinedCalls：单行 main 不再被误报', !L.undefinedCalls(TPL_MISS).includes('main'));
}
{
  // 2026-11-22 C 题（3358/4026）实录：#define MAX(a,b) 宏被当成未定义函数，
  // 校验逼模型"定义 MAX"，写了就与宏冲突 → CE → 5 轮拦下，整题永远交不出去。
  const TPL_MACRO = `#include<iostream>
#define MAX(a, b) ((a) > (b) ? (a) : (b))
int main() { int x = MAX(1, 2); return 0; }`;
  t('undefinedCalls：#define 函数宏 MAX 不再被当成未定义函数', !L.undefinedCalls(TPL_MACRO).includes('MAX'),
    L.undefinedCalls(TPL_MACRO).join(','));
}
{
  // 2026-11-22 N 题（3358/3034）实录：strtod 是 C 标准库函数，被当成"缺函数定义"
  const TPL_STD = `#include<iostream>
int main() { char c[2] = {'3', 0}; double v = strtod(c, 0); return 0; }`;
  t('undefinedCalls：strtod 标准库函数不报', !L.undefinedCalls(TPL_STD).includes('strtod'),
    L.undefinedCalls(TPL_STD).join(','));
  // 对象宏（无参数）也要认
  const TPL_OBJ = `#define N 100
int main() { int a[N]; return 0; }`;
  t('undefinedCalls：对象宏 N 不报', L.undefinedCalls(TPL_OBJ).length === 0,
    L.undefinedCalls(TPL_OBJ).join(','));
}
{
  // 2026-12-02 D 题实录：`(int)(x)` 强制转换 / `sizeof(int)` 里的 int 被
  // undefinedCalls 当成「调用了但没定义的函数」——关键字永远无法被"定义"，
  // 5 轮必然全灭。基本类型关键字必须全部进白名单。
  const TPL_CAST = `#include<iostream>
int main() { double d = 3.7; int n = (int)(d); printf("%d", n); return 0; }`;
  t('undefinedCalls：(int)(x) 强制转换不报', L.undefinedCalls(TPL_CAST).length === 0,
    L.undefinedCalls(TPL_CAST).join(','));
  const TPL_SIZEOF = `#include<cstring>
int a[10];
int main() { memset(a, 0, sizeof(int) * 10); return 0; }`;
  t('undefinedCalls：sizeof(int) 括号内关键字不报', L.undefinedCalls(TPL_SIZEOF).length === 0,
    L.undefinedCalls(TPL_SIZEOF).join(','));
  const TPL_TYPES = `#include<iostream>
int main() { unsigned long x = 1UL; char c = char(65); bool b = bool(x); return 0; }`;
  t('undefinedCalls：char()/bool() 函数式转换不报', L.undefinedCalls(TPL_TYPES).length === 0,
    L.undefinedCalls(TPL_TYPES).join(','));
  // 老场景不回退：真缺定义的函数照样报
  const TPL_TRUE_MISS = `#include<iostream>
int main() { int x = helper(3); return 0; }`;
  t('undefinedCalls：真缺定义的 helper 仍被报出', L.undefinedCalls(TPL_TRUE_MISS).includes('helper'),
    L.undefinedCalls(TPL_TRUE_MISS).join(','));
}

console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
