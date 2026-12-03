'use strict';
/**
 * 悬浮窗内容脚本：注入 OJ 页面，像学习通助手那样直接在网页上挂一个可拖动面板。
 *
 * 架构（为什么面板自己不跑任务）：
 *   批量提交的 AI 生成是跨域请求（api.deepseek.com 等），MV3 内容脚本的网络请求
 *   受页面 CORS 限制，跑不了 —— 重活仍由「工作台」标签页执行（桌面版同一套 core）。
 *   本面板通过 chrome.runtime 消息通道远程控制工作台、实时镜像事件：
 *     面板 → {type:'oj-cmd'}  → background 路由到工作台标签页（没开就带 ?autostart=1 打开）
 *     工作台 → {type:'oj-event'/'oj-state'/'oj-task'} → 广播给所有面板
 *   chrome.* 不可用（如本地预览）时自动降级为「预览模式」：只渲染界面不发消息。
 */
(() => {
  if (window.__ojPanelInjected) return;
  window.__ojPanelInjected = true;

  const HAS_RUNTIME = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.runtime.id;
  const HAS_STORAGE = HAS_RUNTIME && chrome.storage && chrome.storage.local;

  // ───────────────────────── DOM ─────────────────────────
  const root = document.createElement('div');
  root.innerHTML = [
    '<div class="ojf-panel" id="ojfPanel">',
    '  <div class="ojf-head" id="ojfHead">',
    '    <span class="ojf-title">PDSU减负助手</span><span class="ojf-ver">v1.5.1</span>',
    '    <span class="ojf-sp"></span>',
    '    <span class="ojf-state" id="ojfState">空闲</span>',
    '    <button class="ojf-btn" id="ojfMin" title="收起">—</button>',
    '    <button class="ojf-btn" id="ojfClose" title="关闭">×</button>',
    '  </div>',
    '  <div class="ojf-banner"><div class="t">🫧 PDSU减负助手 · 全自动答题</div></div>',
    '  <div class="ojf-tabs">',
    '    <button class="ojf-tab on" data-p="log">🏠 日志</button>',
    '    <button class="ojf-tab" data-p="cfg">⚙️ 配置</button>',
    '    <button class="ojf-tab" data-p="ai">🤖 AI 设置</button>',
    '    <button class="ojf-tab" data-p="res">📋 结果</button>',
    '  </div>',
    '  <div class="ojf-pane on" id="ojfPaneLog">',
    '    <div class="ojf-task">',
    '      <div class="m">',
    '        <div class="lb">当前任务</div>',
    '        <div class="tt" id="ojfTitle">暂无任务</div>',
    '        <div class="sb" id="ojfSub">等待任务开始</div>',
    '        <div class="ojf-bar"><div class="f" id="ojfFill"></div></div>',
    '        <div class="ojf-stats">',
    '          <span>题数 <b id="ojfTotal">—</b></span>',
    '          <span>已判决 <b id="ojfFinal">—</b></span>',
    '          <span>AC <b class="good" id="ojfAc">—</b></span>',
    '          <span>未通过 <b class="bad" id="ojfBad">—</b></span>',
    '        </div>',
    '      </div>',
    '      <div class="pct" id="ojfPct">0%</div>',
    '    </div>',
    '    <div class="ojf-log" id="ojfLog" style="margin-top:10px"></div>',
    '  </div>',
  '  <div class="ojf-pane" id="ojfPaneCfg">',
  '    <div class="ojf-sec">OJ 连接</div>',
  '    <div class="ojf-status" id="ojfSess">检测登录态…</div>',
  '    <div class="ojf-grid">',
  '      <label>站点地址<input id="ojfBase" spellcheck="false" /></label>',
  '      <div class="half"><label>作业 CID<input id="ojfCid" spellcheck="false" /></label>',
  '      <label>作业密码<input id="ojfPwd" type="password" placeholder="没有就留空" /></label></div>',
  '      <div class="ojf-status" id="ojfUserRow" style="display:none"></div>',
  '    </div>',
  '    <div class="ojf-tgthead"><span class="ojf-sec">题目 <b id="ojfTgtCount"></b></span><span class="ojf-sp"></span>',
  '      <button class="ojf-mini ghost" id="ojfAddRow" type="button">+ 添加一行</button>',
  '    </div>',
  '    <div id="ojfTgtRows"></div>',
  '    <div class="ojf-row"><button class="ojf-mini" id="ojfCheck">🔍 检查题数</button><span class="ojf-out" id="ojfCheckOut"></span></div>',
  '    <div class="ojf-sec">提交策略</div>',
  '    <div class="ojf-grid half4">',
  '      <label>间隔·分<input id="ojfGapMin" type="number" min="0" max="59" list="ojfGapMinList" /></label>',
  '      <label>间隔·秒<input id="ojfGapSec" type="number" min="0" max="59" list="ojfGapSecList" /></label>',
  '      <label>提交错重试<input id="ojfRetry" type="number" min="0" title="提交后判决错误，抓编译器原文重写" /></label>',
  '      <label>超时·秒<input id="ojfTimeout" type="number" min="10" /></label>',
  '      <label>每题尝试次数<input id="ojfVerifyRetry" type="number" min="0" title="提交前校验不过就重写，不浪费提交次数" /></label>',
  '      <label>每题Token上限<input id="ojfMaxTokens" type="number" min="0" step="1000" title="0=不限；防止反复重做烧额度" /></label>',
  '    </div>',
  '    <datalist id="ojfGapMinList"><option value="0"></option><option value="1"></option><option value="2"></option><option value="5"></option></datalist>',
  '    <datalist id="ojfGapSecList"><option value="0"></option><option value="2"></option><option value="3"></option><option value="5"></option><option value="10"></option><option value="15"></option><option value="30"></option></datalist>',
  '    <div class="ojf-chks">',
  '      <label class="c"><input type="checkbox" id="ojfSkipAc" /> 已 AC 跳过</label>',
  '      <label class="c"><input type="checkbox" id="ojfDryRun" /> 仅预检</label>',
  '      <label class="c"><input type="checkbox" id="ojfSelfCheck" title="提交前用 OJ 测试运行真编译真跑样例，不符/编译错误就打回重写，不耗提交次数" /> OJ测试自检</label>',
  '      <label class="c"><input type="checkbox" id="ojfVerifyStrict" title="默认：真编译不可用时仍提交并标「未验证」；勾选后拦下不交" /> 无真编译时拦下（严格）</label>',
  '      <label class="c"><input type="checkbox" id="ojfVerifyContradiction" title="默认：确定性检查与编译器冲突时信编译器；勾选后仍按确定性检查拦下" /> 校验器与编译器冲突时仍拦下</label>',
  '    </div>',
  '    <div class="ojf-row"><button class="ojf-mini save" id="ojfSave">💾 保存配置</button><span class="ojf-out ok" id="ojfSaved"></span></div>',
  '  </div>',
  '  <div class="ojf-pane" id="ojfPaneAi">',
  '    <div class="ojf-step"><span class="ojf-n">1</span><div class="ojf-stepb">',
  '      <div class="ojf-grid"><label>选一家服务商（不用懂技术，选好地址和模型会自动填）<select id="ojfProvider"></select></label></div>',
  '      <div class="ojf-tip" id="ojfProvTip"></div>',
  '      <a id="ojfKeyLink" class="ojf-link" href="#" target="_blank" rel="noreferrer"></a>',
  '    </div></div>',
  '    <div class="ojf-step"><span class="ojf-n">2</span><div class="ojf-stepb">',
  '      <div class="ojf-grid"><div class="half"><label>把申请到的 API Key 粘贴到这里<input id="ojfKey" type="password" spellcheck="false" placeholder="sk-…" /></label>',
  '      <button class="ojf-mini ghost" id="ojfShowKey" type="button">显示</button></div></div>',
  '      <div class="ojf-tip" id="ojfKeyTip"></div>',
  '    </div></div>',
  '    <div class="ojf-step"><span class="ojf-n">3</span><div class="ojf-stepb">',
  '      <div class="ojf-row" style="margin-top:0"><button class="ojf-mini" id="ojfTestLlm">测试接口</button><span class="ojf-out" id="ojfLlmOut"></span></div>',
  '      <div class="ojf-tip">看到「通了」就配置好了，回「⚙️ 配置」点「💾 保存配置」。</div>',
  '    </div></div>',
  '    <div class="ojf-sec">高级（一般不用动）</div>',
  '    <div class="ojf-grid">',
  '      <div class="half"><label>模型<input id="ojfModel" spellcheck="false" /></label>',
  '      <label>接口地址<input id="ojfLlmBase" spellcheck="false" placeholder="https://…" /></label></div>',
  '      <label>追加提示词（可选，会拼到每次生成的末尾）<textarea id="ojfPromptExtra" rows="3" spellcheck="false" placeholder="例如：注意输出格式末尾不要有多余换行"></textarea></label>',
  '      <label class="ojf-chk" style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:#374151;cursor:pointer"><input type="checkbox" class="ojf-switch" id="ojfThinking" /> <b>思考模式</b> <span id="ojfThinkingHint" style="font-size:10.5px;font-weight:400;color:#6b7280">⚡ 快速回复</span></label>',
  '    </div>',
  '  </div>',
    '  <div class="ojf-pane" id="ojfPaneRes">',
    '    <table class="ojf-res"><thead><tr><th>题</th><th>判决</th><th>用时</th><th>内存</th><th>代码</th></tr></thead>',
    '    <tbody id="ojfResBody"><tr><td colspan="5" style="color:#9ca3af">暂无结果</td></tr></tbody></table>',
    '    <div class="ojf-rescount" id="ojfResCount"></div>',
    '  </div>',
  '  <div class="ojf-foot">',
  '    <button class="ojf-btn-main" id="ojfStart">🚀 开始提交</button>',
  '    <button class="ojf-btn-main ojf-btn-stop" id="ojfStop" disabled>停止</button>',
  '  </div>',
  '  <div class="ojf-grip" id="ojfGrip" title="拖动调整窗口大小"></div>',
  '</div>',
    '<button class="ojf-ball" id="ojfBall" title="打开 PDSU减负助手">PDSU<br>助手</button>',
    // 查看生成代码的浮层（结果表「查看」按钮弹出）
    '<div class="ojf-codeov" id="ojfCodeOv" style="display:none">',
    '  <div class="ojf-codebox">',
    '    <div class="ojf-codehead"><b id="ojfCodeTitle"></b><span class="ojf-sp"></span>',
    '      <button class="ojf-mini ghost" id="ojfCodeCopy" type="button">复制</button>',
    '      <button class="ojf-mini ghost" id="ojfCodeClose" type="button">关闭</button></div>',
    '    <pre id="ojfCodePre"></pre>',
    '  </div>',
    '</div>',
    // 隐藏任务引擎：扩展页面 iframe（拥有跨域请求/chrome.* 权限），页面上不可见
    '<iframe class="ojf-engine" id="ojfEngine" title="engine"></iframe>',
  ].join('\n');
  // ★ 启动防闪现：先整块隐藏，等「收起状态 / 面板位置 / 小球位置」三路异步恢复完再显示，
  //   否则注入瞬间会先看到展开面板再嗖地缩成球（刷新闪弹窗的根因）。
  root.style.visibility = 'hidden';
  document.documentElement.appendChild(root);

  const $ = id => root.querySelector('#' + id);
  const panel = $('ojfPanel'), ball = $('ojfBall');

  // 启动门闩：三路恢复各自到位后统一显形
  const boot = { state: false, pos: false, ball: false };
  function revealIfReady() {
    if (boot.state && boot.pos && boot.ball) root.style.visibility = '';
  }

  // ───────────────────────── 标签页 ─────────────────────────
  root.querySelectorAll('.ojf-tab').forEach(b => b.addEventListener('click', () => {
    root.querySelectorAll('.ojf-tab').forEach(x => x.classList.toggle('on', x === b));
    ['log', 'cfg', 'ai', 'res'].forEach(p => {
      const pane = $('ojfPane' + p.charAt(0).toUpperCase() + p.slice(1));
      if (pane) pane.classList.toggle('on', b.dataset.p === p);
    });
  }));

  // ───────────────────────── 拖动右下角调整窗口大小（记住尺寸） ─────────────────────────
  (function initResize() {
    const grip = $('ojfGrip');
    let sx = 0, sy = 0, sw = 0, sh = 0, resizing = false;
    const clampW = w => Math.min(Math.max(420, w), window.innerWidth - 8);
    const clampH = h => Math.min(Math.max(340, h), window.innerHeight - 8);
    // 窗口高度变化时，让四个标签的内容区精确填满（头/横幅/标签栏/底栏之外的部分）
    function syncPaneHeight() {
      const head = $('ojfHead').offsetHeight;
      const banner = root.querySelector('.ojf-banner').offsetHeight;
      const tabs = root.querySelector('.ojf-tabs').offsetHeight;
      const foot = root.querySelector('.ojf-foot').offsetHeight;
      const h = panel.offsetHeight - head - banner - tabs - foot - 2;
      if (h > 120) panel.style.setProperty('--ojf-pane-h', h + 'px');
    }
    grip.addEventListener('pointerdown', e => {
      resizing = true;
      sx = e.clientX; sy = e.clientY;
      sw = panel.offsetWidth; sh = panel.offsetHeight;
      grip.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    grip.addEventListener('pointermove', e => {
      if (!resizing) return;
      panel.style.width = clampW(sw + e.clientX - sx) + 'px';
      panel.style.height = clampH(sh + e.clientY - sy) + 'px';
      syncPaneHeight();
    });
    grip.addEventListener('pointerup', () => {
      if (!resizing) return;
      resizing = false;
      const size = { w: panel.offsetWidth, h: panel.offsetHeight };
      try {
        if (HAS_STORAGE) chrome.storage.local.set({ ojfSize: size });
        else localStorage.setItem('ojfSize', JSON.stringify(size));
      } catch (_) { /* 忽略 */ }
    });
    // 双击手柄：恢复默认大小（清掉自定义尺寸）
    grip.addEventListener('dblclick', () => {
      panel.style.width = ''; panel.style.height = '';
      panel.style.removeProperty('--ojf-pane-h');
      try {
        if (HAS_STORAGE) chrome.storage.local.remove('ojfSize');
        else localStorage.removeItem('ojfSize');
      } catch (_) { /* 忽略 */ }
    });
    // 恢复上次尺寸
    (async () => {
      let size = null;
      try {
        if (HAS_STORAGE) size = (await chrome.storage.local.get(['ojfSize'])).ojfSize;
        else size = JSON.parse(localStorage.getItem('ojfSize') || 'null');
      } catch (_) { /* 忽略 */ }
      if (size && size.w) {
        panel.style.width = clampW(size.w) + 'px';
        panel.style.height = clampH(size.h) + 'px';
        syncPaneHeight();
      }
    })();
  })();

  // ───────────────────────── 拖动（记住位置） ─────────────────────────
  (function initDrag() {
    const head = $('ojfHead');
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    function place(x, y) {
      const w = panel.offsetWidth, h = panel.offsetHeight;
      panel.style.left = clamp(x, 4, window.innerWidth - w - 4) + 'px';
      panel.style.top = clamp(y, 4, window.innerHeight - 40 - 4) + 'px';
      panel.style.right = 'auto';
    }
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('.ojf-btn')) return;
      dragging = true;
      const r = panel.getBoundingClientRect();
      ox = r.left; oy = r.top; sx = e.clientX; sy = e.clientY;
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener('pointermove', e => {
      if (!dragging) return;
      place(ox + e.clientX - sx, oy + e.clientY - sy);
    });
    head.addEventListener('pointerup', () => {
      dragging = false;
      const r = panel.getBoundingClientRect();
      try {
        if (HAS_STORAGE) chrome.storage.local.set({ ojfPos: { x: Math.round(r.left), y: Math.round(r.top) } });
        else localStorage.setItem('ojfPos', JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) }));
      } catch (_) { /* 忽略 */ }
    });
    // 恢复上次位置
    (async () => {
      let pos = null;
      try {
        if (HAS_STORAGE) pos = (await chrome.storage.local.get(['ojfPos'])).ojfPos;
        else pos = JSON.parse(localStorage.getItem('ojfPos') || 'null');
      } catch (_) { /* 忽略 */ }
      if (pos && typeof pos.x === 'number') place(pos.x, pos.y);
      boot.pos = true; revealIfReady();
    })();
  })();

  // ───────────────────────── 小球拖动（移动=改位置；原地松手=展开面板） ─────────────────────────
  (function initBallDrag() {
    let sx = 0, sy = 0, bx = 0, by = 0, dragging = false, moved = false;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    function place(x, y) {
      ball.style.left = clamp(x, 4, window.innerWidth - 52) + 'px';
      ball.style.top = clamp(y, 4, window.innerHeight - 52) + 'px';
      ball.style.right = 'auto';
    }
    ball.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      dragging = true; moved = false;
      const r = ball.getBoundingClientRect();
      bx = r.left; by = r.top; sx = e.clientX; sy = e.clientY;
      ball.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    ball.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 5) return; // 5px 内不算拖，留给点击展开
      moved = true;
      place(bx + dx, by + dy);
    });
    ball.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      lastUpAt = Date.now();
      if (moved) { // 拖动结束：记住新位置
        const r = ball.getBoundingClientRect();
        try {
          if (HAS_STORAGE) chrome.storage.local.set({ ojfBallPos: { x: Math.round(r.left), y: Math.round(r.top) } });
          else localStorage.setItem('ojfBallPos', JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) }));
        } catch (_) { /* 忽略 */ }
      } else {
        setCollapsed(false); // 原地松手 = 点击展开
      }
    });
    // 兜底：程序化 .click() 没有 pointer 序列（真实点击的 click 在 pointerup 后 500ms 内，已被处理过，忽略）
    let lastUpAt = 0;
    ball.addEventListener('click', () => {
      if (Date.now() - lastUpAt > 500) setCollapsed(false);
    });
    // 恢复上次小球位置
    (async () => {
      let pos = null;
      try {
        if (HAS_STORAGE) pos = (await chrome.storage.local.get(['ojfBallPos'])).ojfBallPos;
        else pos = JSON.parse(localStorage.getItem('ojfBallPos') || 'null');
      } catch (_) { /* 忽略 */ }
      if (pos && typeof pos.x === 'number') place(pos.x, pos.y);
      boot.ball = true; revealIfReady();
    })();
  })();

  // ───────────────────────── 收起 / 关闭（记住展开状态，刷新前后一致） ─────────────────────────
  const COLLAPSED_KEY = 'ojfCollapsed';
  const HIDDEN_KEY = 'ojfHidden';   // 点过 ×（退出）→ 下次注入不再自动出现
  function setCollapsed(on, persist = true) {
    panel.classList.toggle('ojf-hidden', on);
    ball.classList.toggle('on', on);
    if (!persist) return;
    // ★ 收起/展开只记在 sessionStorage（本标签页内有效）：
    //   · 同一标签页刷新 → 保持当前状态（工作时刷新不丢面板）；
    //   · 新开标签页 / 关掉重进 → 没有记录 → 默认小球（不挡屏）。
    //   × 退出的 ojfHidden 仍写 chrome.storage，跨会话有效。
    try { sessionStorage.setItem(COLLAPSED_KEY, on ? '1' : '0'); } catch (_) { /* 隐私模式等 */ }
  }
  $('ojfMin').addEventListener('click', () => setCollapsed(true));
  // 小球的展开改由 initBallDrag 的 pointerup 处理（区分拖动与点击）
  // × = 退出悬浮助手（不是"藏起来等刷新复活"）：
  //   · 任务运行中 → 先确认，确认后停止任务再退出；
  //   · 退出后记住 ojfHidden，刷新/重进页面都不再自动出现；
  //   · 想再用：点扩展图标 → popup 里的「显示悬浮助手」。
  $('ojfClose').addEventListener('click', () => {
    if (running && !confirm('任务正在运行。停止任务并退出悬浮助手？\n（停止后可从扩展图标重新打开）')) return;
    if (running) {
      try { engine.send('stop'); } catch (_) { /* 引擎没接上就算了 */ }
      addLog('已请求停止任务，面板即将退出。之后可从扩展图标重新打开。', 'wn');
    }
    try {
      if (HAS_STORAGE) chrome.storage.local.set({ [HIDDEN_KEY]: true });
      else localStorage.setItem(HIDDEN_KEY, '1');
    } catch (_) { /* 忽略 */ }
    root.remove();
  });
  // 刷新 / 重新注入：同一标签页内恢复上次的展开/收起；新标签页没有记录 → 默认小球。
  // 例外：popup 显式指定的视图（ojfForceView）优先：
  //   'panel' → 展开面板（打开 PDSU减负助手）
  //   'ball'  → 只显示小球（显示悬浮助手）
  (async () => {
    let collapsed = true;
    let hidden = false;
    let forceView = '';
    try {
      const v = sessionStorage.getItem(COLLAPSED_KEY);
      if (v != null) collapsed = v === '1';
    } catch (_) { /* 隐私模式等 */ }
    try {
      if (HAS_STORAGE) {
        const got = await chrome.storage.local.get([HIDDEN_KEY, 'ojfForceView']);
        hidden = !!got[HIDDEN_KEY];
        forceView = String(got.ojfForceView || '');
        if (forceView) chrome.storage.local.set({ ojfForceView: '' });
      } else {
        hidden = localStorage.getItem(HIDDEN_KEY) === '1';
        forceView = String(localStorage.getItem('ojfForceView') || '');
        if (forceView) localStorage.removeItem('ojfForceView');
      }
    } catch (_) { /* 忽略 */ }
    if (hidden) { root.remove(); return; }   // 上次点过 ×：本次不出现
    if (forceView === 'panel') collapsed = false;   // 显式"打开助手" → 面板
    else if (forceView === 'ball') collapsed = true; // 显式"显示悬浮助手" → 小球
    setCollapsed(collapsed, false);          // 仅恢复 UI，不回写
    boot.state = true; revealIfReady();
  })();

  // ───────────────────────── 思考模式开关状态提示：开=🐢，关=⚡ ─────────────────────────
  function syncThinkingHint() {
    const el = $('ojfThinking'), hint = $('ojfThinkingHint');
    if (!el || !hint) return;
    hint.textContent = el.checked ? '🐢 慢速推理、深度思考' : '⚡ 快速回复';
    hint.style.color = el.checked ? '#b45309' : '#6b7280';
  }
  $('ojfThinking').addEventListener('change', syncThinkingHint);

  // ───────────────────────── 题目表（题号 / pid / 题目地址，可增删行） ─────────────────────────
  const tgtRowEls = () => [...root.querySelectorAll('#ojfTgtRows .ojf-trow')];
  function renderTgtMeta() {
    const n = tgtRowEls().filter(r =>
      r.querySelector('.ojf-tlbl').value.trim() && r.querySelector('.ojf-tpid').value.trim() !== '').length;
    $('ojfTgtCount').textContent = n ? `${n} 题` : '';
  }
  function addTgtRow(label, pid) {
    const wrap = $('ojfTgtRows');
    const div = document.createElement('div');
    div.className = 'ojf-trow';
    const il = document.createElement('input');
    il.className = 'ojf-tlbl'; il.maxLength = 2; il.placeholder = 'A'; il.value = label || '';
    const ip = document.createElement('input');
    ip.className = 'ojf-tpid'; ip.type = 'number'; ip.min = '0'; ip.placeholder = '0';
    ip.value = (pid != null && pid !== '') ? pid : '';
    const iu = document.createElement('input');
    iu.className = 'ojf-turl'; iu.readOnly = true; iu.spellcheck = false; iu.placeholder = '自动生成';
    const del = document.createElement('button');
    del.className = 'ojf-mini ghost ojf-tdel'; del.type = 'button'; del.textContent = '×'; del.title = '删除这一行';
    const refreshUrl = () => {
      const base = (($('ojfBase').value || '').trim()).replace(/\/+$/, '');
      const cid = ($('ojfCid').value || '').trim();
      iu.value = (base && cid && ip.value !== '') ? `${base}/problem.php?cid=${cid}&pid=${ip.value}` : '';
    };
    il.addEventListener('input', renderTgtMeta);
    ip.addEventListener('input', () => { refreshUrl(); renderTgtMeta(); });
    del.addEventListener('click', () => { div.remove(); renderTgtMeta(); });
    div.append(il, ip, iu, del);
    wrap.appendChild(div);
    refreshUrl();
  }
  function setTgtRows(str) {
    $('ojfTgtRows').innerHTML = '';
    const pairs = (str || '').split(/[,，;；\s]+/).filter(Boolean).map(s => {
      const m = s.match(/^([A-Za-z])\s*[:：]\s*(\d+)$/);
      return m ? { label: m[1].toUpperCase(), pid: m[2] } : null;
    }).filter(Boolean);
    if (!pairs.length) pairs.push({ label: 'A', pid: '0' });
    for (const t of pairs) addTgtRow(t.label, t.pid);
    renderTgtMeta();
  }
  function getTgtRowsStr() {
    const parts = [];
    for (const r of tgtRowEls()) {
      const l = r.querySelector('.ojf-tlbl').value.trim().toUpperCase();
      const p = r.querySelector('.ojf-tpid').value.trim();
      if (l && p !== '' && Number(p) >= 0) parts.push(`${l}:${p}`);
    }
    return parts.join(',');
  }
  // 「🔍 检查题数」探到真实题表后，自动把题目表填满（几道填几道，12/15 道都对）
  function fillFromCheck() {
    const ck = engine.check;
    if (ck && ck.problems && ck.problems.length) {
      setTgtRows(ck.problems.map(p => `${p.label}:${p.pid}`).join(','));
      $('ojfCheckOut').textContent = `已自动填充 ${ck.problems.length} 题（不需要的行点 × 删掉）`;
    }
  }
  $('ojfAddRow').addEventListener('click', () => { addTgtRow('', ''); renderTgtMeta(); });
  // 站点/CID 变了 → 重算每行题目地址；旧检查结果作废
  for (const id of ['ojfBase', 'ojfCid']) {
    $(id).addEventListener('input', () => {
      engine.check = null;
      const base = (($('ojfBase').value || '').trim()).replace(/\/+$/, '');
      const cid = ($('ojfCid').value || '').trim();
      for (const r of tgtRowEls()) {
        const urlEl = r.querySelector('.ojf-turl');
        const pid = r.querySelector('.ojf-tpid').value.trim();
        urlEl.value = (base && cid && pid !== '') ? `${base}/problem.php?cid=${cid}&pid=${pid}` : '';
      }
    });
  }

  // ───────────────────── 账号自动识别（免手填） ─────────────────────
  // 已 AC 跳过 / 状态轮询需要用户名，但没必要让用户手填：面板就嵌在 OJ 页里，
  // 导航栏右上角 <span id="profile"> 登录后就是用户名（未登录是 Login），
  // 注入菜单里还有 userinfo.php?user=xxx 链接作兜底 —— 直接从 DOM 抓。
  let autoUser = '';
  function detectUserFromDom() {
    try {
      const prof = document.querySelector('#profile');
      const t = prof && prof.textContent.trim();
      if (t && !/^(login|登录|注册|请登录)$/i.test(t)) return t;
      const a = document.querySelector('a[href*="userinfo.php?user="]');
      const m = a && (a.getAttribute('href') || '').match(/user=([^&"']+)/);
      if (m) return decodeURIComponent(m[1]);
    } catch (_) { /* 忽略 */ }
    return '';
  }
  function refreshUserRow() {
    const row = $('ojfUserRow');
    if (!row) return;
    if (autoUser) {
      row.style.display = '';
      row.className = 'ojf-status ok';
      row.textContent = `账号已自动识别：${autoUser}`;
    } else {
      row.style.display = 'none';
    }
  }

  // ───────────────────── 进度（镜像工作台） ─────────────────────
  const prog = { total: 0, finalByLabel: new Map() };
  const verdictClass = v => /正确|AC|跳过/.test(v || '') ? 'v-ok'
    : /排队|等待|编译中|运行/.test(v || '') ? 'v-wait' : 'v-bad';
  function renderProgress() {
    const fin = prog.finalByLabel.size;
    let ac = 0, bad = 0;
    for (const v of prog.finalByLabel.values()) {
      if (verdictClass(v) === 'v-ok') ac++; else if (verdictClass(v) !== 'v-wait') bad++;
    }
    $('ojfTotal').textContent = prog.total || (fin || '—');
    $('ojfFinal').textContent = prog.total ? `${fin}/${prog.total}` : (fin || '—');
    $('ojfAc').textContent = ac || '—';
    $('ojfBad').textContent = bad || '—';
    const total = prog.total || fin;
    const pct = total ? Math.round(fin / total * 100) : 0;
    $('ojfPct').textContent = pct + '%';
    const fill = $('ojfFill');
    fill.style.width = pct + '%';
    fill.classList.toggle('done', total > 0 && fin >= total);
    // 标题栏状态芯片同步百分比（运行中才带，空闲恢复引擎发来的文案）
    if (running) $('ojfState').textContent = `运行中 ${pct}%`;
    // 收起的小球常驻反馈：显示实时百分比 + 运行中呼吸动画，随时了解进度
    if (ball.classList.contains('on')) {
      ball.innerHTML = running ? (pct + '%') : 'PDSU<br>助手';
      ball.classList.toggle('busy', running);
    }
  }
  function markFinal(label, verdict) {
    if (!label) return;
    prog.finalByLabel.set(label, verdict || '');
    renderProgress();
    renderResults();
  }

  // ───────────────────────── 结果表（实时：生成中/已提交/判决各阶段都出行） ─────────────────────────
  const resRows = new Map();    // label → {label, verdict, time, memory}
  const codeByLabel = new Map(); // label → 最近一次 AI 生成的完整代码（「查看」浮层用）
  function renderResults() {
    const body = $('ojfResBody');
    const items = [...resRows.values()];
    body.innerHTML = '';
    for (const it of items) {
      const tr = document.createElement('tr');
      const td0 = document.createElement('td'); td0.textContent = it.label || ''; tr.appendChild(td0);
      const td1 = document.createElement('td'); td1.textContent = it.verdict || '—';
      td1.className = verdictClass(it.verdict && it.verdict !== '—' ? it.verdict : '');
      tr.appendChild(td1);
      const td2 = document.createElement('td'); td2.textContent = it.time || '—'; tr.appendChild(td2);
      const td3 = document.createElement('td'); td3.textContent = it.memory || '—'; tr.appendChild(td3);
      const td4 = document.createElement('td');
      if (codeByLabel.has(it.label)) {
        const b = document.createElement('button');
        b.className = 'ojf-mini ghost'; b.type = 'button'; b.textContent = '查看';
        b.addEventListener('click', () => openCode(it.label));
        td4.appendChild(b);
      } else td4.textContent = '—';
      tr.appendChild(td4);
      body.appendChild(tr);
    }
    if (!items.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5; td.style.color = '#9ca3af'; td.textContent = '暂无结果';
      tr.appendChild(td); body.appendChild(tr);
    }
    $('ojfResCount').textContent = items.length ? `共 ${items.length} 题` : '';
  }
  // 结果表/进度卡的即时小状态（AI 生成中、已提交等判决……），替换原「—」
  function setStage(label, verdict, extra) {
    if (!label) return;
    const prev = resRows.get(label) || { label };
    resRows.set(label, Object.assign(prev, { verdict, time: prev.time, memory: prev.memory }));
    renderResults();
    if (extra && running) $('ojfSub').textContent = extra;
  }
  // 查看生成代码浮层
  function openCode(label) {
    $('ojfCodeTitle').textContent = `${label} · 生成的代码`;
    $('ojfCodePre').textContent = codeByLabel.get(label) || '（没有代码记录）';
    $('ojfCodeOv').style.display = '';
  }
  $('ojfCodeClose').addEventListener('click', () => { $('ojfCodeOv').style.display = 'none'; });
  $('ojfCodeCopy').addEventListener('click', () => {
    const txt = $('ojfCodePre').textContent;
    try { navigator.clipboard.writeText(txt); $('ojfCodeCopy').textContent = '✓ 已复制'; }
    catch (_) { $('ojfCodeCopy').textContent = '复制失败'; }
    setTimeout(() => { $('ojfCodeCopy').textContent = '复制'; }, 1600);
  });

  // ───────────────────────── 日志 ─────────────────────────
  function addLog(msg, cls = '') {
    const box = $('ojfLog');
    const line = document.createElement('div');
    const t = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    line.innerHTML = `<span class="t">[${t}]</span> `;
    const span = document.createElement('span');
    if (cls) span.className = cls;
    span.textContent = String(msg); // textContent 渲染，天然无 XSS
    line.appendChild(span);
    box.appendChild(line);
    while (box.childNodes.length > 200) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }

  // ───────────────────────── 状态 / 事件（来自工作台广播） ─────────────────────────
  let running = false;
  let sessLogged = null; // 引擎侧 OJ 登录态（true/false/null=未知），开始前检查用
  function setState(run, text) {
    running = !!run;
    const el = $('ojfState');
    el.textContent = text || (run ? '运行中' : '空闲');
    el.classList.toggle('busy', !!run);
    $('ojfStart').disabled = !!run;
    $('ojfStop').disabled = !run;
    if (!run && ball.classList.contains('on')) { // 停止后小球恢复默认文案
      ball.innerHTML = 'PDSU<br>助手';
      ball.classList.remove('busy');
    }
  }

  function renderEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    const t = ev.target && ev.target.label ? ev.target.label + ' ' : '';
    switch (ev.type) {
      case 'englog': // 引擎内部错误/警告直传（引擎 iframe 在页面上不可见，不转传用户永远看不到）
        addLog(ev.text || '', ev.cls || '');
        break;
      case 'interrupted': // 页面刷新/关闭杀掉了引擎：明确告知中断 + 恢复上次进度数字
        addLog(`⚠ 上次任务（cid=${ev.cid}）跑到 已判 ${ev.judged}/${ev.total}（AC ${ev.ac}、未通过 ${ev.bad}）时，页面被刷新/关闭，任务中断了。`, 'er');
        addLog('刷新会终止页面里的任务，这是浏览器机制。不用从头再来：已 AC 的题重开会自动跳过，点「🚀 开始提交」继续即可。', 'wn');
        prog.total = ev.total || 0;
        prog.finalByLabel = new Map();
        for (let i = 0; i < (ev.judged || 0); i++) prog.finalByLabel.set('#' + i, i < (ev.ac || 0) ? '正确' : '编译错误');
        $('ojfTitle').textContent = `上次任务被刷新中断（cid=${ev.cid}）`;
        $('ojfSub').textContent = `中断于 已判 ${ev.judged}/${ev.total} —— 点「开始提交」继续`;
        renderProgress();
        break;
      case 'preflight':
        addLog(ev.ok ? `预检通过${(ev.items || []).length ? '：' + (ev.items || []).map(x => x.label || x.name || '').filter(Boolean).join('/') : ''}` : '预检未通过', ev.ok ? 'ok' : 'er');
        break;
      case 'targets':
        if (ev.ok) addLog(`题号校验：作业共 ${ev.count} 题，目标题号全部匹配`, 'info');
        else addLog(`⚠ 跳过题号校验：${ev.warn || '无法获取题表'}`, 'wn');
        break;
      case 'solve':
        if (ev.phase === 'start') {
          addLog(`${t}AI 生成中…`, 'info');
          setStage((ev.target || {}).label, 'AI 生成中…', `${(ev.target || {}).label || ''}AI 生成中…`);
        } else if (ev.phase === 'format') addLog(`${t}提交形式：${ev.mode || ''}`, 'info');
        else if (ev.phase === 'dupsame') addLog(`${t}与上一版相同，加码重写`, 'wn');
        else if (ev.phase === 'brace-retry') addLog(`${t}花括号不配平（${ev.detail || ''}），第 ${ev.round}/2 次重做`, 'wn');
        else if (ev.phase === 'brace-fail') addLog(`${t}花括号仍不配平，已拦下未提交：${ev.detail || ''}`, 'er');
        else if (ev.phase === 'empty') addLog(`${t}模型返回空内容：${ev.reason || ''}`, 'er');
        else if (ev.phase === 'empty-boost') addLog(`${t}输出额度疑似被思考耗尽，自动加大到 ${ev.maxTokens} tokens 重试…`, 'wn');
        else if (ev.phase === 'refill') {
          addLog(`${t}格式不合格，打回重做：${ev.reason || ''}`, 'wn');
          if (ev.preview) addLog(`${t}模型输出：${ev.preview}`, 'wn');
        }
        else if (ev.phase === 'verify') addLog(`${t}第 ${ev.round}/${ev.max} 轮校验未过【${ev.validator}】：${ev.diagnosis || ''}`, 'wn');
        else if (ev.phase === 'validator-overruled') addLog(`${t}真编译通过，静态告警被推翻（${(ev.validators || []).join('、')}）${ev.unverified ? '（未验证提交）' : ''}`, 'wn');
        else if (ev.phase === 'validator-contradiction') addLog(`${t}⚠ 编译器推翻了确定性检查：${(ev.validators || []).join('、')}${ev.strict ? '（严格模式：按校验器拦下并重问）' : '（可能是校验器自身 bug）'}`, 'wn');
        else if (ev.phase === 'verify-unverified') addLog(`${t}⚠ 真编译不可用（${(ev.oracle || {}).why || '未知'}），本次未验证提交`, 'wn');
        else if (ev.phase === 'samplecheck-start') addLog(`${t}样例自检：OJ「测试运行」真编译真跑`, 'info');
        else if (ev.phase === 'samplecheck-ce') addLog(`${t}测试运行：编译错误（回喂模型重写）`, 'wn');
        else if (ev.phase === 'samplecheck') {
          if (ev.ok) addLog(`${t}样例自检通过（OJ 真跑一致）`, 'ok');
          else addLog(`${t}真跑输出不符，打回重做`, 'wn');
        }
        else if (ev.phase === 'samplecheck-retry') addLog(`${t}样例第 ${ev.round}/${ev.max} 次重做`, 'wn');
        else if (ev.phase === 'samplecheck-fail') addLog(`${t}样例 ${ev.rounds} 轮仍不符，拦下不提交（交上去也是 WA）`, 'er');
        else if (ev.phase === 'thinking-escalated') addLog(`${t}样例/编译反复不过 → 下一轮自动开启思考模式`, 'wn');
        else if (ev.phase === 'samplecheck-skip') addLog(`${t}跳过样例自检（${ev.error || '无样例'}）`, '');
        else if (ev.phase === 'blocked') {
          const label = (ev.target || {}).label;
          const v = `未提交：${ev.reason || '被校验拦下'}`;
          addLog(`${t}${ev.reason || '已拦下未提交'}`, 'er');
          // 被拦下也要在结果表里留一行，否则整题消失、看起来"只显示正确的"
          if (label) {
            resRows.set(label, { label, verdict: v, time: '', memory: '' });
            markFinal(label, v);
          }
        }
        else if (ev.phase === 'done') {
          addLog(`${t}生成完成（${ev.codeChars} 字）`, 'ok');
          // 保存完整代码（结果表「查看」浮层用）
          if (ev.source && (ev.target || {}).label) codeByLabel.set(ev.target.label, ev.source);
          setStage((ev.target || {}).label, '已生成，准备提交…', `${(ev.target || {}).label || ''}生成完成，准备提交…`);
        }
        break;
      case 'submit':
        if (ev.accepted) {
          addLog(`${t}提交成功 ✓`, 'ok');
          setStage((ev.target || {}).label, '已提交，排队判题中…', `${(ev.target || {}).label || ''}已提交，等判决…`);
        } else {
          addLog(`${t}提交失败：${ev.error || 'HTTP ' + ev.http}`, 'er');
          setStage((ev.target || {}).label, '提交失败：' + (ev.error || 'HTTP ' + ev.http),
            `${(ev.target || {}).label || ''}提交失败`);
        }
        break;
      case 'skipac':
        addLog(`${t}未提交：此题此前已 AC。要强制重做请关掉「已 AC 跳过」勾选`, 'wn');
        markFinal((ev.target || {}).label, '未提交（此前已 AC，跳过）');
        break;
      case 'skipac-unavailable':
        addLog(`⚠ 已 AC 列表没读全（${ev.reason || '状态页异常'}）—— 本次不启用「已 AC 跳过」`, 'wn');
        break;
      case 'user-mismatch':
        addLog(`✗ 配置的 user（${ev.configured}）与服务端登录账号（${ev.actual}）不一致，已停止本批`, 'er');
        break;
      case 'user-unverified':
        addLog(`⚠ 服务端 302 未带 user_id，无法证实账号（${ev.user}）：本次不启用「已 AC 跳过」`, 'wn');
        break;
      case 'auth-expired':
        addLog(`✗ 会话已失效（${ev.detail || 'submit.php 500/0 字节'}），已停止本批：请重新登录 OJ 后重跑`, 'er');
        break;
      case 'ownership-unknown':
        addLog(`⚠ ${ev.hint || '未确认本人 OJ 账号，本批判决不做归属'}`, 'wn');
        break;
      case 'formfields':
        addLog(`⚠ ${ev.hint || '提交页未取到隐藏校验字段，已回落默认值'}`, 'wn');
        break;
      case 'poll':
        if (ev.warn) addLog(`${t}轮询警告：${ev.warn}`, 'wn');
        for (const s of ev.snapshot || []) {
          resRows.set(s.label, s);
          if (s.isFinal && s.verdict) {
            markFinal(s.label, s.verdict);
            addLog(`${s.label} 判决：${s.verdict}`, verdictClass(s.verdict) === 'v-ok' ? 'ok' : (verdictClass(s.verdict) === 'v-wait' ? '' : 'er'));
          }
        }
        break;
      case 'retry':
        addLog(`第 ${ev.attempt} 轮重试：${(ev.labels || []).join(', ')}`, 'wn');
        if (running) $('ojfSub').textContent = `第 ${ev.attempt} 轮重试中…`;
        break;
      case 'memory':
        addLog(`${(ev.target || {}).label || ''} 此前交过 ${ev.attempts} 次，已自动带上历史记录`, 'wn');
        break;
      case 'done':
        addLog(ev.fatal ? `结束：${ev.reason || '异常'}`
          : (ev.skippedAc ? `完成：AC ${ev.ac || 0}/${ev.total || 0}，另有 ${ev.skippedAc} 题此前已 AC 未提交`
            : `完成：AC ${ev.ac || 0}/${ev.total || 0}`), ev.fatal ? 'er' : 'ok');
        if (ev.perf) {
          const f = ms => (Number(ms || 0) / 1000).toFixed(1);
          addLog(`⏱ 本批 ${f(ev.perf.totalMs)}s：生成 ${f(ev.perf.solveMs)}s / 提交 ${f(ev.perf.submitMs)}s / 判决 ${f(ev.perf.verdictMs)}s`
            + `，tokens ${ev.perf.tokens || 0}，真编译 ${ev.perf.proofCalls || 0} 次`);
        }
        if (ev.items) {
          for (const it of ev.items) if (it && it.label) markFinal(it.label, it.verdict || it.error || '');
          resRows.clear();
          for (const it of ev.items) if (it && it.label) resRows.set(it.label, it);
          renderResults();
        }
        if (!ev.fatal && ev.items && ev.items.length) $('ojfSub').textContent = '任务完成';
        break;
      case 'stopped':
        addLog('已停止', 'wn');
        break;
      default:
        if (ev.type === 'cedetail') addLog(`${t}取到编译错误详情`, 'info');
        else if (ev.type === 'baseline') addLog(`基线：已有 ${ev.count} 条提交记录`);
        break;
    }
  }

  // ───────────────────── 任务引擎（offscreen 后台优先，iframe 内嵌兜底） ─────────────────────
  // AI 跨域请求必须由扩展页面发出（内容脚本受页面 CORS 限制）。
  //   offscreen 模式：引擎挂在 chrome.offscreen 隐藏文档里，独立于任何网页存活——
  //                   页面刷新/关闭不影响任务，面板重开后经 getstate 快照自动重新接上（主方案）。
  //   iframe 模式：dashboard.html?embedded=1 以 1x1 内嵌进本页（offscreen 不可用时的兜底/测试）。
  const engine = {
    frame: $('ojfEngine'),
    mode: 'none',   // 'offscreen' | 'iframe' | 'none'（预览）
    ready: false,
    pending: [],
    check: null,
    providers: null,
    gotState: false, // 引擎是否回过状态（看门狗用）
    send(type, payload) {
      if (!HAS_RUNTIME || this.mode === 'none') return false;
      if (this.mode === 'offscreen') {
        try { chrome.runtime.sendMessage({ type: 'oj-engine', cmd: type, payload }, () => { void chrome.runtime.lastError; }); return true; }
        catch (_) { return false; }
      }
      if (!this.ready) { this.pending.push([type, payload]); return false; }
      try { this.frame.contentWindow.postMessage({ __ojEmb: true, type, payload }, '*'); return true; }
      catch (_) { return false; }
    },
    async boot() {
      if (!HAS_RUNTIME) return;
      // 1) 优先 offscreen 后台引擎：页面刷新不影响任务
      let resp = null;
      try {
        resp = await new Promise(res => {
          try { chrome.runtime.sendMessage({ type: 'oj-ensure' }, r => { void chrome.runtime.lastError; res(r); }); }
          catch (_) { res(null); }
        });
      } catch (_) { /* 忽略 */ }
      if (resp && resp.ok) {
        this.mode = 'offscreen';
        this.ready = true;
        addLog('引擎已挂到扩展后台：刷新/关闭本页面不会中断任务，重开页面自动接上进度。', 'ok');
        this.send('getstate');
        // 看门狗：文档建了但迟迟不回状态 = 扩展刚更新过、引擎文档还是旧代码。
        // 没有它，用户只会看到"配置全空/登录态检测中"，不知道该去重载扩展。
        setTimeout(() => {
          if (!engine.gotState) addLog('⚠ 引擎文档已创建，但 3 秒内没回任何状态 —— 配置暂时是空的。'
            + '如果刚更新过插件：打开 chrome://extensions 点本扩展的「重新加载」，再刷新本页即可。', 'wn');
        }, 3000);
        return;
      }
      // 2) 兜底：iframe 内嵌引擎（offscreen API 不可用等场景）
      this.mode = 'iframe';
      try { this.frame.src = chrome.runtime.getURL('dashboard.html?embedded=1'); }
      catch (_) { /* 预览模式无 runtime */ }
    },
    flush() {
      const q = this.pending; this.pending = [];
      for (const [t, p] of q) this.send(t, p);
    },
  };

  // 引擎回执（iframe postMessage 与 offscreen oj-reply 两通道共用）
  function handleEngineReply(d) {
    if (!d || typeof d !== 'object') return;
    switch (d.type) {
      case 'state': applyEngineState(d); break;
      case 'saved':
        $('ojfSaved').textContent = '✓ 已保存';
        setTimeout(() => { $('ojfSaved').textContent = ''; }, 2000);
        break;
      case 'checkdone':
        $('ojfCheckOut').textContent = d.text || '';
        engine.check = d.check || null; // 失败时清掉，绝不用旧题表填充
        fillFromCheck();
        break;
      case 'llmdone':
        $('ojfLlmOut').textContent = d.text || '';
        break;
    }
  }
  // 引擎状态快照落到面板：回填全部配置 + offscreen 模式重接运行中任务的进度/结果/代码
  function applyEngineState(d) {
    const c = d.cfg || {};
    $('ojfBase').value = c.base || '';
    $('ojfCid').value = c.cid || '';
    $('ojfPwd').value = c.contestPassword || '';
    // 用户名免手填：优先读当前页面 DOM（账号切换会自动跟上），引擎存过/学到的作兜底
    autoUser = detectUserFromDom() || String(c.user || '').trim();
    refreshUserRow();
    setTgtRows(c.targets || '');
    const ms = Number(c.submitGap) || 3000;
    $('ojfGapMin').value = Math.floor(ms / 60000);
    $('ojfGapSec').value = Math.round((ms % 60000) / 1000);
    $('ojfRetry').value = c.autoRetry != null ? c.autoRetry : 2;
    $('ojfVerifyRetry').value = c.maxVerifyRetry != null ? c.maxVerifyRetry : 5;
    $('ojfMaxTokens').value = c.maxTokensPerProblem != null ? c.maxTokensPerProblem : 0;
    $('ojfTimeout').value = c.timeoutSec != null ? c.timeoutSec : 120;
    $('ojfSkipAc').checked = c.skipAc !== false;
    $('ojfDryRun').checked = !!c.dryRun;
    $('ojfSelfCheck').checked = c.selfCheck !== false;
    $('ojfVerifyStrict').checked = c.verifyStrict === true;
    $('ojfVerifyContradiction').checked = c.verifyContradictionBlock === true;
    // 服务商列表必须先落位，再按保存值回填选中项 —— 顺序反了会被顶回第一个 option
    if (d.providers && Object.keys(d.providers).length) { engine.providers = d.providers; providerFilled = false; }
    fillProviderSelect(c.provider, c.llmBase, c.model);
    $('ojfKey').value = c.apiKey || '';
    // 模型/接口地址必须显式回填（只在切换服务商时才自动带出，恢复配置不会带）
    $('ojfModel').value = c.model || '';
    $('ojfLlmBase').value = c.llmBase || '';
    $('ojfPromptExtra').value = c.promptExtra || '';
    $('ojfThinking').checked = !!c.thinking;
    syncThinkingHint();
    $('ojfSess').textContent = d.logged ? '已登录 OJ，会话就绪' : '未检测到 OJ 登录态 —— 请先在本页登录';
    $('ojfSess').className = 'ojf-status ' + (d.logged ? 'ok' : 'bad');
    sessLogged = !!d.logged;
    engine.gotState = true; // 看门狗标记：引擎确实回过话
    // offscreen 快照：把运行中（或刚结束）任务的进度/结果/代码恢复到面板
    if (d.snap && d.task && d.task.total) {
      prog.total = d.task.total || 0;
      prog.finalByLabel = new Map();
      resRows.clear();
      for (const f of d.finals || []) {
        prog.finalByLabel.set(f.label, f.verdict || '');
        resRows.set(f.label, { label: f.label, verdict: f.verdict || '—', time: f.time || '', memory: f.memory || '' });
      }
      for (const [k, v] of Object.entries(d.codes || {})) codeByLabel.set(k, v);
      $('ojfTitle').textContent = d.task.title || '任务进行中';
      $('ojfSub').textContent = d.running ? '运行中…（已重新接上后台任务）' : '已结束';
      renderProgress();
      renderResults();
      if (d.running) addLog('已重新接上后台任务：面板显示的就是引擎的实时状态。', 'ok');
    }
    setState(d.running, d.text);
  }

  window.addEventListener('message', ev => {
    const d = ev.data;
    if (!d || d.__ojEmb !== true || ev.source !== engine.frame.contentWindow) return;
    switch (d.type) {
      case 'ready':
        engine.ready = true; engine.flush();
        engine.send('getstate');
        break;
      case 'providers':
        engine.providers = d.providers || {};
        providerFilled = false; // 重新填充
        fillProviderSelect();
        break;
      case 'oj-event':
        if (d.event) renderEvent(d.event);
        break;
      case 'oj-state':
        setState(d.running, d.text);
        break;
      case 'oj-task':
        prog.total = d.total || 0;
        prog.finalByLabel = new Map();
        resRows.clear(); renderResults();
        $('ojfTitle').textContent = d.title || '任务进行中';
        $('ojfSub').textContent = '运行中…';
        renderProgress();
        break;
      default:
        handleEngineReply(d);
        break;
    }
  });

  function readPanelCfg() {
    // 每次读配置都重抓一次导航栏用户名（用户可能在面板打开后才登录/换号）
    autoUser = detectUserFromDom() || autoUser;
    refreshUserRow();
    return {
      base: $('ojfBase').value.trim(),
      cid: $('ojfCid').value.trim(),
      contestPassword: $('ojfPwd').value,
      user: autoUser,
      targets: getTgtRowsStr(),
      submitGap: (Math.max(0, Number($('ojfGapMin').value) || 0)) * 60000
        + (Math.max(0, Number($('ojfGapSec').value) || 0)) * 1000,
      autoRetry: Number($('ojfRetry').value) || 0,
      maxVerifyRetry: $('ojfVerifyRetry').value === '' ? 5 : (Number($('ojfVerifyRetry').value) || 0),
      maxTokensPerProblem: Number($('ojfMaxTokens').value) || 0,
      timeoutSec: Number($('ojfTimeout').value) || 120,
      skipAc: $('ojfSkipAc').checked,
      dryRun: $('ojfDryRun').checked,
      selfCheck: $('ojfSelfCheck').checked,
      verifyStrict: $('ojfVerifyStrict').checked,
      verifyContradictionBlock: $('ojfVerifyContradiction').checked,
      provider: $('ojfProvider').value || undefined,
      apiKey: $('ojfKey').value.trim(),
      model: $('ojfModel').value.trim(),
      llmBase: $('ojfLlmBase').value.trim(),
      promptExtra: $('ojfPromptExtra').value,
      thinking: $('ojfThinking').checked,
    };
  }

  let providerFilled = false;
  // 按当前服务商刷新提示文案与「申请 Key」链接（与工作台同源：lib/providers.js 的 docs/docsLabel/tip）
  function refreshProvHint() {
    const p = engine.providers && engine.providers[$('ojfProvider').value];
    const tip = $('ojfProvTip'), link = $('ojfKeyLink'), keyTip = $('ojfKeyTip');
    if (tip) tip.textContent = (p && p.tip) || '';
    if (link) {
      if (p && p.docs) {
        link.href = p.docs;
        link.textContent = '→ ' + (p.docsLabel || '申请 API Key');
        link.style.display = '';
      } else {
        link.removeAttribute('href');
        link.textContent = '';
        link.style.display = 'none';
      }
    }
    if (keyTip) {
      keyTip.textContent = 'Key 只保存在你自己的电脑里，不会上传给任何第三方。'
        + ((p && p.docsLabel) ? ('申请若要点数/付费，认准「' + p.docsLabel.replace(/^去 /, '') + '」页面，别把 Key 发给别人。') : '');
    }
  }
  function fillProviderSelect(current, llmBase, model) {
    const sel = $('ojfProvider');
    if (!providerFilled && engine.providers) {
      for (const [id, p] of Object.entries(engine.providers)) {
        const opt = document.createElement('option');
        opt.value = id; opt.textContent = p.label || id;
        sel.appendChild(opt);
      }
      providerFilled = true;
    }
    if (current) sel.value = current;
    else if (llmBase !== undefined) { /* 交给引擎侧 matchProvider 的结果 */ }
    refreshProvHint();
    // 切服务商自动带出预设地址/模型（custom 除外）
    sel.onchange = () => {
      const p = engine.providers && engine.providers[sel.value];
      if (p && sel.value !== 'custom') { $('ojfLlmBase').value = p.baseUrl; $('ojfModel').value = p.model; }
      refreshProvHint();
    };
  }

  // ───────────────────────── 配置自动保存（防刷新丢失） ─────────────────────────
  // 改任何字段 0.8 秒后自动存到引擎（引擎写 chrome.storage），不用非得点「保存配置」；
  // 「💾 保存配置」按钮保留作手动兜底。运行中不自动存，避免覆盖任务正在用的配置。
  let saveTimer = null;
  function queueAutosave() {
    if (!HAS_RUNTIME || running) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => engine.send('savecfg', { cfg: readPanelCfg() }), 800);
  }
  root.addEventListener('input', queueAutosave);
  root.addEventListener('change', queueAutosave);

  // ───────────────────────── 按钮动作 ─────────────────────────
  $('ojfStart').addEventListener('click', () => {
    if (running) return;
    const cfg = readPanelCfg();
    // 开始前完整性检查：把所有没完成的步骤一次性列清楚（这个日志窗口就是看状态的）
    const missing = [];
    if (!cfg.base) missing.push(['站点地址没填', '「⚙️ 配置」→ 站点地址（一般是 http://39.106.228.241）', 'cfg']);
    if (!cfg.cid) missing.push(['作业 CID 没填', '「⚙️ 配置」→ 作业 CID（OJ 作业页地址栏里 cid= 后面的数字）', 'cfg']);
    if (!cfg.targets) missing.push(['题目范围是空的', '「⚙️ 配置」→ 点「🔍 检查题数」自动填满，或点「+ 添加一行」手动加', 'cfg']);
    if (!cfg.apiKey) missing.push(['API Key 没填', '「🤖 AI 设置」→ 粘贴 API Key（没有就点页面里的「→ 申请 Key」链接去注册）', 'ai']);
    if (!cfg.model) missing.push(['模型没填', '「🤖 AI 设置」→ 模型名（选好服务商会自动带出）', 'ai']);
    if (sessLogged === false) missing.push(['没检测到 OJ 登录态', '先在当前 OJ 页面登录账号，登录好再回来点开始', null]);
    if (missing.length) {
      addLog(`还不能开始：有 ${missing.length} 步没完成 ——`, 'er');
      for (const [what, how] of missing) addLog(`✗ ${what} → ${how}`, 'er');
      addLog('补好后重新点「🚀 开始提交」即可。', 'wn');
      const first = missing[0][2];
      if (first) showTab(first);
      return;
    }
    // 组合陷阱：严格模式 + 关掉自检 = 所有题都会因"无验证"被拦下，一题也交不出去
    if (cfg.verifyStrict && cfg.selfCheck === false) {
      addLog('⚠ 已勾选「无真编译时拦下」，但同时关闭了「OJ测试自检」：所有题都会因没有验证而被拦下，一题也交不出去。要么关掉严格，要么打开自检。', 'er');
      showTab('cfg');
      return;
    }
    engine.send('startapply', { cfg });
    addLog(`开始：cid=${cfg.cid}，${cfg.targets}`, 'info');
    addLog(engine.mode === 'offscreen'
      ? '任务在扩展后台运行：刷新/关闭本页面不会中断，关掉再打开会自动重新接上进度。'
      : '提示：任务在当前页面里运行，刷新/关闭本页会中断任务（中断后重开，已 AC 的题自动跳过）。', 'wn');
  });
  $('ojfStop').addEventListener('click', () => {
    engine.send('stop');
    addLog('已发送停止请求：当前步骤完成后停下（若正在生成答案，等这道题跑完就停）…', 'wn');
  });
  $('ojfSave').addEventListener('click', () => engine.send('savecfg', { cfg: readPanelCfg() }));
  $('ojfCheck').addEventListener('click', () => {
    $('ojfCheckOut').textContent = '检查中…';
    engine.send('check', { cfg: readPanelCfg() });
  });
  $('ojfTestLlm').addEventListener('click', () => {
    $('ojfLlmOut').textContent = '测试中…';
    engine.send('testllm', { cfg: readPanelCfg() });
  });
  $('ojfShowKey').addEventListener('click', () => {
    const inp = $('ojfKey');
    inp.type = inp.type === 'password' ? 'text' : 'password';
    $('ojfShowKey').textContent = inp.type === 'password' ? '显示' : '隐藏';
  });
  function showCfgTab() {
    showTab('cfg');
  }
  function showTab(p) {
    const btn = root.querySelector(`.ojf-tab[data-p="${p}"]`);
    if (btn) btn.click();
  }

  // 启动：offscreen 后台引擎优先，不可用回退 iframe 内嵌（扩展环境才有 runtime）
  if (HAS_RUNTIME) engine.boot();
  else addLog('预览模式（本地页面，无扩展通道）——配置表单为演示', 'info');

  // ───────────────────────── 接收广播（offscreen 引擎事件经 background 转发到这里） ─────────────────────────
  if (HAS_RUNTIME) {
    chrome.runtime.onMessage.addListener(msg => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'oj-event') renderEvent(msg.event);
      else if (msg.type === 'oj-state') { if (msg.snap) applyEngineState(msg); else setState(msg.running, msg.text); }
      else if (msg.type === 'oj-reply') handleEngineReply(msg.payload);
      else if (msg.type === 'oj-task') {
        prog.total = msg.total || 0;
        prog.finalByLabel = new Map();
        resRows.clear(); renderResults();
        $('ojfTitle').textContent = msg.title || '任务进行中';
        $('ojfSub').textContent = '运行中…';
        renderProgress();
      }
    });
  }

  window.__ojPanelReady = true;
})();
