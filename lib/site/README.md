# lib/site —— 站点描述符

业务代码（`lib/ojcore.js`、`lib/llm.js`、`lib/verify/ojport.js`、`electron/main.js`）
**不允许**再写站点私有字面量（端点、字段名、判决码、文案、cookie 名）。
全部从这里读；换站点 = 加一个描述符文件，不改逻辑。

## 文件

```
lib/site/index.js    注册表：getSite(name) / register(site)
lib/site/hustoj.js   本站描述符
```

`OjClient` 构造后暴露 `client.site`；端口层（ojport）用它判断 `not invited` 等。

## 描述符结构

| 字段 | 内容 | 例子 |
|---|---|---|
| `name` | 站点名 | `'hustoj'` |
| `endpoints` | 全部路径（不含 base） | `submit: '/submit.php'` |
| `selectors` | HTML 解析正则 | `cePre`、`resultAttr`、`contestCid`、`problemPid` |
| `fields` | 表单/查询字段名 | `vcode: 'vcode'`、`aceKey: 'ace_key'` |
| `defaults` | 抓不到隐藏字段时的回落值 | `vcode: '9999'` |
| `verdicts` | 判决码表（下标 = result 值） | `verdicts[4] === '正确'` |
| `codes` / `finalResults` | AC 码与"终判"码集合 | `{ AC: 4 }`、`[4..11]` |
| `text` | 站点文案判据 | `notInvited`、`problemDisabled`、`contestPassword` |
| `auth` | 登录/验证码/会话 | `cookieName: 'PHPSESSID'`、`loginPaths`、`vcodePaths` |
| `limits` | 站点节流 | `cooldownMs: 5200` |

## 换站点 checklist

1. 复制 `hustoj.js` 为 `<site>.js`，改 `name` 与各字段；
2. `lib/site/index.js` 里 `register()`；
3. 业务代码默认 `getSite()` 返回 `hustoj`；新站点通过 `OjClient({ site: '<name>' })` 指定
   （或在 `getSite` 里加按 base 的探测）；
4. 补 `_探针/fixtures/` 语料（题面 + 状态页 + CE 页各一份）；
5. `npm test`：`site-selftest` 会扫业务代码，出现站点字面量直接红。

## 护栏范围

`site-selftest` 扫描：

- `lib/**/*.js`（排除 `lib/site/**`）
- `electron/main.js`

**不扫描**：`submit_all.js`（CLI 控制台文案）、`extension/core.js`（构建产物）、`_探针/**`。

例外：`electron/main.js` 里注入到登录窗口的浏览器端 JS（`img[src*="vcode"]`、
`vcode.php?r=`）仍带站点串——那是页面内选择器，运行在 OJ 页面上下文，
后续要收时单独处理。
