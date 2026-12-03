'use strict';
/**
 * 性能数据落盘 + 汇总（E2 决策用）。
 *
 * 为什么需要：E2（两队列）值不值得做，取决于真实的 g（生成耗时）与 w（TR 轮询耗时）分布，
 * 而现在这些数只在内存里，跑完就没了。这里把每次批处理的 perf 落成 JSON，
 * 用 _探针/perf-report.js 汇总成分布与收益估算。
 *
 * 关闭：cfg.perfLog === false 或环境变量 OJ_PERF_LOG=0（测试默认关闭）。
 * 指定路径：cfg.perfLog 传字符串。
 */
function buildRecord({ base, cid, at, out, items, perfByLabel }) {
  return {
    at: at || new Date().toISOString(),
    base, cid,
    total: items.length,
    ac: out.ac,
    perf: out.perf,
    items: items.map(it => {
      const label = it.label;
      const list = (perfByLabel && typeof perfByLabel.get === 'function')
        ? (perfByLabel.get(label) || [])
        : ((perfByLabel && perfByLabel[label]) || []);
      return {
        label, pid: it.pid,
        verdict: it.verdict || '',
        attempts: it.attempts || 1,
        submitMs: it.submitMs || 0,
        verdictMs: it.verdictMs || 0,
        perf: it.perf || null,               // 最后一次 solve 的 perf
        perfList: list,                      // 每次 solve（含重做）的 perf
      };
    }),
  };
}

module.exports = { buildRecord };
