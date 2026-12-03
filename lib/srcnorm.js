'use strict';
/**
 * 提交前去重的「二级指纹」（A2）。
 *
 * 一级指纹（memory.hashSource）只去空白：加一行注释/改个变量名就当成新版本。
 * 这里做保守归一化，只吃掉"语义等价"的改动：
 *   · 去注释（字符串/字符字面量里的内容不动）；
 *   · 只重命名**局部变量**（由 int/char/…/auto 等类型关键字声明出来的名字）；
 *   · 成员名（.x / ->x / ::x）、函数调用（名字后跟 `(`）、关键字、字面量全部原样。
 *
 * ★ 不归一数字/字符串：`100 → 200`、`"AC" → "WA"` 是真实的逻辑/输出变化，
 *   归一掉会把"改对了的版本"误判成重复提交（jscpd/PyReprism 归一字面量是为了
 *   克隆检测，不是为了判断"能不能跳过这次提交"）。
 */
const KEYWORDS = new Set([
  'alignas', 'alignof', 'and', 'auto', 'bool', 'break', 'case', 'catch', 'char', 'class', 'const',
  'constexpr', 'continue', 'default', 'delete', 'do', 'double', 'else', 'enum', 'explicit', 'extern',
  'false', 'float', 'for', 'friend', 'goto', 'if', 'inline', 'int', 'long', 'mutable', 'namespace',
  'new', 'noexcept', 'not', 'nullptr', 'operator', 'or', 'private', 'protected', 'public', 'register',
  'return', 'short', 'signed', 'sizeof', 'static', 'static_cast', 'struct', 'switch', 'template',
  'this', 'throw', 'true', 'try', 'typedef', 'typename', 'union', 'unsigned', 'using', 'virtual',
  'void', 'volatile', 'while', 'size_t', 'string', 'int64_t', 'uint64_t', 'int32_t', 'uint32_t',
]);
const TYPE_WORDS = new Set([
  'int', 'char', 'short', 'long', 'float', 'double', 'bool', 'unsigned', 'signed', 'auto',
  'size_t', 'int64_t', 'uint64_t', 'int32_t', 'uint32_t', 'void',
]);

/** 去注释：字符串/字符字面量原样保留（避免把 "http://" 当注释切掉） */
function stripComments(src) {
  const s = String(src || '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (c === '"' || c === "'") {
      const quote = c;
      out += c; i++;
      while (i < s.length) {
        out += s[i];
        if (s[i] === '\\') { out += s[i + 1] || ''; i += 2; continue; }
        if (s[i] === quote) break;
        i++;
      }
      continue;
    }
    if (c === '/' && n === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i++; continue; }
    out += c;
  }
  return out;
}

function tokenize(src) {
  const toks = [];
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") {
      const q = c; let j = i + 1;
      while (j < src.length) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === q) { j++; break; }
        j++;
      }
      toks.push({ k: 'lit', v: src.slice(i, j) }); i = j; continue;
    }
    const id = /^[A-Za-z_]\w*/.exec(src.slice(i));
    if (id) { toks.push({ k: 'id', v: id[0] }); i += id[0].length; continue; }
    const num = /^\d[\w.]*/.exec(src.slice(i));
    if (num) { toks.push({ k: 'num', v: num[0] }); i += num[0].length; continue; }
    if (c === '-' && src[i + 1] === '>') { toks.push({ k: 'p', v: '->' }); i += 2; continue; }
    if (c === ':' && src[i + 1] === ':') { toks.push({ k: 'p', v: '::' }); i += 2; continue; }
    toks.push({ k: 'p', v: c }); i++;
  }
  return toks;
}

/** 找出"由类型关键字声明出来的局部变量"（保守：只认 `T x` / `T *x` / `T &x` / `T a, b`） */
function collectLocals(toks) {
  const locals = new Set();
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].k !== 'id' || !TYPE_WORDS.has(toks[i].v)) continue;
    let j = i + 1;
    while (j < toks.length) {
      const t = toks[j];
      if (t.k === 'p' && (t.v === '*' || t.v === '&')) { j++; continue; }
      if (t.k === 'id') {
        locals.add(t.v);
        j++;
        // 跳到这个声明结束：遇到 ; ) 或 = 就停；遇到 , 继续下一个声明符
        while (j < toks.length) {
          const u = toks[j];
          if (u.k === 'p' && (u.v === ';' || u.v === ')' || u.v === '=' || u.v === '{' || u.v === '[')) break;
          if (u.k === 'p' && u.v === ',') { j++; break; }
          j++;
        }
        if (j < toks.length && toks[j].k === 'p' && toks[j].v === ',') { j++; continue; }
        break;
      }
      break;
    }
  }
  return locals;
}

/** 归一化：去注释 + 局部变量重命名；其余（成员/函数/关键字/字面量）原样 */
function normalizeSource(src) {
  const text = stripComments(src);
  // 预处理行原样保留（宏/头文件里的名字不参与重命名）
  const lines = text.split(/\r?\n/);
  const kept = lines.map(ln => (/^\s*#/.test(ln) ? ln.trim() : null));
  const nonPre = lines.map((ln, i) => (kept[i] == null ? ln : '')).join('\n');
  const toks = tokenize(nonPre);
  const locals = collectLocals(toks);
  const map = new Map();
  let seq = 0;
  const out = toks.map((t, idx) => {
    if (t.k !== 'id') return t.v;
    const prev = toks[idx - 1];
    const next = toks[idx + 1];
    const isMember = prev && prev.k === 'p' && (prev.v === '.' || prev.v === '->' || prev.v === '::');
    const isCall = next && next.k === 'p' && next.v === '(';
    if (KEYWORDS.has(t.v) || isMember || isCall || !locals.has(t.v)) return t.v;
    if (!map.has(t.v)) map.set(t.v, `L${++seq}`);
    return map.get(t.v);
  }).join(' ');
  // 预处理行按原顺序插回（它们通常在最前面，顺序对指纹不敏感）
  const pre = kept.filter(x => x != null).join('\n');
  return pre ? `${pre}\n${out}` : out;
}

/** 二级指纹（与 memory.hashSource 同款 FNV，但输入已归一化） */
function hashNorm(src) {
  const s = normalizeSource(src).replace(/\s+/g, '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

module.exports = { stripComments, normalizeSource, hashNorm };
