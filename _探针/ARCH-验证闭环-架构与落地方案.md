# 验证闭环 · 架构与落地方案

> 配套文档：`DESIGN-验证闭环重构.md`（规则与裁决表）。
> 本文解决的是「**代码怎么长**」：分层、模块边界、接口签名、改造接缝、存储/事件协议、落地步骤。
> 原则：**只抽验证，不动生成与提交**。`solveWithLlm` 的题面抓取、格式判定、提示词、历史拼接全部保留，风险面压到最小。

---

## 0. 设计边界

**做**

- 把「校验器链 + 卡死降级」换成 `verify/` 引擎：`collect → arbitrate → decision`。
- 把证据强度（proof / fact / guess）、事实分类（assemble / wellformed）写进类型。
- 统一 decision 事件，旧事件由派生层生成（兼容一个版本）。
- 预算集中管理（轮次 / token / 真编译调用次数）。
- 记录落盘（memory v2），为后续统计/自学习提供数据。

**不做**

- 不重写题面抓取、格式判定、提示词、提交/轮询逻辑。
- 不改 `runBatch` 的对外行为（事件名、返回结构、`blocked` 计数）。
- 不引入 TypeScript、第三方依赖、构建步骤变化（esbuild 直接打包，浏览器可用）。

---

## 1. 现状调用链（真实代码）

```
submit_all.js / electron/main.js / extension dashboard
        │  传入 obtainSource(t, ctx)   ← AI 模式下就是 core.solveWithLlm
        ▼
runBatch(cfg, emit)                      lib/ojcore.js:991
  ├─ 逐题：已AC跳过 → obtainSource → dupsame 守卫 → 提交 → pollOnce
  ├─ 未通过：for (attempt < autoRetry) 重生成（retryFeedback + CE 原文 + 多轮 history）
  └─ 落盘 memory.recordVerdict
        │
        ▼
solveWithLlm(target, ctx)                lib/ojcore.js:1513
  ├─ 题面 / 格式判定（analyzeSubmissionFormat）
  ├─ while(true)：askOnce() → 构建 candidate → VALIDATORS 链（首个失败 break）
  │                 → 诊断进 turns → 再生成
  └─ 全过 → return { source, meta }
```

问题集中在 `VALIDATORS` 这段：三个认知层级混在一个数组里，`break` 让"猜测"能挡住"事实"，`null` 同时表示"通过"和"没跑"。

---

## 2. 目标架构

```
┌──────────────── 应用层（不变）────────────────┐
│ CLI · Electron · Extension                    │
└───────────────┬───────────────────────────────┘
                │ obtainSource / runBatch
┌───────────────▼───────────────────────────────┐
│ 编排层 runBatch（不变）                        │
│  逐题 · 提交 · 轮询 · 重试 · 落盘              │
└───────────────┬───────────────────────────────┘
                │ solveWithLlm(target, ctx)      ← 对外签名不变
┌───────────────▼───────────────────────────────┐
│ 求解层 Solver（solveWithLlm 内部瘦身）         │
│  题面 → 格式 → generate() → verify() → submit  │
└───────┬──────────────────────────┬────────────┘
        │ candidate                │ 事件
┌───────▼─────────────┐   ┌────────▼─────────────┐
│ verify/ 验证引擎     │   │ decision.js 渲染     │
│ collect→arbitrate   │   │ decision + 旧事件派生 │
│ 纯函数，无 IO        │   └──────────────────────┘
└───────┬─────────────┘
        │ ports
┌───────▼───────────────────────────────────────┐
│ ports/ 端口（生产=OjClient/LlmClient；测试=fake）│
│  OjPort.judge()  LlmPort.generate()  Clock.now()│
└───────────────────────────────────────────────┘
```

### 依赖规则（CI 可校验）

| 层 | 允许依赖 | 禁止 |
|---|---|---|
| `lib/verify/**` | `lib/verify/**`、`lib/llm.js`（纯函数部分） | `http/https/fs`、`OjClient`、`emit` 之外的副作用 |
| `lib/ports/**` | `lib/ojcore.js` 的客户端类、`lib/llm.js` | 反向被 verify 依赖 |
| `lib/ojcore.js` | 全部 | — |

> 规则用一条自测守住：`verify/` 目录里的 `require` 只允许相对 `../llm.js` 与同目录文件（`grep` 断言），保证它能被浏览器打包、能被纯单测直接跑。

---

## 3. 模块清单

