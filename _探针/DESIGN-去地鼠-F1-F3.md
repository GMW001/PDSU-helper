# DESIGN — 去地鼠收尾：语料回归（F1）· 站点适配（F2）· 静态检查降级（F3）

> 现状：验证层已经不打地鼠（proof/arbiter）；剩下三类仍在——
> 输入解析（regex 加分支）、站点适配（52 处私有字面量）、缺函数白名单（V2 误报）。
> 本文只设计这三件，外加一个**可选**的结构化解析（F4）作为后备，不排期。

---

## 0. 目标与非目标

目标
1. 以后"再遇到一种写法"的默认动作是**加一份语料**，不是加一个分支；
2. 换站点/换 HUSTOJ 版本时，只改一张表（`lib/site/hustoj.js`），不改逻辑；
3. 静态检查（V2/V3/V4）在"编译可用"时只提示、不阻断、不触发重问。

非目标
- 不改验证裁决表（`lib/verify/arbiter.js` 的语义保持）；
- 不改提交节奏/闸门（B1）；
- 不引入运行时依赖（F4 的 wasm 也只在可选阶段评估）。

---

## 1. F1 语料回归

### 1.1 目录

```
_探针/fixtures/                 # 入 git：合成/脱敏语料
  <case-id>/
    meta.json                   # {id, title, kind, source, verified, tags, addedAt}
    statement.html              # 题面原文（或 statement.txt）
    model-output.txt            # 模型真实输出（可含代码块围栏）
    llm-format.json             # 录制时的"格式判定"回答（回放用，避免联网）
    expect.json                 # 断言
_探针/fixtures.local/           # 不入 git：真实抓取（含作业内容），gitignore
```

`meta.json`

```json
{
  "id": "fill-3blanks-pdsu",
  "title": "三空位 + //pdsu-c1 标记",
  "kind": "fill",
  "source": "synthetic",        // synthetic | real-sanitized
  "verified": true,             // false = 只是录制，跑 runner 时记为 TODO 不算失败
  "tags": ["fill", "marker", "3blanks"],
  "addedAt": "2026-12-03"
}
```

`expect.json`（字段都是"解析结果"，不是源码快照）

```json
{
  "formatMode": "fill",
  "blanks": 3,
  "marker": "//pdsu-c1",
  "sampleCases": [{"input": "5", "output": "5"}],
  "missingFuncs": [],
  "braceDelta": { "segments": [0, 0, 0] },
  "submitBodySha": "…",          // fillifySource 产物的 sha256，防止拼装悄悄变样
  "notes": "第三个空位是完整函数定义"
}
```

### 1.2 Runner

`_探针/fixtures-selftest.js`（由 `tools/run-tests.js` 自动发现）

对每个 fixture：
1. 读 `llm-format.json` 构造 mock llm（`chat` 对"格式分析器"返回该 JSON，其余返回 `model-output.txt`）；
2. 调用**纯函数/可注入函数**：
   - `detectFillProtocol(statement)` → `{mode, marker, blanks}`
   - `analyzeSubmissionFormat(llm, statement)` → 录制回放
   - `extractSampleCases(statement)` → 样例
   - `missingFuncDefs(template, source)` → 缺定义
   - `fillifySource(modelOutput, mode)` → `source` → `sha256`
3. 逐字段比对 `expect.json`；`meta.verified !== true` 时只打印 `TODO`，不计失败；
4. 汇总：`N 通过 / M 失败 / K TODO`。

### 1.3 录制工具（防止把 bug 固化成"金标准"）

`tools/record-fixture.js <dir>`：
- 输入：`statement.html`、`model-output.txt`、可选的真实 LLM 格式回答；
- 行为：跑当前解析，把结果写进 `expect.json`，`meta.verified = false`；
- **必须人工把 verified 改成 true 才能进 CI 断言**；
- 这一条是硬规矩：录制 ≠ 认可。

### 1.4 语料覆盖率

`tools/run-fixtures.js --coverage` 输出每个解析函数被多少 fixture 覆盖；
新增解析函数必须至少 1 个 fixture，review 清单里加一行。

### 1.5 验收

