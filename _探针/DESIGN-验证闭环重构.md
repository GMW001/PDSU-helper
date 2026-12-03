# 验证闭环重构设计：证据 · 裁决 · 决策记录

> 目标：把「提交前验证」从**一串按顺序跑、首个失败就 break 的校验器**，改成**证据收集 → 裁决 → 决策记录**的引擎。
> 让「真编译的事实」「确定性检查」「正则猜测」各有明确势力范围，任何一次提交都可审计、可解释、可测试。

**修订记录**

- v1：初版（证据三档 + 裁决表 + 分阶段迁移）。
- v2（本版，根据 review 修订四条）：
  1. fact 再切两级：`assemble`（拼不出/不确信拼装 → 永远拦，proof 无从谈起）与 `wellformed`（已拼出产物 → 编译器可推翻并记 `contradiction`）。修掉 v1「表格允许 proof 覆盖不可拼装失败」的内部矛盾。
  2. `whenNoProof` 默认改为 **`allow`（fail-open）**，与既有「绝不自检做不了就拦题」一致；`block` 作为严格模式需显式开启。
  3. 修正成本口径：guess 失败的轮次现在会多跑一次 Test Run（v1 说"不多花"不准确），由 `maxProofCalls` 记账；预算耗尽记 `unavailable(why:'budget-exhausted')`，与接口故障区分。
  4. `proof.fail` 明确包含 **CE 与输出不符（WA）** 两种，回喂分别是编译器原文、`got vs want`。

---

## 1. 为什么必须重做（根因，不是症状）

现在的 `solveWithLlm`（`lib/ojcore.js:1513`）里，校验是一维的：

```
for (v of VALIDATORS) { issue = await v.check(ctx); if (issue) break; }
```

这条链把**三种性质完全不同**的东西放在同一个维度上：

| 类型 | 例子 | 性质 | 能干什么 |
|---|---|---|---|
| 真编译/真跑 | V6 Test Run | **事实**，可 pass 可 fail | 唯一能证明「交上去是对的」 |
| 确定性计算 | V1 解析、V3 花括号、V4 空源码 | 只对**失败**确定（pass 不证明什么） | 可以拦，不能担保 |
| 正则+白名单猜测 | V2 缺函数定义、V5 空壳 | **可能错**，而且错起来是确定性的 | 只能当提示 |

三种放一维带来的连锁问题，就是最近三次事故的共同结构：

1. **猜测可以否决事实**：V2 一拦，V6 根本没机会跑（`break`），模型被要求去"定义 int"。
2. **事实可以被静默跳过**：`not invited`/超时/500 时 V6 返回 `null`，链条直接把"没验"当成"验过"。
3. **没有第三态**：校验器只有「通过/不通过」，没有「我不知道」；于是"没结论"和"通过"在代码里无法区分——这是所有漏洞的源头。

`guess: true` + 连续两轮同诊断降级（`ojcore.js:1894-2000`）是在一维链条上打的补丁：它按"诊断是否重复"猜哪个校验器错了，用症状推断病因。它解决了"int 五轮全灭"，但打开新洞（`not invited` 时无验证提交），本质是**没有把"证据强度"变成一等公民**。

---

## 2. 设计目标与不变量

### 目标

- **G1 单点裁决**：所有"交 / 不交"都由一个纯函数决定，不散落在 `break`/`continue` 里。
- **G2 事实优先**：真编译的结论永远压过任何猜测；**但事实只对"真实要提交的那个产物"有效**。
- **G3 无结论要显式**：每个校验器必须能表达 `pass | fail | unavailable(why)`，**禁止用 null 同时表示"通过"和"没跑"**。
- **G4 可审计**：每次决策有一条结构化记录（谁、哪档、第几轮、什么诊断、被谁推翻）。
- **G5 可测试**：测试断言"不变量"，不再依赖"第几轮触发 bypass"这种实现细节。

### 不变量（测试直接按这五条写）

