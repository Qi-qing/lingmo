/* 泠墨 · fengya.js —— 风雅对局页脚本（v0.2 期末，交接稿 §1.2 / §3 / §4）
 * 槽位：Lingmo.Fengya
 * 依赖：lingmo.js → config / storage / judge / audio / clock / input 六槽位 + data/* 三件
 *       （poem-jingyesi / validator / keyrows）；页面 → 模式 → 引擎，引擎不反向依赖模式（泠-63 / 42）。
 * 纪律：
 *   - 判定原语零改动；「合律 / 出律 / 失律」映射、hold 状态机、品级词表全在本文件（泠-42）。
 *   - 音频时钟为唯一判级时基：一律 Clock.now()，绝不读 event.timeStamp（泠-40）。
 *   - 判级 / 墨量 / 阈值 / 校准 / 流速范围全部取 Lingmo.Config.finals，本文件不留判级魔法数字。
 *   - 局内零 HUD：墨量由纸面墨色 + 溅墨回吸演出播报，不显示任何数字（泠-19 / 56）。
 *   - 纯 file://：零 fetch / 零 XHR / 零外链 / 零 module / 零构建。
 *
 * 结构性常量（非判级数值，住所属文件头部；泠-63）：
 *   DESIGN_W/H 舞台；JUDGE_X 墨珠判定点 x（单轨无判定线，见泠-103）；
 *   LANE_RIGHT = #lane 可见宽度 / 轨迹线右端（美术端对齐用）；
 *   SPAWN_X = 屏幕外生成点（数值真源 config.finals.lanes.spawnX，泠-104：note 从屏幕外飞入）；
 *   来字提前量 = 谱面前奏（首 note 的 t，运行时读，不留魔法数字）/ flow，且钳制不超过前奏：
 *     保证每颗 note 的生成时刻 now = n.t - lead ≥ 0，开局瞬间没有「已在场内」的 note；
 *   LIT_STEP_MS 结算逐字点亮的演出步进（纯演出）。
 * 泠-104 归中口径：progress 由 SPAWN_X 起算、全程连续；y=f(x) 走抛物线 / 滚摆线（config.lanes.curve），
 *   x 公式对所有 note 同一式 ⇒ 水平速度严格一致；不再设 opacity 淡入，靠 #stage 裁切飞入。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  var doc = global.document;
  if (!doc || !Lingmo || !Lingmo.Config || !Lingmo.Judge || !Lingmo.Data) return;

  var Config = Lingmo.Config;
  var Store = Lingmo.Storage.scope('fengya');
  var GStore = Lingmo.Storage.global;
  var Judge = Lingmo.Judge;
  var Audio = Lingmo.Audio;
  var Clock = Lingmo.Clock;
  var Input = Lingmo.Input;
  var Data = Lingmo.Data;
  var KeyRows = Data.KeyRows;   /* 三行位置纯函数（data/keyrows.js）；脚本清单保证已加载，缺失则降级单轨 */

  var DESIGN_W = 1920, DESIGN_H = 1080;
  var JUDGE_X = 220;       /* 墨珠判定点在 #lane 内的 x（中央轨迹线上，与 CSS 同步；单轨无判定线） */
  var LANE_RIGHT = 1280;   /* #lane 可见宽度 / 轨迹线右端（美术端对齐用，不再是生成点） */
  var LIT_STEP_MS = 90;    /* 结算逐字点亮演出步进（纯演出） */
  var DIFF_NAME = { yao: '谣', yin: '吟', fu: '赋' };
  var BADGE_NAME = { AP: '金声玉振', FC: '文不加点', Clear: '诗成', Crash: '未成' };
  /* 〔泠-120〕导出 PNG 的 canvas 无 CSS 变量可读，字体栈在此镜像一份。
   * 旧值留文本：'XXpx KaiTi, STKaiti, serif'（canvas 不支持 var(--font-kai)）。
   * 公网缺华文行楷时回退内置志莽行书，不落回楷体。 */
  var FONT_XINGKAI = '"华文行楷", "STXingkai", "STXingkai SC", "Xingkai SC", "Zhi Mang Xing", serif';  /* 泠-155 U2：与 CSS @font-face 有空格注册名同步，防内置字体失配 */

  var cfg = Config.resolve();
  var F = cfg.finals;
  var W = F.windows;                   /* 判定窗 50/120/400，从 CONFIG 取 */
  var P = cfg.ui.palette;
  var UI = cfg.ui;
  /* 屏幕外生成点：绝对 x = #lane.left(100) + SPAWN_X = 2020 > 舞台 1920。
     note 恒不透明，靠 #stage overflow:hidden 从屏幕外裁切飞入（泠-104）。 */
  var SPAWN_X = num(F.lanes.spawnX, 1920);

  function byId(id) { return doc.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, fb) { return (typeof v === 'number' && isFinite(v)) ? v : fb; }

  /* ---- ① 色值 / 舞台（唯一真源在 config.js） ---- */
  function syncCssVars() {
    var root = doc.documentElement;
    Object.keys(P).forEach(function (k) { root.style.setProperty('--' + k, P[k]); });
  }
  /* 舞台缩放系数（唯一算法，fitStage 与选关拖拽共用，泠-150）：
   * 鼠标 clientX 是屏幕 px，scrollLeft 是舞台内布局 px；非 1920×1080 下 stage 被
   * 缩放 s<1，拖拽位移必须除以 s 才能「跟手」，否则屏幕拖 100px 只滚 71px。 */
  function stageScale() {
    return Math.max(UI.minScale,
      Math.min(global.innerWidth / DESIGN_W, global.innerHeight / DESIGN_H));
  }
  function fitStage() {
    var s = stageScale();
    var st = byId('stage');
    if (st) st.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }

  /* ---- ② 三幕切换 ---- */
  function showAct(id) {
    ['act-select', 'act-play', 'act-result'].forEach(function (a) {
      var n = byId(a);
      if (n) n.classList.toggle('is-active', a === id);
    });
    screen = id === 'act-select' ? 'select' : (id === 'act-play' ? 'play' : 'result');
  }
  /* 返回园门也走墨幕接力：先让 #handoff-solid 在 300ms 内盖满，70% 时跳回
   * index.html?enter=1，由园门首帧接播退场。无接力层时直接跳。 */
  var goingHome = false;
  function goHome() {
    if (goingHome) return;
    var solid = byId('handoff-solid');
    if (!solid) { global.location.href = 'index.html'; return; }
    goingHome = true;
    solid.classList.add('to-index');
    global.setTimeout(function () { global.location.href = 'index.html?enter=1'; }, 210);
  }

  /* ---- ③ 校准 / 流速（模式级持久化，泠-58） ---- */
  var calib = clamp(num(Store.get('calibration'), 0), F.calibRange[0], F.calibRange[1]);
  var flow = clamp(num(Store.get('flow'), 1), F.flowRange[0], F.flowRange[1]);

  function fmtCalib(v) { return (v > 0 ? '+' : '') + v + ' ms'; }
  function fmtFlow(v) { return v.toFixed(1) + '×'; }
  /* 旧版同步/绑定留文本（选关三滑块 + 局内 calib2；新版设置页用 set-* 前缀，勿删）：
  function syncTune() {
    [['calib', 'calib-val', calib, fmtCalib], ['calib2', 'calib2-val', calib, fmtCalib]].forEach(...);
    ...
  }
  */
  /* 泠-121：滑杆的 --pct 供纯 CSS 画墨迹进度；旧 tune 面板同写，零新增 DOM。 */
  function paintRange(n) {
    if (!n) return;
    var lo = Number(n.min) || 0, hi = Number(n.max) || 1;
    var pct = hi > lo ? clamp((Number(n.value) - lo) / (hi - lo) * 100, 0, 100) : 0;
    n.style.setProperty('--pct', pct.toFixed(2) + '%');
  }
  function syncTune() {
    [['calib', 'calib-val', calib, fmtCalib],
     ['calib2', 'calib2-val', calib, fmtCalib],
     ['set-calib', 'set-calib-val', calib, fmtCalib]].forEach(function (r) {
      var s = byId(r[0]), o = byId(r[1]);
      if (s) { s.value = String(r[2]); paintRange(s); }
      if (o) o.textContent = r[3](r[2]);
    });
    [['flow', 'flow-val'], ['set-flow', 'set-flow-val']].forEach(function (r) {
      var fs = byId(r[0]), fo = byId(r[1]);
      if (fs) { fs.value = String(flow); paintRange(fs); }
      if (fo) fo.textContent = fmtFlow(flow);
    });
  }
  function initTuneRanges() {
    [['calib', F.calibRange], ['calib2', F.calibRange], ['set-calib', F.calibRange],
     ['flow', F.flowRange], ['set-flow', F.flowRange]].forEach(function (r) {
      var n = byId(r[0]);
      if (n) { n.min = String(r[1][0]); n.max = String(r[1][1]); }
    });
    function onCalib(e) {
      calib = Number(e.target.value);
      Store.set('calibration', calib);
      syncTune();
    }
    function onFlow(e) {
      flow = Number(e.target.value);
      Store.set('flow', flow);
      syncTune();
    }
    ['calib', 'calib2', 'set-calib'].forEach(function (id) {
      var n = byId(id); if (n) n.addEventListener('input', onCalib);
    });
    ['flow', 'set-flow'].forEach(function (id) {
      var n = byId(id); if (n) n.addEventListener('input', onFlow);
    });
  }

  /* ---- ④ 选谱（竹简带谱块，泠-106）----
   * 谱面信息竖排直接写在竹简上，随滚动移动；「藏卷」= 历史最佳记录：
   * 有 grade 盖品级单字朱印（成色字色），未成（crash）灰印「未」，无记录写「无」；
   * 印章单击开藏卷查看层（回看结算诗文图）。数据字段零新增（读 rec.fengya.* 存档）。
   */
  function bestRecOf(chart) {
    var box = GStore.get('rec.fengya.' + chart.id + '.' + chart.difficulty);
    return (box && box.best) || null;
  }
  function sealMiniHtml(rec) {
    if (!rec) return '<span class="seal-mini is-empty">无</span>';
    if (!rec.grade) return '<span class="seal-mini is-crash">未</span>';
    return '<span class="seal-mini" data-se="' + rec.grade.charAt(1) + '">' + rec.grade.charAt(0) + '</span>';
  }
  /* 泠-179：风雅选谱幕就地删草稿谱。只清草稿通道与其独立成绩档，
   * 内置谱 / 玩法 / 判定 / storage 契约零改；编辑器「清草稿」入口保留。 */
  function eraseDraft(chart) {
    if (!chart || chart.id !== '__draft') return false;
    GStore.remove('fengya.draft');
    GStore.remove('rec.fengya.__draft.' + (chart.difficulty || 'yao'));
    return true;
  }
  function buildSelect() {
    var host = byId('chart-list');
    if (!host) return;
    host.innerHTML = '';   /* 泠-179：删谱后 rebuild 必须清旧简，否则草稿幽灵残留 */
    var Poems = Data.Poems || {};
    /* 泠-165：推敲「试打」写入的草稿谱并入选谱幕，独立 id 不污染内置谱成绩档。
     * 只读 localStorage 通道（lingmo.fengya.draft），零 fetch、零 schema 变更。 */
    var draft = (typeof GStore !== 'undefined' && GStore.get) ? GStore.get('fengya.draft') : null;
    if (draft && Array.isArray(draft.zi) && Array.isArray(draft.notes)) {
      Poems = JSON.parse(JSON.stringify(Poems));
      Poems.__draft = JSON.parse(JSON.stringify(draft));
      Poems.__draft.id = '__draft';
      Poems.__draft.title = String(draft.title || '未题') + ' · 草稿';
    }
    var ids = Object.keys(Poems);
    if (!ids.length) {
      host.innerHTML = '<div class="quiet">谱面尚未内置（data/*.js 缺货）。</div>';
      return;
    }
    /* 泠-126：row-reverse 首子元素落在最右端。先放 240px 屏外续接段，
       使第一片竹简右缘正好切在舞台右缘，竹简带像继续伸出屏幕外。 */
    var tail = doc.createElement('div');
    tail.className = 'slip-tail';
    host.appendChild(tail);

    /* 泠-112：同一条连续竹简——关卡之间只插两片空白简断开，不横空留缝露桌面。 */
    function appendCell(node, n) {
      if (n > 0) {
        var gap = doc.createElement('div');
        gap.className = 'slip-gap';
        gap.innerHTML = '<div class="s-blank v' + (n * 2) % 4 + '"></div>' +
          '<div class="s-blank v' + (n * 2 + 1) % 4 + '"></div>';
        host.appendChild(gap);
      }
      host.appendChild(node);
    }
    ids.forEach(function (id, idx) {
      var chart = Poems[id];
      var v = Data.Validator ? Data.Validator.validate(chart) : { ok: false, errors: [{ code: 'NO_VALIDATOR', msg: '校验器缺货' }] };
      var item = doc.createElement('div');
      item.className = 'slip-item' + (v.ok ? '' : ' is-invalid');
      /* 泠-108：一谱两简——右简=诗名+作者（同简上下堆叠），左简=体·X+藏卷。
         竹简带整体右起（#chart-list row-reverse），.slip-item 亦 row-reverse：
         DOM 先右简后左简 ⇒ 视觉上诗名在右、体与印在左，符合右起阅读。
         变体 vi=(谱序号*2+列序号)%4 确定性分配，同谱两简不同纹路、跨谱错开。 */
      var rec = bestRecOf(chart);
      var sealHtml = sealMiniHtml(rec);
      var viRight = (idx * 2) % 4;
      var viLeft = (idx * 2 + 1) % 4;
      var meta = '<div class="ink-bloom"></div>' +
        '<div class="s-col v' + viRight + '">' +
          '<div class="s-title">' + chart.title + '</div>' +
          '<div class="s-author">' + (chart.author || '佚名') + '</div>' +
        '</div>' +
        '<div class="s-col v' + viLeft + '">' +
          '<div class="s-meta">体·' + (DIFF_NAME[chart.difficulty] || chart.difficulty) + '</div>' +
          '<div class="s-seal-label">藏卷</div>' +
          '<div class="s-seal">' + sealHtml + '</div>' +
        '</div>';
      /* 泠-179：草稿谱专属删谱口，二次确认，内置谱无此控件。 */
      if (id === '__draft') {
        meta += '<div class="s-del" role="button" tabindex="0" title="删除草稿谱（再点一次确认）">删谱</div>';
      }
      if (v.ok) {
        item.addEventListener('click', function () { start(chart); });
      } else {
        var lines = v.errors.slice(0, 4).map(function (e) {
          return '[' + e.code + '] #' + e.index + ' ' + e.msg;
        }).join('<br>');
        meta += '<div class="s-err">校验未过，禁止开局：<br>' + lines +
          (v.errors.length > 4 ? '<br>…共 ' + v.errors.length + ' 条' : '') + '</div>';
        console.error('[lingmo fengya] 谱面校验未过：' + id, v.errors);
      }
      item.innerHTML = meta;
      /* 藏卷印章：单击回看（阻止冒泡，不触发入场）；无记录/未成印不可点 */
      var seal = item.querySelector('.seal-mini:not(.is-crash)');
      if (seal && rec) {
        seal.addEventListener('click', function (e) {
          e.stopPropagation();
          openSlipView(chart, rec);
        });
      }
      /* 泠-179：草稿删谱——首点亮「确认删？」、再点才落删；阻止冒泡防误开局。 */
      if (id === '__draft') {
        var del = item.querySelector('.s-del');
        var armed = false;
        function delDraft(e) {
          e.stopPropagation();
          if (!armed) {
            armed = true;
            del.textContent = '确认删？';
            del.classList.add('is-armed');
            return;
          }
          eraseDraft(chart);
          buildSelect();
        }
        if (del) {
          del.addEventListener('click', delDraft);
          del.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); delDraft(e); }
          });
        }
      }
      appendCell(item, idx);
    });

    /* 未开放关卡占位（泠-110）：纯选关幕视觉，不进 Data.Poems、不过校验器、
       不参与判级/存档；沿用一谱两简四纹路构造，使横滚有真实内容可滚。 */
    var LOCKED = [
      { title: '春晓', author: '孟浩然', difficulty: 'yao' },
      { title: '登鹳雀楼', author: '王之涣', difficulty: 'yin' },
      { title: '江雪', author: '柳宗元', difficulty: 'fu' },
      { title: '相思', author: '王维', difficulty: 'yao' },
      { title: '将进酒', author: '李白', difficulty: 'fu' },
      { title: '咏鹅', author: '骆宾王', difficulty: 'yao' },
      { title: '悯农', author: '李绅', difficulty: 'yao' },
      { title: '回乡偶书', author: '贺知章', difficulty: 'yin' },
      { title: '望庐山瀑布', author: '李白', difficulty: 'fu' }
    ];
    LOCKED.forEach(function (p, k) {
      var n = ids.length + k;
      var item = doc.createElement('div');
      item.className = 'slip-item is-locked';
      item.innerHTML = '<div class="ink-bloom"></div>' +
        '<div class="s-col v' + (n * 2) % 4 + '">' +
          '<div class="s-title">' + p.title + '</div>' +
          '<div class="s-author">' + p.author + '</div>' +
        '</div>' +
        '<div class="s-col v' + (n * 2 + 1) % 4 + '">' +
          '<div class="s-meta">体·' + (DIFF_NAME[p.difficulty] || p.difficulty) + '</div>' +
          '<div class="s-seal-label">藏卷</div>' +
          '<div class="s-seal"><span class="seal-mini is-lock">封</span></div>' +
        '</div>';
      appendCell(item, ids.length + k);
    });

    /* 泠-135：卷筒侧卷尾缓冲——末首诗后面补 3 组空白简（共 6 片）。
       row-reverse 下排在带子最左端（卷筒侧），滚到尽头时卷筒只吞掉空白，
       末首诗完整露出不被压住。必须包在 .slip-gap 里（flex:0 0 auto）——
       裸 .s-blank 直接进 row-reverse 宿主会被 flex 压缩成 0 宽，不起缓冲作用。 */
    for (var t = 0; t < 3; t++) {
      var tailGap = doc.createElement('div');
      tailGap.className = 'slip-gap';
      tailGap.innerHTML = '<div class="s-blank v' + (t * 2) % 4 + '"></div>' +
        '<div class="s-blank v' + (t * 2 + 1) % 4 + '"></div>';
      host.appendChild(tailGap);
    }

    /* 泠-115：手动展卷（跟手版）——唯一卷筒 + 竹简带本身都可拖（卷轴无滚动条）。
       ① 每帧 mousemove 只更新目标值，rAF 合并写一次 scrollLeft（不逐事件写）；
       ② 边界钳制在 [-max, 0]（row-reverse 负域），不再「到边就 return」；
       ③ 位移 <6px 仍视为点击可开局。 */
    /* 泠-123（拖不动根因）：#chart-list 是 row-reverse，Chromium 下其 scrollLeft
       有效域是 [-max, 0]（0 = 最右端），写正值一律被钳回 0。旧代码按正值算且
       方向写反 ⇒ 拖多少都停在 0，帧号却照目标值切 ⇒ 卷筒原地高频闪。改为负域。 */
    function minScroll() { return -Math.max(0, host.scrollWidth - host.clientWidth); }
    function clampScroll(v) {
      var lo = minScroll();
      return v > 0 ? 0 : (v < lo ? lo : v);
    }
    /* 泠-133：24 帧差分，每 22px 换一帧，一周仍 528px（滚速不变、更顺）。
       帧号只在变化时写；只在真实 scrollLeft 落定后同步，杜绝空转闪帧。
       编绳已烤进每帧随柱面反向转，不再写 --rope-x 覆盖层。 */
    var ROLL_FRAMES = 24, ROLL_STRIDE = 22, rollFrame = -1;
    function syncRollFrame(sl) {
      var roll = byId('roll');
      if (!roll) return;
      var f = Math.floor(Math.abs(sl) / ROLL_STRIDE) % ROLL_FRAMES;
      if (f === rollFrame) return;
      rollFrame = f;
      roll.style.backgroundPosition = (-f * 180) + 'px 0';
    }
    syncRollFrame(host.scrollLeft);   /* 初始化卷筒帧相位 */
    /* 泠-133：入场对称半展由 CSS 布局实现（select-body 左右各留 210px），
       scrollLeft 保持 0（最右端=首谱）——不在 JS 里写中段，避免把首谱推出屏幕。 */
    if (!host._dragBound) {
      host._dragBound = true;
      var drag = null, pending = null, rafId = 0;
      function flush() {
        rafId = 0;
        if (pending === null) return;
        var v = clampScroll(pending); pending = null;
        host.scrollLeft = v;
        syncRollFrame(host.scrollLeft);   /* 读回真实值，不拿目标值空切帧 */
      }
      function queue(v) { pending = v; if (!rafId) rafId = global.requestAnimationFrame(flush); }
      function bindDrag(el) {
        if (!el) return;
        el.addEventListener('mousedown', function (e) {
          if (e.button !== 0) return;
          /* 泠-150：clientX 是屏幕 px，scrollLeft 是舞台内布局 px；拖过窗口缩放时
             须除以 stageScale 才能跟手。按下瞬间锁定 s，避免拖拽中窗口变化导致换算跳变。 */
          drag = { x: e.clientX, sl: host.scrollLeft, s: stageScale(), moved: false };
          function mv(ev) {
            if (!drag) return;
            var dx = (ev.clientX - drag.x) / drag.s;   /* 屏幕 px → 舞台布局 px */
            if (Math.abs(dx) > 6 / drag.s) drag.moved = true;
            /* 泠-126 修正方向：负域下 scrollLeft 越负，内容越往右移。
               要“内容跟手”——向右拖(dx>0) ⇒ 更负 ⇒ 露出左侧关卡。 */
            if (drag.moved) queue(drag.sl - dx);
          }
          function up() {
            doc.removeEventListener('mousemove', mv);
            doc.removeEventListener('mouseup', up);
            if (drag && drag.moved) {
              host._justDragged = true;
              /* 拖动通常不产生 click，标记会残留吞掉下一次点谱——限时自清。 */
              global.setTimeout(function () { host._justDragged = false; }, 80);
            }
            drag = null;
          }
          doc.addEventListener('mousemove', mv);
          doc.addEventListener('mouseup', up);
          e.preventDefault();
        });
      }
      bindDrag(byId('roll'));
      bindDrag(host);
      host.addEventListener('click', function (e) {
        if (host._justDragged) { host._justDragged = false; e.stopPropagation(); }
      }, true);
    }

    /* 滚轮横滚（泠-126 修复）：旧版只绑 #chart-list，鼠标在卷筒上时收不到。
       改绑 .scroll-wrap（卷筒+列表同一容器），并兼容 deltaMode/横向滚轮。
       rAF 合并写一次；到边不吞事件（return 不 preventDefault）。 */
    var wheelHost = byId('scroll-wrap') || host;
    if (!wheelHost._wheelBound) {
      wheelHost._wheelBound = true;
      var wAcc = 0, wRaf = 0;
      wheelHost.addEventListener('wheel', function (e) {
        var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (!d || minScroll() >= 0) return;
        if (e.deltaMode === 1) d *= 16;          // 行 → px
        else if (e.deltaMode === 2) d *= host.clientWidth;  // 页 → px
        e.preventDefault();
        wAcc += d;
        if (wRaf) return;
        wRaf = global.requestAnimationFrame(function () {
          wRaf = 0;
          /* 相对累加：旧版用 -wAcc 覆盖会把已拖到的位置弹回去。
             向下滚 / 向右划 = 展卷 ⇒ 在当前 scrollLeft 上继续向负走。 */
          var v = clampScroll(host.scrollLeft - wAcc); wAcc = 0;
          host.scrollLeft = v;
          syncRollFrame(host.scrollLeft);
        });
      }, { passive: false });
    }
  }

  /* 泠-123：入场展卷动画整体取消（用户裁决「要不就不做了」）。
     卷筒静态钉在左端，竹简带直接可见、立即可拖——也避免动画期
     overflow:hidden 让拖拽失效。 */

  /* ---- ⑤ 音频接入：按 song.source 分路（泠-87）；缺货 → 静音演示降级 ---- */
  function prepareAudio(chart) {
    var song = chart.song || {};
    var ref = {
      chartKey: chart.id + ':' + chart.difficulty,
      songName: song.songName || chart.title,
      songFile: song.songFile || '',
      source: song.source || 'user'          /* 缺省 user，冻结口径 */
    };
    return Audio.resolve(ref).then(function (binding) {
      if (!binding || binding.status !== 'READY' || !binding.el) {
        Audio.detach();                      /* 关键：绝不让不可播 element 卡住 clock */
        var note = byId('audio-note');
        if (note) {
          note.textContent = '内置音频尚未随包（' + (binding && binding.reason || 'NO_AUDIO') +
            '）：本局为静音演示，判级时基走本地时钟；放上 songs/' + (song.songFile || '') + ' 后自动有声。';
        }
        return { el: null, silent: true };
      }
      var el = binding.el;
      el.volume = clamp(num(GStore.get('volume'), UI.volumeDefault), 0, 1);
      var note2 = byId('audio-note');
      if (note2) note2.textContent = '';
      var p;
      try { p = el.play(); } catch (e) {
        Audio.detach();
        return { el: null, silent: true };
      }
      /* 泠-164：play() resolve 时音频已经走了 startAt ms（解码 / 缓冲，实测可达 120ms）。
       * 记下它，start() 用它把判级基准校回音频逻辑零点（currentTime=0），
       * 否则 note.t 轴整体被推早 startAt → 跟着音乐打第一拍却判 GOOD/EARLY。 */
      if (!p || typeof p.catch !== 'function') {
        return { el: el, silent: false, startAt: num(el.currentTime, 0) * 1000 };
      }
      return p.then(function () { return { el: el, silent: false, startAt: num(el.currentTime, 0) * 1000 }; })
        .catch(function () {
          Audio.detach();                   /* 自动播放被拒：退回静音，时钟改走 performance.now() */
          return { el: null, silent: true };
        });
    });
  }

  /* ---- ⑥ 对局运行时 ---- */
  var screen = 'select';
  var session = null;
  var raf = null;
  var paused = false;

  function makeNoteViews(chart, notes) {
    var host = byId('notes-layer');
    if (host) host.innerHTML = '';
    notes.forEach(function (n) {
      var d = doc.createElement('div');
      var judou = n.key === ' ';
      d.className = 'note' + (judou ? ' is-judou' : '') + (n.hold > 0 ? ' is-hold' : '');
      d.textContent = judou ? (n.mark || '·') : n.key;
      /* 结构钩子（非视觉）：data-row = 0 顶 / 1 中 / 2 底 / -1 句读。
         美术端可用 .note[data-row="..."] 给三行贴不同图，无需改本文件。 */
      if (KeyRows) d.setAttribute('data-row', String(KeyRows.rowOf(n.key)));
      if (host) host.appendChild(d);
      n.el = d;
    });
  }

  /* 诗面投影：按句读 note 把 zi[] 切句，竖排右起；文本 = 谱面投影，不另存 text */
  function poemColumns(chart, notes) {
    var cols = [], cur = [], seen = Object.create(null);
    notes.forEach(function (n) {
      if (n.key === ' ') {
        if (cur.length) { cols.push(cur); cur = []; }
      } else if (n.ziIdx >= 0 && !seen[n.ziIdx]) {
        seen[n.ziIdx] = true;
        cur.push(n.ziIdx);
      }
    });
    if (cur.length) cols.push(cur);
    return cols;
  }

  function buildPoemFace(cols, hostId, colCls, ziCls) {
    var host = byId(hostId);
    if (!host) return;
    host.innerHTML = '';
    cols.forEach(function (col) {
      var c = doc.createElement('div');
      c.className = colCls;
      col.forEach(function (idx) {
        var s = doc.createElement('span');
        s.className = ziCls;
        s.setAttribute('data-zi', String(idx));
        s.textContent = session ? session.chart.zi[idx].zi : '';
        c.appendChild(s);
      });
      host.appendChild(c);
    });
  }

  function lightZi(idx, just) {
    var nodes = doc.querySelectorAll('[data-zi="' + idx + '"]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.add('is-lit');
      if (just) {
        nodes[i].classList.add('is-just');
        (function (node) {
          global.setTimeout(function () { node.classList.remove('is-just'); }, 600);
        })(nodes[i]);
      }
    }
  }

  /* 溅墨 / 命中飞墨滴：纯演出层，向后方（右）抛洒、空中散尽，不遮来字、不落诗面（泠-71）。
     泠-139：合律命中由「回吸 sip」改「飞墨滴 drop」——从判定位向右后扇形炸出，旧参数留文本：
       count = kind==='splash'?6:5; dx = kind==='splash'?(70+r*210):(110+r*190); dy=(r-.5)*130; */
  function fx(kind) {
    var host = byId('fx-layer');
    if (!host) return;
    var isDrop = kind === 'drop';

    /* 泠-142 命中打击：判定位受击脉冲 + 判定位炸开的墨花。
       两者都是独立演出层，不叠加到 #judge-line 本体的 breathe 动画。 */
    /* 泠-161：判定位反馈分两态——命中 is-struck（墨晕绽放）、失手 is-missed（朱砂裂墨）。
       切换先移除对方 + 强制回流保证连击可重播；只动 class 与演出层，判定 / 拍位零改。 */
    function judgeFx(cls) {
      var judge = byId('judge-line');
      if (!judge) return;
      judge.classList.remove('is-struck', 'is-missed');
      void judge.offsetWidth;                   /* 强制回流，连击可重播 */
      judge.classList.add(cls);
    }
    if (isDrop) {
      judgeFx('is-struck');
      var burst = doc.createElement('span');
      burst.className = 'fx burst';
      burst.style.left = JUDGE_X + 'px';
      burst.style.top = '95px';
      host.appendChild(burst);
      (function (node) { global.setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 620); })(burst);
    }

    if (!isDrop && kind === 'splash') judgeFx('is-missed');   /* 泠-161：失手判定位朱砂裂墨 */

    var count = kind === 'splash' ? 6 : (isDrop ? 9 : 5);
    for (var i = 0; i < count; i++) {
      var s = doc.createElement('span');
      s.className = 'fx ' + kind;
      var dx, dy;
      if (isDrop) {
        /* 扇形向右后飞散：距离近于回吸、角度更开，命中瞬间像被击碎的墨珠 */
        var ang = -1.15 + Math.random() * 2.3;         /* ±66°，朝右后方 */
        var dist = 64 + Math.random() * 140;
        dx = Math.cos(ang) * dist;                      /* 恒为正：不飞回左侧来字路径 */
        dy = Math.sin(ang) * dist * 0.78;
      } else {
        dx = kind === 'splash' ? (70 + Math.random() * 210) : (110 + Math.random() * 190);
        dy = (Math.random() - 0.5) * 130;
      }
      s.style.left = JUDGE_X + 'px';
      s.style.top = (95 + (Math.random() - 0.5) * 40) + 'px';
      s.style.setProperty('--dx', dx.toFixed(0) + 'px');
      s.style.setProperty('--dy', dy.toFixed(0) + 'px');
      s.style.animationDelay = (Math.random() * 70).toFixed(0) + 'ms';
      host.appendChild(s);
      (function (node) { global.setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 900); })(s);
    }
  }

  function updateInkFace() {
    var face = byId('ink-face');
    if (!face || !session) return;
    var ratio = clamp(session.ink / F.ink.max, 0, 1);
    face.style.opacity = String(0.10 + 0.42 * ratio);
    face.classList.toggle('is-dry', session.ink <= F.ink.dryAt);
    face.classList.toggle('is-dead', session.ink <= 0);
  }

  function markDone(n) {
    if (n.el) {
      n.el.classList.add('is-done');
      n.el.style.display = 'none';
    }
  }

  function advanceZi(n) {
    if (n.ziIdx < 0 || !session) return;
    session.ziLeft[n.ziIdx]--;
    if (session.ziLeft[n.ziIdx] <= 0 && !session.ziDone[n.ziIdx]) {
      session.ziDone[n.ziIdx] = true;
      lightZi(n.ziIdx, true);
    }
  }

  function addInk(delta) {
    session.ink = clamp(session.ink + delta, 0, F.ink.max);
    updateInkFace();
  }

  /* 模式层映射：judge 只吐 PERFECT/GOOD/EARLY/MISS/NONE，词表与后果全在这里（泠-42） */
  function applyVerdict(n, verdict) {
    var s = session;
    s.stats.total++;
    if (verdict === 'PERFECT' || verdict === 'GOOD') {
      if (verdict === 'PERFECT') s.stats.perfect++; else s.stats.good++;
      addInk(F.ink.heLv);                       /* 合律 +4 回吸 */
      s.qiyun++;
      s.qiyunPeak = Math.max(s.qiyunPeak, s.qiyun);
      fx('drop');                               /* 泠-139：命中飞墨滴（旧 fx('sip') 回吸留文本可回退） */
    } else if (verdict === 'EARLY') {
      s.stats.early++;                          /* 出律：不进不退、不断气韵（泠-44） */
    } else {
      s.stats.miss++;
      s.stats.breaks++;
      addInk(F.ink.shiLv);                     /* 失律 −10 溅墨 */
      s.qiyun = 0;
      fx('splash');
    }
    n.state = 'done';
    advanceZi(n);
    markDone(n);
  }

  function wrongKey() {
    var s = session;
    s.stats.wrong++;
    s.stats.breaks++;
    addInk(F.ink.shiLv);
    s.qiyun = 0;
    fx('splash');
  }

  function holdPenalty() {
    var s = session;
    s.stats.holdBreak++;
    s.stats.breaks++;
    addInk(F.ink.shiLv);
    s.qiyun = 0;
    fx('splash');
  }

  function judouHit(n) {
    addInk(F.ink.judouHe);                    /* 句读命中 +2，不进判级统计（泠-43/48） */
    n.state = 'done';
    markDone(n);
  }

  /* ---- ⑦ 输入（字母流 B 线；按住韵脚末字母走 hold 状态机，留在模式层） ---- */
  function isLegalKey(k) { return k === ' ' || /^[a-z]$/.test(k); }

  function onDown(info) {
    if (screen !== 'play' || !session || session.finished || paused) return;
    if (info.source !== 'key') return;         /* 触纸语义归飞白，风雅只吃键盘 */
    var key = info.id;
    if (!isLegalKey(key)) return;
    if (info.nativeEvent && info.nativeEvent.preventDefault) info.nativeEvent.preventDefault();

    var now = Clock.now() - session.base;
    var adjusted = now - calib;                /* 校准：正值补偿「按键偏晚」 */
    var best = null, bestAbs = Infinity;
    for (var i = 0; i < session.notes.length; i++) {
      var n = session.notes[i];
      if (n.state !== 'pending' || n.key !== key) continue;
      var r = Judge.hit(adjusted, n.t, W);
      if (r.verdict === 'NONE') continue;      /* 窗口未开：不判级、不消耗 */
      if (Math.abs(r.deltaMs) < bestAbs) { bestAbs = Math.abs(r.deltaMs); best = { n: n, r: r }; }
    }
    if (!best) { wrongKey(); return; }         /* 错键 = 失律溅墨（不进判级统计） */
    var n2 = best.n;
    if (n2.key === ' ') { judouHit(n2); return; }
    applyVerdict(n2, best.r.verdict);
    if (n2.hold > 0) {
      n2.state = 'holding';
      /* applyVerdict 已标 is-done（opacity:0）；按住态必须撤掉，否则韵脚 note 会隐形 */
      if (n2.el) {
        n2.el.classList.remove('is-done');
        n2.el.classList.add('is-holding');
        n2.el.style.display = 'flex';
        n2.el.style.opacity = '1';
      }
      session.holding = {
        n: n2, key: key,
        releaseAt: n2.t + n2.hold
      };
    }
  }

  function onUp(info) {
    if (screen !== 'play' || !session || !session.holding || paused) return;
    if (info.source !== 'key' || info.id !== session.holding.key) return;
    var h = session.holding;
    var adjusted = (Clock.now() - session.base) - calib;
    var r = Judge.hit(adjusted, h.releaseAt, W);   /* 释放判定复用 windows */
    if (r.verdict !== 'PERFECT' && r.verdict !== 'GOOD') holdPenalty();
    h.n.state = 'done';
    markDone(h.n);
    session.holding = null;
  }

  /* ---- ⑧ 主循环：先 expire 扫漏、再渲染（与 KD 同构） ---- */
  function expireSweep(now) {
    var s = session;
    for (var i = 0; i < s.notes.length; i++) {
      var n = s.notes[i];
      if (n.state !== 'pending') continue;
      var r = Judge.expire(now, n.t, W);
      if (r.verdict !== 'MISS') continue;
      n.state = 'missed';
      if (n.key === ' ') {
        /* 句读漏失零罚、不进判级统计（泠-43/48） */
        markDone(n);
      } else {
        applyVerdict(n, 'MISS');                /* 漏接 = 失律 */
      }
    }
  }

  function updateHold(now) {
    var h = session.holding;
    if (!h) return;
    if (now - calib > h.releaseAt + W.good) {    /* 按住超时未释放 */
      holdPenalty();
      h.n.state = 'done';
      markDone(h.n);
      session.holding = null;
    }
  }

  function updatePinyinHint(now) {
    var host = byId('pinyin-hint');
    if (!host) return;
    var next = null;
    for (var i = 0; i < session.notes.length; i++) {
      var n = session.notes[i];
      if (n.state === 'pending' && n.ziIdx >= 0 && n.t >= now - W.good) { next = n; break; }
    }
    if (!next) { host.textContent = ''; return; }
    var g = session.chart.zi[next.ziIdx];
    host.textContent = g ? (g.zi + ' · ' + g.pinyin) : '';
  }

  function render(now) {
    var s = session;
    /* 泠-104：来字提前量锚到谱面前奏（首 note 的 t），并钳制不超过前奏。
       这样每颗 note 的生成时刻 now = n.t - lead ≥ 0，开局瞬间没有「已在场内 /
       凭空出现」的 note，所有 note 都严格从屏幕外 SPAWN_X 飞入。
       flow<1（慢流速）因前奏只有 2s、不足以让慢速 note 更早出场，故与 1.0 等效；
       flow>1 正常加速。若要恢复慢流速需加长谱面前奏（改 START_MS 并重生成音频）。
       speed 只影响「走完 SPAWN_X→JUDGE_X 要多久」，progress 仍只由 x 决定 ⇒ 曲线形态不变；
       判级仍 now=n.t ⟺ x=JUDGE_X，音频时基同轴（泠-40）。 */
    var prelude = s.notes.length ? s.notes[0].t : 1;
    var lead = prelude / Math.max(1, flow);
    var speed = (SPAWN_X - JUDGE_X) / lead;   /* 水平匀速；所有 note 同一式 */
    for (var i = 0; i < s.notes.length; i++) {
      var n = s.notes[i];
      if (!n.el) continue;
      if (n.state === 'done' || n.state === 'missed') { n.el.style.display = 'none'; continue; }
      var x = JUDGE_X + (n.t - now) * speed;      /* 所有 note 同一式 ⇒ 水平速度严格一致 */
      if (x < -140 || x > SPAWN_X + 40) { n.el.style.display = 'none'; continue; }
      n.el.style.display = 'flex';
      /* 泠-104：连续曲线归中 + 屏幕外飞入。
         progress 以 SPAWN_X（屏幕外生成点）为 0、JUDGE_X（墨珠判定点）为 1，全程单调、
         无钳制平台期；y=f(x) 走抛物线 / 滚摆线（曲线选型与数值在 Config.finals.lanes，
         计算在 data/keyrows.js），p=0 即快速出发，p=1 处切线水平平滑贴回中央轨迹线。
         ⚠️ 水平速度：x 公式对所有 note 完全相同（含中行），y 只是 x 的函数、
            不是沿弧长等速运动，故顶 / 底行与中行的水平速度严格一致（用户裁决）。
         ⚠️ 不再设 opacity 淡入：note 恒不透明，靠 #stage `overflow:hidden` 从屏幕外空间裁切
            飞入，取代旧版「屏幕内 x≈1520 处 opacity 0.18 凭空浮现」的突然出现。
         KeyRows 缺失则降级回纯单轨（y=0）。 */
      var p = KeyRows ? KeyRows.progressOfX(x, JUDGE_X, SPAWN_X) : 1;
      var y = KeyRows ? KeyRows.offsetY(n.key, p, F.lanes) : 0;
      n.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      /* 泠-141 拖尾倾角：顶/底行归中是斜飞（y=f(x)），拖尾要沿轨迹切线拖在运动反方向。
         note 向左飞、x 每帧递减 → 用 x 前后各 2px 的 y 差求 dy/dx（KeyRows 纯函数，不碰判定），
         拖尾角 = atan(-dy/dx)（尾相对本体向右后方；顶行 y<0 向上 → 尾右上，底行反之）。
         只写 CSS 变量给 ::after 的 rotate，本体 transform / 判定几何 / 水平速度一律不动。 */
      if (KeyRows) {
        var pPrev = KeyRows.progressOfX(x + 2, JUDGE_X, SPAWN_X);
        var pNext = KeyRows.progressOfX(x - 2, JUDGE_X, SPAWN_X);
        var yPrev = KeyRows.offsetY(n.key, pPrev, F.lanes);
        var yNext = KeyRows.offsetY(n.key, pNext, F.lanes);
        var slope = (yNext - yPrev) / 4;              /* dy/dx；x 递增 4px 的 y 变化 */
        n.el.style.setProperty('--trail-rot', (-Math.atan(slope) * 180 / Math.PI).toFixed(1) + 'deg');
      }
      n.el.style.opacity = '1';   /* 恒不透明；done 状态已在上方 continue 跳过，不覆盖 is-done */
    }
  }

  function allDone(now) {
    if (session.holding) return false;
    if (now <= session.lastT + W.good) return false;
    return session.notes.every(function (n) { return n.state === 'done' || n.state === 'missed'; });
  }

  function tick() {
    if (!session || session.finished) return;
    if (!paused) {
      var now = Clock.now() - session.base;
      expireSweep(now);
      updateHold(now);
      render(now);
      updatePinyinHint(now);
      if (session.ink <= 0) { finish('crash'); return; }
      if (allDone(now)) { finish('clear'); return; }
    }
    raf = global.requestAnimationFrame(tick);
  }

  /* ---- ⑨ 开局 ---- */
  function stopSession() {
    if (raf !== null) { global.cancelAnimationFrame(raf); raf = null; }
    if (session && session.el) { try { session.el.pause(); } catch (e) {} }
    Audio.detach();
    Clock.reset();
    session = null;
    paused = false;
    var panel = byId('pause-panel');
    if (panel) panel.classList.remove('is-open');
  }

  function start(chart) {
    if (session && !session.finished) return;
    stopSession();
    var veil = byId('ready-veil');
    if (veil) veil.classList.add('is-open');
    prepareAudio(chart).then(function (audio) {
      Clock.reset();
      /* 泠-164 判级轴校零：note.t 是「音频文件时间轴」（首拍 t=2000 ⟺ 文件 2.000s），
       * 而 Clock.now() 从 play() 起算，两者差了音频已播的 startAt。
       * 有声：base = 当前读数 − 已播时长 ⟹ 令 now=0 落在 currentTime=0，note.t 与音乐严丝合缝；
       * 静音：Clock 走 performance.now()，无音频偏移，base 仍取当前读数（原逻辑不变）。
       * 实测（模拟 play() 已走 120ms）：修前音频 2.000s 按键 → d=-120 GOOD；修后 → d=0 PERFECT。 */
      var base = audio.silent ? Clock.now() : (Clock.now() - num(audio.startAt, 0));
      var notes = chart.notes.map(function (n) {
        return {
          t: n.t, key: n.key, ziIdx: n.ziIdx, hold: n.hold, mark: n.mark,
          state: 'pending', el: null
        };
      });
      var ziLeft = Object.create(null), ziDone = Object.create(null);
      notes.forEach(function (n) {
        if (n.ziIdx >= 0) {
          ziLeft[n.ziIdx] = (ziLeft[n.ziIdx] || 0) + 1;
          ziDone[n.ziIdx] = false;
        }
      });
      var lastT = notes.length ? notes[notes.length - 1].t : 0;
      session = {
        chart: chart, notes: notes, ziLeft: ziLeft, ziDone: ziDone,
        ink: F.ink.max, qiyun: 0, qiyunPeak: 0, holding: null,
        el: audio.el, silent: audio.silent, base: base, lastT: lastT,
        finished: false,
        stats: { perfect: 0, good: 0, early: 0, miss: 0, total: 0, breaks: 0, wrong: 0, holdBreak: 0 }
      };
      var cols = poemColumns(chart, notes);
      /* session 先赋值，buildPoemFace 才读得到 chart.zi */
      buildPoemFace(cols, 'poem-face', 'poem-col', 'poem-zi');
      /* 诗文模糊暗化背景层：同诗文、同 data-zi ⇒ lightZi 按 data-zi 一并同步点亮
         （灰白→墨黑）；静态 blur 只做肌理、不位移，守「对局纸面静」。 */
      buildPoemFace(cols, 'poem-bg-sync', 'poem-col', 'poem-zi');
      makeNoteViews(chart, notes);
      updateInkFace();
      var tip = byId('play-tip');
      if (tip) {
        tip.textContent = '按字母合律 · 句末按住韵脚 · 空格应句读 · Esc 暂停' +
          (audio.silent ? '　〔静音演示：内置音频未随包，判级走本地时钟〕' : '');
      }
      showAct('act-play');
      if (veil) veil.classList.remove('is-open');
      raf = global.requestAnimationFrame(tick);
    });
  }

  /* ---- ⑩ 结算（品级 / 徽章 / 存档 / 逐字点亮 / 保存 PNG） ---- */
  function gradeOf(reason) {
    var s = session;
    var total = s.stats.total || 1;
    var rate = (s.stats.perfect + s.stats.good) / total;
    var breaks = s.stats.breaks;
    var pin = (rate >= F.grade.pin[0] && breaks === 0) ? '上' :
              (rate >= F.grade.pin[1] ? '中' : '下');
    var sum = s.stats.perfect * F.grade.weight.perfect +
              s.stats.good * F.grade.weight.good +
              (s.stats.early + s.stats.miss) * F.grade.weight.miss;
    var avg = sum / total;
    var se = avg >= F.grade.se[0] ? '金' : (avg >= F.grade.se[1] ? '黑' : '红');
    var badge = 'Clear';
    if (s.stats.miss === 0 && s.stats.early === 0 && s.stats.good === 0 && breaks === 0) badge = 'AP';
    else if (s.stats.miss === 0 && breaks === 0) badge = 'FC';
    return {
      grade: reason === 'crash' ? null : pin + se,
      badge: reason === 'crash' ? 'Crash' : badge,
      rate: rate, avg: avg, breaks: breaks
    };
  }

  /* 九档全序仅用于「取最优 1 条」，页面不显示任何数字（泠-55） */
  var PIN_ORDER = { '上': 2, '中': 1, '下': 0, '神': 2, '妙': 1, '能': 0 };
  var SE_ORDER = { '金': 2, '黑': 1, '红': 0 };
  function gradeRank(g) {
    if (!g || g.length < 2) return -1;
    return (PIN_ORDER[g.charAt(0)] || 0) * 3 + (SE_ORDER[g.charAt(1)] || 0);
  }

  function saveRecord(chart, result) {
    var key = 'rec.fengya.' + chart.id + '.' + chart.difficulty;
    var box = GStore.get(key) || { best: null, recent: [] };
    if (!Array.isArray(box.recent)) box.recent = [];
    var rec = {
      grade: result.grade,
      badge: result.badge === 'Crash' ? null : result.badge,
      qiyunPeak: session.qiyunPeak,
      ts: Date.now(),
      wpm: Math.round((chart.notes.length / Math.max(1, session.lastT / 60000)) / 5),
      acc: result.rate
    };
    if (!box.best || gradeRank(rec.grade) > gradeRank(box.best.grade) ||
        (gradeRank(rec.grade) === gradeRank(box.best.grade) && rec.acc > box.best.acc)) {
      box.best = rec;
    }
    box.recent.unshift(rec);
    if (box.recent.length > 5) box.recent.length = 5;   /* 最近 N=5（泠-53） */
    /* 容量纪律 <200KB：本结构每条 <200B，6 条远低于上限；JSON 序列化兜底裁剪 */
    while (JSON.stringify(box).length > 180000 && box.recent.length > 1) box.recent.pop();
    GStore.set(key, box);
  }

  function qiyunDots(peak) {
    var host = byId('result-qiyun');
    if (!host) return;
    var n = Math.min(peak, 36);                 /* 气韵用墨珠点数表达，不显数字 */
    var html = '<span class="quiet">气韵</span> ';
    for (var i = 0; i < n; i++) html += '<span class="qiyun-dot"></span>';
    if (peak > 36) html += ' <span class="quiet">…</span>';
    host.innerHTML = html;
  }

  function renderResult(reason, result) {
    var chart = session.chart;
    var cols = poemColumns(chart, session.notes);
    buildPoemFace(cols, 'result-scroll', 'result-col', 'result-zi');
    var badges = byId('result-badges');
    if (badges) {
      badges.textContent = BADGE_NAME[result.badge] || '';
      badges.setAttribute('data-badge', result.badge);   /* savePng 按机器码取文案，不按显示文案反查 */
    }
    var seal = byId('result-seal');
    if (seal) {
      /* 泠-104 第 2 点：印章只刻一个品级字（上 / 中 / 下），成色用字色表达，
         不再显示「下红」这类两字。九档 grade 仍是两字（上金…下红）——
         gradeOf() / gradeRank() / saveRecord() 存档一律零改动；
         完整 grade 存 data-grade 供 savePng 读，成色存 data-se 供 CSS 上色。 */
      var grade = result.grade || '';
      seal.textContent = grade ? grade.charAt(0) : '未成';
      seal.setAttribute('data-se', grade ? grade.charAt(1) : '');
      seal.setAttribute('data-grade', grade || '未成');
      seal.classList.toggle('is-crash', reason === 'crash');
    }
    qiyunDots(session.qiyunPeak);
    showAct('act-result');
    /* 诗成卷轴逐字点亮（未成则只点亮已落纸的字） */
    var nodes = doc.querySelectorAll('#result-scroll .result-zi');
    var k = 0;
    function step() {
      if (k >= nodes.length) return;
      var idx = Number(nodes[k].getAttribute('data-zi'));
      if (reason === 'clear' || session.ziDone[idx]) nodes[k].classList.add('is-lit');
      k++;
      global.setTimeout(step, LIT_STEP_MS);
    }
    step();
  }

  function finish(reason) {
    if (!session || session.finished) return;
    session.finished = true;
    if (raf !== null) { global.cancelAnimationFrame(raf); raf = null; }
    /* 泠-171 起：正常通关不再立刻掐掉音频——末 note 后还有尾奏
     * （泠-185 新谱为 68957–74400ms，约 5.4s），让它在结算页自然播完；
     * 墨尽失败仍立即停。用户离开结算页 / 再来一局时 stopSession() 统一 pause。 */
    if (session.el && reason !== 'clear') { try { session.el.pause(); } catch (e) {} }
    var result = gradeOf(reason);
    saveRecord(session.chart, result);
    renderResult(reason, result);
    /* 结算页「渐醒」：墨晕恢复一点呼吸感（泠-70 动静分界） */
    var face = byId('ink-face');
    if (face) face.style.opacity = reason === 'crash' ? '0.10' : '0.46';
  }

  /* ---- ⑪ 保存 PNG（显式按钮，不自动存；canvas 只画文字与纯色，file:// 下不污染） ---- */
  function savePng() {
    if (!session) return;
    var chart = session.chart;
    var cvs = byId('export-canvas');
    if (!cvs || !cvs.getContext) return;
    var ctx = cvs.getContext('2d');
    var w = cvs.width, h = cvs.height;
    ctx.fillStyle = P.paper; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = P.qing; ctx.lineWidth = 2; ctx.strokeRect(38, 38, w - 76, h - 76);
    ctx.fillStyle = P.jiao;
    ctx.font = '40px ' + FONT_XINGKAI;
    ctx.fillText('泠墨 · 风雅', 76, 104);
    ctx.font = '22px ' + FONT_XINGKAI;
    ctx.fillStyle = P.dan;
    ctx.fillText(chart.title + '　' + (chart.author || ''), 76, 146);

    /* 诗面：竖排右起，逐字写出（文本 = zi[] 投影，不另存 text） */
    var cols = poemColumns(chart, session.notes);
    ctx.font = '46px ' + FONT_XINGKAI;
    var colX = w - 130;
    cols.forEach(function (col) {
      var y = 240;
      col.forEach(function (idx) {
        ctx.fillStyle = session.ziDone[idx] ? P.jiao : P.qing;
        ctx.fillText(chart.zi[idx].zi, colX, y);
        y += 78;
      });
      colX -= 92;
    });

    /* 品级印章 / 灰印未成（泠-104 第 2 点）：单字 + 成色字色；
       文件名用 sealText（单字），不再出现「下红」两字（九档在文件名上折叠为三字，
       成色由画面 / PNG 印章字色表达；若要区分九档可再议）。 */
    var sealHost = byId('result-seal');
    var sealText = sealHost ? sealHost.textContent : '未成';
    var crash = sealText === '未成';
    var se = sealHost ? (sealHost.getAttribute('data-se') || '') : '';
    var seColor = se === '金' ? P.gold : (se === '黑' ? P.jiao : P.seal);
    ctx.strokeStyle = crash ? P.dan : P.seal;   /* 朱文印框仍占位朱红，质感归美术端 */
    ctx.lineWidth = 6;
    ctx.strokeRect(80, h - 230, 150, 150);
    ctx.fillStyle = crash ? P.dan : seColor;
    ctx.font = '58px ' + FONT_XINGKAI;
    ctx.fillText(sealText, crash ? 100 : 126, h - 135);  /* 单字居中：框 80..230，58px 字宽≈58 ⇒ x≈126 */
    ctx.font = '22px ' + FONT_XINGKAI;
    ctx.fillStyle = P.dan;
    var badgeHost = byId('result-badges');
    var badgeCode = badgeHost ? (badgeHost.getAttribute('data-badge') || '') : '';
    ctx.fillText(BADGE_NAME[badgeCode] || '', 80, h - 52);

    var name = '泠墨-' + chart.title + '-' + sealText + '.png';
    function download(url, revoke) {
      var a = doc.createElement('a');
      a.href = url; a.download = name;
      doc.body.appendChild(a); a.click();
      if (a.parentNode) a.parentNode.removeChild(a);
      if (revoke) global.setTimeout(function () { global.URL.revokeObjectURL(url); }, 3000);
    }
    if (cvs.toBlob) {
      cvs.toBlob(function (blob) {
        if (blob) download(global.URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      download(cvs.toDataURL('image/png'), false);
    }
  }

  /* ---- ⑪b 藏卷查看（泠-106）：单击竹简印章回看该谱历史最佳的结算诗文图 ----
   * 复用 #export-canvas 现场绘制（不落盘、不进 localStorage——容量纪律 <200KB）；
   * 诗面按历史最佳全篇点亮，品级印 + 徽章 + 气韵墨珠点 + 得录日期。 */
  function recordPngData(chart, rec) {
    var cvs = byId('export-canvas');
    if (!cvs || !cvs.getContext) return '';
    var ctx = cvs.getContext('2d');
    var w = cvs.width, h = cvs.height;
    ctx.fillStyle = P.paper; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = P.qing; ctx.lineWidth = 2; ctx.strokeRect(38, 38, w - 76, h - 76);
    ctx.fillStyle = P.jiao;
    ctx.font = '40px ' + FONT_XINGKAI;
    ctx.fillText('泠墨 · 风雅 · 藏卷', 76, 104);
    ctx.font = '22px ' + FONT_XINGKAI;
    ctx.fillStyle = P.dan;
    ctx.fillText(chart.title + '　' + (chart.author || ''), 76, 146);

    /* 诗面：竖排右起；历史最佳按全篇点亮（文本 = zi[] 投影，不另存 text） */
    var cols = poemColumns(chart, chart.notes);
    ctx.font = '46px ' + FONT_XINGKAI;
    var colX = w - 130;
    cols.forEach(function (col) {
      var y = 240;
      col.forEach(function (idx) {
        ctx.fillStyle = P.jiao;
        ctx.fillText(chart.zi[idx].zi, colX, y);
        y += 78;
      });
      colX -= 92;
    });

    /* 品级印（单字 + 成色字色，口径同泠-104 第 2 点） */
    var g = rec.grade;
    var crash = !g;
    var se = g ? g.charAt(1) : '';
    var seColor = se === '金' ? P.gold : (se === '黑' ? P.jiao : P.seal);
    ctx.strokeStyle = crash ? P.dan : P.seal;
    ctx.lineWidth = 6;
    ctx.strokeRect(80, h - 300, 150, 150);
    ctx.fillStyle = crash ? P.dan : seColor;
    ctx.font = '58px ' + FONT_XINGKAI;
    ctx.fillText(crash ? '未' : g.charAt(0), crash ? 100 : 126, h - 205);
    ctx.font = '22px ' + FONT_XINGKAI;
    ctx.fillStyle = P.dan;
    ctx.fillText(BADGE_NAME[rec.badge] || '', 80, h - 122);

    /* 气韵用墨珠点数表达，不显数字（泠-55 同口径） */
    var dots = Math.min(rec.qiyunPeak || 0, 36);
    ctx.fillStyle = P.nong;
    for (var i = 0; i < dots; i++) {
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(300 + (i % 12) * 26, h - 262 + Math.floor(i / 12) * 28, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 得录日期：小字低调（回看层非对局，允许日期） */
    if (rec.ts) {
      var d = new Date(rec.ts);
      ctx.fillStyle = P.dan;
      ctx.fillText('得录 ' + d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(), 80, h - 70);
    }
    return cvs.toDataURL('image/png');
  }

  function openSlipView(chart, rec) {
    var view = byId('slip-view'), img = byId('sv-img'), name = byId('sv-name');
    if (!view || !img) return;
    if (name) name.textContent = chart.title + ' · ' + (DIFF_NAME[chart.difficulty] || chart.difficulty);
    img.src = recordPngData(chart, rec);
    view.classList.add('is-open');
  }
  function closeSlipView() {
    var view = byId('slip-view');
    if (view) view.classList.remove('is-open');
  }

  /* ---- ⑫ 暂停（Esc = 唯一系统层入口；时钟与曲同停同起） ---- */
  function togglePause() {
    if (screen !== 'play' || !session || session.finished) return;
    paused = !paused;
    var panel = byId('pause-panel');
    if (paused) {
      Clock.pause();
      if (session.el) { try { session.el.pause(); } catch (e) {} }
      if (panel) panel.classList.add('is-open');
    } else {
      if (panel) panel.classList.remove('is-open');
      Clock.resume();                         /* 先恢复时钟，再播曲，避免时基回跳 */
      if (session.el) {
        try { var p = session.el.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
    }
  }

  /* 〔泠-117 旧版留档〕借 handoff-solid 墨压 600ms、18% 切页；用户要求套用入园动画，勿删。
  function toggleSettings() {
    var panel = byId('settings-screen');
    if (!panel || settingsBusy) return;
    settingsBusy = true;
    settingsOpen = !settingsOpen;
    var veil = byId('handoff-solid');
    if (!veil) { panel.classList.toggle('is-open', settingsOpen); settingsBusy = false; return; }
    veil.classList.remove('settings-veil');
    void veil.offsetWidth;
    veil.classList.add('settings-veil');
    global.setTimeout(function () { panel.classList.toggle('is-open', settingsOpen); }, 108);
    global.setTimeout(function () { veil.classList.remove('settings-veil'); settingsBusy = false; }, 600);
  }
  */
  /* 〔泠-120 旧版留档〕泠-117 原函数（跟随 1000ms 入园 rise），勿删：
  function toggleSettings() {
    var panel = byId('settings-screen');
    if (!panel || settingsBusy) return;
    var spread = byId('ink-spread'), solid = byId('ink-solid'), dissolve = byId('ink-dissolve');
    settingsBusy = true;
    settingsOpen = !settingsOpen;
    if (!solid) { panel.classList.toggle('is-open', settingsOpen); settingsBusy = false; return; }
    [solid, spread, dissolve].forEach(function (e) { if (e) e.classList.remove('rising'); });
    void solid.offsetWidth;
    if (solid) solid.classList.add('rising');
    if (spread) spread.classList.add('rising');
    if (dissolve) dissolve.classList.add('rising');
    var R = (Lingmo.Config.ui && Lingmo.Config.ui.transitionRiseMs) || 1000;
    global.setTimeout(function () {
      panel.classList.toggle('is-open', settingsOpen);
    }, Math.round(R * 0.70));
    global.setTimeout(function () {
      [solid, spread, dissolve].forEach(function (e) { if (e) e.classList.remove('rising'); });
      settingsBusy = false;
    }, R);
  }
  */
  /* 泠-117 / 泠-120 / 泠-121：Esc 开合套用入园 rise 墨幕（同款三层 + 同关键帧），
   * 仅时长改 config.ui.transitionSettingsMs；66–80% 全墨窗口内瞬时切 is-open，
   * 面板零过渡，墨散后整页已在。仅选关幕可用；对局幕 Esc 仍进「搁笔」。 */
  /* 泠-123：与园门同口径——每次打开随机截宣纸的一段（210% 放大 + 换 background-position），
   * 零新增 DOM、零新图加载、零存储写入。 */
  function randomizeSettingsPaper() {
    var sheet = byId('settings-sheet');
    if (!sheet) return;
    var x = (8 + Math.random() * 84).toFixed(1);
    var y = (8 + Math.random() * 84).toFixed(1);
    sheet.style.setProperty('--set-paper-pos', x + '% ' + y + '%');
  }
  var settingsOpen = false, settingsBusy = false;
  /* 〔泠-125 旧版留档〕三层 ink 墨幕 rise + 70% 换页，勿删：
  function toggleSettings() {
    var panel = byId('settings-screen');
    if (!panel || settingsBusy) return;
    var spread = byId('ink-spread'), solid = byId('ink-solid'), dissolve = byId('ink-dissolve');
    settingsBusy = true;
    settingsOpen = !settingsOpen;
    if (!solid) { panel.classList.toggle('is-open', settingsOpen); settingsBusy = false; return; }
    var R = num(UI.transitionSettingsMs, 500);
    [solid, spread, dissolve].forEach(function (e) {
      if (e) { e.classList.remove('rising'); e.style.animationDuration = ''; }
    });
    void solid.offsetWidth;
    [solid, spread, dissolve].forEach(function (e) {
      if (!e) return;
      e.classList.add('rising');
      e.style.animationDuration = R + 'ms';
    });
    global.setTimeout(function () {
      if (settingsOpen) randomizeSettingsPaper();
      panel.classList.toggle('is-open', settingsOpen);
    }, Math.round(R * 0.70));
    global.setTimeout(function () {
      [solid, spread, dissolve].forEach(function (e) {
        if (e) { e.classList.remove('rising'); e.style.animationDuration = ''; }
      });
      settingsBusy = false;
    }, R);
  }
  */
  /* 〔泠-127 回退〕泠-125 整页飞入飞出 + 落墨留文本（HTML/CSS 已注释留档）：
   * panel.classList.add('is-open','fly-in'); ... setTimeout(... 'dropping') ...
   * 用户澄清「改的是设置内部子页面」；本页只有一栏、无子目录切换，故 Esc 恢复 rise 墨幕。 */
  function toggleSettings() {
    var panel = byId('settings-screen');
    if (!panel || settingsBusy) return;
    var spread = byId('ink-spread'), solid = byId('ink-solid'), dissolve = byId('ink-dissolve');
    settingsBusy = true;
    settingsOpen = !settingsOpen;
    if (!solid) { panel.classList.toggle('is-open', settingsOpen); settingsBusy = false; return; }
    var R = num(UI.transitionSettingsMs, 500);
    [solid, spread, dissolve].forEach(function (e) {
      if (e) { e.classList.remove('rising'); e.style.animationDuration = ''; }
    });
    void solid.offsetWidth;
    [solid, spread, dissolve].forEach(function (e) {
      if (!e) return;
      e.classList.add('rising');
      e.style.animationDuration = R + 'ms';        /* 只覆写时长，不新增运动 */
    });
    global.setTimeout(function () {
      if (settingsOpen) randomizeSettingsPaper();   /* 泠-123：全墨窗口换纸纹 */
      panel.classList.toggle('is-open', settingsOpen);
    }, Math.round(R * 0.70));
    global.setTimeout(function () {
      [solid, spread, dissolve].forEach(function (e) {
        if (e) { e.classList.remove('rising'); e.style.animationDuration = ''; }
      });
      settingsBusy = false;
    }, R);
  }

  /* 旧版 onEscape 留文本（选关/结算 Esc 直接归园），勿删：
  function onEscape(e) {
    if (e.key !== 'Escape') return;
    var view = byId('slip-view');
    if (view && view.classList.contains('is-open')) { e.preventDefault(); closeSlipView(); return; }
    if (screen === 'play') { e.preventDefault(); togglePause(); return; }
    if (screen === 'select' || screen === 'result') { e.preventDefault(); goHome(); }
  }
  */
  function onEscape(e) {
    if (e.key !== 'Escape') return;
    var view = byId('slip-view');
    if (view && view.classList.contains('is-open')) { e.preventDefault(); closeSlipView(); return; }
    if (screen === 'play') { e.preventDefault(); togglePause(); return; }
    if (settingsOpen) { e.preventDefault(); toggleSettings(); return; }   /* 设置页开着 → Esc 收起 */
    if (screen === 'select') { e.preventDefault(); toggleSettings(); return; } /* 选关 → Esc 开设置 */
    if (screen === 'result') { e.preventDefault(); goHome(); }
  }

  /* ---- ⑬ 初始化 ---- */
  function init() {
    if (!byId('stage')) return;
    syncCssVars();
    fitStage();
    global.addEventListener('resize', fitStage);
    initTuneRanges();
    syncTune();
    buildSelect();
    /* 泠-123：开屏动画已取消，选关幕静态呈现、直接可拖。 */

    /* 调律折叠（泠-113）：技术项默认收起，点「调律」才展开 */
    var tt = byId('tune-toggle'), tp = byId('tune-panel');
    if (tt && tp) tt.addEventListener('click', function () {
      var open = tp.hasAttribute('hidden');
      if (open) tp.removeAttribute('hidden'); else tp.setAttribute('hidden', '');
      tt.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    var b;
    b = byId('btn-back'); if (b) b.addEventListener('click', goHome);
    b = byId('btn-home'); if (b) b.addEventListener('click', goHome);
    b = byId('btn-again'); if (b) b.addEventListener('click', function () { stopSession(); showAct('act-select'); });
    b = byId('btn-save'); if (b) b.addEventListener('click', savePng);
    /* 藏卷查看层：点空白处收回（Esc 收回在 onEscape） */
    var sv = byId('slip-view');
    if (sv) sv.addEventListener('click', function (e) { if (e.target === sv) closeSlipView(); });
    b = byId('set-close'); if (b) b.addEventListener('click', toggleSettings);
    b = byId('p-resume'); if (b) b.addEventListener('click', togglePause);
    b = byId('p-home'); if (b) b.addEventListener('click', goHome);
    b = byId('p-restart'); if (b) b.addEventListener('click', function () {
      var chart = session && session.chart;
      stopSession();
      if (chart) start(chart);
    });

    doc.addEventListener('keydown', onEscape);
    Input.on('down', onDown);
    Input.on('up', onUp);
  }

  Lingmo.Fengya = {
    screen: function () { return screen; },
    start: start,
    finish: finish,
    togglePause: togglePause,
    savePng: savePng,
    init: init,
    /* 美术端接口（只读快照）：三行位置纯函数 + 生效数值 + 舞台坐标，
       供贴图 / UI / 打击视效对齐；约定见 docs/泠墨-v0.2-风雅三行位置接口约定.md。 */
    lanes: KeyRows ? {
      rowOf: KeyRows.rowOf,
      fade: KeyRows.fade,
      offsetY: KeyRows.offsetY,
      progressOfX: KeyRows.progressOfX,
      config: KeyRows.config,
      ROWS: KeyRows.ROWS.slice(),
      cfg: F.lanes,
      judgeX: JUDGE_X,
      laneRight: LANE_RIGHT,
      spawnX: SPAWN_X,        /* 屏幕外生成点：progressOfX 第三参传它，不是 laneRight */
      curve: F.lanes.curve    /* 归中曲线族：parabola / cycloid / power */
    } : null
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
