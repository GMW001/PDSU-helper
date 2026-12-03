'use strict';
/**
 * lib/cookies.js —— 从本机浏览器自动抓取指定域名的 Cookie（用于免手抄 PHPSESSID）
 *
 * 原理（Chromium 系，v80+）：
 *   · 每个 profile 的 Local State 里有 os_crypt.encrypted_key，
 *     base64 解码后前 5 字节是 "DPAPI"，去掉后用 Windows DPAPI(CurrentUser) 解出 32 字节 AES 密钥。
 *   · Cookies 库里 encrypted_value 的格式是 "v10" + 12 字节 nonce + 密文 + 16 字节 GCM tag，
 *     用上面那把密钥做 AES-256-GCM 解密即得明文。
 *   · 新版 Chrome 会在明文前附加 32 字节域绑定哈希，需要剥离。
 *
 * 读库策略：
 *   1) 直接以只读方式打开（SQLite 的 WAL 模式允许读浏览器正在使用的库）
 *   2) 失败则拷贝一份再读（浏览器没在跑时可用）
 *   3) Edge/Chrome 常驻进程时两者都可能失败 —— 如实报错，不假装成功
 *
 * 依赖：node:sqlite（Node 22.5+ 内置，无需装包）；DPAPI 通过 powershell 调用（仅 Windows）。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { getSite } = require('./site');
const SITE = getSite();

/** 支持的 Chromium 系浏览器（userData 目录） */
const CHROMIUM_BROWSERS = [
  { id: 'chrome', name: 'Chrome', dir: () => path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/User Data') },
  { id: 'edge', name: 'Edge', dir: () => path.join(process.env.LOCALAPPDATA || '', 'Microsoft/Edge/User Data') },
  { id: 'brave', name: 'Brave', dir: () => path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware/Brave-Browser/User Data') },
  { id: 'vivaldi', name: 'Vivaldi', dir: () => path.join(process.env.LOCALAPPDATA || '', 'Vivaldi/User Data') },
  { id: 'opera', name: 'Opera', dir: () => path.join(process.env.APPDATA || '', 'Opera Software/Opera Stable') },
  { id: 'opera-gx', name: 'Opera GX', dir: () => path.join(process.env.APPDATA || '', 'Opera Software/Opera GX Stable') },
  { id: '360', name: '360 极速', dir: () => path.join(process.env.LOCALAPPDATA || '', '360Chrome/Chrome/User Data') },
  { id: 'qq', name: 'QQ 浏览器', dir: () => path.join(process.env.LOCALAPPDATA || '', 'Tencent/QQBrowser/User Data') },
  { id: 'sogou', name: '搜狗高速', dir: () => path.join(process.env.LOCALAPPDATA || '', 'SogouExplorer/User Data') },
];

const keyCache = new Map();   // userDataDir → Buffer | Error

function haveNodeSqlite() {
  try { require('node:sqlite'); return true; } catch { return false; }
}

/** Windows DPAPI 解包（CurrentUser 范围）；找不到 powershell 就如实报错 */
function dpapiUnprotect(buf) {
  if (process.platform !== 'win32') throw new Error('DPAPI 仅在 Windows 上可用');
  const b64 = Buffer.from(buf).toString('base64');
  // 脚本写临时文件再执行：避免 base64 内容在命令行里被引号/长度问题搞坏
  const tmp = path.join(os.tmpdir(), `oj-dpapi-${process.pid}-${Date.now()}.ps1`);
  fs.writeFileSync(tmp, [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Security',
    `$b = [Convert]::FromBase64String('${b64}')`,
    "$u = [System.Security.Cryptography.ProtectedData]::Unprotect($b, $null, 'CurrentUser')",
    'Write-Output ([Convert]::ToBase64String($u))',
  ].join('\n'), 'utf8');
  try {
    const out = execFileSync('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmp],
      { encoding: 'utf8', windowsHide: true, timeout: 30000 }).trim();
    if (!out) throw new Error('DPAPI 返回空');
    return Buffer.from(out, 'base64');
  } catch (e) {
    if (/EPERM/i.test(String(e.message))) {
      throw new Error('无法调用 powershell 执行 DPAPI 解密（权限被拒）');
    }
    throw new Error('DPAPI 解密失败: ' + (e.message || e));
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* 忽略 */ }
  }
}

/** 取某个 profile 的 AES 密钥（解 Cookie 用） */
function getAesKey(userDataDir) {
  if (keyCache.has(userDataDir)) {
    const v = keyCache.get(userDataDir);
    if (v instanceof Error) throw v;
    return v;
  }
  const fail = (msg) => { const e = new Error(msg); keyCache.set(userDataDir, e); throw e; };
  const ls = path.join(userDataDir, 'Local State');
  if (!fs.existsSync(ls)) fail('缺少 Local State 文件');
  let j;
  try { j = JSON.parse(fs.readFileSync(ls, 'utf8')); } catch (e) { fail('Local State 解析失败: ' + e.message); }
  const enc = j.os_crypt && j.os_crypt.encrypted_key;
  if (!enc) fail('Local State 里没有 os_crypt.encrypted_key');
  const raw = Buffer.from(enc, 'base64');
  const prefix = raw.slice(0, 5).toString('ascii');
  if (prefix !== 'DPAPI') {
    fail(`密钥被 ${prefix || '未知'} 保护（可能是 Chrome 127+ 的 App-Bound 加密），本工具暂不支持`);
  }
  const key = dpapiUnprotect(raw.slice(5));
  if (key.length !== 32) fail(`AES 密钥长度异常: ${key.length}`);
  keyCache.set(userDataDir, key);
  return key;
}

/** 解一条 encrypted_value */
function decryptValue(encryptedValue, key) {
  const buf = Buffer.isBuffer(encryptedValue) ? encryptedValue : Buffer.from(encryptedValue || []);
  if (!buf.length) return { ok: false, error: '值为空', plain: false };
  const prefix = buf.slice(0, 3).toString('utf8');
  if (prefix === 'v20') {
    // Chrome 127+ 的 App-Bound Encryption：密钥由绑定浏览器可执行文件的服务保管，
    // 不再由 DPAPI 保护。取它需要 SYSTEM 权限去碰那个服务，本工具不做这种事。
    return {
      ok: false, plain: false, appBound: true,
      error: 'v20（App-Bound 加密）：Chrome 127+ 起 cookie 密钥受浏览器安全服务保护，无法用常规方式解密',
    };
  }
  if (prefix !== 'v10' && prefix !== 'v11') {
    return { ok: false, error: `未知密文前缀 ${JSON.stringify(prefix)}`, plain: false };
  }
  const nonce = buf.slice(3, 15);
  const tag = buf.slice(buf.length - 16);
  const data = buf.slice(15, buf.length - 16);
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, nonce);
    d.setAuthTag(tag);
    const out = Buffer.concat([d.update(data), d.final()]);
    let s = out.toString('utf8');
    // 新版 Chrome 明文前置 32 字节域绑定哈希
    if (out.length > 32 && !/^[\x20-\x7e]*$/.test(s)) {
      const stripped = out.slice(32).toString('utf8');
      if (/^[\x20-\x7e]+$/.test(stripped)) s = stripped;
    }
    return { ok: true, value: s, plain: false };
  } catch (e) {
    return { ok: false, error: 'AES-GCM 解密失败: ' + e.message, plain: false };
  }
}

