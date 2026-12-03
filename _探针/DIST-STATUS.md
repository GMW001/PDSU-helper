# dist 与桌面运行版状态（2026-11-18）

> 旧的排查流水账（10-01 的「asar 停在 10-01」「防病毒锁」等）已删除——那些结论早已过期，
> 留着只会误导。当前事实以下面为准；验证一律用命令，不靠翻日志。

## 两个运行入口（别搞混）

| 位置 | 用途 |
|---|---|
| `C:\oj-tool\dist\` | 工程里的开发副本 |
| `C:\Users\Your Name\Desktop\OJ自动化破解\win-unpacked\` | **日常双击实际跑的这份** |

历史上反复出现「改了没效果」，根因就是只改了工程 `dist`、没推到桌面那份。
现在 `npm run deploy`（`_探针/release.js`）一条命令完成：重建 asar → 打包 exe →
校验关键词 → 覆盖桌面 → 工程/桌面 md5 比对。改完只需记住顺序：**先 `npm test`，再 `npm run deploy`**。

启动日志第一行会打印「运行位置：…」，可一眼确认跑的是哪份。

## 一致性验证

不要靠 `strings` 猜（portable exe 的 payload 是压缩的）。用现成脚本：
- `node _探针/verify-asar-code.js` —— 逐文件比对源码与 asar 内副本；
- `npm run deploy` 自带 md5 复核。

## 浏览器插件版（2026-11-18 新增）

`extension/` 是 Manifest V3 插件，`core.js` 由 `lib/ojcore.js + llm.js + retry.js`
经 `npm run build:ext` 打包生成（77 个 OJCore API）。它**不共享桌面版代码拷贝**，
而是共享同一份 `lib/` 源码；改完 `lib/` 必须重打 `npm run build:ext`。
最大好处：浏览器自动带登录 cookie，彻底绕开桌面版最痛的 SID 抓取/管理。

## 会话与敏感数据

真实 SID 只存在于本机的 `_探针/session.txt` 与系统 leveldb 中，**都不入库**
（`.gitignore` 已显式封禁）。2026-11-18 已用 `git filter-branch` 清除历史提交里
残留的 SID（`PHSESSID说明.md`、`diag-cookie-life.json`）与 100+ 一次性探针脚本。
