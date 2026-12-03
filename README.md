# PDSU减负助手（平顶山学院 ACM 平台自动化刷题脚本 · 浏览器插件 + 桌面版）

> 搜索关键词：PDSU减负助手插件 / 平顶山学院自动化刷题脚本

An AI-assisted batch submitter for HUSTOJ-based online judges.

- Generates solutions (fill-in-the-blank / function-only / full program) with any OpenAI-compatible LLM.
- Verifies every candidate with the judge's own **Test Run** before submitting; retries with the compiler/error output, and escalates to a thinking model only for problems that keep failing.
- Ships as a browser extension, an Electron desktop app, and a CLI.
- Configurable per-site adapter (`lib/site/`), so other HUSTOJ deployments can be supported without touching business code.

> This is a sanitized public snapshot: personal names, student IDs and local paths have been replaced with placeholders. Configure your own `base` / `PHPSESSID` in the app or via CLI flags.

---


站点：`http://39.106.228.241`（HUSTOJ / bs3 模板）
**已去掉本地源码文件依赖**：题面自动抓取 → 大模型现场出题解 → 提交 → 轮询判决 → 未通过带反馈重生成。

---

## 一、怎么用

### 桌面版（推荐）

```
dist\OJ批量提交器-1.0.0.exe      ← 双击即用，免安装
```

或从源码启动：`.\start-desktop.bat`（缺依赖会自动 `npm install`）。

界面六块，按顺序走：

| 区块 | 要做什么 |
|---|---|
| **① OJ 连接** | 点 **选择作业…** 从站点列表里挑作业 → 有密码的填 **作业密码** 点 **解锁** → 点 **浏览器登录** 自动拿 `PHPSESSID` → 点 **测试登录** |
| **② AI 出题解** | 勾选 **启用** → **① 选服务商**（自动填好地址和模型名，不用懂技术）→ **② 粘贴 API Key**（附申请网址）→ **③ 点测试接口**，见「配置成功」即可。高级参数（地址/模型/温度等）折叠在下方，一般不用动 |
| **③ 题目** | 默认 D–K（pid 3–10），可增删改；题面地址随 cid/pid 自动生成 |
| **④ 执行** | 提交间隔/轮询/超时等参数 → 点 **开始提交**（**提交间隔** 可写 `5分20秒` / `5m20s` / `5:20` / `2500`(毫秒)；`0` = 不等待，留空恢复默认 2.5秒；CLI 用 `--submit-gap=5分20秒`） |
| **⑤ 结果** | 每题判决、尝试次数、题面是否取到、生成耗时、提交号 |
| **⑥ 运行日志** | 全过程日志，可导出 |

② 里的 **AI 输出** 面板会实时显示模型生成过程（流式）。

#### 不懂技术的初学者：三步配好 AI

不用理解 `base_url`、模型名这些概念——界面已按服务商预设好：

1. **选服务商**：DeepSeek（推荐，最便宜）/ 智谱 GLM / 通义千问 / Kimi / OpenAI。选中后接口地址和模型名**自动填好**。
2. **申请并粘贴 Key**：点服务商下方的「→ 去 XX 申请 Key」链接，注册后创建 API Key（通常 `sk-` 开头），复制粘贴到 Key 框，点「显示」可核对有没有粘错。
3. **点「测试接口」**：日志出现「✓ 配置成功，模型可用」就成了；报 401 是 Key 不对/没填，404 是地址或模型名不对（展开高级设置核对）。

> Key 只存在本机（桌面版 localStorage / 插件版 chrome.storage），不会上传给第三方。DeepSeek 旧模型名 `deepseek-chat` 已于 2026-07 弃用，界面和 CLI 默认已改为当前推荐的 `deepseek-flash`；老配置会自动升级。进阶用户可在「高级设置」里填任意 OpenAI 兼容服务。

### 私有作业要密码，怎么处理

站点上的私有作业靠一个 `POST contest.php?cid=N`（字段 `password`）换授权，**授权记在会话里**。
所以程序的做法是：