| 文件 | 职责 | 导出 | 预估 |
|---|---|---|---|
| `lib/verify/types.js` | 常量与 JSDoc 类型 | `TIER` `CLASS` `OUTCOME` `WHY` | 40 |
| `lib/verify/budget.js` | 轮次/token/proof 预算 | `createBudget` | 70 |
| `lib/verify/arbiter.js` | **纯函数**裁决（表驱动） | `arbitrate` | 90 |
| `lib/verify/collect.js` | 按 assemble→proof→wellformed→guess 收集 | `collect` | 110 |
| `lib/verify/engine.js` | 一轮验证的编排 + 决策 | `runRound` | 60 |
| `lib/verify/decision.js` | decision 事件 + 旧 phase 派生 | `toEvents` | 80 |
| `lib/verify/validators/index.js` | 描述符工厂（依赖注入） | `buildValidators` | 90 |
| `lib/verify/validators/*.js` | format/braces/source/funcdef/stub | 各一个 descriptor | 180 |
| `lib/ports/oj.js` | `testRun/pollVerdict/fetchRunOutput` → proof evidence | `createOjPort` | 70 |
| `lib/ports/llm.js` | `chat/chatStream` → 统一 generate | `createLlmPort` | 40 |
| `lib/ojcore.js` | 接线 + 保留题面/格式/提交 | 改 `solveWithLlm` 循环 | -120/+60 |
| `lib/memory.js` | schema v2 + 迁移 | `recordDecision` | +40 |
| `_探针/verify-*.js` | 表驱动 + 场景自测 | — | 3 个文件 |

---

## 4. 接口定义

### 4.1 类型与常量（`lib/verify/types.js`）

```js
'use strict';
// 证据层级：proof=真编译（唯一能证明"对"）；fact=确定性检查；guess=启发式猜测
const TIER = Object.freeze({ PROOF: 'proof', FACT: 'fact', GUESS: 'guess' });
// fact 的两种性质：assemble=不可/不确信装配（没有提交对象）；wellformed=已装配，形态可疑
const CLASS = Object.freeze({ ASSEMBLE: 'assemble', WELLFORMED: 'wellformed' });
const OUTCOME = Object.freeze({ PASS: 'pass', FAIL: 'fail', UNAVAILABLE: 'unavailable' });
// unavailable 的原因码：只有 BUDGET 表示"别再试"
const WHY = Object.freeze({
  NO_CLIENT: 'no-client', SELF_CHECK_OFF: 'self-check-off', NO_SAMPLE: 'no-sample',
  NOT_INVITED: 'not-invited', TIMEOUT: 'timeout', HTTP_ERROR: 'http-error',
  BUDGET: 'budget-exhausted', STOPPED: 'stopped',
});
module.exports = { TIER, CLASS, OUTCOME, WHY };
```

### 4.2 预算（`lib/verify/budget.js`）

```js
function createBudget(opts = {}) {
  const maxRounds = num(opts.maxRounds, 5);        // 可再生成次数（旧 maxVerifyRetry）
  const maxTokens = num(opts.maxTokens, 0);        // 0=不限
  const maxProof = num(opts.maxProofCalls, 8);     // Test Run 次数上限
  const maxAdvice = num(opts.maxGuessAdvice, 1);   // 无 proof 时猜测类最多劝几轮
  const deadline = opts.deadline || 0;
  const used = { rounds: 0, tokens: 0, proofs: 0, advice: 0 };
  return {
    roundsLeft: () => used.rounds < maxRounds,
    adviceLeft: () => used.advice < maxAdvice,
    proofLeft: () => used.proofs < maxProof,
    expired: () => !!deadline && Date.now() > deadline,
    chargeRound() { used.rounds++; },
    chargeAdvice() { used.advice++; },
    chargeTokens(n) { used.tokens += Number(n) || 0; if (maxTokens > 0 && used.tokens >= maxTokens) return false; return true; },
    chargeProof() { used.proofs++; },
    snapshot: () => ({ ...used, maxRounds, maxTokens, maxProof, maxAdvice }),
  };
}
```

### 4.3 端口（`lib/ports/oj.js`）

