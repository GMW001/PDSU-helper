'use strict';
/**
 * 「题面明说只交填空，模型却交了整份程序」的端到端自测（离线，不联网、不提交）。
 *
 * 复现用户 2026-11-04 遇到的现场，题面第一行就写着：
 *   组合提交代码，仅需要提交代码填空，不要把所有的都提交了
 *   已经更新为//pdsu-c1类型，你应该提交 //pdsu-c1 … //pdsu-c1 形如此类。
 * 模型仍然把 #include/main 的整份程序交了上去。
 *
 * 期望：
 *   ① 启发式直接判 fill（不再把"怎么交"甩给模型分类）；
 *   ② 模型第一次交整份程序时被拦下重问（refill），不产生提交；
 *   ③ 第二次只填空位后，最终提交体**只有** 标记+空位代码+标记，没有 include/main；
 *   ④ 固定标记（同一 token 成对）能数出正确空位数；题面里的"示例"不干扰计数；
 *   ⑤ 模型把整份模板抄回来时，模板原有内容会被丢弃，不会当空位提交。
 *
 * 用法：node _探针/fill-hint-e2e.js
 */
const L = require('../lib/llm.js');
const core = require('../lib/ojcore.js');

let ok = 0, bad = 0;
const t = (name, cond, extra) => {
  if (cond) { ok++; console.log('  PASS  ' + name); }
  else { bad++; console.log('  FAIL  ' + name + (extra ? '  → ' + String(extra).replace(/\s+/g, ' ').slice(0, 300) : '')); }
};
const sep = s => console.log('─'.repeat(64) + (s ? ' ' + s : ''));

// ── 用户给的那段题面（示例标记 + 真模板混在一起，和线上一样）──
const STMT = [
  '组合提交代码，仅需要提交代码填空，不要把所有的都提交了',
  '已经更新为//pdsu-c1类型，你应该提交',
  '//pdsu-c1',
  '//pdsu-c1',
  '形如此类。',
  '',
  '题目描述：读入 n，输出 1+2+...+n。',
  '输入格式：一个整数 n（1<=n<=100）',
  '输出格式：一个整数，表示和',
  '样例输入',
  '5',
  '样例输出',
  '15',
  '',
  '代码模板：',
  '#include <stdio.h>',
  'int main()',
  '{',
  '    int n, s = 0;',
  '    scanf("%d", &n);',
  '//pdsu-c1',
  '//pdsu-c1',
  '    printf("%d\\n", s);',
  '    return 0;',
  '}',
].join('\n');

// 服务端真正拼装用的模板（<pre> 那份，只有一对标记）
const TPL = [
  '#include <stdio.h>',
  'int main()',
  '{',
  '    int n, s = 0;',
  '    scanf("%d", &n);',
  '//pdsu-c1',
  '//pdsu-c1',
  '    printf("%d\\n", s);',
  '    return 0;',
  '}',
].join('\n');

// 模型第一次的"翻车输出"：整份程序（含 include/main）
const BAD_ANS = TPL;

// 模型第二次的正确输出：只有空位里的代码
const GOOD_ANS = [
  '//pdsu-c1',
  'for (int i = 1; i <= n; i++) s += i;',
  '//pdsu-c1',
].join('\n');