1. **检测**：`contest.php` 的锁定页会带 `input type=password`，据此判定"**需要密码**"，
   和"比赛没开始/不在名单"区分开 —— 界面上会写明白是哪种，而不是笼统报错。
2. **解锁**：界面填 **作业密码** → 点 **解锁**。程序 POST 一次，
   再用"密码表单是否消失"复核（服务端对错密码也返回 200，没有状态码可依赖）。
   错密码会明确说"密码不正确"，不会假装成功。
3. **自动复用**：解锁后授权在整个会话内有效，所以**题面抓取、提交、判决轮询全都自动带着这个授权**，
   不需要每题再解一次。`--contest-password` / 环境变量 `OJ_CONTEST_PASSWORD` 同理（预检阶段自动解锁）。
4. **兜底**：如果某道题的题面因为没授权取不到，AI 出题解环节会在**取题面失败时自动再解一次锁并重取**。

命令行：

```powershell
node submit_all.js --cid=3085 --contest-password=老师给的密码 --solve ...
# 交互终端下若检测到需要密码，会直接问你（不回显）
```

> 一个实测坑：`Not Invited!` 这种空壳页只有 `<h2>Not Invited!</h2>`，
> 如果先切正文再判定"看不到题"，正文是空的 → 只会误报"内容过短"。
> 所以判定必须对**整页**做，程序现在是这么做的。

### 怎么选到"我要的那个作业"（cid 从哪来）

**不用去猜也没必要手抄 cid** —— 点 **① 里的「选择作业…」**，程序从 `/contest.php` 读列表弹给你选：

```
🔒 [3085] 25软工6班-链表的应用-图书信息管理-DS — 运行中·剩17天23小时59分
🔒 [3071] 25计2-顺序表应用-图书信息管理-DS — 运行中·剩20天16小时
  [3086] ACM上学期第一次周赛 — 已结束
```

- 默认只列**进行中/未开始**的（一次最多 8 个，超出给「显示更多」走第二批全量列表）
- 选中后自动写入 cid，题目表跟着刷新
- 旁边 **↻** 按钮把列表打进日志（方便复制 cid）
- 命令行等价物：`node submit_all.js --list-contests`

> **`🔒` 私有作业的坑**：私有作业只有你的账号**已在名单里**才能看题。不在名单时题面页只返回
> `Not Invited!`（50 字符的空壳），程序会精确报出这一点，而不是含糊地说"取题面失败"。
> 遇到它就换一个你有权限的作业，或让老师把你加进名单。

### PHPSESSID 怎么来（三种方式）

| 方式 | 操作 | 适用 |
|---|---|---|
| **浏览器登录**（推荐） | 点按钮 → 应用内弹出登录窗口 → 正常登录 → 检测到**真正登录的会话**后自动关闭并取走 SID，随即自动验证登录 | 永远可用，不受系统浏览器 cookie 加密策略影响 |
| **读取** | 点按钮 → 从本机 Chrome/Edge/… 的 cookie 库直接读 | 仅当该 cookie 是 `v10/v11` 时能解；新版浏览器多为 `v20`，会**如实告知解不开** |
| 手动粘贴 | F12 → Application → Cookies → 复制 `PHPSESSID` | 兜底 |

> **⚠️ 别被"站点自动下发的 PHPSESSID"骗了**：本站对**每个访客**都会立刻下发一个匿名 PHPSESSID
> （实测打开首页 ~0.5 秒就出现）。所以"cookie 存在"完全不等于"已登录"。
> 程序的做法是**拿这个 cookie 去请求 `submit.php` 做后端校验**：
> `302 跳转` = 已登录 → 接受；`500(0字节)` = 匿名会话 → 丢弃并继续等你登录。
> 登录窗口因此会老老实实停在登录页等你操作，而不是开窗即关。
>
> 为什么"读取"不可靠：Chrome 127+ / 新版 Edge 启用了 **App-Bound Encryption**（`v20`），
> cookie 密钥不再由 DPAPI 保护，而由绑定浏览器可执行文件的安全服务保管 —— 它就是专门用来阻止这类读取的。
> 绕过需提权到 SYSTEM 去取该服务里的密钥，那是破解浏览器的安全边界，本工具不做。
> 实测本机 Chrome 全部 **167 条 cookie 都是 `v20`**，所以"浏览器登录"才是主路径。

