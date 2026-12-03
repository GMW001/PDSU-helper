// esbuild inject: lib 里读 process.env.OJ_ACE_KEY / OJ_BASE 等，浏览器里没有 process。
// 用 Proxy 从 globalThis.__OJ_ENV__ 取值；未设置时返回 undefined，让 lib 的默认值生效
// （ACE_KEY/IV 默认值正是本站固定值，无需改动）。
const env = new Proxy({}, {
  get(_t, k) {
    const e = (typeof globalThis !== 'undefined' && globalThis.__OJ_ENV__) || {};
    const v = e[String(k)];
    return v === undefined ? undefined : v;
  },
  has(_t, k) {
    const e = (typeof globalThis !== 'undefined' && globalThis.__OJ_ENV__) || {};
    return String(k) in e;
  },
});

export const process = {
  env,
  pid: 0,
  platform: 'browser',
  version: 'v22.0.0',
  nextTick: (fn, ...args) => Promise.resolve().then(() => fn(...args)),
};
