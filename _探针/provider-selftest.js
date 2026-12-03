'use strict';
/**
 * 服务商预设自测：锁住「选服务商自动填地址/模型」的数据正确性与旧配置迁移。
 * 纯离线，不联网、不提交。
 */
const assert = require('assert');
const {
  LLM_PROVIDERS, DEFAULT_PROVIDER, getProvider, matchProvider, upgradeModelName,
} = require('../lib/providers.js');

let pass = 0, fail = 0;
function ok(name, fn) {
  try { fn(); console.log('PASS ' + name); pass++; }
  catch (e) { console.log('FAIL ' + name + ' → ' + (e && e.message || e)); fail++; }
}

ok('五家主流服务商 + custom 都在', () => {
  for (const id of ['deepseek', 'glm', 'qwen', 'kimi', 'openai', 'custom'])
    assert.ok(LLM_PROVIDERS[id], '缺 ' + id);
});
ok('DeepSeek 默认模型是当前推荐名 deepseek-flash（非已弃用的 deepseek-chat）', () => {
  assert.strictEqual(LLM_PROVIDERS.deepseek.model, 'deepseek-flash');
});
ok('每家都有非空 baseUrl / model / 申请网址（custom 除外）', () => {
  for (const [id, p] of Object.entries(LLM_PROVIDERS)) {
    if (id === 'custom') continue;
    assert.ok(p.baseUrl && /^https?:\/\//.test(p.baseUrl), id + ' baseUrl');
    assert.ok(p.model, id + ' model');
    assert.ok(p.docs && /^https?:\/\//.test(p.docs), id + ' docs');
    assert.ok(p.label && p.tip, id + ' 文案');
  }
});
ok('DeepSeek 地址不含 /v1 后缀（程序会自动补 /chat/completions）', () => {
  assert.ok(!/\/v1\/?$/.test(LLM_PROVIDERS.deepseek.baseUrl));
});
ok('getProvider 未知 id 回落到 DeepSeek', () => {
  assert.strictEqual(getProvider('nope').model, 'deepseek-flash');
});
ok('matchProvider 从地址/模型反推五家', () => {
  assert.strictEqual(matchProvider('https://api.deepseek.com', 'deepseek-flash'), 'deepseek');
  assert.strictEqual(matchProvider('https://open.bigmodel.cn/api/paas/v4', 'glm-4-plus'), 'glm');
  assert.strictEqual(matchProvider('https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus'), 'qwen');
  assert.strictEqual(matchProvider('https://api.moonshot.cn/v1', 'moonshot-v1-8k'), 'kimi');
  assert.strictEqual(matchProvider('https://api.openai.com/v1', 'gpt-4o-mini'), 'openai');
});
ok('matchProvider 只按模型名也能认出', () => {
  assert.strictEqual(matchProvider('', 'deepseek-flash'), 'deepseek');
  assert.strictEqual(matchProvider('', 'glm-4-flash'), 'glm');
});
ok('matchProvider 认不出返回 custom', () => {
  assert.strictEqual(matchProvider('http://localhost:11434/v1', 'qwen2.5'), 'custom');
});
ok('旧配置 deepseek-chat 迁移为 deepseek-flash', () => {
  assert.strictEqual(upgradeModelName('deepseek', 'deepseek-chat'), 'deepseek-flash');
  assert.strictEqual(upgradeModelName('deepseek', 'deepseek-reasoner'), 'deepseek-flash');
});
ok('用户自定义模型名不被动', () => {
  assert.strictEqual(upgradeModelName('deepseek', 'deepseek-v3-custom'), 'deepseek-v3-custom');
  assert.strictEqual(upgradeModelName('custom', 'deepseek-chat'), 'deepseek-chat');
});
ok('默认服务商是 deepseek', () => {
  assert.strictEqual(DEFAULT_PROVIDER, 'deepseek');
});

console.log(`\nprovider-selftest: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
