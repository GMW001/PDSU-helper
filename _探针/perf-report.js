'use strict';
/**
 * perf 汇总（E2 决策）：把 logs/perf/*.json 读成「g 的分布 + 收益估算」。
 *
 * 用法：
 *   node _探针/perf-report.js                 # 读 logs/perf 下最新一份
 *   node _探针/perf-report.js <file.json>     # 读指定文件
 *
 * 指标定义：
 *   g  = 单轮生成耗时（generateMs / rounds）
 *   s  = 题面抓取 + 判格式（statementMs + formatMs，取第一次 solve）
 *   v  = 单轮校验耗时（verifyMs / rounds，含 Test Run 的闸门等待 + 轮询）
 *   w  ≈ 轮询耗时（数据里没有单独拆出，按 1.5–4s 给区间估算）
 */
const fs = require('fs');
const path = require('path');

// 开发态写工程 logs/perf；打包后（asar 只读）写到用户目录，两处都找
const dirs = [
  path.join(__dirname, '..', 'logs', 'perf'),
  path.join(process.env.APPDATA || process.env.USERPROFILE || '', 'oj-batch', 'perf'),
  path.join(process.env.HOME || process.env.USERPROFILE || '', '.oj-batch', 'perf'),
].filter(Boolean);
const arg = process.argv[2];
let file = arg;
if (!file) {
  const files = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      const p = path.join(dir, f);
      try { files.push({ p, m: fs.statSync(p).mtimeMs }); } catch (e) { /* skip */ }
    }
  }
  if (!files.length) {
    console.error('没有 perf 数据：先跑一批（开发态写 logs/perf，桌面包写 %APPDATA%\\oj-batch\\perf），或指定文件。');
    process.exit(2);
  }
  files.sort((a, b) => b.m - a.m);
  file = files[0].p;
}
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

const stats = arr => {
  if (!arr.length) return null;
  const s = arr.slice().sort((a, b) => a - b);
  const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, min: s[0], p50: q(0.5), p90: q(0.9), max: s[s.length - 1], avg: s.reduce((a, b) => a + b, 0) / s.length };
};
const f1 = x => (Number(x) || 0).toFixed(1);

console.log(`文件：${file}`);
console.log(`批次：${data.at}  cid=${data.cid}  AC ${data.ac}/${data.total}`);
if (data.perf) {
  const legacy = Number(data.perf.verdictMs) > Number(data.perf.totalMs);
  console.log(`总体：${f1(data.perf.totalMs / 1000)}s = 生成 ${f1(data.perf.solveMs / 1000)}s + 提交 ${f1(data.perf.submitMs / 1000)}s + 轮询墙钟 ${f1(data.perf.verdictMs / 1000)}s`
    + `；tokens ${data.perf.tokens}；真编译 ${data.perf.proofCalls} 次`
    + (legacy ? '（旧版口径：逐题等待求和，会大于总耗时，以本轮代码的新口径为准）' : ''));
}

const solves = [];
const rows = [];
for (const it of data.items || []) {
  const list = it.perfList || (it.perf ? [it.perf] : []);
  for (const p of list) {
    const rounds = Math.max(1, Number(p.rounds) || 1);
    solves.push({
      label: it.label,
      g: (Number(p.generateMs) || 0) / rounds,
      v: (Number(p.verifyMs) || 0) / rounds,
      s: (Number(p.statementMs) || 0) + (Number(p.formatMs) || 0),
      tokens: Number(p.tokens) || 0,
      rounds,
      proofCalls: Number(p.proofCalls) || 0,
    });
  }
  rows.push({
    label: it.label,
    verdict: it.verdict,
    attempts: it.attempts,
    solves: list.length,
    g: list.map(p => f1(((Number(p.generateMs) || 0) / Math.max(1, Number(p.rounds) || 1)) / 1000)).join('/'),
    total: list.length ? f1((Number(list[list.length - 1].totalMs) || 0) / 1000) : '-',
  });
}

console.log('\n每题：');
console.log('  label  判决                     尝试  solve次数  g(秒/轮)          末次总耗时');
for (const r of rows) {
  console.log(`  ${String(r.label).padEnd(5)} ${String(r.verdict).slice(0, 22).padEnd(24)} ${String(r.attempts).padEnd(4)} ${String(r.solves).padEnd(9)} ${String(r.g).padEnd(16)} ${r.total}s`);
}

const gs = solves.map(x => x.g / 1000);
const gsStat = stats(gs);
if (!gsStat) { console.log('\n没有可用的 generateMs 数据。'); process.exit(0); }
const sMed = stats(solves.map(x => x.s / 1000));
const vMed = stats(solves.map(x => x.v / 1000));

console.log('\ng 分布（秒/轮）：');
console.log(`  n=${gsStat.n}  min=${f1(gsStat.min)}  p50=${f1(gsStat.p50)}  p90=${f1(gsStat.p90)}  max=${f1(gsStat.max)}  avg=${f1(gsStat.avg)}`);
console.log(`  s 中位 ${f1(sMed && sMed.p50)}s；单轮校验 v 中位 ${f1(vMed && vMed.p50)}s（含 Test Run 闸门等待）`);
const roundsDist = {};
for (const x of solves) roundsDist[x.rounds] = (roundsDist[x.rounds] || 0) + 1;
console.log(`  轮次数分布：${Object.entries(roundsDist).map(([k, v]) => `${k}轮×${v}`).join('，')}`);

// E2 收益估算（v3 公式）：串行 = 5.2 + (gap + s + g)；流水线 = max(10.4, w + s + g)
const GAP = 2.5;
const cooldown = 5.2;
const est = ws => {
  const g = gsStat.p50, s = (sMed && sMed.p50) || 0.5;
  const serial = cooldown + Math.max(cooldown, GAP + s + g);
  return { w: ws, serial, pipe: Math.max(10.4, ws + s + g) };
};
const ests = [1.5, 2.5, 4].map(est);
console.log('\nE2（workers=1）估算，按 g 中位数：');
for (const e of ests) {
  const save = e.serial - e.pipe;
  console.log(`  w≈${f1(e.w)}s：串行 ${f1(e.serial)}s/题 → 流水线 ${f1(e.pipe)}s/题，节省 ${f1(save)}s（${f1(save / e.serial * 100)}%）`);
}

const g50 = gsStat.p50;
console.log('\n结论：' + (g50 <= 2
  ? `g 中位 ${f1(g50)}s ≤2s —— 串行已贴近 OJ 节拍，C 收益≈0，不建议做。`
  : (g50 <= 5
    ? `g 中位 ${f1(g50)}s 偏低 —— 收益介于 0–20%，先看 w 与 p90 再定。`
    : `g 中位 ${f1(g50)}s —— 预计收益 20–35%，建议做 workers=1（C）。`)));