```
I1  proof.fail              ⇒ 绝不 submit
I2  proof.pass              ⇒ 任何 fact(wellformed)/guess 的 fail 都不影响 submit（记 overruled；wellformed 的另记 contradiction）
I3  proof = unavailable      ⇒ 按策略 whenNoProof；默认 'allow'（fail-open，保现有产品行为），
                               但每次提交必须带 unverified 标记，且批次汇总里必须显示"N 题未做真编译验证"
I4  每轮恰好一条 decision 事件，且 reason 非空
I5  轮次/token/proof 调用次数 三个预算都严格生效
```

> 注意 I3：`unavailable` 不是异常，是**正常分支**，必须带原因（not-invited / timeout / http-error / no-sample / self-check-off / no-client / budget-exhausted）。
> 其中 **只有 `budget-exhausted` 表示"不要再试"**，其余表示"这轮没拿到结论"。

---

## 3. 概念模型

```js
// 候选提交体：一次模型输出 + 拼装结果的不可变快照
Candidate = { source, meta, hash, assemblable }   // assemblable=false 时无提交对象

// 证据：某档校验器对某个 candidate 的结论
Evidence = {
  id,                 // '缺函数定义' / '样例自检' / '花括号配平'
  tier,               // 'proof' | 'fact' | 'guess'
  class,              // 仅 fact：'assemble' | 'wellformed'
  outcome,            // 'pass' | 'fail' | 'unavailable'
  diagnosis,          // fail 时的回喂文本（proof 的 WA 也在这里：got vs want）
  why,                // unavailable 的原因码
  emit,               // 兼容 UI 的附加字段
  costMs,
}

// 裁决：纯函数输出
Decision = {
  action,             // 'submit' | 'retry' | 'abort'
  reason,             // { tier, id, diagnosis } —— retry/abort 必填
  overruled,          // [id...] 被 proof 推翻的 wellformed / guess
  contradiction,      // [id...] 被 proof 推翻的"确定性"检查（= 我们自己有 bug，告警）
  oracle,             // { status:'pass'|'fail'|'unavailable', why }
  unverified,         // true = 没有任何 proof 结论就提交了
  round, hash,
}
```

---

## 4. 裁决规则（唯一真相表）

输入：一轮的 `evidence` + `budget` + `policy`。按顺序匹配，第一条命中即返回。

| # | 条件 | action | 说明 |
|---|---|---|---|
| 0 | 有 `fact.class='assemble'` 失败 | **retry / abort** | 拼不出或不能确信拼装 → 没有可提交对象，**不编译**（proof 无对象） |
| 1 | `proof.fail` | **retry / abort** | CE → 回喂编译器原文；输出不符 → 回喂 `got vs want`。额度尽 → abort |
| 2 | `proof.pass` | **submit** | 覆盖一切 `wellformed` 与 `guess` 的失败；`wellformed` 被推翻记 `contradiction`（告警：确定性检查自身有 bug），`guess` 记 `overruled` |
| 3 | `proof.unavailable` 且 `wellformed` 失败 | **retry / abort** | 没有裁判时，形态检查恢复为闸门 |
| 4 | `proof.unavailable` 且无 fact 失败、`guess` 失败 | **retry**（最多 `maxGuessAdviceRounds` 轮），额度尽按 policy | 猜测只能当建议 |
| 5 | `proof.unavailable` 且全过 | 按 `policy.whenNoProof`：`'allow'`(默认) → submit + `unverified`；`'block'` → abort(no-proof) | 默认 fail-open，保现状 |

关键点：

- **为什么 assemble 层不编译**：V1 的解析失败/段数不符意味着"这次模型输出没有被正确装配进模板"，编译它得到的通过/失败都不代表"要提交的东西"。v1 表里允许 proof 覆盖这类失败，会得出"编译了个空候选通过 → 提交"的结论；按第 0 行先拦，洞就不存在。
- **为什么 wellformed 层允许被推翻**：`braceDeltaOf` 已经剥掉字符串/字符字面量与注释（`ojcore.js:186-193`），但仍有残留误报（`R"(...)"` 原始字符串、跨行 `#define`、`#if 0` 里的括号），所以花括号不是绝对真理，编译器有权推翻——推翻时记 `contradiction`，当 bug 报。
- **`contradiction` 是新能力**：确定性检查与编译器冲突时，说明写错的是我们自己——补上"从错误找错"里缺的那段。

---

## 5. 引擎流程

