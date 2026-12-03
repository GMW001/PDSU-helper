'use strict';
/**
 * _探针/test-e2e.js —— 离线端到端：mock OJ + mock LLM，真跑 runBatch 全链路
 *
 * 验证：预检 → 取题面 → 调模型生成 → 提交(base64+ace_key) → 轮询判决
 *       → 未通过则带判决反馈重新生成 → 再提交 → AC
 * 全程本地 HTTP，不碰真站点、不花钱。
 */
const http = require('http');
const assert = require('assert');
const core = require('../lib/ojcore');
const { LlmClient } = require('../lib/llm');

const log = [];
const rec = {
  submittedBodies: [],   // 每次提交的表单体
  statementRequests: [],
  llmRequests: [],       // {model, messages, stream}
  verdictsServed: [],
};

// ───────── mock OJ ─────────
// 判决剧本：pid=3 第一次 答案错误(6)，重试后 AC(4)；pid=4 直接 AC(4)
const PLAN = { 3: [6, 4], 4: [4] };
const served = { 3: 0, 4: 0 };
let nextId = 5000;
const rows = [];   // 已产生的提交行 {id, pid, result}

function statusRow({ id, pid, result }) {
  const cls = result === 4 ? 'evenrow' : 'oddrow';
  const btn = result === 4
    ? `<span class='btn btn-success' title='答案正确，请再接再厉。'>*正确</span><span class='btn-info'>1280426</span>`
    : result === 6 ? `<span class='btn btn-danger'>*答案错误</span><span class='btn-info'>50%</span>`
      : `<span class='btn btn-warning'>*等待</span>`;
  return `<tr class='${cls}'><td>${id}</td>` +
    `<td><a href='contestrank.php?cid=3071&user_id=20001234#20001234'>20001234</a></td>` +
    `<td><div class=center><a href='problem.php?cid=3071&pid=${pid}'>${String.fromCharCode(64 + pid)}</div></a></td>` +
    `<td><span class='hidden' style='display:none' result='${result}' ></span>${btn}</td>` +
    `<td class='hidden-xs'>----</td><td class='hidden-xs'>----</td><td class='hidden-xs'>----</td>` +
    `<td class='hidden-xs'>----</td><td>2026-09-30 12:00:0${served[pid] || 0}</td><td class='hidden-xs'>admin</td></tr>`;
}

const ojServer = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  const body = [];

  req.on('data', c => body.push(c));
  req.on('end', () => {
    const raw = Buffer.concat(body).toString('utf8');
    log.push(`${req.method} ${u.pathname}${u.search}`);

    // 预检：submit.php 必须 302（表示已登录）
    if (p === '/submit.php' && req.method === 'GET') {
      res.writeHead(302, { Location: '/status.php' });
      return res.end();
    }
    if (p === '/contest.php') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end('<html><body>ACM-ICPC-OJ训练营 题目列表</body></html>');
    }
    // 题面页：用与真站一致的 #problem-content 结构
    if (p === '/problem.php') {
      const pid = Number(u.searchParams.get('pid'));
      rec.statementRequests.push(req.url);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end(`<html><body><nav>导航不该进prompt XYZ_SHOULD_NOT_APPEAR</nav><div class="container">
        <div id="problem-content">
          <h2>Problem ${pid}</h2>
          <div class="title">A+B Problem</div>
          <div class="content">
            <p>输入两个整数 a 和 b，输出它们的和。</p>
            <p>数据范围：|a|,|b| &le; 10^9</p>
            <b>输入样例</b><pre>1 2</pre>
            <b>输出样例</b><pre>3</pre>
          </div>
        </div></div><footer>页脚也不该进prompt XYZ_SHOULD_NOT_APPEAR</footer></body></html>`);
    }
    if (p === '/submitpage.php') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end('<html><body>submit form placeholder</body></html>');
    }
    // 提交
    if (p === '/submit.php' && req.method === 'POST') {
      rec.submittedBodies.push(raw);
      const f = new URLSearchParams(raw);
      const pid = Number(f.get('pid'));
      const srcB64 = f.get('source') || '';
      const src = Buffer.from(srcB64, 'base64').toString('utf8');
      rec.submittedBodies[rec.submittedBodies.length - 1] = {
        pid, src, srcB64Head: srcB64.slice(0, 16),
        aceKey: f.get('ace_key') || '', language: f.get('language'), cid: f.get('cid'),
      };
      const idx = served[pid] || 0;
      const plan = PLAN[pid] || [4];
      const result = plan[Math.min(idx, plan.length - 1)];
      served[pid] = idx + 1;
      rec.verdictsServed.push({ pid, result });
      rows.unshift({ id: nextId++, pid, result });
      res.writeHead(302, { Location: '/status.php' });
      return res.end();
    }
    if (p === '/status.php') {
      const head = `<tr class='toprow'><th>提交编号</th><th>用户</th><th>问题</th><th>结果</th>` +
        `<th class='hidden-xs'>内存</th><th class='hidden-xs'>耗时</th><th class='hidden-xs'>语言</th>` +
        `<th class='hidden-xs'>代码长度</th><th>提交时间</th><th class='hidden-xs'>判题机</th></tr>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      return res.end(`<html><body><table>${head}${rows.map(statusRow).join('')}</table></body></html>`);
    }
    res.writeHead(404); res.end('not found');
  });
});

// ───────── mock LLM ─────────
// 第一次给"错的"代码（会被判 6）；带反馈的第二次给"对的"代码
const llmServer = http.createServer((req, res) => {
  const body = [];
  req.on('data', c => body.push(c));
  req.on('end', () => {
    const j = JSON.parse(Buffer.concat(body).toString('utf8'));
    rec.llmRequests.push({ model: j.model, stream: j.stream, user: j.messages[j.messages.length - 1].content, system: j.messages[0].content });
    const hasFeedback = /上一次提交判决/.test(j.messages[j.messages.length - 1].content);
    const hasStatement = /A\+B Problem/.test(j.messages[j.messages.length - 1].content);
    const code = hasFeedback
      ? '#include <cstdio>\nint main(){long long a,b;if(scanf("%lld %lld",&a,&b)!=2)return 0;printf("%lld\\n",a+b);return 0;}'
      : 'int main(){return 0;}';   // 故意错的，触发重试路径
    const answer = `思路：读入两个数求和。\n\n\`\`\`cpp\n${code}\n\`\`\`\n`;
    if (j.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      for (const piece of answer.match(/[\s\S]{1,23}/g) || []) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
      }
      // 真实服务在收尾帧里带 usage（需 stream_options.include_usage）
      if (j.stream_options && j.stream_options.include_usage) {
        res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 300, completion_tokens: 90, total_tokens: 390 } })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      choices: [{ message: { role: 'assistant', content: answer }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 300, completion_tokens: 90, total_tokens: 390 },
    }));
  });
});

