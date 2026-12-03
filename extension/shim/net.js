'use strict';
/**
 * 浏览器 fetch → Node http.request 风格适配。
 * lib/ojcore.js 与 lib/llm.js 用的是 Node 的 `mod.request(opts, cb)`：
 *   - 回调收到 res：res.on('data') / res.on('end')、res.statusCode、res.headers
 *   - 请求对象 req：req.on('error')、req.setTimeout(ms, cb)、req.write(buf)、req.end()
 * 这里原样实现这套接口，内部用浏览器 fetch，从而 lib/ 一行都不用改。
 *
 * 三个关键点：
 *  1) credentials:'include' —— 登录态由浏览器 cookie 自动携带，插件不再手动管 SID。
 *  2) redirect:'manual'     —— submit.php 的 302 是"提交成功"判据，不能被跟随成 200。
 *     Chrome 对跨源 302 手动模式返回 opaqueredirect(status=0)，这里统一映射回 302。
 *  3) 过滤 forbidden headers —— Cookie/Origin/Referer/Content-Length/User-Agent 等
 *     浏览器禁止脚本设置，硬塞会抛 TypeError；Cookie 由浏览器自动带，长度由 fetch 算。
 */

const FORBIDDEN = new Set([
  'cookie', 'origin', 'referer', 'host', 'content-length', 'user-agent',
  'connection', 'accept-encoding', 'expect', 'te', 'trailer',
  'transfer-encoding', 'upgrade', 'proxy-authorization', 'proxy-authenticate',
]);

function sanitizeHeaders(src) {
  const out = {};
  for (const [k, v] of Object.entries(src || {})) {
    if (FORBIDDEN.has(String(k).toLowerCase())) continue;
    if (v === undefined || v === null) continue;
    out[k] = String(v);
  }
  return out;
}

function toBuffer(chunk) {
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof ArrayBuffer) return Buffer.from(chunk);
  if (ArrayBuffer.isView(chunk)) return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  return Buffer.from(String(chunk ?? ''), 'utf8');
}

function request(options, callback) {
  // 协议判定：显式 agent 优先 → 调用方给的 options.protocol（http/https shim 会强制写入）→ 兜底 http:
  const proto = (options.agent && options.agent.protocol) || options.protocol || 'http:';
  const port = options.port ? ':' + options.port : '';
  const path = options.path || '/';
  const url = `${proto}//${options.hostname}${port}${path}`;
  const headers = sanitizeHeaders(options.headers);
  const method = options.method || 'GET';
  const controller = new AbortController();

  let timeoutId = null;
  const chunks = [];
  const req = {
    _errorCb: null,
    on(ev, cb) { if (ev === 'error') this._errorCb = cb; return this; },
    setTimeout(ms, cb) {
      timeoutId = setTimeout(() => {
        try { controller.abort(); } catch (_) { /* noop */ }
        if (typeof cb === 'function') cb();
        if (this._errorCb) this._errorCb(new Error(`请求超时(${ms}ms)`));
      }, ms);
      return this;
    },
    destroy() { try { controller.abort(); } catch (_) { /* noop */ } return this; },
    write(chunk) { if (chunk !== undefined && chunk !== null) chunks.push(chunk); return true; },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(chunk);
      fire();
      return this;
    },
  };

  function makeBody() {
    if (!chunks.length) return undefined;
    const bufs = chunks.map(c => toBuffer(c));
    return Buffer.concat(bufs);
  }

  async function fire() {
    try {
      const init = {
        method,
        headers,
        credentials: 'include',
        redirect: 'manual',
        signal: controller.signal,
      };
      if (method !== 'GET' && method !== 'HEAD') {
        const body = makeBody();
        if (body) init.body = body;
      }
      const resp = await fetch(url, init);
      if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }

      let status = resp.status;
      let location = '';
      try { location = resp.headers.get('location') || ''; } catch (_) { /* noop */ }
      const respHeaders = {};
      try {
        resp.headers.forEach((v, k) => { respHeaders[k.toLowerCase()] = v; });
      } catch (_) { /* noop */ }
      // 跨源手动重定向：Chrome 返回 type=opaqueredirect / status=0，且拿不到 header。
      // 本站唯一的 3xx 就是 submit.php 成功后跳 status.php —— 这里映射回 302 让 accepted 判据成立。
      if (resp.type === 'opaqueredirect' || status === 0) status = 302;
      if (location) respHeaders.location = location;

      const resObj = {
        statusCode: status,
        headers: respHeaders,
        _dataCbs: [],
        _endCbs: [],
        on(ev, cb) {
          if (ev === 'data') this._dataCbs.push(cb);
          else if (ev === 'end') this._endCbs.push(cb);
          return this;
        },
      };

      // 先把 res 交给调用方，让它挂好 data/end 监听，再开始推送字节。
      callback(resObj);

      if (resp.body && typeof resp.body.getReader === 'function') {
        const reader = resp.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.length) {
            const b = Buffer.from(value.buffer || value, value.byteOffset || 0, value.byteLength ?? value.length);
            for (const cb of resObj._dataCbs) cb(b);
          }
        }
      } else {
        let ab = null;
        try { ab = await resp.arrayBuffer(); } catch (_) { /* noop */ }
        if (ab && ab.byteLength) {
          const b = Buffer.from(ab);
          for (const cb of resObj._dataCbs) cb(b);
        }
      }
      for (const cb of resObj._endCbs) cb();
    } catch (e) {
      if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }
      if (req._errorCb) req._errorCb(e);
    }
  }

  return req;
}

module.exports = { request };
