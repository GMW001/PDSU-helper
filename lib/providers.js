'use strict';
/**
 * 大模型服务商预设表 —— 让不懂 API 的初学者「选一家 → 粘 Key → 点测试」就能用。
 *
 * 设计目标：
 *   1. 初学者不需要知道什么是 base_url / 模型名 / OpenAI 兼容 —— 选服务商就自动填好。
 *   2. 只保留纯数据 + 无副作用的纯函数，桌面版(preload)、插件版(entry)、CLI 三端共用同一份。
 *   3. 名单里的 base/model 都按各家「当前官方文档」写（2026-11 核实）：
 *      DeepSeek 已弃用 deepseek-chat，改用 deepseek-flash（由 V4.1-Flash-1017 提供服务）。
 *
 * 用户仍可在「高级设置」里手填任意 /v1/chat/completions 兼容服务（选 custom）。
 */

/** 服务商预设：label 显示名 / baseUrl 接口地址 / model 推荐模型 / docs 申请 Key 的网址 / tip 大白话提示 */
const LLM_PROVIDERS = {
  deepseek: {
    label: 'DeepSeek（推荐·最便宜）',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    docs: 'https://platform.deepseek.com/api_keys',
    docsLabel: '去 DeepSeek 申请 Key',
    tip: '国内直连、价格最低（充 10 元能用很久）。注册后点「API Keys」创建，复制 sk- 开头的密钥粘贴到下面。本工具已自动关闭思考模式，无需你设置。',
  },
  glm: {
    label: '智谱 GLM（有免费额度）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.6',
    docs: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys',
    docsLabel: '去智谱申请 Key',
    tip: '智谱开放平台，注册送免费额度。登录后点「API Keys」创建，复制 API Key 粘贴到下面。glm-4.6 支持上方的思考模式开关（开=深度推理更准，关=更快更省）。',
  },
  qwen: {
    label: '通义千问（阿里云）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    docs: 'https://help.aliyun.com/zh/model-studio/get-api-key',
    docsLabel: '去阿里云申请 Key',
    tip: '阿里云百炼平台，新用户有免费额度。用「OpenAI 兼容模式」的地址，本工具已自动填好。',
  },
  kimi: {
    label: 'Kimi（月之暗面）',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    docs: 'https://platform.moonshot.cn/console/api-keys',
    docsLabel: '去 Kimi 申请 Key',
    tip: 'Moonshot 开放平台，注册送额度。复制 API Key 粘贴到下面。',
  },
  openai: {
    label: 'OpenAI（国外·需外币卡）',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    docs: 'https://platform.openai.com/api-keys',
    docsLabel: '去 OpenAI 申请 Key',
    tip: '需国外账号与外币支付，国内网络可能无法直连。新手建议用 DeepSeek。',
  },
  custom: {
    label: '自定义（其他兼容服务 / 网关）',
    baseUrl: '',
    model: '',
    docs: '',
    docsLabel: '',
    tip: '选这个后，请在下方「高级设置」里自己填接口地址和模型名。任何兼容 /v1/chat/completions 的服务都能用。',
  },
};

const DEFAULT_PROVIDER = 'deepseek';

/** 取某个服务商的预设（含兜底） */
function getProvider(id) {
  return LLM_PROVIDERS[id] || LLM_PROVIDERS[DEFAULT_PROVIDER];
}

/**
 * 从已有的 baseUrl / model 反推是哪家（用于旧配置迁移、界面回显）。
 * 只做精确特征匹配，不做模糊猜测；认不出来返回 'custom'。
 */
function matchProvider(baseUrl, model) {
  const base = String(baseUrl || '').toLowerCase().trim();
  const mdl = String(model || '').toLowerCase().trim();
  // 地址是权威：命中已知域名就直接定，不靠模型名猜（模型名各家会互相借用）
  if (/deepseek\.com/.test(base)) return 'deepseek';
  if (/bigmodel\.cn/.test(base)) return 'glm';
  if (/dashscope|aliyuncs/.test(base)) return 'qwen';
  if (/moonshot\.cn/.test(base)) return 'kimi';
  if (/api\.openai\.com/.test(base)) return 'openai';
  // 有地址但不在名单（localhost / 自建网关 / one-api 中转）→ custom，绝不套用某家的默认模型
  if (base) return 'custom';
  // 只有完全没有地址时，才按模型名兜底反推
  if (/^deepseek(-|$)/.test(mdl)) return 'deepseek';
  if (/^glm-/.test(mdl)) return 'glm';
  if (/^qwen/.test(mdl)) return 'qwen';
  if (/^moonshot/.test(mdl)) return 'kimi';
  if (/^gpt-/.test(mdl)) return 'openai';
  return 'custom';
}

/**
 * 把「旧默认模型名」升级到当前推荐名。
 * deepseek-chat / deepseek-reasoner 已于 2026-07-24 弃用，官方现统一推荐 deepseek-flash。
 * 只迁移这两个特定旧名；用户手填的其他模型名一律尊重，不动。
 */
function upgradeModelName(providerId, model) {
  const m = String(model || '').trim();
  if (providerId === 'deepseek' && (m === 'deepseek-chat' || m === 'deepseek-reasoner' || m === 'deepseek-v4-flash')) {
    return LLM_PROVIDERS.deepseek.model;
  }
  return m;
}

module.exports = { LLM_PROVIDERS, DEFAULT_PROVIDER, getProvider, matchProvider, upgradeModelName };
