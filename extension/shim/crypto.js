'use strict';
/**
 * Node crypto → 纯 JS AES 适配（aes-js），只覆盖 lib 用到的 createCipheriv/createDecipheriv。
 * Node 的 createCipheriv 默认 autoPadding=true(PKCS7)，update()/final() 分段喂数据，
 * 这里先攒齐再一次性 pad+encrypt，语义对 ace_key 的「update(cookie+ts,'utf8') → final()」等价。
 */
const aesjs = require('aes-js');

function toBytes(data, inputEnc) {
  if (Buffer.isBuffer(data)) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return aesjs.utils.utf8.toBytes(String(data ?? ''));
}

function createCipheriv(algo, key, iv) {
  const keyBytes = toBytes(key);
  const ivBytes = toBytes(iv);
  const chunks = [];
  const isCbc = /cbc/i.test(String(algo || ''));
  return {
    update(data) {
      if (data !== undefined && data !== null && data !== '') chunks.push(toBytes(data));
      return Buffer.alloc(0);
    },
    final() {
      let all = chunks.length ? chunks.reduce((a, b) => {
        const out = new Uint8Array(a.length + b.length);
        out.set(a, 0); out.set(b, a.length); return out;
      }, new Uint8Array(0)) : new Uint8Array(0);
      if (isCbc) {
        all = aesjs.padding.pkcs7.pad(all);
        const cbc = new aesjs.ModeOfOperation.cbc(keyBytes, ivBytes);
        return Buffer.from(cbc.encrypt(all));
      }
      const ecb = new aesjs.ModeOfOperation.ecb(keyBytes);
      return Buffer.from(ecb.encrypt(all));
    },
  };
}

function createDecipheriv(algo, key, iv) {
  const keyBytes = toBytes(key);
  const ivBytes = toBytes(iv);
  const chunks = [];
  const isCbc = /cbc/i.test(String(algo || ''));
  return {
    update(data) {
      if (data !== undefined && data !== null && data !== '') chunks.push(toBytes(data));
      return Buffer.alloc(0);
    },
    final() {
      const all = chunks.length ? chunks.reduce((a, b) => {
        const out = new Uint8Array(a.length + b.length);
        out.set(a, 0); out.set(b, a.length); return out;
      }, new Uint8Array(0)) : new Uint8Array(0);
      let plain;
      if (isCbc) {
        const cbc = new aesjs.ModeOfOperation.cbc(keyBytes, ivBytes);
        plain = cbc.decrypt(all);
        plain = aesjs.padding.pkcs7.unpad(plain);
      } else {
        plain = new aesjs.ModeOfOperation.ecb(keyBytes).decrypt(all);
      }
      return Buffer.from(plain);
    },
  };
}

module.exports = { createCipheriv, createDecipheriv };
