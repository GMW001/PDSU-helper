'use strict';
/**
 * 从 Electron 渲染进程的 localStorage(leveldb) 里只读提取桌面版保存的 PHPSESSID，
 * 逐个预检 submit.php（HTTP 500 = 会话失效），第一个有效者写入 _探针/session.txt。
 *
 * 2026-11-04 修（两处，都踩过）：
 * ① Chromium 把 localStorage 的值按 UTF-16LE 存，直接按 latin1 读会得到
 *    `"·s·i·d·"·:·"·8·1·v…` 这种夹着 \0 的串，原来的正则永远匹配不上，
 *    只能捞到某个历史遗留的 latin1 写入 —— 于是明明会话好好的也报「已失效」。
 * ② 存的值是裸 sid（`81v8ms…`），不带 `PHPSESSID=` 前缀，正则要允许两种。
 * 另外按「最后一次写入」优先，因为同一 key 会被反复覆盖。
 */
const fs = require('fs');
const path = require('path');

const LDB = path.join(process.env.APPDATA || path.join(process.env.USERPROFILE, 'AppData', 'Roaming'),
  'OJ 批量提交器', 'Local Storage', 'leveldb');

/** 从一段字节里按 UTF-16LE 与 latin1 各解一遍，抓所有 sid 候选（后写在前） */
function collect(buf) {
  const texts = [buf.toString('utf16le'), buf.toString('latin1')];
  const out = [];
  for (const s of texts) {
    // 允许 "sid":"xxx" / "sid":"PHPSESSID=xxx"，中间可能夹 \0 已在 utf16le 解码里消掉
    const re = /"sid"\s*:\s*"(?:PHPSESSID=)?([0-9a-zA-Z]{20,40})"/g;
    let m;
    while ((m = re.exec(s))) {
      const ctx = s.slice(Math.max(0, m.index - 400), m.index + 400);
      const strong = /39\.106\.228\.241|"base"/.test(ctx);
      out.push({ sid: m[1], strong });
    }
  }
  return out;
}

function candidates() {
  let files = [];
  try { files = fs.readdirSync(LDB); } catch { return []; }
  files = files.filter(f => /\.(log|ldb)$/.test(f))
    .map(f => {
      const p = path.join(LDB, f);
      let mt = 0;
      try { mt = fs.statSync(p).mtimeMs; } catch {}
      return { p, mt };
    })
    .sort((a, b) => a.mt - b.mt);          // 旧文件先读，新文件的后写

  // 只按「最后一次出现的位置」排序：.log 是追加写的，越靠后越新。
  // 带 base / 站点域名的给一点加权（那才是本工具的配置对象，不是别的什么残留）。
  const pos = new Map();
  let n = 0;
  for (const { p } of files) {
    let buf;
    try { buf = fs.readFileSync(p); } catch { continue; }
    for (const c of collect(buf)) {
      n++;
      pos.set(c.sid, (c.strong ? 1e9 : 0) + n);
    }
  }
  return [...pos.entries()].sort((a, b) => b[1] - a[1]).map(([sid]) => sid);
}

(async () => {
  const all = candidates();
  if (!all.length) { console.log('没从 leveldb 里找到 sid'); process.exit(1); }
  console.log(`找到 ${all.length} 个候选 sid（最新→最旧），逐个预检 submit.php …`);

  const { request } = require('../lib/ojcore.js');
  for (let i = 0; i < all.length; i++) {
    const sid = all[i];
    const r = await request('GET', 'http://39.106.228.241/submit.php', {
      headers: { Cookie: `PHPSESSID=${sid}; lastlang=1`, Referer: 'http://39.106.228.241/' },
      timeoutMs: 20000, retry: 0,
    });
    const ok = r.status !== 500;
    const masked = `${sid.slice(0, 4)}…${sid.slice(-3)}`;
    console.log(`  [${i + 1}/${all.length}] ${masked} → HTTP ${r.status}  ${ok ? '✓ 有效' : '✗ 失效'}`);
    if (!ok) continue;
    fs.writeFileSync(path.join(__dirname, 'session.txt'), sid, 'utf8');
    console.log(`✓ 已写入 _探针/session.txt（sid 长度 ${sid.length}）`);
    process.exit(0);
  }
  console.log('✗ 所有候选都失效了：请在桌面版点「浏览器登录」重新登录，或手动粘贴新的 PHPSESSID');
  process.exit(3);
})();