```
runVerification(ctx) -> Decision
  ├─ ① assemble 层（解析 / 段数 / 标记成对）
  │     任一失败 → retry（不编译；没有可提交对象）
  ├─ ② proof 层（client.testRun && selfCheck && 预算剩余）
  │     ★ 即使 wellformed 未过也要编译：proof 要有机会推翻它
  │     outcome = pass | fail(CE|WA) | unavailable(why)
  ├─ ③ wellformed 层（花括号 / 空源码 / 含 main）
  │     仅在 proof = unavailable 时作为闸门
  ├─ ④ guess 层（缺函数定义 / 空壳）
  │     仅在没有 proof 结论时给建议
  └─ ⑤ arbitrate(evidence, budget, policy) → Decision + emit('decision')
```

采集顺序的意义：

- 常态（无 guess/fact 失败）：assemble 过 → 一次 Test Run 拿 pass → 提交。**与现在等价。**
- V2 误报（`assign`/`emplace`/`int(x)`）：assemble 过 → Test Run pass → **第一轮就提交**，`overruled` 记一条，不需要"连续两轮"。
- V3 误报（原始字符串里的花括号）：Test Run pass → 提交 + `contradiction` 告警。
- 模型真写错：Test Run fail → 回喂真编译原文/`got vs want`（比正则提示准）→ 重问。
- Test Run 不可用：assemble 过才轮到 wellformed/guess 把关，按 `whenNoProof` 决定。

### 成本口径（v1 这里写错了，修正）

| 场景 | 现状 Test Run 次数 | 新流程 |
|---|---|---|
| 静态全过 | 1 | 1（相同） |
| V2/V5 拦下的轮次 | **0**（`break` 在 V6 之前） | **1**（要先让编译器当裁判） |
| 不可拼装 | 0 | 0（第 0 行直接重问） |

也就是说：**有 guess 失败的轮次会多烧 Test Run**。这不是浪费，是把"猜"换成"事实"的必要代价，用 `maxProofCalls` 限流，并在 decision 里如实记 `proofCalls`。

### 模块划分

```
lib/verify/
  tiers.js        // TIER / CLASS 常量
  evidence.js     // Evidence 构造、unavailable 原因码
  collect.js      // assemble → proof → wellformed → guess（含 candidate hash 缓存）
  arbiter.js      // 纯函数：evidence → Decision（表驱动，无 IO，一行一测试）
  budget.js       // rounds / tokens / proofCalls / deadline
  decision.js     // Decision → 事件（统一 decision + 派生旧 phase）
  validators/
    format.js     // 填空解析（fact: assemble / wellformed）
    braces.js     // 花括号（fact: wellformed）
    source.js     // 空源码 / 含 main（fact: assemble 或 wellformed）
    funcdef.js    // 缺函数定义（guess）
    stub.js       // 空壳（guess）
    testrun.js    // Test Run（proof，含 unavailable 原因）
```

`solveWithLlm` 退化成：抓题面 → 定格式 → **generate → runVerification 循环** → 提交。

---

## 6. 校验器描述符与归类

```js
{
  id: '缺函数定义',
  tier: 'guess',                  // 'fact' | 'guess' | 'proof'
  class: undefined,               // fact 必填：'assemble' | 'wellformed'
  scope: 'fill',
  check(cctx) -> Evidence,        // 必须返回 outcome，不许用 null 混表 pass
}
```

| 现 id | 新 tier | class | 备注 |
|---|---|---|---|
| 函数模式含 main | fact | wellformed | 正则可能命中字符串/注释里的 `int main(` |
| 填空格式-无标记/解析失败 | fact | **assemble** | 没有可提交对象 |
| 填空格式-段数与模板不符 | fact | **assemble** | 能渲染但"不能确信对应空位"，不编译 |
| 填空格式-空段/段内混标记 | fact | wellformed | 已拼出产物，编译器可裁决 |
| 缺函数定义 | **guess** | — | 误报史：宏 MAX / 类型 BiTNode / 关键字 int / 成员 assign |
| 花括号配平 | fact | wellformed | 已剥字符串/注释；残留 `R"()"`、`#define`、`#if 0` |
| 源码为空 | fact | **assemble** | 无提交对象 |
| 空壳代码 | **guess** | — | `looksLikeStub` 模式匹配 |
| 样例自检 | **proof** | — | Test Run；必须能返回 unavailable(why) |

