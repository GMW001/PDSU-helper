'use strict';
/**
 * 验证闭环结构/裁决自测（P1）：
 *   ① 描述符的 tier/class 分类与注册顺序（proof 已移到 ojport，不在静态校验器里）；
 *   ② V1 的 class 按 finding 细分（解析失败=assemble，空段=wellformed）；
 *   ③ collect：assemble 失败不编译；assemble 过就编（哪怕 wellformed 有失败）；
 *   ④ arbiter 规则表：proof 通过压过形态/猜测；无裁判时形态当闸门；
 *      仅猜测失败先劝 maxGuessAdvice 轮；whenNoProof=block 时无裁判即拦下。
 */
const { buildValidators } = require('../lib/verify/validators');
const { collect } = require('../lib/verify/collect');
const { arbitrate, createArbiterPolicy } = require('../lib/verify/arbiter');
const { createBudget } = require('../lib/verify/budget');
const { toLegacyFailure } = require('../lib/verify/engine');
const { TIER, CLASS, OUTCOME } = require('../lib/verify/types');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const deps = extra => Object.assign({ isFill: true, isFunction: false, braceDeltaOf: () => 0 }, extra);

// 造一个可控的 proof 端口
function portWith(result) {
  const p = { calls: 0, available: () => true, async judge() { p.calls++; return result; } };
  return p;
}
const proofPass = { id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.PASS };
const proofFail = {
  id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.FAIL,
  phase: 'samplecheck-retry', failPhase: 'samplecheck-fail', diagnosis: '样例跑不过', emit: {},
};
const proofNA = { id: '样例自检', tier: TIER.PROOF, outcome: OUTCOME.UNAVAILABLE, why: 'not-invited' };

// 一个"总是通过/总是失败"的假校验器
const fake = (id, tier, cls, issue) => ({ id, tier, class: cls, async check() { return issue; } });
const ctx = { source: 'int x;', parsed: null, parts: new Map(), res: { text: '' }, fillProto: { blanks: 1, token: '//pdsu-c1' } };