- `npm test` 里出现 `fixtures-selftest`，全绿；
- 至少 10 个 fixture（6 合成覆盖 fill/function/full/无样例/多空位/原始字符串，4 真实脱敏）；
- 故意改坏一个正则，runner 必须红（人工验证一次）。

---

## 2. F2 站点适配

### 2.1 目录

```
lib/site/index.js      # 注册表 + detectSite(base)
lib/site/hustoj.js     # 本站描述符（唯一允许出现私有字面量的地方）
lib/site/README.md     # 换站 checklist
```

### 2.2 描述符契约

```js
module.exports = {
  name: 'hustoj',
  endpoints: {
    login: '/login.php', submit: '/submit.php', submitAjax: '/submit.php?ajax',
    status: '/status.php', statusAjax: '/status-ajax.php?solution_id=',
    ceInfo: '/ceinfo.php?sid=', problem: '/problem.php', contest: '/contest.php',
    submitPage: '/submitpage.php', problemSet: '/problemset.php',
  },
  fields: { cid: 'cid', pid: 'pid', lang: 'language', source: 'source', vcode: 'vcode',
            csrf: 'csrf', aceKey: 'ace_key', inputText: 'input_text', out: 'out' },
  headers: {
    ajax: { Accept: 'application/json, text/javascript, */*; q=0.01', 'X-Requested-With': 'XMLHttpRequest' },
    form: { Accept: 'text/html,application/xhtml+xml,…' },
  },
  verdicts: { 4: '正确', 5: '格式错误', 6: '答案错误', 7: '时间超限', 8: '内存超限',
              9: '输出超限', 10: '运行错误', 11: '编译错误', 12: '运行超时', 13: '系统错误' },
  selectors: {
    cePre: /<pre[^>]*\bid=['"]errtxt['"][^>]*>([\s\S]*?)<\/pre>/i,
    ceFallback: /<pre[^>]*>([\s\S]*?)<\/pre>/i,
    statusRow: /<tr[^>]*>([\s\S]*?)<\/tr>/gi,
    resultAttr: /result=(\d+)/,
    loginMarker: /ace\.js文件错误|请先登录/,
    notInvited: /not invited|未受邀|没有权限/i,
    problemDisabled: /题目(当前)?不可用|已下线/,
    contestPassword: /contest_password|请输入密码/,
  },
  limits: { cooldownMs: 5200, testRunCooldownShared: true, anonymousSubmit: false },
  submit: { acceptsAjaxSid: true, sidSource: 'ajax-body' },   // 'ajax-body' | 'location' | 'status-page'
  text: { anonymousSubmit: 'not invited', disabled: '题目当前不可用' },
};
```

### 2.3 接入方式

- `OjClient` 构造参数新增 `site`（默认 `'hustoj'`），`this.site = getSite(site)`；
- ojcore 里所有端点/字段/判决码/文案/冷却全部改读 `this.site.*`；
- `llm.js` 里与站点无关的解析保留；凡是 `ceinfo`/`status`/`not invited` 之类一律迁移；
- 兼容：`module.exports` 里的 `AC` 等常量保留（外部 API 不变）。

### 2.4 护栏测试

`_探针/site-guard-selftest.js`：
- 扫描 `lib/ojcore.js`、`lib/llm.js`、`lib/verify/*.js`，出现 `ceinfo.php`、`status-ajax`、
  `/submit.php`、`not invited` 等字面量即失败（白名单：`lib/site/*`、注释）；
- 用同一批 fixture 的 status/CE 片段回放 `parseStatus` / `fetchCeInfo`。

### 2.5 验收

- 护栏扫描 0 命中；
- 全量测试绿（判题/轮询/CE 行为不变）；
- 新增 `lib/site/README.md`：换站清单（端点/字段/判决码/选择器/文案/冷却/样例 fixture）。

---

## 3. F3 静态检查降级（V2/V3/V4 → advisory）

### 3.1 语义

| 场景 | 现在 | 改后 |
|---|---|---|
| 编译可用（proof 有结论） | V2/V3 误报 → 触发重问 / 严格时拦题 | 只记 `advisory` + `validator-contradiction` 日志，不重问、不拦 |
| 编译不可用（无样例/掉登录/自检关） | 按 guess 档建议 1 轮后放行 | 不变 |
| 用户勾"冲突时拦下" | 冲突时按校验器拦 | **不变**（开关的语义就是"信校验器"） |
| 用户勾"无编译时拦下" | 无 proof 拦 | 不变 |

