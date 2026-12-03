'use strict';
/**
 * 「提交前拦编译错误」的端到端自测（不联网、不提交）。
 *
 * 用假模型复现 cid=3145 J 题（problem 2973）的真实翻车现场：
 *   第 1 次回答：只给函数体语句（就是线上那次 CE 的输出）
 *   第 2 次回答：给了完整 bool Judge(...) 定义
 *
 * 期望：
 *   ① 第一次拼出来的东西被 missingFuncDefs 判定「缺 Judge 定义」；
 *   ② 工具自动带着点名提示重问一次（emit 'refill'，missing=['Judge']）；
 *   ③ 第二次拼装保留整个函数定义，最终源码里有 `bool Judge(`；
 *   ④ 重问提示词里确实提到了 Judge 与「完整函数定义」。
 *
 * 用法：node _探针/refill-e2e.js
 */
const fs = require('fs');
const path = require('path');
const core = require('../lib/ojcore.js');
const L = require('../lib/llm.js');

let ok = 0, bad = 0;
const t = (name, cond, extra) => {
  if (cond) { ok++; console.log('  PASS  ' + name); }
  else { bad++; console.log('  FAIL  ' + name + (extra ? '  → ' + String(extra).slice(0, 300) : '')); }
};

const TPL_J = fs.readFileSync(path.join(__dirname, 'tpl-J-3145p9.txt'), 'utf8');

// 线上那次「编译错误」的原始输出：只有函数体语句
const ANS1 = [
  '// >>> c1',
  'int i=0;',
  "while(a[i]!='\\0'){",
  "    if(a[i]=='I'){",
  '        Push(S);',
  "    }else if(a[i]=='O'){",
  '        if(IsEmpty(S)) return false;',
  '        Pop(S);',
  '    }else{',
  '        return false;',
  '    }',
  '    i++;',
  '}',
  'return IsEmpty(S);',
  '// <<< c1',
].join('\n');

// 修好之后应该给出的：完整函数定义
const ANS2 = [
  '// >>> c1',
  'bool Judge(char a[],SqStack &S)',
  '{',
  '    int i=0;',
  "    while(a[i]!='\\0')",
  '    {',
  "        if(a[i]=='I') Push(S);",
  "        else if(a[i]=='O')",
  '        {',
  '            if(IsEmpty(S)) return false;',
  '            Pop(S);',
  '        }',
  '        else return false;',
  '        i++;',
  '    }',
  '    return IsEmpty(S);',
  '}',
  '// <<< c1',
].join('\n');

// 假模型：按调用顺序依次吐 ANS1、ANS2，并记下每次收到的提示词与历史
// v1.4.1 起诊断进 history（不再塞进 user），所以两个都要记
const seenUsers = [];
const seenHistory = [];
let call = 0;
const fakeLlm = {
  baseUrl: 'http://fake', model: 'fake-model',
  async chat(req) {
    seenUsers.push(req.user || '');
    seenHistory.push(Array.isArray(req.history) ? req.history : []);
    const text = call++ === 0 ? ANS1 : ANS2;
    return { text, code: text, usage: {}, finishReason: 'stop' };
  },
  async chatStream(req, onDelta) {
    const r = await this.chat(req);
    if (onDelta) onDelta(r.text);
    return r;
  },
};

(async () => {
  const events = [];
  const emit = (name, payload) => events.push({ name, payload });

  // 走真实题面（联网抓 J 题的 html → <pre> 模板），但不提交
  const sid = fs.readFileSync(path.join(__dirname, 'session.txt'), 'utf8').trim();
  const client = new core.OjClient({ base: 'http://39.106.228.241', sid, cid: 3145, retry: 1, timeoutMs: 25000 });
  const un = await core.unlockContest(client, 3145, '456');
  if (!un.ok) { console.log('✗ 解锁失败：' + (un.error || '')); process.exit(2); }

  const res = await core.solveWithLlm(
    { label: 'J', pid: 9, scope: 'contest' },
    {
      client,
      llmClient: fakeLlm,
      emit,
      statementMode: 'fetch',
      contestPassword: '456',
      selfCheck: false,          // 本用例只验 refill 链路；样例试跑由 samplecheck-e2e.js 单独测
    }
  );

  console.log('─'.repeat(64));
  t('模型被问了 2 次（第一次不合格 → 重问）', call === 2, `call=${call}`);
  const refill = events.find(e => e.name === 'solve' && e.payload && e.payload.phase === 'refill');
  t('触发了 refill 事件', !!refill);
  t('refill 点名缺 Judge', refill && Array.isArray(refill.payload.missing) && refill.payload.missing.includes('Judge'),
    refill && JSON.stringify(refill.payload.missing));
  // v1.4.1：诊断作为 user 轮进 history，第二次提问的 user 只剩题面+指引
  const h2 = seenHistory[1] || [];
  const diag2 = h2.filter(m => m && m.role === 'user' && /自动校验未通过/.test(String(m.content || '')));
  t('第二次 history 有诊断轮，点名 Judge 与「完整的函数定义」',
    diag2.length >= 1 && /Judge/.test(diag2[0].content) && /完整的函数定义/.test(diag2[0].content),
    diag2.length ? diag2[0].content.slice(0, 400) : `(无) hist=${h2.map(m => m && m.role).join(',')}`);
  t('最终源码含 bool Judge( 签名', /bool\s+Judge\s*\(/.test(res.source), res.source.slice(0, 120));
  t('最终源码含函数体', /return\s+IsEmpty\(S\)/.test(res.source));
  t('最终源码标记成对', (res.source.match(/\/\/pdsu-c1/g) || []).length === 2);
  t('meta.isFill 为 true', res.meta && res.meta.isFill === true);
  const keepdef = events.find(e => e.name === 'solve' && e.payload && e.payload.phase === 'keepdef');
  t('记录了 keepdef 事件（说明是「保留定义」路径）', !!keepdef, keepdef && JSON.stringify(keepdef.payload.kept));

  console.log('─'.repeat(64));
  console.log('最终提交体：');
  console.log(res.source);
  console.log('─'.repeat(64));
  console.log(`${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ ' + (e.stack || e)); process.exit(1); });