/** 列出某浏览器下所有 profile 的 Cookies 库路径 */
function listCookieDbs(userDataDir) {
  const out = [];
  if (!fs.existsSync(userDataDir)) return out;
  let entries = [];
  try { entries = fs.readdirSync(userDataDir, { withFileTypes: true }); } catch { return out; }
  const profiles = entries
    .filter(d => d.isDirectory() && (d.name === 'Default' || /^Profile \d+$/.test(d.name) || d.name === 'Guest Profile'))
    .map(d => d.name);
  for (const prof of profiles) {
    for (const rel of [['Network', 'Cookies'], ['Cookies']]) {
      const p = path.join(userDataDir, prof, ...rel);
      if (fs.existsSync(p)) { out.push({ profile: prof, db: p }); break; }
    }
  }
  return out;
}

/** 以只读方式打开库：先直连，失败再拷贝 */
function openDb(dbPath) {
  const { DatabaseSync } = require('node:sqlite');
  try {
    return { db: new DatabaseSync(dbPath, { readOnly: true }), how: '直接只读打开' };
  } catch (e) {
    const tmp = path.join(os.tmpdir(), `oj-ck-${process.pid}-${Date.now()}.db`);
    try {
      fs.copyFileSync(dbPath, tmp);
    } catch (e2) {
      const locked = e2.code === 'EBUSY' || /EBUSY|locked/i.test(e2.message);
      throw new Error(locked
        ? 'Cookie 库被浏览器独占锁定 —— 请先完全退出该浏览器再试'
        : `读取 Cookie 库失败：${e.message}；拷贝也失败：${e2.message}`);
    }
    try {
      return { db: new DatabaseSync(tmp, { readOnly: true }), how: '拷贝后读取', tmp };
    } catch (e3) {
      try { fs.unlinkSync(tmp); } catch { /* 忽略 */ }
      throw new Error('打开拷贝的 Cookie 库失败: ' + e3.message);
    }
  }
}