### 命令行版

```powershell
# 列出作业/比赛，找到该填的 cid（不需要登录）
node submit_all.js --list-contests

# 从本机浏览器自动读取 PHPSESSID（解不开时会说明原因并给替代方案）
node submit_all.js --grab-sid

# AI 出题解并提交（不需要源码文件）
node submit_all.js --sid=<PHPSESSID> --cid=3071 --solve `
  --api-base=https://api.deepseek.com --api-model=deepseek-flash --api-key=sk-... `
  --auto-retry=1

# 只测大模型接口通不通（不碰 OJ）
node submit_all.js --test-llm --api-base=... --api-model=... --api-key=...

# 传统文件模式（不给 --solve 时，读 --dir 下的 sol_<字母>.cpp）
node submit_all.js --sid=<PHPSESSID> --cid=3071
```

`--help` 有全部参数。退出码：`0` 全过 ｜ `1` 有未通过 ｜ `2` 致命错误。

### 拿 PHPSESSID

- **桌面版**：点 **浏览器登录**（推荐）或 **读取**，见上一节。
- **命令行**：`node submit_all.js --grab-sid`，拿到后会直接打印可用的 SID 串。
- **手动**：浏览器登录 OJ → `F12` → **Application → Cookies → `http://39.106.228.241`** → 复制 `PHPSESSID` 的值。

### 大模型接口

任何兼容 `POST /v1/chat/completions` 的服务：OpenAI、DeepSeek、智谱、通义、Kimi、Ollama（`http://localhost:11434`）、vLLM、one-api 网关……
`base_url` 只写到域名或 `/v1` 即可，程序自动补 `/chat/completions`。
Key 留空时按 `LLM_API_KEY` → `DEEPSEEK_API_KEY` → `GLM_API_KEY` 顺序自动取环境变量；用 `DEEPSEEK_API_KEY`/`GLM_API_KEY` 时 `base_url`/模型名也会自动对应到 DeepSeek/智谱默认值（也可用 `LLM_BASE_URL`/`LLM_MODEL` 覆盖）。

---

## 二、流水线

```
预检(登录/比赛)  →  取题面 problem.php   →  模型生成  →  提交 submit.php  →  轮询 status.php
                                              ↑                                    │
                                              └──── 未通过：判决反馈回模型重生成 ←──┘
                                                     （按 --auto-retry / 界面设置）
```

每一步都有对应事件，界面逐条渲染、CLI 逐条打印；任一环失败会在日志里点名原因，不会静默跳过。

### 跨轮记忆（判决落盘，lib/memory.js）

重试不是「信息稍多一点地重抽」，而是累积式修正：

- **判决落盘**：每次真实提交的判决、耗时、内存、源码指纹、CE 首行、失败源码都写进
  `verdicts/<host>_cid<N>.json`（Node）/ `localStorage`（插件浏览器端）。AC 后清掉失败源码。
- **多轮对话**：模型重试时看到的是真正的多轮历史（自己上一版输出作为 assistant 回合），
  不再是拼成一坨的单条 user 消息；`LlmClient.buildBody` 支持 `history`（留最近 8 条、各截 6000 字）。
- **实测数据回喂**：判决行自带的耗时/内存喂回模型 —— TLE 点明「跑了 X ms 是复杂度问题」，
  WA 点明「程序完整跑完，错在输出逻辑而非崩溃」，不再只有一句通用清单。