```js
/**
 * 把一个 OjClient 收窄成"验证只需要的一件事"：给候选代码一个真编译结论。
 * 返回 proof evidence；任何失败都必须返回 UNAVAILABLE(why)，绝不允许用 null 冒充通过。
 */
function createOjPort(client, { language = 1, timeoutMs = 0 } = {}) {
  return {
    available: () => !!(client && typeof client.testRun === 'function'),
    async judge({ pid, source, scope, fillMode, sample }) {
      if (!sample) return ev('样例自检', OUTCOME.UNAVAILABLE, WHY.NO_SAMPLE);
      let tr;
      try {
        tr = await client.testRun({ pid, source, language, scope, fillMode,
          input: sample.input, out: sample.output });
      } catch (e) {
        return ev('样例自检', OUTCOME.UNAVAILABLE, WHY.HTTP_ERROR, String(e.message || e));
      }
      if (!tr || !tr.ok) return ev('样例自检', OUTCOME.UNAVAILABLE, /not invited/i.test(tr && tr.raw || '') ? WHY.NOT_INVITED : WHY.HTTP_ERROR, tr && tr.error);
      const v = await client.pollVerdict(tr.solutionId);
      if (!v.done) return ev('样例自检', OUTCOME.UNAVAILABLE, WHY.TIMEOUT);
      const out = await client.fetchRunOutput(tr.solutionId);
      const real = String((out && out.text) || '');
      if (v.code === 11) return fail('样例自检', `编译错误：\n${real}`, { ce: real.slice(0, 300) });
      if (!out || !out.ok) return ev('样例自检', OUTCOME.UNAVAILABLE, WHY.HTTP_ERROR);
      const got = normalizeSampleOutput(real), want = normalizeSampleOutput(sample.output);
      return got === want
        ? ev('样例自检', OUTCOME.PASS)
        : fail('样例自检', `样例跑不过：实际 ${got}，期望 ${want}`, { got, want });
    },
  };
}
```

> 关键：`tr.ok === false` 一律是 `UNAVAILABLE`，**不是** pass——这是 v1 漏洞的根源。

### 4.4 引擎（`lib/verify/engine.js`）

```js
async function runRound({ target, cctx, sample, validators, ojPort, budget, policy, emit, round }) {
  const evidence = await collect({ cctx, sample, validators, ojPort, budget });
  const decision = arbitrate(evidence, budget, policy);
  const events = toEvents({ decision, target, round, cctx });
  for (const e of events) emit('solve', e);      // decision + 旧 phase 派生
  emit('solve', { phase: 'decision', target, round, ...decision });
  return decision;
}
```

---

## 5. 采集与裁决实现

### 5.1 `collect.js`（顺序就是语义）

```js
async function collect({ cctx, sample, validators, ojPort, budget }) {
  const facts = [], guesses = [], out = { proof: unavailable(WHY.NO_CLIENT), facts, guesses, proofCalls: 0, sample };

  // ① assemble：不可装配 → 连编译都不做
  for (const v of validators.facts.filter(v => v.class === CLASS.ASSEMBLE)) {
    const f = await v.check(cctx);
    if (f) facts.push(f);
  }
  if (facts.some(f => f.outcome === OUTCOME.FAIL)) return out;

  // ② proof：即使 wellformed 还没跑，也要让编译器有机会说话
  if (!ojPort.available()) { out.proof = unavailable(WHY.NO_CLIENT); }
  else if (!budget.proofLeft()) { out.proof = unavailable(WHY.BUDGET); }
  else {
    budget.chargeProof(); out.proofCalls = 1;
    out.proof = await ojPort.judge({ pid: cctx.pid, source: cctx.source, scope: cctx.scope,
      fillMode: cctx.isFill ? 'auto' : 'none', sample });
  }

  // ③ wellformed：只在没有裁判时才是闸门
  for (const v of validators.facts.filter(v => v.class === CLASS.WELLFORMED)) {
    const f = await v.check(cctx);
    if (f) facts.push(f);
  }
  // ④ guess：只作建议
  for (const v of validators.guess) {
    const f = await v.check(cctx);
    if (f) guesses.push(f);
  }
  return out;
}
```

### 5.2 `arbiter.js`

见 `DESIGN-验证闭环重构.md` 附录（已含 assemble 短路、proof 覆盖、fail-open 兜底）。此处只补两个细节：

```js
// 1) proof 通过但 wellformed 失败 → 记 contradiction（我们自己有 bug），但仍提交
if (proof.outcome === 'pass') {
  return { action: 'submit', contradiction: wellformed.map(f => f.id), overruled: guesses.map(g => g.id), oracle: { status: 'pass' }, unverified: false };
}
// 2) 没有 proof 且 whenNoProof='allow' → 提交但显式 unverified
return policy.whenNoProof === 'block'
  ? { action: 'abort', reason: { kind: 'no-proof', why: proof.why }, oracle: proof }
  : { action: 'submit', unverified: true, oracle: proof, contradiction: [], overruled: [] };
```

---

## 6. 与 `solveWithLlm` 的接缝（最小改动）

### 改造前（当前代码，`ojcore.js` 约 1970-2060）