/**
 * 在所有浏览器里找一个 cookie。
 * @param {string} host      目标域名（子串匹配 host_key），如 39.106.228.241
 * @param {string} cookieName Cookie 名，如 PHPSESSID
 * @returns {Promise<{found:Array, attempts:Array, nodeSqlite:boolean}>}
 */
async function grabCookie(host, cookieName = SITE.auth.cookieName, opts = {}) {
  const { onlyBrowser = null } = opts;
  const found = [];
  const attempts = [];

  if (!haveNodeSqlite()) {
    return { found, attempts: [{ ok: false, where: '环境', error: '当前 Node 不支持 node:sqlite（需要 22.5+）' }], nodeSqlite: false };
  }

  // 先读 Firefox：cookie 是纯明文，无需任何解密，优先级最高
  grabFirefox(host, cookieName, found, attempts);

  for (const b of CHROMIUM_BROWSERS) {
    if (onlyBrowser && b.id !== onlyBrowser) continue;
    const ud = b.dir();
    if (!ud || !fs.existsSync(ud)) continue;

    const dbs = listCookieDbs(ud);
    if (!dbs.length) { attempts.push({ browser: b.name, ok: false, error: '没找到 Cookies 库' }); continue; }

    for (const { profile, db: dbPath } of dbs) {
      let opened = null;
      try {
        opened = openDb(dbPath);
      } catch (e) {
        attempts.push({ browser: b.name, profile, ok: false, error: e.message });
        continue;
      }
      try {
        const db = opened.db;
        const rows = db.prepare(
          `SELECT host_key, name, value, encrypted_value, expires_utc, is_secure, is_httponly
             FROM cookies WHERE host_key LIKE ? AND name = ?`
        ).all(`%${host}%`, cookieName);

        if (!rows.length) {
          attempts.push({ browser: b.name, profile, ok: true, hits: 0, how: opened.how });
          continue;
        }

        let key = null;
        let keyError = null;
        try { key = getAesKey(ud); } catch (e) { keyError = e.message; }

        for (const r of rows) {
          // expires_utc 是 1601 纪元的微秒；0 表示会话 cookie
          let expires = null, expired = false;
          if (r.expires_utc && Number(r.expires_utc) > 0) {
            expires = new Date(Number(r.expires_utc) / 1000 - 11644473600000);
            expired = expires.getTime() < Date.now();
          }
          let value = r.value || '';
          let method = '明文存储';
          let error = null;
          let appBound = false;
          if (!value) {
            if (!key) { error = keyError || '没有密钥，无法解密'; }
            else {
              const d = decryptValue(r.encrypted_value, key);
              if (d.ok) { value = d.value; method = 'AES-GCM 解密'; }
              else { error = d.error; appBound = !!d.appBound; }
            }
          }
          found.push({
            browser: b.name, browserId: b.id, profile,
            host: r.host_key, name: r.name,
            value, method, error, appBound,
            expires: expires ? expires.toISOString() : null,
            expired, secure: !!r.is_secure, httpOnly: !!r.is_httponly,
            dbPath,
          });
        }
        attempts.push({ browser: b.name, profile, ok: true, hits: rows.length, how: opened.how });
      } catch (e) {
        attempts.push({ browser: b.name, profile, ok: false, error: '查询失败: ' + e.message });
      } finally {
        try { opened.db.close(); } catch { /* 忽略 */ }
        if (opened.tmp) { try { fs.unlinkSync(opened.tmp); } catch { /* 忽略 */ } }
      }
    }
  }

  // 可用的排前面：解密成功、未过期
  found.sort((a, b) => {
    const score = x => (x.value ? 4 : 0) + (x.error ? 0 : 1) + (x.expired ? 0 : 2);
    return score(b) - score(a);
  });

  const summary = {
    usable: found.filter(f => f.value && !f.expired).length,
    appBound: found.filter(f => f.appBound).length,
    locked: attempts.filter(a => /独占锁定/.test(a.error || '')).length,
  };
  return { found, attempts, nodeSqlite: true, summary };
}