(async () => {
  // ① 描述符分类
  const fill = buildValidators(deps());
  ok('① fill 模式校验器集合/顺序（proof 不在其中）',
    fill.map(v => v.id).join(',') === '填空格式,缺函数定义,花括号配平,源码为空,空壳代码',
    fill.map(v => v.id).join(','));
  const byId = Object.fromEntries(fill.map(v => [v.id, v]));
  ok('① 填空格式 = fact/assemble', byId['填空格式'].tier === TIER.FACT && byId['填空格式'].class === CLASS.ASSEMBLE);
  ok('① 缺函数定义 = guess', byId['缺函数定义'].tier === TIER.GUESS);
  ok('① 花括号 = fact/wellformed', byId['花括号配平'].tier === TIER.FACT && byId['花括号配平'].class === CLASS.WELLFORMED);
  ok('① 源码为空 = fact/assemble', byId['源码为空'].tier === TIER.FACT && byId['源码为空'].class === CLASS.ASSEMBLE);
  ok('① 空壳 = guess', byId['空壳代码'].tier === TIER.GUESS);
  const fn = buildValidators(deps({ isFill: false, isFunction: true }));
  ok('② function 模式集合/顺序', fn.map(v => v.id).join(',') === '函数模式含main,源码为空,空壳代码', fn.map(v => v.id).join(','));

  // ③ V1 的 class 细分
  const v1 = byId['填空格式'];
  const f1 = v1.check({ parsed: { ok: false, error: '没有标记' }, res: { text: 'x' }, fillProto: { blanks: 1, token: '//pdsu-c1' } });
  ok('③ 解析失败 → assemble', f1 && f1.class === CLASS.ASSEMBLE);
  const f2 = v1.check({ parsed: { ok: true, parts: new Map([['1', '']]) }, res: { text: 'x' }, fillProto: { blanks: 1, token: '//pdsu-c1' } });
  ok('③ 空段 → wellformed', f2 && f2.class === CLASS.WELLFORMED);

  // ④ collect：assemble 失败不编译
  {
    const p = portWith(proofPass);
    const vs = [
      fake('填空格式', TIER.FACT, CLASS.ASSEMBLE, { phase: 'refill', class: CLASS.ASSEMBLE, diagnosis: '拼不出' }),
      fake('缺函数定义', TIER.GUESS, undefined, { phase: 'refill', diagnosis: 'guess' }),
    ];
    const c = await collect(ctx, vs, { port: p, sample: {} });
    ok('④ assemble 失败 → 不编译', p.calls === 0 && c.assembleFailed === true && c.proof.why === 'not-assemblable');
  }

  // ④b collect：assemble 过就编译（哪怕 wellformed 有失败）
  {
    const p = portWith(proofPass);
    const vs = [
      fake('花括号配平', TIER.FACT, CLASS.WELLFORMED, { phase: 'brace-retry', diagnosis: '不配平' }),
      fake('缺函数定义', TIER.GUESS, undefined, { phase: 'refill', diagnosis: 'guess' }),
    ];
    const c = await collect(ctx, vs, { port: p, sample: {} });
    ok('④b wellformed 失败也照样编译', p.calls === 1 && c.proof.outcome === OUTCOME.PASS);
    const d = arbitrate(c, createBudget({ maxRounds: 2 }), createArbiterPolicy());
    ok("④b F3'：proof 通过 → 直接提交（不跑静态检查）",
      d.action === 'submit' && d.contradiction.length === 0 && d.overruled.length === 0,
      JSON.stringify(d));
    // 勾"冲突时拦下"时静态检查仍参与，冲突照样能记录
    const cBlock = await collect(ctx, vs, { port: p, sample: {}, policy: { onContradiction: 'block' } });
    const dBlock = arbitrate(cBlock, createBudget({ maxRounds: 2 }), createArbiterPolicy({ onContradiction: 'block' }));
    ok('④b 冲突开关：静态检查参与并转为重问',
      dBlock.action === 'retry' && dBlock.reason && dBlock.reason.id === '花括号配平',
      JSON.stringify(dBlock));
  }

  // ⑤ 无裁判 + 形态失败 → 重问；额度尽 → 拦下
  {
    const p = portWith(proofNA);
    const vs = [fake('花括号配平', TIER.FACT, CLASS.WELLFORMED, { phase: 'brace-retry', failPhase: 'brace-fail', diagnosis: '不配平' })];
    const c = await collect(ctx, vs, { port: p, sample: {} });
    const b = createBudget({ maxRounds: 1 });
    const d1 = arbitrate(c, b, createArbiterPolicy());
    const d2 = arbitrate(c, b, createArbiterPolicy());
    ok('⑤ 无裁判+形态失败：先重问再拦下', d1.action === 'retry' && d2.action === 'abort' && d2.reason.id === '花括号配平',
      JSON.stringify([d1.action, d2.action]));
  }

  // ⑥ 仅猜测失败：劝 1 轮，然后按 whenNoProof=allow 提交 unverified
  {
    const p = portWith(proofNA);
    const vs = [fake('缺函数定义', TIER.GUESS, undefined, { phase: 'refill', diagnosis: 'guess' })];
    const c = await collect(ctx, vs, { port: p, sample: {} });
    const b = createBudget({ maxRounds: 3, maxGuessAdvice: 1 });
    const d1 = arbitrate(c, b, createArbiterPolicy());
    const d2 = arbitrate(c, b, createArbiterPolicy());
    ok('⑥ 猜测只劝 1 轮', d1.action === 'retry' && d1.advice === true, JSON.stringify(d1));
    ok('⑥ 劝完按 allow 提交（unverified）', d2.action === 'submit' && d2.unverified === true, JSON.stringify(d2));
  }

  // ⑦ 严格模式：无裁判即拦下
  {
    const p = portWith(proofNA);
    const c = await collect(ctx, [fake('源码为空', TIER.FACT, CLASS.ASSEMBLE, null)], { port: p, sample: {} });
    const d = arbitrate(c, createBudget({ maxRounds: 3 }), createArbiterPolicy({ whenNoProof: 'block' }));
    ok('⑦ whenNoProof=block → 拦下', d.action === 'abort' && d.unverified === true, JSON.stringify(d));
  }

  // ⑧ 旧 failure 形状（proof 证据也要能翻译）
  {
    const legacy = toLegacyFailure(proofFail);
    ok('⑧ toLegacyFailure 兼容 proof 证据',
      legacy.validator === '样例自检' && legacy.failPhase === 'samplecheck-fail'
      && legacy.phase === 'samplecheck-retry' && legacy.diagnosis === '样例跑不过',
      JSON.stringify(legacy));
  }

  // ⑨ 样例差异定位
  {
    const { diffHint } = require('../lib/verify/ojport');
    ok('⑨ 相同输出无差异', diffHint('1 2', '1 2') === null);
    const d = diffHint('1 2\n3 4', '1 2\n3 5');
    ok('⑨ 差异定位到行/列/字符位', !!d && d.line === 2 && d.col === 3 && d.at === 6, JSON.stringify(d));
    const d2 = diffHint('yes', 'no');
    ok('⑨ 首字符即差异', d2 && d2.at === 0 && d2.line === 1 && d2.col === 1, JSON.stringify(d2));
  }

  // ⑩ 不可信样例：fail-open（跳过自检，不拦正确代码）
  {
    const { createOjPort, sampleLooksUnreliable } = require('../lib/verify/ojport');
    ok('⑩ 纯数字样例可信', sampleLooksUnreliable({ input: '2 3', output: '5' }) === null);
    ok('⑩ 中文期望输出判为不可信', /中文/.test(sampleLooksUnreliable({ input: '2 3', output: '5\n说明：输出两数之和' }) || ''));
    let calls = 0;
    const port = createOjPort({ async testRun() { calls++; throw new Error('不应调用'); } }, { target: { pid: 0 }, emit: () => {} });
    const ev = await port.judge({ cctx: { source: 'x', isFill: false, scope: 'contest' }, sample: { input: '2 3', output: '结果：5' } });
    ok('⑩ 不可信样例直接 unavailable(bad-sample)，不发起 Test Run',
      ev.outcome === 'unavailable' && ev.why === 'bad-sample' && calls === 0, JSON.stringify({ ev, calls }));
  }

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('崩溃:', e); process.exit(1); });