- **跨轮去重**：第二轮运行再交出与上一轮已判失败版本相同的代码 → 先加码重问一次，
  仍相同就 0 次提交跳过（本地文件模式不受此限制，交给用户自己决定）。
- 关掉：`runBatch({ remember: false })`。首次运行无历史时零打扰，行为与旧版一致。

---

## 三、改了什么

### 1. 判决码永远读成 NaN（原脚本最要命的 bug）

`status.php` 的结果列：

```html
<td><span class='hidden' style='display:none' result='4' ></span>
    <span class='btn btn-success' title='答案正确，请再接再厉。'>*正确</span>
    <span class='btn-info'>1280426</span></td>
```

数字判决码 `4` 在**属性**里，不在文本里。原脚本拿单元格文本 `"*正确1280426"` 去 `parseInt` → **恒为 NaN**：

```js
parseInt(cells[3])   // → NaN，于是 isNaN 恒真 ⇒ 永远认为"还在判题" ⇒ 12 轮轮询全部空跑
```

实测同一份线上 HTML：旧写法 **14 行全 NaN**；新写法读 `result='(\d+)'` **14 行全对**（分布 `{4:11, 11:3}`）。

### 2. 其他修复

| 问题 | 旧行为 | 现在 |
|---|---|---|
| 源码提交编码 | 发原始代码 | 默认 `raw`（明文直传，与服务端当前口径一致）；`base64` 仅作兼容旧服务端的备选项（`--source-encoding=base64`） |
| HTTP 层 | 无超时；错误吞成字符串继续跑 | 超时 + 5xx/网络层重试（4xx 不重试）+ 显式报错 |
| 登录失效 | 静默打印一堆 `HTTP 500` 后跑完 | **预检前置拦截**，说明原因并退出，不提交任何代码 |
| 轮询归因 | 只按 id 差集 | id 差集 + `pid` 精确归因，全终态提前结束 |
| 结果呈现 | 裸 `console.log` | CJK 宽度对齐表格 + 退出码；桌面版实时表格 + 日志 |

### 3. AI 环节踩到并修掉的坑

| 坑 | 症状 | 处理 |
|---|---|---|
| **验证码"一直错误"** | 本站 `vcode.php` **每次请求都换新验证码**；登录失败时服务端只做 `history.go(-1)`，页面从缓存恢复后显示的仍是**旧验证码图片** → 照着输必然再错 → 又回退 → 死循环 | 登录窗口在页面加载/失败回退后**自动刷新验证码图片 + 清空输入框 + 聚焦**，并把窗口标题改成"验证码已刷新，请按图片重新输入" |
| 探测循环会作废验证码 | 原来"发现匿名会话就删"，而登录页正用着那个会话 → 删了会话等于换新验证码，用户眼前那张图当场作废 | 只在**非登录页**（`loginpage.php`/`login.php`）才清理匿名会话 |
| 登录页的 JS 变换 | 登录表单 `onSubmit="return jsMd5();"`，密码要先 `hex_md5()` 再提交；若 `$`/`hex_md5` 没加载 → JS 抛错 → 表单裸提交 → 服务端报错 | 实测确认登录窗口里 `jsMd5`/`hex_md5`/`$` 都正常、密码确实被变换成 32 位 MD5、验证码图 60×24 正常、零失败请求 —— 机制无问题 |
| 登录失败的真正报错 | 服务端对错/空验证码的回应是 `<script>alert('Verify Code Wrong!');history.go(-1);</script>`（0 长度正文，肉眼看不见） | 已查明；**vcode 校验在密码之前**，所以验证码不过关时永远看不到"密码错误" |
| **站点自动下发匿名会话** | 打开首页就有一个 `PHPSESSID` → "发现 cookie 就收工"的逻辑会误判成功，**登录窗口开窗约 0.5 秒即自动关闭（闪退）** | 判据改为**后端校验**：用该 cookie 请求 `submit.php`，**302=已登录 / 500(0字节)=匿名**。只有校验通过才接受并关窗 |
| 题面模板有两套 | 公共题目页**没有** `#problem-content`，题面在 `div.jumbotron` 里，各段是 `<h2>题目描述</h2><div class=content>` | `fetchStatement` 同时支持 `bs3-jumbotron` 与 `problem-content` 两种结构，并精确切掉标题/时间限制/提交数/`[提交][状态]` 链接 |
| `<h2>` 切错位置 | 元信息里的**题目标题也是 `<h2>`**，从第一个 h2 切只剩标题和限制 | 从**第二个** `<h2>`（题目描述）开始切 |
| 题面提取越界 | 用非贪婪正则配 `</div>`，遇嵌套 div 会**把导航/页脚一起吃进 prompt** | 改为按嵌套深度配对（`extractDivById` / `extractDivByClass`） |
| 判定顺序错 | `Not Invited!` 空壳页只有 `<h2>Not Invited!</h2>`，先切正文再判定 → 正文为空 → 只报"内容过短"，真正原因被吞 | 判定必须对**整页**做，切片在后 |
| "内容过短"阈值过高 | 卡在 30 个非空白字符，但真实短题整题才 23 字符（"输入两个整数求和"）会被误杀 | 降到 15（空壳页约 12） |
| 流式丢用量 | 流式响应拿不到 token 统计 | 请求带 `stream_options.include_usage`（可用 `includeUsage:false` 关掉以兼容不认该字段的自建服务） |
| 模型不听话 | 回答里混解释文字 | 抽取器优先取 ```` ```cpp ```` 围栏中最长一段；无围栏但含 `#include/int main` 才整段采用 |