函数改名，让代码里也看得见认识论地位：

```
undefinedCalls   → guessUndefinedCalls
missingFuncDefs  → guessMissingFuncDefs
```

---

## 7. 事件协议（顺手修掉"UI 吞事件"）

三个 UI（`extension/dashboard.js`、`extension/floating.js`、`electron/renderer/app.js`）各自维护一张 phase 分叉表，新加的 `verify` 事件就漏了一个。重构后：

- **唯一新事件**：`{ phase:'decision', round, action, reason, overruled, contradiction, oracle, unverified, hash, proofCalls }`
- **派生旧事件**：`decision.js` 翻译成旧 phase（`verify` / `samplecheck-retry` / `brace-fail` / `validator-overruled` …），兼容一个版本。
- **UI 只渲染 decision**（+ `start/done/submit/verdict`），三处改共享的 `formatDecision(ev)`。
- 顺带修 `samplecheck-fail` 用 `ev.rounds` 但 core 不发的问题（`dashboard.js:411`、`floating.js:625` 显示 undefined）。

---

## 8. 预算与策略

```js
budget = { maxRounds, maxTokens, maxProofCalls, deadline }
policy = {
  whenNoProof: 'allow' | 'block',      // 默认 'allow'（fail-open，与现有"不因自检不可用拦题"一致）
  onContradiction: 'submit' | 'block',  // 默认 'submit'（信编译器）+ 告警
  maxGuessAdviceRounds: 1,              // 无 proof 时，猜测类最多劝几轮
}
```

- `maxProofCalls` 单列：Test Run 与正式提交共用 5 秒冷却（`_respectCooldown`），连续重问时真编译是时间大头。
- `budget-exhausted` 要作为独立 `why`，**不并入接口故障**：前者说明"我们主动停了"，后者说明"OJ 不给结论"，两者的 UI 文案与重试策略不同。
- `whenNoProof='block'` 时，UI 必须显示原因（"本批因无真编译验证被拦 N 题"），否则用户会以为脚本坏了。

---

## 9. 与 `runBatch` 的边界

- 不再用字符串信号（`SAMPLE_FAIL_SIGNAL`）区分"拦下"与"获取源码失败"，改成结构化错误：
  ```js
  const e = new Error('验证未通过，已拦下未提交');
  e.code = 'verification-blocked';
  e.decision = decision;
  ```
- `runBatch` 保持 `blocked` 事件与 `blockedCount`；一个版本内兼容旧信号。
- 记忆层（`lib/memory.js`）落盘时带 `decision`：可统计"哪个校验器最常被推翻""哪些题从未被验证"。

---

## 10. 测试方案（从"轮次"改成"不变量"）

### 10.1 表驱动裁决测试（纯函数）

`arbiter.test`：对第 4 节每一行 + 边界（预算耗尽、assemble 与 proof 同时存在、重复证据）断言 `action`。

### 10.2 场景测试（替换现有三套）

| 场景 | 期望 |
|---|---|
| S1 模型死活不改 + CE | 额度尽 → abort；全程无 submit |
| S2 第 2 轮改对 | 2 次生成 → submit |
| S3 静态误报 + proof pass（`v.assign(...)` 模板） | **1 次生成**即 submit，`overruled` 含「缺函数定义」 |
| S4 not invited + 静态误报 | 默认 `allow` → submit + `unverified`；严格模式 → abort |
| S5 无样例 | proof unavailable(no-sample) → 按 policy；`unverified` 标记 |
| S6 wellformed 误报 + proof pass（原始字符串带 `{`） | submit + `contradiction` 告警 |
| S7 模型输出无标记（assemble fail） | retry；**不发起 Test Run**；额度尽 abort |
| S8 proof 预算耗尽 | decision.oracle.why='budget-exhausted'，不再尝试编译 |

S3/S6/S7 是这次重构的核心价值，现在一条都没有。

### 10.3 e2e（真站）

保留"环境不可用 exit 2"；新增：真站 Test Run 500 时 `oracle.why='http-error'`。

---

