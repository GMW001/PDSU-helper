'use strict';
/**
 * Q8 验证：填空标记识别必须是「标记驱动」的，不能对某个具体标记写特例。
 * 这里用一个**代码里从没出现过**的新标记 //xyz-c1，证明只要题面/模板里有成对标记，
 * 系统就能自动识别空位数与标记类型，无需为它加任何规则。
 *
 * 真实站点把 pdsu 换成 xyz 时，本测试即「无需改代码」的回归证据。
 */
const L = require('../lib/llm');

let pass = 0, fail = 0;
function t(name, cond, extra) {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${extra ? '  → ' + extra : ''}`); }
}

// 一组互不相干的"新标记"，代码里从未特判过它们
const NEW_MARKERS = ['//xyz-c1', '//fill1', '/*pdsu-c1*/', '//todo-c1', '//blk-1'];

for (const mk of NEW_MARKERS) {
  const open = mk.replace(/[*]/g, '').replace(/\/$/, ''); // 简单规范化仅用于造模板
  const token = mk.replace(/\/\//, '//').replace(/\/\*/, '/*').replace(/\*\//, '*/');
  // 构造一个模板：main 里夹两对标记（每个标记出现 2 次 = 1 个空位）
  const tpl = [
    '#include <stdio.h>',
    'int main(){',
    '  int n; scanf("%d",&n);',
    token, token,
    '  printf("%d\\n",n);',
    '}',
    token, token,
  ].join('\n');
  const proto = L.detectFillProtocol(tpl, { pairs: true });
  t(`识别 ${mk} → 标记类型=${proto.token}`, proto.token === token, proto.token);
  t(`识别 ${mk} → 空位数=2（两对）`, proto.blanks === 2, proto.blanks);
}

// 编号型：//xyz-c1 / //xyz-c2 / //xyz-c3 各一对 → 3 个空位
{
  const tpl = ['int main(){', '//xyz-c1', '//xyz-c1', '//xyz-c2', '//xyz-c2', '//xyz-c3', '//xyz-c3', '}'].join('\n');
  const proto = L.detectFillProtocol(tpl, { pairs: true });
  t('编号型 //xyz-c1..c3 → 3 个空位', proto.blanks === 3, proto.blanks);
  t('编号型 → token 为 //xyz-c1', proto.token === '//xyz-c1', proto.token);
}

// heuristicSubmitMode 也必须直接判 fill（不依赖中文关键词）
{
  const tpl = ['int main(){', '//zzz-c1', '//zzz-c1', '}'].join('\n');
  const h = L.heuristicSubmitMode('Some problem description without any Chinese fill keywords.', tpl);
  t('模板有 //zzz-c1（无中文关键词）→ 判 fill', h.mode === 'fill', h.mode);
  t('判 fill 时空位数=1', h.blanks === 1, h.blanks);
}

console.log(`\nfill-marker-e2e: ${pass} passed / ${fail} failed`);
process.exit(fail ? 1 : 0);
