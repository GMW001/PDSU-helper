'use strict';
/**
 * 浏览器后端自测（修复：插件版跨轮记忆其实从未落盘）。
 *
 * 打包时 fs 被换成空实现 shim，但 require('fs') 仍是真值对象：
 * 旧代码 backendGet 走 fs 分支、readFileSync 抛错后直接 return null → 永远读不到 localStorage；
 * backendSet 的 writeFileSync 是空操作却 return true → 数据当场丢掉。
 * 本测试用一个"浏览器式 shim + 假 localStorage"复现，断言记忆真的写进 localStorage。
 */
const Module = require('module');

// 模拟浏览器打包：fs 是空实现 shim（readFileSync 抛无 code 的 Error）
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'fs') {
    return {
      mkdirSync() {},
      readFileSync() { throw new Error('no fs in browser'); },
      writeFileSync() {},
      renameSync() {},
      existsSync() { return false; },
    };
  }
  return origLoad.apply(this, arguments);
};

// 假 localStorage
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};

// 确保拿到干净模块
delete require.cache[require.resolve('../lib/memory.js')];
const memory = require('../lib/memory.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

// ① 写入 → 读回
const rec = memory.recordVerdict('http://oj.local', 3358, {
  pid: 7, label: 'H', verdict: '答案错误', source: 'int main(){return 0;}',
  time: 120, memory: 2048, submitId: 9001, ceDetail: '', ac: false,
});
ok('① recordVerdict 返回记录', !!rec && rec.attempts.length === 1, JSON.stringify(rec));

const loaded = memory.loadVerdicts('http://oj.local', 3358);
const p7 = loaded.pids['7'];
ok('① 读回同一条尝试', !!p7 && p7.attempts.length === 1 && p7.attempts[0].verdict === '答案错误',
  JSON.stringify(p7 && p7.attempts));
ok('① lastSource 落盘（重试要回喂上一版）', !!p7 && /return 0/.test(String(p7.lastSource || '')), JSON.stringify(p7 && p7.lastSource));
ok('① 真的写进了 localStorage', [...store.keys()].some(k => k.startsWith('ojv:')), JSON.stringify([...store.keys()]));

// ② 跨轮去重/历史摘要接口仍可用
const hashes = memory.seenHashes(p7);
ok('② seenHashes 可用', hashes.size === 1, JSON.stringify([...hashes]));
ok('② historyHint 含判决', /答案错误/.test(memory.historyHint(p7)), memory.historyHint(p7).slice(0, 120));
ok('② historyMessages 带上一版源码', memory.historyMessages(p7).some(m => /return 0/.test(m.content)));

// ③ 不同 cid 互不污染
const other = memory.loadVerdicts('http://oj.local', 1);
ok('③ 另一个作业读不到这条', !other.pids['7']);

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