## 11. 分阶段迁移（每步都能 green）

| 阶段 | 内容 | 验收 |
|---|---|---|
| **P0** | 抽 `tier/class` + `Evidence`，**行为不变**（仍首个 fail 就 retry），新旧事件并行 | `npm test` 全绿 |
| **P1** | `arbiter` + `collect`（assemble→proof→wellformed→guess），删 `suspectVals/stuckState/validator-bypass` | 三套自测改不变量断言后全绿；S1/S3/S4/S6/S7 绿 |
| **P2** | 统一 `decision` 事件 + `formatDecision`，三端 UI 收敛 | 三端日志一致 |
| **P3** | 预算/策略配置化 + 记忆层落 decision | 配置项有自测 |
| **P4（可选）** | 缺函数定义改为从 CE 原文提取（`'X' was not declared`），删白名单维护 | CE 提取自测 |

---

## 12. 风险与取舍

- **行为变化**：默认 `allow`，所以 `not invited` 场景**行为不变**（仍提交，但打 `unverified` 标记）；只有用户显式开严格模式才变成拦下。这是有意降低回归风险的选择。
- **Test Run 次数**：guess 失败的轮次会多一次真实调用（见 5 节成本表），`maxProofCalls` 兜底。
- **兼容期**：旧 phase 派生保留一个版本。
- **三端 UI 同时改**：P2 必须三处一起验。
- **`class` 判定仍是人工分类**：新增校验器必须在描述符里写明 tier/class，review 按"能否作为提交对象"来判断。

---

## 13. 需要你拍板的三个点

1. **`whenNoProof` 默认值**：建议 `'allow'`（保现状、fail-open），严格模式作为开关；若选 `'block'`，UI 必须显式说明被拦原因。
2. **旧事件是否保留一个版本**（决定 P2 能否分两次上）。
3. **P4 是否现在做**：CE 提取能干掉整类白名单误报，但无真编译时只能靠白名单兜底。

---

## 附：`arbiter.js` 骨架（v2）

```js
// lib/verify/arbiter.js —— 纯函数，无 IO，无时间依赖
function arbitrate(ev, budget, policy) {
  const proof = ev.proof || { outcome: 'unavailable', why: 'no-client' };
  const assemble = ev.facts.filter(f => f.class === 'assemble' && f.outcome === 'fail');
  const wellformed = ev.facts.filter(f => f.class === 'wellformed' && f.outcome === 'fail');
  const guesses = ev.guesses.filter(g => g.outcome === 'fail');

  // 0) 拼不出/不确信拼装：没有可提交对象，proof 不适用
  if (assemble.length) {
    return gate(assemble[0], budget, { oracle: { status: 'skipped', why: 'not-assemblable' } });
  }
  // 1) 真编译有结论：CE 或 输出不符
  if (proof.outcome === 'fail') {
    return gate(proof, budget, { oracle: { status: 'fail', why: proof.why || 'verdict' }, overruled: [] });
  }
  // 2) 真编译通过：覆盖 wellformed 与 guess
  if (proof.outcome === 'pass') {
    return submit({
      oracle: { status: 'pass' },
      overruled: [...wellformed.map(f => f.id), ...guesses.map(g => g.id)],
      contradiction: wellformed.map(f => f.id),   // 确定性检查被推翻 = 我们有 bug，告警
      unverified: false,
    });
  }
  // 3) 没有裁判：wellformed 恢复为闸门
  if (wellformed.length) return gate(wellformed[0], budget, { oracle: proof });
  // 4) 只剩猜测：最多劝 maxGuessAdviceRounds 轮
  if (guesses.length && budget.adviceLeft() > 0) {
    return gate(guesses[0], budget, { oracle: proof, advice: true });
  }
  // 5) 全过但没验证
  return policy.whenNoProof === 'block'
    ? abort('no-proof', { oracle: proof })
    : submit({ oracle: proof, overruled: [], contradiction: [], unverified: true });
}

// gate：有额度就 retry，额度尽就 abort
function gate(finding, budget, extra) {
  return budget.roundsLeft()
    ? { action: 'retry', reason: pick(finding), ...extra }
    : { action: 'abort', reason: pick(finding), ...extra };
}
```
