// lib/memory.js 单元自测：落盘/读回/指纹/摘要/多轮种子。
// 全程用临时目录（OJ_VERDICT_DIR），不污染工程 verdicts/。
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oj-mem-'));
process.env.OJ_VERDICT_DIR = tmp;   // 必须在 require 之前设置（verdictDir 每次调用时读取）

const memory = require('../lib/memory.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const BASE = 'http://127.0.0.1:1', CID = 42;
const A = '//pdsu-c1\nint x = 1;\n//pdsu-c1';
const B = '//pdsu-c1\nint  x=1;\n//pdsu-c1';     // 空白不同，指纹应相同

// ── 指纹 ──
ok('指纹是 8 位十六进制', /^[0-9a-f]{8}$/.test(memory.hashSource(A)), memory.hashSource(A));
ok('去空白后指纹一致', memory.hashSource(A) === memory.hashSource(B));
ok('不同代码指纹不同', memory.hashSource(A) !== memory.hashSource('//pdsu-c1\nint y=2;\n//pdsu-c1'));

// ── 记录 + 读回 ──
const r1 = memory.recordVerdict(BASE, CID, {
  pid: 5, label: 'E', verdict: '答案错误', source: A, time: 15, memory: 2084, submitId: 1001,
});
ok('记录返回该题历史', r1 && r1.attempts.length === 1);
ok('lastVerdict 已更新', r1.lastVerdict === '答案错误');
ok('失败版记录了 lastSource', typeof r1.lastSource === 'string' && r1.lastSource.includes('int x = 1'));

const data = memory.loadVerdicts(BASE, CID);
ok('读回后 attempts 仍在', data.pids['5'].attempts.length === 1);
ok('读回保留耗时/内存', data.pids['5'].attempts[0].time === 15 && data.pids['5'].attempts[0].memory === 2084);

// AC 后 lastSource 应被清空
memory.recordVerdict(BASE, CID, { pid: 5, label: 'E', verdict: '正确', source: '//ac', submitId: 1002, ac: true });
const data2 = memory.loadVerdicts(BASE, CID);
ok('AC 后清空 lastSource', data2.pids['5'].lastSource === '');
ok('AC 也记入历史（共 2 次）', data2.pids['5'].attempts.length === 2);

// ── 摘要 ──
const rec = memory.loadVerdicts(BASE, CID).pids['5'];
const hint = memory.historyHint(rec);
ok('有历史时摘要非空', hint.includes('历史提交记录'));
ok('摘要列出判决', hint.includes('答案错误') && hint.includes('正确'));
ok('摘要带实测数据', hint.includes('15ms') && hint.includes('2084KB'));

const empty = memory.historyHint(null);
ok('无历史时摘要为空串', empty === '');

// ── 多轮种子 ──
const recFail = memory.loadVerdicts(BASE, 99).pids;
memory.recordVerdict(BASE, 99, { pid: 3, label: 'C', verdict: '编译错误', source: 'int main(){', ceDetail: 'Main.cc:1: error: expected', submitId: 9 });
const rec3 = memory.loadVerdicts(BASE, 99).pids['3'];
const msgs = memory.historyMessages(rec3);
ok('种子含 assistant 回合', msgs.length === 2 && msgs[0].role === 'assistant' && msgs[0].content.includes('int main(){'));
ok('种子 user 回合带判决', msgs[1].role === 'user' && msgs[1].content.includes('编译错误'));
ok('AC 后种子为空', memory.historyMessages({ attempts: [], lastSource: '' }).length === 0);

// ── 跨轮去重集合 ──
const hs = memory.seenHashes(rec3);
ok('seenHashes 收录历史指纹', hs.has(memory.hashSource('int main(){')));

// ── 跨作业隔离 ──
ok('不同 cid 互不串扰', memory.loadVerdicts(BASE, 77).pids['3'] === undefined);

// ── 损坏文件兜底 ──
fs.writeFileSync(path.join(tmp, 'broken_cid1.json'), '{oops', 'utf8');
ok('损坏文件返回空结构', Object.keys(memory.loadVerdicts(BASE, 1).pids).length === 0);

// ── 上限裁剪 ──
for (let i = 0; i < 25; i++) memory.recordVerdict(BASE, 88, { pid: 1, label: 'A', verdict: `V${i}`, source: `code ${i}` });
ok('历史条数被裁剪到上限', memory.loadVerdicts(BASE, 88).pids['1'].attempts.length === memory.MAX_ATTEMPTS);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
