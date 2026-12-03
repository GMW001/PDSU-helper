'use strict';
/**
 * 提交形式自动识别自测（2026-11）
 * 覆盖：启发式三种模式 / LLM 分类 JSON 解析 / analyzeSubmissionFormat 两级联动 / solveWithLlm 三模式全流程（假模型离线跑）
 */
const assert = require('assert');
const llm = require('../lib/llm.js');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
async function ok(name, fn) {
  try { await fn(); pass++; console.log('PASS | ' + name); }
  catch (e) { fail++; console.log('FAIL | ' + name + ' | ' + (e && e.message)); }
}

const FULL_STMT = [
  '题目描述', '输入两个整数 a、b，输出它们的和。',
  '输入描述：一行两个整数。', '输出描述：输出一个整数。',
  '样例输入：1 2', '样例输出：3',
].join('\n');

const FILL_STMT = [
  '题目描述：将单链表逆序。', '已经更新为//hustoj-c1类型，你应该提交',
  'int Reverse_L(linkList &L){', '//hustoj-c1', '//hustoj-c1', '}',
].join('\n');

const FUNC_STMT = [
  '题目描述：实现加法函数。', '提交说明：只需提交 add 函数本身，不需要包含 main 函数，系统会自动提供 main。',
  'int add(int a, int b);',
].join('\n');

const AMBIG_STMT = [
  '题目描述：组合提交代码，完成以下代码段，使链表能正确输出。',
  '模板如下：', 'void printAll(){', '  /* 待填 */', '}',
].join('\n');

/** 假模型：按 system 区分分类调用与生成调用 */
function fakeLlm({ classify, generate }) {
  return {
    baseUrl: 'http://x', model: 'fake',
    chat: async ({ system }) => {
      if (String(system).includes('OJ 提交格式分析器')) return { text: classify, usage: null };
      return { text: generate, code: llm.extractCode(generate) || generate, usage: null };
    },
  };
}