```js
let failure = null;
for (const v of VALIDATORS) {
  if (canArbitrate && v.guess && suspectVals.has(v.id)) continue;
  const issue = await v.check(cctx);
  if (issue) { failure = { validator: v.id, ...issue }; break; }
}
if (!failure) { source = candSource; fillParts = parts; break; }
// …卡死检测 / 额度 / emit verify / push diagnosis…
```

### 改造后

```js
const decision = await runRound({
  target, cctx, sample, validators, ojPort, round: verifyRound,
  budget: rBudget, policy, emit,
});
if (decision.action === 'submit') { source = candSource; fillParts = parts; break; }
if (decision.action === 'abort') throw blockedError(decision);
turns.push(diagnosisTurn(decision));          // 原来那段"诊断进 history"原样保留
askUser = nextAskUser(user, decision);        // 原来那段"本轮 user 只给指引"原样保留
```

**保留不动的部分**（约 200 行）：题面抓取/解锁、`analyzeSubmissionFormat`、`buildFillUserPrompt`、`parseFillAnswer`/`buildFillSubmission`、空回答 +token boost、`shouldStop` 检查。

**删掉的部分**：`suspectVals` / `stuckState` / `SUSPECT_AFTER` / `canArbitrate` / 整段 `VALIDATORS` 内联定义（改由 `validators/` 工厂返回）。

**预算映射**：`maxVerifyRetry → budget.maxRounds`、`maxTokensPerProblem → budget.maxTokens`、新增 `maxProofCalls`（默认 8）。

---

## 7. 事件协议

### 新事件

```js
emit('solve', {
  phase: 'decision', target, round,
  action,                       // submit | retry | abort
  reason: { tier, id, class, diagnosis, kind, why },
  overruled: ['缺函数定义'],      // 被 proof 推翻的
  contradiction: ['花括号配平'],  // 被 proof 推翻的"确定性"检查 → 告警
  oracle: { status, why },
  unverified, proofCalls, hash,
});
```

### 旧事件派生（兼容一个版本）

| 条件 | 派生事件 |
|---|---|
| action=retry, reason.tier=proof | `verify` + `samplecheck-retry` |
| action=abort, reason.tier=proof | `samplecheck-fail` |
| action=retry, id=填空格式 | `verify` + `refill` |
| action=retry, id=花括号配平 | `verify` + `brace-retry` |
| action=abort, id=花括号配平 | `brace-fail` |
| action=submit 且 overruled 非空 | `validator-overruled` |
| action=submit 且 contradiction 非空 | `validator-contradiction`（新 phase，UI 加一行告警） |

> `samplecheck-fail` 顺手补上 `round`/`rounds`，修掉 `dashboard.js:411` / `floating.js:625` 的 `undefined 轮`。

---

## 8. 存储 schema v2（`lib/memory.js`）

```js
// 顶层加版本号，旧文件读到 v1 时惰性升级
{ "v": 2, "pids": { "12": {
    "attempts": [ { at, label, verdict, hash, time, memory, submitId, ce } ],   // 原样
    "decisions": [ { at, round, action, reasonId, oracle, unverified, contradiction } ], // 新增，最多 40 条
    "stats": { "proofPass": 3, "proofFail": 2, "unverified": 1, "overruled": ["缺函数定义"] }
} } }
```

- `recordDecision(base, cid, pid, decision)` 新函数，`recordVerdict` 保持签名不变。
- 迁移：读到无 `v` 的文件 → 视为 v1，补 `decisions: []`，下次写入时落 `v:2`。
- 用途：`historyHint` 可以显示"上次是第 3 轮被拦、原因是样例不符"，而不是只有判决。

---

## 9. 配置 schema（`cfg.verify`）

```js
verify: {
  whenNoProof: 'allow',        // 'allow' | 'block'（严格模式）
  onContradiction: 'submit',   // 'submit' | 'block'
  maxRounds: 5,                // 旧 maxVerifyRetry
  maxTokensPerProblem: 0,
  maxProofCalls: 8,
  maxGuessAdvice: 1,
}
```

- 默认全保现状（fail-open），严格模式逐项开启。
- UI 只需暴露两个开关：「无真编译时也提交」（默认开）、「校验器与编译冲突时提交」（默认开）。

---

## 10. 错误模型与 `runBatch` 集成

```js
function blockedError(decision) {
  const e = new Error(`验证未通过，已拦下未提交：${decision.reason.diagnosis || decision.reason.kind}`);
  e.code = 'verification-blocked';
  e.decision = decision;      // 完整记录，runBatch 落盘 + 事件带出
  return e;
}
```