/** 哪些浏览器装在本机（供界面提示） */
function listInstalledBrowsers() {
  const out = CHROMIUM_BROWSERS.map(b => {
    const ud = b.dir();
    const exists = !!ud && fs.existsSync(ud);
    let profiles = [];
    if (exists) profiles = listCookieDbs(ud).map(x => x.profile);
    return { id: b.id, name: b.name, dir: ud, ok: exists, profiles };
  }).filter(b => b.ok);
  // Firefox：cookies.sqlite 是纯明文，无需任何解密
  const ff = findFirefoxProfiles();
  if (ff.length) out.push({ id: 'firefox', name: 'Firefox', dir: ff[0].db, ok: true, profiles: ff.map(p => p.profile) });
  return out;
}

/**
 * 发现 Firefox 的所有 profile 的 cookies.sqlite。
 * Firefox 的 cookie 值【不加密】，直接明文存 SQLite —— 这正是"检查 plaintext"最有价值的目标。
 */
function findFirefoxProfiles() {
  const base = path.join(process.env.APPDATA || '', 'Mozilla/Firefox');
  if (!fs.existsSync(base)) return [];
  const seen = new Set();
  const out = [];

  const add = (profDir, profileName) => {
    const db = path.join(profDir, 'cookies.sqlite');
    if (!fs.existsSync(db) || seen.has(db)) return;
    seen.add(db);
    out.push({ profile: profileName || path.basename(profDir), db });
  };

  // 标准位置：profiles.ini 指向的 profile 目录
  const iniPath = path.join(base, 'profiles.ini');
  if (fs.existsSync(iniPath)) {
    try {
      const ini = fs.readFileSync(iniPath, 'utf8');
      for (const m of ini.matchAll(/\[Profile\d+\][\s\S]*?(?=\[Profile\d+\]|$)/g)) {
        const pathM = m[0].match(/^Path\s*=\s*([^\r\n]+)/m);
        const relM = m[0].match(/^IsRelative\s*=\s*([01])/m);
        if (!pathM) continue;
        const p = pathM[1].trim();
        const full = (relM && relM[1] === '0') ? p : path.join(base, p);
        add(full, path.basename(full));
      }
    } catch { /* 忽略 profiles.ini 解析失败 */ }
  }

  // 兜底：直接扫 Profiles/ 目录
  const profilesDir = path.join(base, 'Profiles');
  if (fs.existsSync(profilesDir)) {
    try {
      for (const d of fs.readdirSync(profilesDir)) add(path.join(profilesDir, d), d);
    } catch { /* 忽略 */ }
  }

  return out;
}

/**
 * 从 Firefox 读明文 cookie。value 直接就是明文，expiry 是 Unix 秒（0=会话）。
 */
function grabFirefox(host, cookieName, found, attempts) {
  const profiles = findFirefoxProfiles();
  if (!profiles.length) return;
  for (const { profile, db: dbPath } of profiles) {
    let opened = null;
    try {
      opened = openDb(dbPath);
    } catch (e) {
      attempts.push({ browser: 'Firefox', profile, ok: false, error: e.message });
      continue;
    }
    try {
      const db = opened.db;
      const rows = db.prepare(
        `SELECT host, name, value, expiry, isSecure, isHttpOnly
           FROM moz_cookies WHERE name = ? AND host LIKE ?`
      ).all(cookieName, `%${host}%`);

      if (!rows.length) {
        attempts.push({ browser: 'Firefox', profile, ok: true, hits: 0, how: opened.how });
        continue;
      }
      for (const r of rows) {
        let expires = null, expired = false;
        if (r.expiry && Number(r.expiry) > 0) {
          expires = new Date(Number(r.expiry) * 1000);
          expired = expires.getTime() < Date.now();
        }
        // Firefox 明文直读，无需任何解密
        found.push({
          browser: 'Firefox', browserId: 'firefox', profile,
          host: r.host, name: r.name,
          value: r.value || '', method: '明文存储(Firefox)', error: null, appBound: false,
          expires: expires ? expires.toISOString() : null,
          expired, secure: !!r.isSecure, httpOnly: !!r.isHttpOnly,
          dbPath,
        });
      }
      attempts.push({ browser: 'Firefox', profile, ok: true, hits: rows.length, how: opened.how, plaintext: true });
    } catch (e) {
      attempts.push({ browser: 'Firefox', profile, ok: false, error: '查询失败: ' + e.message });
    } finally {
      try { opened.db.close(); } catch { /* 忽略 */ }
      if (opened.tmp) { try { fs.unlinkSync(opened.tmp); } catch { /* 忽略 */ } }
    }
  }
}

module.exports = {
  CHROMIUM_BROWSERS, haveNodeSqlite, dpapiUnprotect, getAesKey, decryptValue,
  listCookieDbs, listInstalledBrowsers, grabCookie, findFirefoxProfiles,
};
