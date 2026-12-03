'use strict';
/**
 * 从编译器输出里提取「未声明的符号」（A3）。
 *
 * 为什么不再猜：以前靠正则+白名单猜"哪些名字是漏定义的函数"，误报要一条条补词；
 * 编译器其实已经把答案写在 CE 里了（gcc/clang 的措辞稳定），直接读原文最可靠。
 * 白名单只保留为"拿不到 CE 时"的兜底提示。
 */
const PATTERNS = [
  /[‘'`]([A-Za-z_]\w*)[’'`]\s+was not declared in this scope/i,
  /[‘'`]([A-Za-z_]\w*)[’'`]\s+has not been declared/i,
  /unknown type name\s+[‘'`]([A-Za-z_]\w*)[’'`]/i,
  /use of undeclared identifier\s+[‘'`]([A-Za-z_]\w*)[’'`]/i,
  /[‘'`]([A-Za-z_]\w*)[’'`]\s+does not name a type/i,
  /[‘'`]([A-Za-z_]\w*)[’'`]\s+is not a member of/i,
];

/** @returns {string[]} 去重后的符号名（按出现顺序） */
function extractUndeclared(text, limit = 8) {
  const s = String(text || '');
  const out = [];
  for (const re of PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let m;
    while ((m = g.exec(s)) && out.length < limit) {
      if (!out.includes(m[1])) out.push(m[1]);
    }
  }
  return out;
}

module.exports = { extractUndeclared };
