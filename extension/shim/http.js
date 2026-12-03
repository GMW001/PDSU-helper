'use strict';
const net = require('./net');
class Agent {
  constructor() { this.protocol = 'http:'; }
}
// Node 语义：http.request 恒走 http —— 即使调用方不传 agent。
// net.js 判协议：agent.protocol → options.protocol → 兜底 http:；
// 这里把 options.protocol 显式写死，协议不再依赖调用方是否传 agent。
const request = (options, callback) => net.request(
  Object.assign({}, options, { protocol: (options.agent && options.agent.protocol) || 'http:' }),
  callback
);
module.exports = { request, Agent };
