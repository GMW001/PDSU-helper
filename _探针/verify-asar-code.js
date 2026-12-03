/**
 * 验证 dist\win-unpacked\resources\app.asar 里的代码是"可执行的真代码"，
 * 而不是旧包/空壳。把 asar 内 lib/llm.js 抽出来直接 require，跑真实函数。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const asar = require('@electron/asar');

const ASAR = path.resolve(__dirname, '..', 'dist', 'win-unpacked', 'resources', 'app.asar');
const OUT = path.join(os.tmpdir(), 'oj-asar-probe');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

fs.writeFileSync(path.join(OUT, 'llm.js'), asar.extractFile(ASAR, 'lib/llm.js'));
console.log('抽出 lib/llm.js →', fs.statSync(path.join(OUT, 'llm.js')).size, '字节');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`PASS | ${name}${extra ? ' | ' + extra : ''}`); }
  else { fail++; console.log(`FAIL | ${name}${extra ? ' | ' + extra : ''}`); }
};

(async () => {
  const llm = require(path.join(OUT, 'llm.js'));
  ok('包内 llm.js 能被 require（语法+依赖完整）', typeof llm.detectFillTask === 'function');

  // 1) 题型识别：用站点真实措辞（强提示 + 模板标记两条都要认）
  const fillStmt = '提示：组合提交代码，仅需要提交代码填空，不要把所有的都提交了。\n//pdsu-c1\n//pdsu-c1';
  const t = llm.detectFillTask(fillStmt);
  ok('识别为代码填空题', !!t.fill, `命中 ${t.reasons.join('/') || '无'} blanks=${t.blanks}`);

  const notFill = '给定一个链表，计算两个有序链表的交集。';
  ok('普通题不会误判为填空', !llm.detectFillTask(notFill).fill);

  // 2) 标记解析（parseFillAnswer 返回 {parts: Map}，键是字符串空位号）
  const modelOut = [
    '// >>> c1',
    'int n; scanf("%d", &n);',
    '// <<< c1',
    '// >>> c2',
    'return n;',
    '// <<< c2',
  ].join('\n');
  const parts = llm.parseFillAnswer(modelOut, 2).parts;
  ok('解析出 c1 空位', !!parts.get('1'), JSON.stringify(parts.get('1') || ''));
  ok('解析出 c2 空位', !!parts.get('2'), JSON.stringify(parts.get('2') || ''));

  // 3) 拼成服务端认的提交体（当前 API：buildFillSubmission(parts, proto, template) → {source, ...}）
  const proto = llm.detectFillProtocol(fillStmt);
  const built = llm.buildFillSubmission(parts, proto, '');
  const sub = built.source;
  ok('提交体成对带标记', sub.includes('//pdsu-c1') && sub.includes('//pdsu-c2'), `marker=${built.marker}`);
  ok('提交体不含函数签名', !/int\s+\w+\s*\(/.test(sub.replace(/\/\/pdsu-c\d/g, '')));

  // 4) 空壳拦截（looksLikeStub 放行返回 ''，拦下返回原因字符串）
  const s1 = llm.looksLikeStub('puts("0");');
  ok('拦下 puts("0")', typeof s1 === 'string' && s1.length > 0, s1 || '(竟然放行了)');
  ok('放过正常代码', llm.looksLikeStub('int c = 0; while (x) { c++; x /= 2; }') === '');

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e.stack); process.exit(1); });