### 3.2 实现点

1. `lib/verify/types.js`：`makeEvidence` 增加 `advisory`（默认 false）；
2. `lib/verify/collect.js`：`cctx.proofExpected = !!(opts.selfCheck && opts.client)`；
   为真时，V2/V3/V4 的 finding 标 `advisory: true`（V1 空源码仍阻断）；
3. `lib/verify/arbiter.js`：
   - `gate()` 前过滤 `advisory`；
   - proof 有结论时，advisory 只进 `overruled`/`contradiction` 报告；
   - `onContradiction === 'block'` 时 advisory 重新视为可阻断（保留开关语义）；
4. `lib/ojcore.js`：`validator-contradiction` 事件加 `advisory: true`，三端日志文案
   「静态检查未通过（编译器已通过，仅提示）」。

### 3.3 验收

- `verify-config-selftest` 增加：
  - 编译通过 + V3 误报（`#if 0` 里孤立 `{`）→ 不重问、提交；
  - 同上 + `onContradiction='block'` → 仍拦下（开关不变）；
  - 编译不可用 + V3 失败 → 按 guess 档（allow 放行 / strict 拦）；
- `verify-structure` / `verify-arbiter` 原断言不回归；
- 全量测试绿。

---

## 4. F4（可选，不排期）tree-sitter 结构解析

触发条件（满足任一才做）：
- fixtures 里连续出现 3 例"brace/成员/函数定义判断错"的语料；
- 或 V2/V3 误报在真实批次的日志里占比 > 10%。

做法：[tree-sitter-cpp wasm](https://github.com/WillBooster/tree-sitter-cpp) 在 Node/浏览器都能跑，
把 `braceDeltaOf` / `funcNameOf` / `defNameFromBody` 换成 AST 判定，regex 只留兜底。
风险：包体积、离线不可用（回退 regex 必须保留）。

---

## 5. 实施顺序与提交拆分

| 阶段 | 内容 | 提交 | 成本 | 验收 |
|---|---|---|---|---|
| P0 | 抽纯函数（如未抽）+ runner 骨架 + 6 个合成 fixture | 1 | 2h | runner 绿、故意改坏正则变红 |
| P1 | 录制工具 + 4 个真实语料（`fixtures.local` 或脱敏入 git） | 1 | 1h | 覆盖率报告 |
| P2 | `lib/site/hustoj.js` + `OjClient.site` + 端点/字段/判决迁移 | 2–3 | 4h | 护栏扫描 0、全量绿 |
| P3 | 文案/选择器迁移（not invited、题目不可用、CE 选择器） | 1 | 1h | 同上 |
| P4 | V2/V3/V4 advisory + 开关语义保留 | 1 | 2h | 新断言 + 全量绿 |
| P5 | 文档：换站 README + 本设计的落地记录 | 1 | 0.5h | — |

先后理由：F1 是 F2/F3 的回归网；F2 是纯搬运（行为不变）；F3 改行为，放最后并有开关兜底。

---

## 6. 风险与对策

| 风险 | 对策 |
|---|---|
| 搬运字面量时漏改/改错 | 护栏扫描 + fixture 回放；每步单独 commit 可回滚 |
| 录制把 bug 当金标准 | `verified` 门禁：未审不参与断言（TODO） |
| 真实题面含作业内容 | 默认进 `fixtures.local/`（gitignore）；入 git 的必须脱敏或合成 |
| advisory 降级后漏掉真实静态错误 | 编译可用 ⇒ 静态误报是定义上的误报；保留 `onContradiction='block'` 开关给"信校验器"的人 |
| 换站时 `site.js` 字段不全 | README checklist + `site-guard` 对未使用字段告警（可选） |

---

## 7. 完成后怎么判断"打地鼠收尾了"

1. 新增解析问题的 PR 默认带 fixture（review 清单强制）；
2. `site-guard` 保证业务代码里没有站点字面量；
3. 真实批次日志里 `validator-contradiction` 不再触发重问；
4. 白名单不再需要新增词（V2 只在无 CE 时提示）。

四条都满足，才算这一类问题关闭；否则仍然是在打地鼠。