`ace_key` 算法（AES-256-CBC，`key="ace_oj0123456789:;<=>?@ABCDEFGHI"`，`iv="ace_oj0123456789"`，明文=cookie+毫秒时间戳）原脚本是对的，保留 —— 本站提交号 4210327~4210335 就是用它成功的。

### 4. 代码填空 / 组合提交（原脚本完全不支持）

本站有「组合提交 / 代码填空」题：服务端只收**空位内的语句**，按 `//pdsu-cN` 标记拼回带签名的模板再补 `main()`。以前一律让模型输出完整程序 → 函数套函数 → CE。

| 环节 | 处理 |
|---|---|
| 题面识别 | `detectFillTask` 看关键词（组合提交/代码填空/补充代码…）+ 空位特征（`____`、`/*…*/` 占位、方框），双命中才判为填空，避免普通题误判 |
| 答案拆段 | `parseFillAnswer` 认 `// >>>cN…<<<cN`、`/* >>>cN…<<<cN */`、```` ```cN ```` 三种写法，抽回 c1/c2/c3 各段 |
| 提交拼装 | `fillifySource` 校验 `//pdsu-cN` 必须成对、无 `#include`、无 `main`；`auto` 模式（默认）无标记则整体包 `//pdsu-c1`，`none` 原样发 |

### 5. LLM Key 环境变量回退

桌面版原来只读 `LLM_API_KEY`，而机器上配的是 `DEEPSEEK_API_KEY`/`GLM_API_KEY` → 永远空壳。现在与 CLI 一致：界面 Key 优先，否则依次回退 `LLM_API_KEY → DEEPSEEK_API_KEY → GLM_API_KEY`，并用对应 base_url/模型默认值（DeepSeek / 智谱 glm-4-plus）；日志会显示实际采用的 Key 来源。

---

## 四、真站点连接与鉴权（已实跑通）

本站 `http://39.106.228.241` 是可用的，2026-11-04 已端到端真提交验证（cid 3241 / 3145 / 3146 / 3242 多套作业均跑通）。

关键事实（均实测）：

| 检查 | 结果 |
|---|---|
| `GET /submit.php` 带**有效** SID | **HTTP 302**（正常） |
| `GET /submit.php` **未登录/会话失效** | **500，0 字节** —— 这就是「会话失效」的判据，预检靠它 |
| `status.php` / `ranklist.php` / `submitpage.php` | 200 正常 |
| 判卷码 | 在 `status.php` 隐藏 span 的 `result` 属性里；拿单元格文本 `parseInt` 恒为 `NaN` |

