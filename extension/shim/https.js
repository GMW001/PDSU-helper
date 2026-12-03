'use strict';
const net = require('./net');
class Agent {
  constructor() { this.protocol = 'https:'; }
}
// Node 语义：https.request 恒走 https —— 即使调用方不传 agent。
// ★ 真实踩过的坑：lib/llm.js 的 chat/chatStream 调 mod.request 只传 hostname/port/path，
//   不传 agent；net.js 之前缺省判成 'http:'，导致插件里所有 LLM 请求（https 端点）
//   都被发成明文 http。这里把 options.protocol 显式写死为 https:。
const request = (options, callback) => net.request(
  Object.assign({}, options, { protocol: (options.agent && options.agent.protocol) || 'https:' }),
  callback
);
module.exports = { request, Agent };