(async () => {
  // ───────── ① 识别层 ─────────
  sep('① 题面识别');
  t('strongFillHint 命中"不要把所有的都提交"', L.strongFillHint(STMT) === true);
  const h = L.heuristicSubmitMode(STMT, TPL);
  t('启发式直接判 fill', h.mode === 'fill', h.mode);
  t('启发式采纳模板空位数 1（不被题面示例算成 2）', h.blanks === 1, h.blanks);
  t('标记是题面的 //pdsu-c1', h.protocol && h.protocol.token === '//pdsu-c1', h.protocol && h.protocol.token);

  // 模型说 full 也不能推翻：这里启发式已经确定，压根不该问
  let asked = 0;
  const strongLlm = {
    baseUrl: 'http://fake', model: 'fake',
    chat: async () => { asked++; return { text: '{"mode":"full","blanks":0,"marker":"","reason":"看起来像普通题"}' }; },
  };
  const fmt = await L.analyzeSubmissionFormat(STMT, { llmClient: strongLlm, template: TPL });
  t('模型答 full 被否决，仍是 fill', fmt.mode === 'fill', fmt.mode);
  t('这种题根本不问模型（省一次调用、也不会被带偏）', asked === 0, `asked=${asked}`);

  // 反例：题面明说"只交填空"但模板/题面里一个标记都没有 → 契约读不到，
  //       不再用中文措辞否决模型、也不硬编码 //pdsu-c1，直接跳过本题。
  const BARE = '组合提交代码，仅需要提交代码填空，不要把所有的都提交了。\n题目描述：求 n 的阶乘。';
  const fmt2 = await L.analyzeSubmissionFormat(BARE, {
    llmClient: { baseUrl: 'http://f', model: 'f', chat: async () => ({ text: '{"mode":"full","blanks":0,"marker":"","reason":"没看到模板"}' }) },
  });
  t('模型答 full 但无标记 → unresolved（跳过，不硬猜）', fmt2.mode === 'unresolved', fmt2.mode);
  t('跳过原因写进了 via', /no-contract/.test(String(fmt2.via)), fmt2.via);

  // 固定标记：同一 token 成对出现 3 次 → 3 个空位
  sep('② 固定标记的成对计数');
  const tpl3 = ['#include <stdio.h>', 'int main(){']
    .concat(Array(3).fill(['//pdsu-c1', '//pdsu-c1']).flat())
    .concat(['}']).join('\n');
  const p3 = L.detectFillProtocol(tpl3, { pairs: true });
  t('模板里 3 对同名标记 → blanks=3', p3.blanks === 3, p3.blanks);
  t('固定标记 render 恒为同一个 token',
    p3.render(1) === '//pdsu-c1' && p3.render(3) === '//pdsu-c1', p3.render(3));
  t('正文里带示例时按编号算（不误判成 2）', L.detectFillProtocol(STMT).blanks === 1,
    L.detectFillProtocol(STMT).blanks);

  // ───────── ③ 解析层：模型抄整份模板 ─────────
  sep('③ 模型把整份模板抄回来');
  // 固定标记多空位：试跑程序要各自就位，不能互相覆盖
  const tplPair2 = ['int main(){', '//pdsu-c1', '//pdsu-c1', '//pdsu-c1', '//pdsu-c1', '}'].join('\n');
  const pp2 = L.detectFillProtocol(tplPair2, { pairs: true });
  const composed = L.composeFullProgram(tplPair2, new Map([['1', 'A();'], ['2', 'B();']]), pp2);
  t('固定标记两段合成各自就位（不互相覆盖）', /A\(\);[\s\S]*B\(\);/.test(composed), composed);
  t('合成程序保留两对标记（不影响编译）', (composed.match(/\/\/pdsu-c1/g) || []).length === 4);
  const echoed = L.parseFillAnswer(TPL, 1, TPL);
  t('整份模板被识别为空（模板内容不当空位）', !echoed.parts.size || !echoed.ok,
    JSON.stringify([...(echoed.parts || new Map()).entries()]));
  const badParse = L.parseFillAnswer(BAD_ANS, 1, TPL);
  t('完整程序（含 include/main）判不合格', badParse.ok === false, JSON.stringify(badParse.error));

  // ───────── ④ 提示词 ─────────
  sep('④ 提示词');
  const up = L.buildFillUserPrompt({ statement: STMT, label: 'A', pid: 0, cid: 3261 });
  t('提示词把题面原话单独列出', /不要把所有的都提交了/.test(up));
  t('提示词给了真实标记的示例', (up.match(/\/\/pdsu-c1/g) || []).length >= 2);
  t('提示词明确"不要交整份程序"', /不要把整份程序|不要交整份程序/.test(up));
  const up2 = L.buildFillUserPrompt({ statement: STMT, label: 'A', pid: 0, cid: 3261, template: TPL });
  t('提示词附上了服务端真正拼装用的模板',
    /服务端真正拼装用的模板/.test(up2) && up2.includes('scanf("%d", &n);'));
  t('提示词标注了"标记之外都是已有代码，不要抄"', /一个字都不要抄/.test(up2));

  // ───────── ⑤ 端到端：第一次交整份程序 → 被拦下重问 ─────────
  sep('⑤ solveWithLlm 端到端（假模型，离线）');
  let call = 0;
  const seenUser = [];
  const fakeLlm = {
    baseUrl: 'http://fake', model: 'fake-model',
    async chat(req) {
      seenUser.push(req.user || '');
      const text = call++ === 0 ? BAD_ANS : GOOD_ANS;
      return { text, code: text, usage: {}, finishReason: 'stop' };
    },
    async chatStream(req, onDelta) {
      const r = await this.chat(req);
      if (onDelta) onDelta(r.text);
      return r;
    },
  };
  const events = [];
  const emit = (name, payload) => events.push({ name, payload });

  const res = await core.solveWithLlm(
    { label: 'A', pid: 0, scope: 'contest' },
    {
      client: null, llmClient: fakeLlm, emit,
      statementMode: 'manual', manualStatement: STMT,
      selfCheck: false,          // 这里只验"整份程序被拦下"这条链路
    }
  );

  t('模型被问了 2 次（第一次不合格 → 重问）', call === 2, `call=${call}`);
  const refill = events.find(e => e.name === 'solve' && e.payload && e.payload.phase === 'refill');
  t('触发了 refill 事件', !!refill, refill && refill.payload.reason);
  t('重问提示词点明了"只交空位/不要交整份程序"',
    seenUser[1] && /只交空位|不要交整份程序|只收/.test(seenUser[1]),
    seenUser[1] ? seenUser[1].slice(-300) : '(无)');
  t('最终提交体不含 #include', !/#\s*include/.test(res.source), res.source.slice(0, 120));
  t('最终提交体不含 main()', !/int\s+main/.test(res.source), res.source.slice(0, 120));
  t('最终提交体含空位代码', /for\s*\(int\s+i\s*=\s*1/.test(res.source), res.source.slice(0, 160));
  t('最终提交体标记正好一对', (res.source.match(/\/\/pdsu-c1/g) || []).length === 2,
    (res.source.match(/\/\/pdsu-c1/g) || []).length);
  t('meta.isFill 为 true', res.meta && res.meta.isFill === true);
  t('meta.submitRaw 为 false（提交时要包标记）', res.meta && res.meta.submitRaw === false);

  sep('最终提交体');
  console.log(res.source);
  sep();
  console.log(`${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ ' + (e.stack || e)); process.exit(1); });
