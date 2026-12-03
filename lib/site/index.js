'use strict';
/**
 * 站点注册表：业务代码通过 getSite(name) 取描述符。
 * 默认 hustoj；未知名字回退默认站点（保持旧行为，不抛错）。
 */
const hustoj = require('./hustoj');

const SITES = new Map();
function register(site) {
  if (!site || !site.name) throw new Error('站点描述符缺少 name');
  SITES.set(site.name, site);
  return site;
}
register(hustoj);

function getSite(name) {
  const key = String(name || 'hustoj');
  return SITES.get(key) || SITES.get('hustoj');
}

module.exports = { getSite, register, DEFAULT_SITE: hustoj, sites: SITES };
