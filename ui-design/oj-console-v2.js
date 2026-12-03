/* OJ 批量提交器 · 界面样品 v2 交互
   落地到 electron/renderer 时把本文件原样作为独立 js 引用（CSP: script-src 'self'）。
   这里只有演示逻辑，不触碰任何真实接口。 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var body = document.body;

  /* ── 题目回执数据（真实口径） ─────────────────────────────── */
  var PROBLEMS = [
    { id: 'D', name: '单链表插入', sub: 'pid 3 · 提交 4210327 · 一次通过', stages: ['done','done','done','done','done'], verdict: 'AC', vclass: 'v-ac', tries: '1', sid: '4210327', time: '3.2s', note: '一次通过' },
    { id: 'E', name: '单链表删除', sub: 'pid 4 · 第 2 次 WA · 去重拦截', stages: ['done','done','fail','wait','wait'], verdict: 'WA', vclass: 'v-wa', tries: '2', sid: '4210331', time: '8.7s', note: '第 2 次生成与上一版相同，已跳过提交；下轮换思路重试' },
    { id: 'F', name: '单链表逆转', sub: 'pid 5 · 自检样例中', stages: ['done','done','now','wait','wait'], verdict: '判题中', vclass: 'v-wait', tries: '1', sid: '—', time: '12.0s', note: '模型正在自检样例输出', current: true },
    { id: 'G', name: '双链表合并', sub: 'pid 6 · 队列中', stages: ['wait','wait','wait','wait','wait'], verdict: '等待', vclass: 'v-wait', tries: '0', sid: '—', time: '—', note: '队列中' },
    { id: 'H', name: '题面不可见', sub: 'pid 7 · Not Invited! · 已跳过', stages: ['skip','skip','skip','skip','skip'], verdict: '跳过', vclass: 'v-skip', tries: '0', sid: '—', time: '—', note: 'Not Invited! · 已自动跳过并写日志，下轮自动重试', skip: true },
    { id: 'I', name: '循环链表', sub: 'pid 8 · 已 AC · 本轮跳过', stages: ['done','done','done','done','done'], verdict: 'AC', vclass: 'v-ac', tries: '—', sid: '历史', time: '—', note: '已 AC · 本轮自动跳过，不重复提交' },
    { id: 'J', name: '链表排序', sub: 'pid 9 · 队列中', stages: ['wait','wait','wait','wait','wait'], verdict: '等待', vclass: 'v-wait', tries: '0', sid: '—', time: '—', note: '队列中' },
    { id: 'K', name: '约瑟夫环', sub: 'pid 10 · 队列中', stages: ['wait','wait','wait','wait','wait'], verdict: '等待', vclass: 'v-wait', tries: '0', sid: '—', time: '—', note: '队列中' }
  ];
  var STAGE_LABEL = ['题面','生成','体检','提交','判决'];

  /* ── 渲染回执表 ───────────────────────────────────────────── */
  var rowsBox = $('#rows');
  function stageHtml(p) {
    return '<span class="stages" role="img" aria-label="' + p.id + ' 题阶段：' +
      p.stages.map(function (s, i) { return STAGE_LABEL[i] + '=' + s; }).join('，') + '">' +
      p.stages.map(function (s, i) {
        return '<span class="st ' + s + '" title="' + STAGE_LABEL[i] + '：' + s + '">' + STAGE_LABEL[i] + '</span>';
      }).join('') + '</span>';
  }
  function renderRows() {
    rowsBox.innerHTML = PROBLEMS.map(function (p) {
      return '<div class="qrow' + (p.current ? ' is-current' : '') + (p.skip ? ' is-skip' : '') + '"' +
        ' tabindex="0" role="row" data-id="' + p.id + '" aria-selected="false" title="点开看这一题的详情">' +
        '<span class="letter">' + p.id + '</span>' +
        '<span class="pname">' + p.name + '<small>' + p.sub + '</small></span>' +
        stageHtml(p) +
        '<span><span class="verdict ' + p.vclass + '">' + p.verdict + '</span></span>' +
        '<span class="tries c-try">' + p.tries + '</span>' +
        '<span class="num c-id ' + (p.sid === '—' ? 'dim' : '') + '">' + p.sid + '</span>' +
        '<span class="num c-time ' + (p.time === '—' ? 'dim' : '') + '">' + p.time + '</span>' +
        '</div>';
    }).join('');
    $$('.qrow', rowsBox).forEach(function (el) {
      el.addEventListener('click', function () { selectRow(el.dataset.id); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectRow(el.dataset.id); }
      });
    });
  }
  renderRows();

  /* ── 详情 pane 内容 ───────────────────────────────────────── */
  var PANE = {
    ai: '<span class="t">[12:41:08]</span> <span class="hl">F / pid 5</span> 第 1 题，1,842 字 · 空位数：full（整份程序）\n' +
        '<span class="t">[12:41:09]</span> 请求 deepseek-chat · temperature 0.2 · stream on\n' +
        '<span class="t">[12:41:12]</span> <span class="hl">cpp</span>\n' +
        '  #include &lt;bits/stdc++.h&gt;\n' +
        '  struct Node { int v; Node* next; };\n' +
        '  Node* reverse(Node* head) {\n' +
        '    Node *prev = nullptr, *cur = head;\n' +
        '    while (cur) { auto nxt = cur-&gt;next; cur-&gt;next = prev; prev = cur; cur = nxt; }\n' +
        '    return prev;\n' +
        '  }\n' +
        '<span class="t">[12:41:20]</span> <span class="ok">自检</span> 样例 1 通过 · 样例 2 通过 → 允许提交',
    verdict: '<span class="t">[12:40:31]</span> <span class="hl">E / pid 4</span> 提交号 4210331 · 语言 C++ · 1,206 字\n' +
        '<span class="t">[12:40:39]</span> <span class="bad">WA</span> 第 2 次尝试 · 用时 8.7s\n' +
        '  期望：3 2 1      实际：3 2 1 0\n' +
        '  定位：删除尾结点时未处理 prev-&gt;next = nullptr\n' +
        '<span class="t">[12:40:40]</span> <span class="wn">去重拦截</span> 第 2 次生成与上一版源码去空白后相同 → 已跳过提交\n' +
        '<span class="t">[12:40:41]</span> 已带上一版源码请求模型加码重问；仍相同则跳过，下轮换思路',
    log: '<span class="t">[12:40:02]</span> 预检 3/3 通过：会话有效 · 模型就绪 · 题目已解锁\n' +
        '<span class="t">[12:40:03]</span> 范围 D–K · 8 题 · 跳过已 AC：I\n' +
        '<span class="t">[12:40:11]</span> <span class="ok">D</span> 4210327 AC · 3.2s\n' +
        '<span class="t">[12:40:24]</span> <span class="bad">E</span> 第 1 次 WA → 带上一版代码重问\n' +
        '<span class="t">[12:40:39]</span> <span class="bad">E</span> 第 2 次 WA → 去重拦截，跳过提交\n' +
        '<span class="t">[12:40:52]</span> <span class="wn">H</span> 取不到题面 Not Invited! → 自动跳过并写日志\n' +
        '<span class="t">[12:41:08]</span> <span class="hl">F</span> 生成中 · 自检中 · 判题机忙，轮询 3s\n' +
        '<span class="t">[12:41:20]</span> 自动跟随：最新一行始终可见',
    issue: '<span class="hl">异常汇总 · 2 条，全部已由机器处理</span>\n\n' +
        '<span class="wn">① H 题 · 题面不可见（Not Invited!）</span>\n' +
        '   取题面失败 → 跳过该题 + 写日志 + 下轮自动重试\n' +
        '   未产生任何无效提交。　<span class="t">[跳到 H 题]</span>\n\n' +
        '<span class="wn">② E 题 · 重试去重</span>\n' +
        '   第 2 次生成与上一版源码相同 → 加码重问一次，仍相同则跳过提交\n' +
        '   避免了重复交同一份必 WA 的代码。　<span class="t">[跳到 E 题]</span>\n\n' +
        '<span class="t">会话失效（submit.php 500）也走同一条规则：自动重取 PHPSESSID → 预检复验 → 继续，不叫人。</span>'
  };
  var pane = $('#pane');
  function showPane(key) {
    $$('.tab').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.pane === key)); });
    pane.innerHTML = PANE[key] || PANE.log;
    pane.scrollTop = 0;
  }
  showPane('ai');
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { showPane(t.dataset.pane); });
  });

  function selectRow(id) {
    $$('.qrow', rowsBox).forEach(function (r) { r.setAttribute('aria-selected', String(r.dataset.id === id)); });
    var p = PROBLEMS.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    pane.innerHTML = '<span class="hl">' + p.id + ' / ' + p.sub.split(' · ')[0] + '　' + p.name + '</span>\n' +
      '判决：<span class="' + (p.verdict === 'AC' ? 'ok' : (p.verdict === 'WA' ? 'bad' : 'hl')) + '">' + p.verdict + '</span>' +
      '　尝试：' + p.tries + '　提交号：' + p.sid + '　耗时：' + p.time + '\n' +
      '阶段：' + p.stages.map(function (s, i) { return STAGE_LABEL[i] + '(' + s + ')'; }).join(' → ') + '\n\n' +
      p.note + '\n\n<span class="t">点上方 tab 可回到 AI 输出 / 运行日志 / 异常汇总</span>';
    $$('.tab').forEach(function (t) { t.setAttribute('aria-selected', 'false'); });
    if ($('#detail').classList.contains('collapsed')) toggleFold(false);
  }

  /* ── 视图切换 ─────────────────────────────────────────────── */
  var VIEWS = ['desk', 'settings', 'spec'];
  function showView(name, group, tab) {
    VIEWS.forEach(function (v) { $('#view-' + v).hidden = (v !== name); });
    $$('.nav').forEach(function (n) {
      var match = n.dataset.view === name && (
        (group && n.dataset.group === group) ||
        (tab && n.dataset.tab === tab) ||
        (!group && !tab)
      );
      if (match) n.setAttribute('aria-current', 'page');
      else n.removeAttribute('aria-current');
    });
    if (group) {
      $$('.group').forEach(function (g) { g.open = (g.id === group); });
      var target = $('#' + group);
      if (target) setTimeout(function () { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
    }
    if (tab) showPane(tab);
    $('.work').scrollTop = 0;
  }
  $$('.nav').forEach(function (n) {
    n.addEventListener('click', function () { showView(n.dataset.view, n.dataset.group, n.dataset.tab); });
  });
  $$('.group').forEach(function (g) {
    g.addEventListener('toggle', function () {
      var c = $('.chev', g); if (c) c.textContent = g.open ? '▾' : '▸';
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('#view-desk').hidden) showView('desk');
  });

  /* ── 主题 / 密度（记忆） ──────────────────────────────────── */
  function store(k, v) { try { localStorage.setItem('oj-ui-' + k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem('oj-ui-' + k); } catch (e) { return null; } }
  var themeBtn = $('#themeBtn'), densityBtn = $('#densityBtn');
  function syncToggle(btn, on, a, b) {
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? b : a;
  }
  function setTheme(night) {
    root.setAttribute('data-theme', night ? 'night' : 'paper');
    syncToggle(themeBtn, night, '纸色', '夜班');
    store('theme', night ? 'night' : 'paper');
  }
  function setDensity(compact) {
    root.setAttribute('data-density', compact ? 'compact' : 'comfy');
    syncToggle(densityBtn, compact, '舒适', '紧凑');
    store('density', compact ? 'compact' : 'comfy');
  }
  setTheme(load('theme') === 'night');
  setDensity(load('density') === 'compact');
  themeBtn.addEventListener('click', function () { setTheme(root.getAttribute('data-theme') !== 'night'); });
  densityBtn.addEventListener('click', function () { setDensity(root.getAttribute('data-density') !== 'compact'); });

  /* ── 演示四态 ─────────────────────────────────────────────── */
  var notices = { running: '#notice-running', done: '#notice-done', blocked: '#notice-blocked' };
  function setScene(s) {
    body.setAttribute('data-scene', s);
    Object.keys(notices).forEach(function (k) { $(notices[k]).hidden = (k !== s); });
    var empty = (s === 'empty');
    $('#rows').hidden = empty;
    $('.queue-tail').hidden = empty;
    $('#emptyState').hidden = !empty;
    $('#runbar').hidden = empty;
    $('#btnPause').disabled = (s === 'done' || s === 'blocked');
    $('#btnStop').disabled = (s === 'done');
    var go = $('#btnRun');
    if (s === 'running') { go.textContent = '运行中…'; go.disabled = true; }
    else if (s === 'blocked') { go.textContent = '等待会话恢复'; go.disabled = true; }
    else if (s === 'done') { go.textContent = '再跑一轮'; go.disabled = false; }
    else { go.textContent = '开始提交'; go.disabled = false; }
    $('#progressBar').style.width = (s === 'done' ? '100%' : s === 'blocked' ? '55%' : s === 'empty' ? '0%' : '55%');
    if (s === 'done') { $('#runClock').textContent = '07:38'; $('#runStep').textContent = '本轮完成 · 11 / 11 题'; $('#runHint').textContent = '未通过 2 题已记入日志，下轮自动重试'; }
    else if (s === 'blocked') { $('#runClock').textContent = '04:12'; $('#runStep').textContent = '第 6 / 11 题 · 已暂停'; $('#runHint').textContent = '自动重取会话中 · 不产生提交'; }
    else if (s === 'empty') { $('#runClock').textContent = '00:00'; $('#runStep').textContent = '等待题目'; $('#runHint').textContent = '先选作业，或调整范围'; }
    else { $('#runClock').textContent = '04:12'; $('#runStep').textContent = '第 6 / 11 题 · 当前 F'; $('#runHint').textContent = '下次轮询 3s · 判题机忙'; }
    $$('.chk .d').forEach(function (d, i) {
      d.className = 'd' + (s === 'blocked' && i === 0 ? ' bad' : s === 'empty' && i === 2 ? ' off' : '');
    });
  }
  $('#sceneSel').addEventListener('change', function (e) { setScene(e.target.value); });
  setScene('running');

  /* ── 小交互 ───────────────────────────────────────────────── */
  var foldOn = false;
  function toggleFold(force) {
    foldOn = (typeof force === 'boolean') ? force : !foldOn;
    $('#detail').classList.toggle('collapsed', foldOn);
    $('#detailBody').hidden = foldOn;
    $('#btnFold').setAttribute('aria-pressed', String(foldOn));
    $('#btnFold').textContent = foldOn ? '展开 ⌃' : '收起 ⌄';
  }
  $('#btnFold').addEventListener('click', function () { toggleFold(); });
  $('#btnFollow').addEventListener('click', function () {
    var on = this.getAttribute('aria-pressed') !== 'true';
    this.setAttribute('aria-pressed', String(on));
    this.textContent = on ? '自动跟随' : '跟随已停';
  });
  $('#btnRun').addEventListener('click', function () {
    if (this.textContent === '再跑一轮') setScene('running');
  });
  $('#btnStop').addEventListener('click', function () { if (!this.disabled) setScene('done'); });
  $('#btnPause').addEventListener('click', function () {
    if (this.disabled) return;
    var paused = this.textContent === '继续';
    this.textContent = paused ? '暂停提交' : '继续';
    $('#runHint').textContent = paused ? '下次轮询 3s · 判题机忙' : '已暂停提交 · 已提交结果保留';
  });
  $('#btnTest').addEventListener('click', function () { showPane('log'); });
  $('#btnRefresh').addEventListener('click', function () { showPane('log'); });
  $('.rail-alert .lnk').addEventListener('click', function () { showPane('issue'); });
  $$('.notice .lnk').forEach(function (a) {
    a.addEventListener('click', function () { showPane(a.textContent.indexOf('日志') >= 0 ? 'log' : 'issue'); });
  });

  /* ── 深链：#spec / #settings / #night / #compact / #empty / #blocked / #done ── */
  var hash = (location.hash || '').replace(/^#/, '').split(',');
  if (hash.indexOf('night') >= 0) setTheme(true);
  if (hash.indexOf('compact') >= 0) setDensity(true);
  if (hash.indexOf('spec') >= 0) showView('spec');
  if (hash.indexOf('settings') >= 0) showView('settings');
  ['empty', 'blocked', 'done'].forEach(function (s) {
    if (hash.indexOf(s) >= 0) { setScene(s); $('#sceneSel').value = s; }
  });
})();
