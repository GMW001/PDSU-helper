// 验证「点停止」能当场掐掉当前题的模型请求，而不是等下一题才生效
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? '  → ' + extra : '')); }
};

const fakeLlm = { baseUrl: 'http://llm.invalid', model: 'fake', chat: async () => ({ code: '' }), chatStream: async () => ({ code: '' }) };

async function main() {
  // 1) 停止中 → solveWithLlm 入口当场掐掉，不碰模型
  let called = 0;
  const evs = [];
  let threw = '';
  try {
    await core.solveWithLlm({ label: 'E', pid: 4 },
      { llmClient: Object.assign({}, fakeLlm, { chat: async () => { called++; return { code: 'int main(){}' }; } }),
        emit: (_t, d) => evs.push(Object.assign({ type: _t }, d)), shouldStop: () => true });
  } catch (e) { threw = String(e.message); }
  ok('入口就抛停止信号', threw.includes('__STOPPED_BY_USER__'), threw);
  ok('没有真的去调模型', called === 0, String(called));
  ok('发出 stopped 事件给界面', evs.some(e => e.type === 'stopped' && e.phase === 'generate'));

  // 2) 没停止 → 一路走到模型那边去
  const evs2 = [];
  let called2 = 0;
  try {
    // statementMode=skip 跳过抓题面，直接进模型调用，好观察中断点之后的行为
    await core.solveWithLlm({ label: 'E', pid: 4 }, {
      llmClient: Object.assign({}, fakeLlm, { chat: async () => { called2++; return { code: 'puts("0");' }; } }),
      emit: e => evs2.push(e), shouldStop: () => false, statementMode: 'skip',
    });
  } catch (e) { /* 空壳会被拦，无所谓 */ }
  // 空壳现在纳入统一校验闭环会重做多次，不再只调一次；本用例只验证「没停止就会调模型」
  ok('未停止时会调模型', called2 >= 1, String(called2));

  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error('崩溃:', e); process.exit(1); });