`runBatch` 的 catch 里新增优先分支（保留旧 `SAMPLE_FAIL_SIGNAL` 兼容一个版本）：

```js
if (e.code === 'verification-blocked') {
  blockedCount++;
  emit('solve', { target: t, phase: 'blocked', reason: e.decision.reason.diagnosis, decision: e.decision });
  continue;
}
```

---

## 11. 测试架构

### 11.1 纯函数表（秒级、零 IO）

`_探针/verify-arbiter-selftest.js`：对裁决表逐行断言，覆盖 `assemble 短路`、`proof 覆盖 wellformed`、`budget-exhausted`、`whenNoProof` 两种取值。约 40 条。

### 11.2 引擎场景（fake ports）

`_探针/verify-engine-selftest.js`，用 `fakeOj({outcome, why})` + `fakeLlm(script)`：

| # | 场景 | 断言 |
|---|---|---|
| E1 | proof pass + guess fail | 1 轮 submit，overruled 含该 guess，proofCalls=1 |
| E2 | proof pass + wellformed fail | submit + contradiction |
| E3 | assemble fail | 0 次 proof，retry；额度尽 abort |
| E4 | proof unavailable(not-invited) + guess fail | 默认 allow → submit + unverified；block → abort |
| E5 | proof budget 耗尽 | oracle.why=budget-exhausted，不再调 proof |
| E6 | proof fail(CE) | retry 携带 CE 原文；额度尽 abort |

### 11.3 回归

- 现有三套（`samplecheck-guard` / `verify-budget` / `validator-bypass`）改成不变量断言：**不再断言"第几轮 bypass"，只断言"提交前是否经过 proof 通过 / 是否 abort"**。
- `funcdef-selftest` 保留（它测的是 guess 层本身）。
- `npm test` 作为唯一入口，保持 17 套 + 新增 2 套。

---

## 12. 落地步骤（文件级 checklist）

### P0 结构（行为不变，1 天）

- [ ] 新增 `verify/types.js`、`budget.js`、`decision.js`（只派生旧事件，暂不生效）
- [ ] 把 `VALIDATORS` 内联定义搬到 `verify/validators/`，每个描述符加 `tier/class`
- [ ] `solveWithLlm` 仍走"首个失败 break"，但失败对象统一成 `Evidence`
- [ ] 验收：`npm test` 全绿（17 套）

### P1 引擎（2–3 天）

- [ ] `arbiter.js` + `collect.js` + `engine.js` + `ports/oj.js`
- [ ] `solveWithLlm` 循环替换（删 `suspectVals/stuckState/canArbitrate`）
- [ ] 三套自测改不变量断言，新增 E1–E6
- [ ] 验收：`npm test` 全绿；手工跑一题确认 `decision` 事件字段完整

### P2 事件与 UI（1–2 天）

- [ ] `decision.js` 派生表 + 三端 UI 接 `decision`/`validator-contradiction`
- [ ] 删三处各自的 phase 分叉表
- [ ] 验收：三端日志对同一 mock 批次输出一致

### P3 配置与落盘（1–2 天）

- [ ] `cfg.verify` 读取 + 两个 UI 开关
- [ ] `memory` schema v2 + `recordDecision` + `historyHint` 升级
- [ ] 验收：旧 verdicts 文件可读、新文件带 `v:2`

### P4 猜测层退场（可选）

- [ ] 缺函数定义改为从 CE 原文提取 `'X' was not declared in this scope`
- [ ] 白名单只保留"无真编译时"的兜底

---

## 13. 风险与回滚

| 风险 | 缓解 |
|---|---|
| `solveWithLlm` 改动大 | P0 只搬结构不改行为；P1 在一个 commit 内完成循环替换，可整段 revert |
| 浏览器打包（esbuild） | `verify/` 只依赖相对路径 + 纯函数，无 node 内置模块；加一条 grep 自测守住 |
| 事件兼容 | 派生层保留旧 phase 一个版本，测试同时断言新旧 |
| `unverified` 提交 | 默认 fail-open 保现状，但事件/汇总显示"未验证 N 题"；严格模式可一键变拦下 |
| Test Run 次数上升 | `maxProofCalls` 默认 8，超了记 `budget-exhausted` 并按兜底策略走 |
| 分类判断人工化 | 描述符必须写 `tier/class`，新增校验器在 review checklist 里强制 |

**回滚**：`git revert` P1 的单个 commit 即可回到"一维链 + 卡死降级"；P2/P3 独立，可单独回滚。
