'use strict';
/**
 * 校验器描述符（P0：从 solveWithLlm 里原样搬出来，行为不变）。
 *
 * 每个描述符带两个元数据：
 *   tier  —— 'proof' | 'fact' | 'guess'（证据强度）
 *   class —— 仅 fact：'assemble'（拼不出提交物）| 'wellformed'（已拼出、形态可疑）
 * P0 阶段这两个字段只被记录/测试使用；裁决仍是"首个失败即重做"。
 *
 * 依赖由 buildValidators(deps) 注入，避免这个模块反向 require ojcore（否则循环依赖，
 * 也打包不进浏览器）。
 */
const { TIER, CLASS } = require('./types');
const { missingFuncDefs, looksLikeStub } = require('../llm');

function buildValidators(deps) {
  // P1：proof（Test Run）已移到 lib/verify/ojport.js，这里只留静态校验
  const { isFill, isFunction, braceDeltaOf = () => 0 } = deps;
  const VALIDATORS = [];

  // V0 函数提交模式却写了 main()：模板自带 main，会重定义 → 拦下
  if (isFunction) VALIDATORS.push({
    id: '函数模式含main',
    tier: TIER.FACT,
    class: CLASS.WELLFORMED,
    check(c) {
      return /\bint\s+main\s*\(/.test(c.source || '')
        ? { phase: 'refill', diagnosis: '函数提交模式：模型输出了 main()（模板自带 main，会重定义），请只输出函数定义本身。', emit: {} }
        : null;
    },
  });

  // V1 填空格式：没给标记 / 段数不符 → 拼不出/不确信拼装（assemble）；空段/段内混标记 → 形态可疑
  if (isFill) VALIDATORS.push({
    id: '填空格式',
    tier: TIER.FACT,
    class: CLASS.ASSEMBLE,
    check(c) {
      const fillProto = c.fillProto || { blanks: 0, token: '//pdsu-c1' };
      const parsed = c.parsed;
      const raw = String(c.res.text || c.res.code || '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (!parsed || !parsed.ok || !parsed.parts.size) {
        return {
          phase: 'refill', class: CLASS.ASSEMBLE,
          diagnosis: [
            (parsed && parsed.error) || '没有成对的空位标记（既没有站点标记，也没有 // >>>cN 片段）。',
            raw ? `你上一次的输出（前 300 字）：${raw}\n↑ 这段里没有任何空位标记，所以整段被拒收。` : '',
            `这道题只收 ${fillProto.blanks} 个空位里的代码。在模板里找每处标记 ${fillProto.token}，只填标记之间：`,
            `    ${fillProto.token}\n    空位代码\n    ${fillProto.token}`,
            '不要输出 #include、using namespace、int main()，也不要把模板里原有的函数/代码抄回来。',
          ].filter(Boolean).join('\n'),
          emit: { missing: [], preview: raw },
        };
      }
      const realBlanks = fillProto.blanks || 0;
      if (realBlanks > 0 && parsed.parts.size !== realBlanks) {
        return {
          phase: 'refill', class: CLASS.ASSEMBLE,
          diagnosis: `模板里有 ${realBlanks} 个空位（成对的 ${fillProto.token} 标记），你给了 ${parsed.parts.size} 段。请按标记顺序，不多不少正好 ${realBlanks} 段，每段：\n    ${fillProto.token}\n    该空位的代码\n    ${fillProto.token}`,
          emit: { missing: [], reason: `题面 ${realBlanks} 个空位，你给了 ${parsed.parts.size} 段` },
        };
      }
      // ★ 2026-11-22：空段 / 段内混标记 —— 以前能穿透全部校验直接交上去判 CE。
      const emptySegs = [...(parsed.parts || new Map())]
        .filter(([, v]) => !String(v || '').trim())
        .map(([k]) => `c${k}`);
      if (emptySegs.length) {
        return {
          phase: 'refill', class: CLASS.WELLFORMED,
          diagnosis: `这些空位没有填任何代码：${emptySegs.join('、')}。每个标记对之间必须写上该空位的实现代码，只交空标记服务端拼出来必是编译错误。`,
          emit: { missing: emptySegs },
        };
      }
      const mkInBody = [...(parsed.parts || new Map())]
        .filter(([, v]) => /(?:^|\n)\s*(?:\/\/|\/\*)\s*[\w.-]*-c\d+\s*(?:\*\/)?\s*(?=\n|$)/.test(String(v || '')))
        .map(([k]) => `c${k}`);
      if (mkInBody.length) {
        return {
          phase: 'refill', class: CLASS.WELLFORMED,
          diagnosis: `这些空位的内容里混进了标记行：${mkInBody.join('、')}。标记只是空位的边界，内容里不要再写 ${fillProto.token}（写了会标记翻倍、空位切错位），只写代码本身。`,
          emit: { missing: mkInBody },
        };
      }
      return null;
    },
  });

  // V2 模板调用了但没定义的函数：空位要写完整函数定义（猜测：正则+白名单）
  if (isFill) VALIDATORS.push({
    id: '缺函数定义',
    tier: TIER.GUESS,
    check(c) {
      const missing = missingFuncDefs(c.tplForCheck, c.source || '');
      if (!missing.length) return null;
      return {
        phase: 'refill',
        diagnosis: [
          `题面模板（或 main 里）调用了这些函数，但整份模板都没有定义：${missing.join('、')}。`,
          '这说明本次空位要填的是完整的函数定义，不能只写函数体里的语句。',
          '必须带上：返回类型 + 函数名 + 参数表 + 大括号，形如',
          '    bool Judge(char a[], SqStack &S)',
          '    {',
          '        ... 函数体 ...',
          '    }',
        ].join('\n'),
        emit: { missing, preview: (c.source || '').slice(0, 200) },
      };
    },
  });

  // V3 每段空位花括号自身配平（确定性算术）
  if (isFill) VALIDATORS.push({
    id: '花括号配平',
    tier: TIER.FACT,
    class: CLASS.WELLFORMED,
    check(c) {
      const bad = [];
      for (const [idx, body] of (c.parts || new Map())) {
        const d = braceDeltaOf(body);
        if (d !== 0) bad.push(`第 ${idx} 段（{ 比 } ${d > 0 ? '多' : '少'} ${Math.abs(d)} 个）`);
      }
      if (!bad.length) return null;
      return {
        phase: 'brace-retry', failPhase: 'brace-fail',
        diagnosis: [
          `以下空位的花括号没有配平：${bad.join('；')}。`,
          '模板在每个空位后面自带一个闭合 }，所以你写的 { 和 } 必须自己一一对上：',
          '多写一个 { 会吃掉模板的 }，少写一个 } 会提前闭合外层函数，编译器都会报"函数体不闭合"。',
          '请逐段检查括号（注意 if/for/while 的 { 都要有对应的 }），修正后重新输出全部空位。',
        ].join('\n'),
        emit: { detail: bad.join('；') },
      };
    },
  });

  // V4 源码为空：所有模式通用 → 没有可提交对象
  VALIDATORS.push({
    id: '源码为空',
    tier: TIER.FACT,
    class: CLASS.ASSEMBLE,
    check(c) {
      if (String(c.source || '').trim()) return null;
      return {
        phase: 'refill',
        diagnosis: isFill
          ? '拼装后没有有效内容：片段全是模板内容（#include / main / 原有函数），请只输出空位标记之间该填的代码。'
          : (isFunction
            ? '函数提交模式：没有拿到函数定义，请输出完整的函数定义（不要带 main / #include）。'
            : '模型没有返回可用代码，请输出完整可编译的 C++ 源码。'),
        emit: { missing: [], reason: '源码为空' },
      };
    },
  });

  // V5 空壳输出（猜测：模式匹配）
  VALIDATORS.push({
    id: '空壳代码',
    tier: TIER.GUESS,
    check(c) {
      const stub = looksLikeStub(c.source || '');
      if (!stub) return null;
      return {
        phase: 'stub-retry',
        diagnosis: `输出疑似空壳：${stub}。请写出真正的解题思路与实现，不要用占位输出糊弄。`,
        emit: {},
      };
    },
  });

  return VALIDATORS;
}

module.exports = { buildValidators };
