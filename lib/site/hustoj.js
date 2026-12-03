'use strict';
/**
 * HUSTOJ 站点描述符（P2 第一步）。
 *
 * 参考 Hydro 的 HustOJRemoteConfig 与 online-judge-tools/api-client：
 * 站点差异（端点/字段/判决码/选择器/文案/冷却）全部收在描述符里，
 * 业务代码只读 site.*，换站 = 加一个描述符文件，不改逻辑。
 *
 * 迁移是分批的：本文件先收「提交 / CE / 轮询」三个端点与 CE 选择器，
 * 其余（status/contest/problem、字段名、判决码、文案）在后续提交里逐步搬。
 */
module.exports = {
  name: 'hustoj',
  version: 1,
  endpoints: {
    submit: '/submit.php',
    submitAjax: '/submit.php?ajax',
    status: '/status.php',
    statusAjax: '/status-ajax.php?solution_id=',
    statusAjaxRun: '/status-ajax.php?tr=1&solution_id=',
    ceInfo: '/ceinfo.php?sid=',
    problem: '/problem.php',
    contest: '/contest.php',
    problemset: '/problemset.php',
    submitPage: '/submitpage.php',
    login: '/login.php',
  },
  selectors: {
    // 官方 errtxt 容器优先，回退第一个 <pre>
    cePre: /<pre[^>]*\bid=['"]errtxt['"][^>]*>([\s\S]*?)<\/pre>/i,
    ceFallback: /<pre[^>]*>([\s\S]*?)<\/pre>/i,
    // status.php：隐藏 span 上的 result 属性（判决码）
    resultAttr: /result=['"]?(-?\d+)['"]?/i,
    // 列表页里的题目/作业链接（从 href 抓 id）
    contestCid: /contest\.php\?cid=(\d+)/i,
    problemPid: /problem\.php\?id=(\d+)/i,
  },
  // 登录/验证码/会话（桌面版浏览器登录用）
  auth: {
    cookieName: 'PHPSESSID',
    loginPaths: ['/login.php', '/loginpage.php'],
    vcodePaths: ['/vcode.php'],
  },
  // 表单字段名（提交 / Test Run 共用）
  fields: {
    cid: 'cid', pid: 'pid', publicId: 'id', lang: 'language', source: 'source',
    vcode: 'vcode', csrf: 'csrf', aceKey: 'ace_key', inputText: 'input_text', out: 'out',
    userId: 'user_id', top: 'top', page: 'page',
  },
  // 站点未启用校验/抓不到隐藏字段时的回落值
  defaults: { vcode: '9999', csrf: 'xxxx', inputText: 'x', out: 'y' },
  // 判决码（下标 = result 属性值；HUSTOJ 口径）
  verdicts: ['等待', '等待重判', '编译中', '运行并评判', '正确', '格式错误', '答案错误',
    '时间超限', '内存超限', '输出超限', '运行错误', '编译错误', '编译成功', '运行完成'],
  codes: { AC: 4 },
  finalResults: [4, 5, 6, 7, 8, 9, 10, 11],
  // 站点文案/判据（页面里的固定说法）
  text: {
    notInvited: /not invited/i,
    problemDisabled: /题目当前不可用|题目已被?禁用|该题目已停止|题目不可用|Problem\s*(?:is\s*)?(?:currently\s*)?[Uu]navailable|Problem\s*[Dd]isabled/i,
    contestPassword: /<input[^>]*type=['"]?password/i,
    contestPasswordHint: /密码\s*[:：]/,
    contestForm: /<form[^>]*contest\.php/i,
  },
  limits: { cooldownMs: 5200 },
};