跑真站点需要两样：**有效 SID + 一个正在进行的 cid**。SID 通过桌面版「浏览器登录」窗口自动取（任意浏览器加密方式都不影响）；CLI 用 `--sid=<PHPSESSID>` 或环境变量 `OJ_SID`。

自测会话是否有效：

```powershell
# 302 = 已登录；500 且 0 字节 = 未登录（去桌面版重新取 SID）
curl.exe -s -o NUL -w "%{http_code}`n" -b "PHPSESSID=你的SID" http://39.106.228.241/submit.php
```


---

## 五、目录结构

```
dist\OJ批量提交器-1.0.0.exe   免安装桌面版
start-desktop.bat            从源码启动桌面版
lib\ojcore.js                ★ 核心：预检/题面/提交/解析/轮询/重试（CLI 与 GUI 共用）
lib\llm.js                   ★ 通用 OpenAI 兼容客户端 + 代码抽取 + 提示词组装
lib\cookies.js               ★ 浏览器 cookie 读取（DPAPI + AES-GCM，v20 会如实拒绝）
submit_all.js                命令行入口（只做参数解析与终端渲染）
electron\main.js             主进程：开窗口 + IPC + 跑核心
electron\preload.js          最小 IPC 白名单桥（渲染进程无 node 权限）
electron\renderer\index.html 界面
electron\renderer\app.js     界面逻辑
extension\                   ★ 浏览器插件版（MV3），core.js 由 lib/ 打包生成，不手改
_探针\                        npm test 依赖的自测/回归脚本（29 个），不要删
tools\run-tests.js           单一测试入口：npm test
```

安全：渲染进程 `contextIsolation` 开、`nodeIntegration` 关、带 CSP；网络/文件/调模型全在主进程。API Key 只存本机 localStorage。

---

## 六、验收记录（唯一入口：npm test）

任何改动后先跑 `npm test`（29 套、全绿），再跑 `npm run deploy`。不看历史战绩，只看当前测试结果。

| 套件 | 覆盖 |
|---|---|
| `test-e2e.js` | mock OJ + mock 模型真跑 runBatch：预检→题面→生成→提交→轮询→失败反馈→AC（13 项） |
| `funcdef-selftest.js` | 函数头识别 / 缺定义补全 / 大括号换行（77 项） |
| `fill-*selftest/e2e` 6 套 | 代码填空协议：标记自动识别、空位计数、强提示否决 full、样例自检、拼装体检 |
| `retry-dedupe-selftest.js` / `retry-poll-selftest.js` | 重试带上一版源码、dupsame 去重、轮询判据 |
| `ipc-bridge-selftest.js` | renderer 调用 ↔ preload 白名单 ↔ main handler 三元一致（41 项） |
| `browser-ext-e2e.js` | 浏览器插件版 core 打包与 OJCore API（12 项） |
| `ext-page-check.js` | 真实 Chrome 引擎加载插件页面（7/7，单独跑） |

**真实作业成绩**（--solve 实跑）：3241 12/12 AC、3145 15/15 AC、3146 4/4 AC、3242 7/7 AC。

**浏览器插件版**：`extension/`，Manifest V3。浏览器自动携带登录 cookie，不再需要桌面版的 SID 抓取/管理；重打包 `npm run build:ext`。

**桌面版部署**：`npm run deploy` = 重建 asar → 打包 exe → 部署到桌面运行目录 → hash 校验。日常双击运行的是
`C:\Users\Your Name\Desktop\OJ自动化破解\win-unpacked\`（不是工程 `dist\`），部署脚本会同步两份。

**会话**：桌面版从本机 leveldb 读 sid，插件版从 `chrome.cookies.get("PHPSESSID")` 读；两者都只留在本地，绝不入库。
