'use strict';
/**
 * 纯 Node 生成插件图标 PNG（不依赖任何图像库）。
 * zlib 压缩 + 手写 PNG 块 CRC。画一个蓝底 + 白色 "{}"，呼应批量提交/代码。
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return (~c) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function makePng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const px = (x, y, r, g, b, a) => {
    const row = y * (size * 4 + 1) + 1;
    const off = row + x * 4;
    raw[off] = r; raw[off + 1] = g; raw[off + 2] = b; raw[off + 3] = a;
  };
  const s = size, u = s / 16;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      // 蓝色渐变背景
      const t = y / s;
      let r = Math.round(30 + 20 * t), g = Math.round(110 - 30 * t), b = Math.round(210 - 40 * t);
      // 画 "{" 与 "}"：两对竖条 + 中间尖角（简化为括号形）
      const inCurly = (x >= 3 * u && x < 4.2 * u && y > 3 * u && y < 13 * u)
        || (x >= 11.8 * u && x < 13 * u && y > 3 * u && y < 13 * u)
        || (x >= 3 * u && x < 6 * u && y >= 7.2 * u && y < 8.6 * u)
        || (x >= 10 * u && x < 13 * u && y >= 7.2 * u && y < 8.6 * u);
      if (inCurly) { r = 255; g = 255; b = 255; }
      px(x, y, r, g, b, 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return png;
}
const dir = path.join(__dirname, 'icons');
fs.mkdirSync(dir, { recursive: true });
for (const s of [16, 48, 128]) {
  const p = path.join(dir, `icon${s}.png`);
  // ★ 已有图标 = 手工资产（2026-11-19 起是 ICPC logo 裁切版），生成器只兜底不覆盖，
  //   否则每次 build:ext 都会把手工图标冲回程序生成的 "{}" 图。
  if (fs.existsSync(p)) {
    console.log(`[icon] ${p} 已存在，跳过生成（手工图标优先）`);
    continue;
  }
  fs.writeFileSync(p, makePng(s));
  console.log(`[icon] ${p} ${fs.statSync(p).size} bytes`);
}