(async () => {
  await new Promise(r => ojServer.listen(0, '127.0.0.1', r));
  await new Promise(r => llmServer.listen(0, '127.0.0.1', r));
  const ojBase = `http://127.0.0.1:${ojServer.address().port}`;
  const llmBase = `http://127.0.0.1:${llmServer.address().port}`;

  // 用真实的 LlmClient，但把请求打到 mock 服务
  const llmClient = new LlmClient({ baseUrl: llmBase, apiKey: 'sk-mock', model: 'mock-model', retry: 0, timeoutMs: 15000 });

  const events = [];
  const targets = [
    { label: 'C', pid: 3, statement: '' },
    { label: 'D', pid: 4, statement: '' },
  ];

  const res = await core.runBatch({
    base: ojBase, sid: 'mocksid', cid: 3071, targets,
    language: 1, sourceEncoding: 'base64',
    submitGap: 30, pollInterval: 60, timeoutSec: 15, retry: 0, cooldownMs: 1,
    autoRetry: 1,
    languageName: 'C++',
    // 源码来源：AI（带 onDelta 走流式，与界面行为一致）
    obtainSource: (t, ctx) => core.solveWithLlm(t, Object.assign({}, ctx, {
      llmClient,
      onDelta: piece => { rec.streamDeltas = (rec.streamDeltas || 0) + 1; },
    })),
  }, ev => events.push(ev));

  // ───────── 断言 ─────────
  let pass = 0, fail = 0;
  const ck = (name, fn) => {
    try { fn(); console.log(`  ✓ ${name}`); pass++; }
    catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); fail++; }
  };
  const types = events.map(e => e.type);
  const done = events.find(e => e.type === 'done');

  console.log('=== 1. 流程完整性 ===');
  ck('预检事件出现且通过', () => {
    const p = events.find(e => e.type === 'preflight');
    assert.ok(p, '无 preflight 事件');
    assert.strictEqual(p.ok, true, '预检应通过');
  });
  ck('事件顺序：预检→基线→题面→生成→提交→轮询→done', () => {
    const order = ['preflight', 'baseline', 'statement', 'solve', 'submit', 'poll', 'done'];
    let i = -1;
    for (const t of order) {
      const idx = types.indexOf(t, i + 1);
      assert.ok(idx > i, `事件 ${t} 缺失或顺序错。实际序列: ${[...new Set(types)].join(',')}`);
      i = idx;
    }
  });
  ck('两题都取到题面', () => {
    assert.strictEqual(rec.statementRequests.length >= 2, true, `题面请求只有 ${rec.statementRequests.length} 次`);
  });
  ck('题面正文进了 prompt', () => {
    assert.ok(rec.llmRequests.every(r => /A\+B Problem/.test(r.user)), '有请求没带题面');
    assert.ok(rec.llmRequests.every(r => /1 2/.test(r.user)), '样例没进 prompt');
  });
  ck('题面不许夹带 #problem-content 之外的页面内容', () => {
    const polluted = rec.llmRequests.filter(r => /XYZ_SHOULD_NOT_APPEAR/.test(r.user));
    assert.strictEqual(polluted.length, 0, `${polluted.length} 次请求混入了页面杂项`);
  });

  // 嵌套 div 的提取（非贪婪正则会在这里截错）
  {
    const html = '<div id="problem-content"><div class="inner"><p>正文A</p></div><p>正文B</p></div><div id="tail">尾巴</div>';
    const inner = core.extractDivById(html, 'problem-content');
    ck('嵌套 div 按深度配对提取', () => {
      assert.ok(inner.includes('正文A') && inner.includes('正文B'), '漏了正文');
      assert.ok(!inner.includes('尾巴'), '越界把后面的 div 也吃进来了');
    });
  }

  console.log('\n=== 2. 提交内容正确性 ===');
  ck('提交体含 cid/pid/language/source/ace_key', () => {
    const b = rec.submittedBodies[0];
    assert.strictEqual(b.cid, '3071');
    assert.strictEqual(b.language, '1');
    assert.ok(b.pid > 0, 'pid 异常');
    assert.ok(b.aceKey.length > 40, 'ace_key 缺失');
  });
  ck('source 是 base64 且能还原出 C++ 源码', () => {
    for (const b of rec.submittedBodies) {
      assert.ok(/^[A-Za-z0-9+/=]+$/.test(b.srcB64Head) || b.srcB64Head === '', 'source 不像 base64');
      assert.ok(b.src.length > 5, `还原出的源码过短: ${JSON.stringify(b.src)}`);
    }
    // 提交顺序：C(pid3,首次=错的) → D(pid4) → C(重试=对的)
    assert.deepStrictEqual(rec.submittedBodies.map(b => b.pid), [3, 4, 3], '提交顺序不符');
    assert.ok(rec.submittedBodies[0].src.includes('return 0;'), '首次应提交模型给的错代码');
    assert.ok(rec.submittedBodies[2].src.includes('#include <cstdio>'), '重试提交的源码不对');
    assert.ok(rec.submittedBodies[2].src.includes('long long'), '重试版本应是修正后的实现');
  });

  console.log('\n=== 3. 判决轮询与重试 ===');
  ck('第一次判决读出 6（答案错误），不是 NaN', () => {
    assert.strictEqual(rec.verdictsServed[0].result, 6);
    const polls = events.filter(e => e.type === 'poll' && e.snapshot);
    const sawWrong = polls.some(p => p.snapshot.some(s => s.result === 6));
    assert.ok(sawWrong, '轮询里没看到 答案错误(6)');
  });
  ck('触发重生成，并把判决反馈写进 prompt', () => {
    const retry = events.find(e => e.type === 'retry');
    assert.ok(retry, '没有 retry 事件');
    assert.deepStrictEqual(retry.labels, ['C']);
    const fb = rec.llmRequests.find(r => /上一次提交判决/.test(r.user));
    assert.ok(fb, '重试请求里没有判决反馈');
    assert.ok(/答案错误/.test(fb.user), '反馈没写清是什么判决');
  });
  ck('重试后拿到 AC，并走了流式接口', () => {
    assert.strictEqual(rec.verdictsServed[1].result, 4, '重试后的判决应为 4');
    assert.ok(rec.llmRequests.some(r => r.stream === true), '应至少有一次流式请求');
    assert.ok((rec.streamDeltas || 0) >= 5, `流式增量应被回调多次，实际 ${rec.streamDeltas}`);
  });
  ck('最终 2/2 通过，且 C 记录了 2 次尝试', () => {
    assert.strictEqual(res.fatal, false);
    assert.strictEqual(res.ac, 2, `ac=${res.ac}`);
    assert.strictEqual(res.total, 2);
    const c = res.items.find(i => i.label === 'C');
    assert.strictEqual(c.verdict, '正确');
    assert.strictEqual(c.attempts, 2, `C 的 attempts=${c.attempts}`);
    assert.strictEqual(res.items.find(i => i.label === 'D').attempts, 1);
  });
  ck('结果里带上了题面来源与模型信息', () => {
    const c = res.items.find(i => i.label === 'C');
    assert.ok(/problem\.php/.test(c.statementSource), `statementSource=${c.statementSource}`);
    assert.strictEqual(c.model, 'mock-model');
    assert.ok(c.usage && c.usage.total_tokens === 390, 'usage 没带回来');
  });

  console.log('\n=== 4. 网络痕迹 ===');
  console.log('  OJ 请求次数:', log.filter(l => l.includes('status.php')).length, '次 status.php,',
    log.filter(l => l.includes('problem.php')).length, '次 problem.php,',
    log.filter(l => l.includes('POST /submit.php')).length, '次提交');
  console.log('  模型调用:', rec.llmRequests.length, '次 (流式', rec.llmRequests.filter(r => r.stream).length, ')');
  console.log('  判决剧本:', JSON.stringify(rec.verdictsServed));

  ojServer.close(); llmServer.close();
  console.log(`\n结果：${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('测试异常:', e && e.stack ? e.stack : e);
  ojServer.close(); llmServer.close();
  process.exit(2);
});