(async () => {
  // ── 启发式 ──
  await ok('启发式：完整程序题 → full（confident）', async () => {
    const h = llm.heuristicSubmitMode(FULL_STMT);
    assert.strictEqual(h.mode, 'full'); assert.strictEqual(h.confident, true);
  });
  await ok('启发式：带标记题 → fill + 识别标记', async () => {
    const h = llm.heuristicSubmitMode(FILL_STMT);
    assert.strictEqual(h.mode, 'fill'); assert.strictEqual(h.blanks, 1);
    assert.strictEqual(h.protocol.token, '//hustoj-c1');
  });
  await ok('启发式：只需提交函数 → function（拿不准，需 AI 复核）', async () => {
    const h = llm.heuristicSubmitMode(FUNC_STMT);
    assert.strictEqual(h.mode, 'function'); assert.strictEqual(h.confident, false);
  });
  await ok('题面说填空但模板/题面里没有标记 → unresolved（不猜、不硬编码默认标记）', async () => {
    const h = llm.heuristicSubmitMode(AMBIG_STMT);
    assert.strictEqual(h.mode, 'unresolved'); assert.strictEqual(h.confident, false);
    assert.strictEqual(h.protocol, null);
  });
  await ok('站点换了标记 → 直接从模板精确识别，无需新增任何规则', async () => {
    const tpl = ['#include<iostream>', 'int main(){', '//xyz-c1', '//xyz-c1', '}'].join('\n');
    const h = llm.heuristicSubmitMode('题目描述：组合提交代码', tpl);
    assert.strictEqual(h.mode, 'fill');
    assert.strictEqual(h.protocol.token, '//xyz-c1');
    assert.strictEqual(h.protocol.blanks, 1);
    assert.strictEqual(h.via, 'template');
  });

  // ── 分类回答解析 ──
  await ok('parseFormatClassify：带围栏的 JSON 也能解析', async () => {
    const c = llm.parseFormatClassify('```json\n{"mode":"function","blanks":0,"marker":"","reason":"题面要求只交函数"}\n```');
    assert.strictEqual(c.mode, 'function'); assert.strictEqual(c.reason.includes('函数'), true);
  });
  await ok('parseFormatClassify：垃圾输入返回 null', async () => {
    assert.strictEqual(llm.parseFormatClassify('这是一段废话'), null);
    assert.strictEqual(llm.parseFormatClassify('{"mode":"xxx"}'), null);
  });
  await ok('parseFormatClassify：fill 但没报 blanks → 至少 1', async () => {
    const c = llm.parseFormatClassify('{"mode":"fill","blanks":0,"marker":"//pdsu-c1"}');
    assert.strictEqual(c.blanks, 1);
  });

  // ── 两级联动 ──
  await ok('analyzeSubmissionFormat：启发式拿得准时不调模型', async () => {
    let called = 0;
    const fake = { baseUrl: 'http://x', model: 'fake', chat: async () => { called++; return { text: '{}' }; } };
    const a = await llm.analyzeSubmissionFormat(FULL_STMT, { llmClient: fake });
    assert.strictEqual(a.mode, 'full'); assert.strictEqual(called, 0);
  });
  await ok('analyzeSubmissionFormat：拿不准时调模型，模型说 function → function', async () => {
    const a = await llm.analyzeSubmissionFormat(FUNC_STMT, {
      llmClient: { baseUrl: 'http://x', model: 'fake', chat: async () => ({ text: '{"mode":"function","blanks":0,"marker":""}' }) },
    });
    assert.strictEqual(a.mode, 'function'); assert.strictEqual(a.via, 'llm');
  });
  await ok('analyzeSubmissionFormat：模板里有真实标记 → 精确构造协议，不采信模型编的 marker/空位数', async () => {
    const st = '组合提交代码，补全下列程序。';
    const tpl = ['#include<iostream>', 'int main(){', '//zzz-c1', '//zzz-c1', '}'].join('\n');
    const a = await llm.analyzeSubmissionFormat(st, {
      template: tpl,
      llmClient: { baseUrl: 'http://x', model: 'fake', chat: async () => ({ text: '{"mode":"fill","blanks":9,"marker":"//pdsu-c1"}' }) },
    });
    assert.strictEqual(a.mode, 'fill');
    assert.strictEqual(a.via, 'template');
    assert.strictEqual(a.protocol.token, '//zzz-c1');
    assert.strictEqual(a.protocol.blanks, 1);
    assert.strictEqual(typeof a.protocol.render, 'function');
  });
  await ok('analyzeSubmissionFormat：模型凭空编一个题面里没有的 marker → unresolved', async () => {
    const st = '组合提交代码，补全下列程序。void work(){\n  /* 待填 */\n}';
    const a = await llm.analyzeSubmissionFormat(st, {
      llmClient: { baseUrl: 'http://x', model: 'fake', chat: async () => ({ text: '{"mode":"fill","blanks":2,"marker":"//xyz-c1"}' }) },
    });
    assert.strictEqual(a.mode, 'unresolved');
    assert.strictEqual(a.protocol, null);
  });
  await ok('analyzeSubmissionFormat：模型把中文占位注释当标记 → unresolved，绝不退回默认标记', async () => {
    const st = '题目描述：组合提交代码，完成下列程序。\nvoid work(){\n  /* 这里请补充 */\n}';
    const a = await llm.analyzeSubmissionFormat(st, {
      llmClient: {
        baseUrl: 'http://x', model: 'fake',
        chat: async () => ({ text: '{"mode":"fill","blanks":2,"marker":"/* 这里请补充 */"}' }),
      },
    });
    assert.strictEqual(a.mode, 'unresolved');
    assert.strictEqual(a.protocol, null);
  });
  await ok('analyzeSubmissionFormat：模型挂了 → 回退启发式', async () => {
    const a = await llm.analyzeSubmissionFormat(FUNC_STMT, {
      llmClient: { baseUrl: 'http://x', model: 'fake', chat: async () => { throw new Error('network'); } },
    });
    assert.strictEqual(a.mode, 'function');
    assert.ok(a.via.includes('heuristic'));
  });

  // ── solveWithLlm 三模式全流程（假模型）──
  const baseCtx = { statementMode: 'manual', shouldStop: () => false };

  await ok('solveWithLlm：full 模式 → 原样源码 + submitRaw', async () => {
    const r = await core.solveWithLlm({ label: 'A', pid: 0 }, Object.assign({}, baseCtx, {
      manualStatement: FULL_STMT,
      llmClient: fakeLlm({ classify: '{}', generate: '```cpp\n#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b<<std::endl;return 0;}\n```' }),
    }));
    assert.ok(/int\s+main/.test(r.source));
    assert.strictEqual(r.meta.submitMode, 'full');
    assert.strictEqual(r.meta.submitRaw, true);
    assert.ok(!/pdsu/.test(r.source));
  });

  await ok('solveWithLlm：function 模式 → 只留函数体 + submitRaw', async () => {
    const r = await core.solveWithLlm({ label: 'A', pid: 0 }, Object.assign({}, baseCtx, {
      manualStatement: FUNC_STMT,
      llmClient: fakeLlm({
        classify: '{"mode":"function","blanks":0,"marker":""}',
        generate: '```cpp\n#include <iostream>\nusing namespace std;\nint add(int a, int b){\n  return a + b;\n}\n```',
      }),
    }));
    assert.ok(/int\s+add\(int a, int b\)/.test(r.source));
    assert.ok(!/#\s*include/.test(r.source));
    assert.ok(!/using\s+namespace/.test(r.source));
    assert.strictEqual(r.meta.submitMode, 'function');
    assert.strictEqual(r.meta.submitRaw, true);
  });

  await ok('solveWithLlm：function 模式输出 main → 拦下不提交', async () => {
    let threw = false;
    try {
      await core.solveWithLlm({ label: 'A', pid: 0 }, Object.assign({}, baseCtx, {
        manualStatement: FUNC_STMT,
        llmClient: fakeLlm({
          classify: '{"mode":"function","blanks":0,"marker":""}',
          generate: '```cpp\nint main(){ return 0; }\n```',
        }),
      }));
    } catch (e) { threw = /main/.test(e.message); }
    assert.ok(threw);
  });

  await ok('solveWithLlm：fill 模式 → 用题面真实标记拼装', async () => {
    const r = await core.solveWithLlm({ label: 'A', pid: 0 }, Object.assign({}, baseCtx, {
      manualStatement: FILL_STMT,
      llmClient: fakeLlm({
        classify: '{}',
        generate: '// >>> c1\nLNode *p = L->next, *q;\nL->next = NULL;\nwhile(p){ q=p->next; p->next=L->next; L->next=p; p=q; }\n// <<< c1',
      }),
    }));
    assert.ok(r.source.includes('//hustoj-c1'));
    assert.ok(!/pdsu/.test(r.source));
    assert.strictEqual(r.meta.submitMode, 'fill');
    assert.strictEqual(r.meta.submitRaw, false);
  });

  await ok('fillifySource：none 模式不包标记（完整程序原样提交）', async () => {
    const src = '#include <iostream>\nint main(){return 0;}';
    const r = core.fillifySource(src, 'none');
    assert.strictEqual(r.source, src);
    assert.strictEqual(r.wrapped, false);
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
