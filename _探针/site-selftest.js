'use strict';
/** P2 第一步：站点描述符自测（端点/选择器/回退/第一批迁移落地）。 */
const fs = require('fs');
const path = require('path');
const { getSite, DEFAULT_SITE } = require('../lib/site');
const core = require('../lib/ojcore.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

const S = getSite();

// ① 描述符形状
ok('① 默认站点是 hustoj', S.name === 'hustoj' && S === DEFAULT_SITE);
for (const k of ['submit', 'submitAjax', 'statusAjax', 'statusAjaxRun', 'ceInfo']) {
  ok(`① endpoint ${k} 是路径`, typeof S.endpoints[k] === 'string' && S.endpoints[k].startsWith('/'), String(S.endpoints[k]));
}
ok('① CE 选择器是正则且优先 errtxt',
  S.selectors.cePre instanceof RegExp && S.selectors.ceFallback instanceof RegExp);

// ② errtxt 优先、回退第一个 pre
const html = '<html><pre>第一个</pre><pre id="errtxt" >真实报错</pre></html>';
const m1 = html.match(S.selectors.cePre);
ok('② 优先抓到 errtxt 内容', !!(m1 && m1[1] === '真实报错'), m1 && m1[1]);
const m2 = '<pre>只有普通 pre</pre>'.match(S.selectors.cePre) || '<pre>只有普通 pre</pre>'.match(S.selectors.ceFallback);
ok('② 没有 errtxt 时回退第一个 pre', !!(m2 && m2[1] === '只有普通 pre'), m2 && m2[1]);

// ③ 未知站点名回退默认，不抛错
ok('③ 未知站点回退 hustoj', getSite('nope') === S);

// ④ 客户端吃到描述符的冷却
const c = new core.OjClient({ base: 'http://x', sid: 's', cid: 1 });
ok('④ 客户端冷却来自描述符', c.cooldownMs === S.limits.cooldownMs, String(c.cooldownMs));

// ⑤ 迁移落地：ojcore 代码行里不能再出现站点 URL 字面量
const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'ojcore.js'), 'utf8');
const codeLines = src.split(/\r?\n/).filter(l => !/^\s*(?:\/\/|\*|\/\*)/.test(l));
const endpoints = ['/submit.php', '/status.php', '/status-ajax.php', '/ceinfo.php',
  '/problem.php', '/contest.php', '/problemset.php', '/submitpage.php', '/login.php'];
const leftovers = endpoints.filter(p => codeLines.some(l => l.includes(p)));
ok('⑤ ojcore 里没有站点端点字面量', leftovers.length === 0, leftovers.join('、'));

// ⑥ 字段名与默认值也必须来自描述符（形如 'vcode=' / `ace_key=` 的字面量不能再出现）
const fieldLits = ['vcode=', 'csrf=', 'ace_key=', 'input_text=', 'out=', 'language=', 'cid=', 'pid='];
const fieldLeft = fieldLits.filter(p => codeLines.some(l => new RegExp('[\'"`]' + p).test(l)));
ok('⑥ ojcore 里没有字段名字面量', fieldLeft.length === 0, fieldLeft.join('、'));
ok('⑥ 描述符字段齐全',
  ['cid', 'pid', 'publicId', 'lang', 'source', 'vcode', 'csrf', 'aceKey', 'inputText', 'out'].every(k => typeof S.fields[k] === 'string'),
  JSON.stringify(S.fields));

// ⑦ 判决码与 result 选择器来自描述符
ok('⑦ 判决码表来自描述符', S.verdicts[4] === '正确' && S.verdicts[11] === '编译错误' && S.verdicts.length === 14);
ok('⑦ AC 与终判集合来自描述符', S.codes.AC === 4 && S.finalResults.includes(11) && !S.finalResults.includes(13));
ok('⑦ ojcore 不再写 result= 正则',
  !codeLines.some(l => /result=\[['"]/.test(l)), '仍有 result= 字面量');
ok('⑦ 导出与描述符一致', core.AC === S.codes.AC && core.VERDICT[6] === '答案错误');

// ⑧ 文案判据来自描述符，且业务代码里不再写站点文案
ok('⑧ notInvited 判据可用', S.text.notInvited.test('Not Invited! 该题未开放') && !S.text.notInvited.test('正常页面'));
ok('⑧ 题目停用判据可用', S.text.problemDisabled.test('题目当前不可用') && !S.text.problemDisabled.test('正常题目'));
ok('⑧ 作业密码判据可用',
  S.text.contestPassword.test('<input type="password" name="password">')
  && S.text.contestPasswordHint.test('密码：')
  && S.text.contestForm.test('<form action="contest.php?cid=1">'));
const ojportSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'verify', 'ojport.js'), 'utf8');
const ojportCode = ojportSrc.split(/\r?\n/).filter(l => !/^\s*(?:\/\/|\*|\/\*)/.test(l));
// 只查"判据"字面量：站点文案正则 / 密码框正则（我们自己的提示文案不算）
const textLeft = ['题目当前不可用', "type=['\"]?password", '/not invited']
  .filter(p => codeLines.some(l => l.includes(p)) || ojportCode.some(l => l.includes(p)));
ok('⑧ ojcore/ojport 里没有站点文案字面量', textLeft.length === 0, textLeft.join('、'));

// ⑨ 全仓护栏：lib/**（排除 lib/site）+ electron/main.js 不得再写站点端点/cookie 字面量
{
  const scan = [];
  const walk = dir => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) { if (!p.includes(path.join('lib', 'site'))) walk(p); }
      else if (name.endsWith('.js')) scan.push(p);
    }
  };
  walk(path.join(__dirname, '..', 'lib'));
  scan.push(path.join(__dirname, '..', 'electron', 'main.js'));
  const bad = [];
  for (const f of scan) {
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    lines.forEach((l, i) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(l)) return;
      if (/['"`]\/[a-z-]+\.php/.test(l) || /['"]PHPSESSID['"]/.test(l)) {
        bad.push(`${path.relative(path.join(__dirname, '..'), f)}:${i + 1}`);
      }
    });
  }
  ok('⑨ 全仓业务代码零站点端点/cookie 字面量', bad.length === 0, bad.slice(0, 6).join('、'));
}

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
