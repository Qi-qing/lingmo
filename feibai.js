/* 泠墨 · feibai.js —— 飞白临摹对局页脚本
 * 槽位：Lingmo.Feibai
 * 依赖：lingmo → config / storage / judge / audio / clock / input + data/glyph-yong + validator。
 *
 * 玩法（泠-186 按用户裁决恢复设计稿 §1.3 的「锚点时间判定 + 音乐律动」）：
 *   听着国乐写「永」——判「在不在对的时刻到达这个点」：
 *   每笔起 / 顿 / 收锚点带绝对时刻 t（音频时间轴），用 Judge.hit 的 50/120/400 窗判 timing；
 *   落笔判 start、拖动经过锚点圈判 dun、收笔判 end；到寿未判由时钟 expire 收走（漏点）。
 *   笔序强制：只对当前笔的锚点开窗，跳笔 = 该笔锚点全 MISS + 气韵断。
 *   ★ 成色不判级：轨迹偏离（÷hookWidth）+ 段速 r（实际耗时 ÷ templateMs）→ 金/黑/红只定色档。
 *   ★ 骨骼隐身（用户裁决）：编辑器 path 折线与锚点圈是**判定数据**，画面不显示——
 *     内置「永」只垫颜体名帖贴图，研墨推送谱垫其垫图；玩家照帖写，判定在隐藏锚点上走。
 *   ★ 磁吸描红保留：采样点软吸附到模板中心线；笔锋即墨表 / 笔速→粗细浓淡（§7.1/§5.6）不动。
 *   九档印章 / 书成·未成 / 存档 / 保存 PNG 保留，结算显示**你写的字**。
 *
 * 纪律（泠-63/42/40）：
 *   - 手感数值（hookWidth / 成色查表 / 墨经济 / 品级阈值 / 判定窗）全取 Config.finals，本文件不留判级魔法数字。
 *   - 判级一律 Judge.hit / expire 原语，模式层映射「中锋/侧锋/败笔」，judge.js 零改。
 *   - 音频时钟唯一判级时基（Clock.now()，泠-164 校回逻辑零点）；绝不读 event.timeStamp 判级。
 *   - 纯 file://：零 fetch / 零 XHR / 零外链 / 零 module / 零构建；一文件一 IIFE。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  var doc = global.document;
  if (!doc || !Lingmo || !Lingmo.Config || !Lingmo.Data) return;

  var Config = Lingmo.Config;
  var GStore = Lingmo.Storage ? Lingmo.Storage.global : null;
  var Data = Lingmo.Data;

  var DESIGN_W = 1920, DESIGN_H = 1080;
  var AREA_W = 1000, AREA_H = 780;          /* #paper-area 尺寸，归一坐标 → 像素 */
  var BADGE_NAME = { AP: '笔笔中锋', FC: '一笔书', Clear: '书成', Crash: '未成' };
  var CN_NUM = ['一','二','三','四','五','六','七','八'];
  var SNAP_RADIUS = 0.11;                    /* 归一距离：离字帖这么近才吸（结构常量，非判级阈值） */
  var SNAP_MAX = 0.85;                       /* 最强吸附权重（贴字帖，保留 15% 手迹） */
  var CHART_KEY = 'lingmo.feibai.charts';    /* 研墨推送的正式关卡库（泠-186） */
  var YONG_TIE = 'assets/ui/feibai-copybook-yong.png'; /* 内置「永」颜体名帖 */
  var FONT_XINGKAI = '"华文行楷", "STXingkai", "STXingkai SC", "Xingkai SC", "Zhi Mang Xing", serif';
  /* 笔锋即墨表的分段（设计通报 §7.1，呈现常量非判级）：墨量 / 上限的比例分四态 */
  var INK_FULL_AT = 0.62;                    /* >62% 乌亮饱满 */
  var INK_MID_AT = 0.30;                     /* 30~62% 暗散；≤30%（=dryAt）灰+分叉；墨尽隐 */
  /* 笔速→粗细（泠-188，对齐研墨泠-183；推翻四档硬边）：归一距离/毫秒。
   * 连续宽度 8~60px（泠-189 按用户「墨线加粗」上调，原 4~34），按中心差分速度平滑映射，
   * 无档位边界；起藏锋收露锋。呈现层，不进判级。 */
  var INK_PROFILE = {
    min: 8, max: 60, vMid: 0.00035,          /* 速度半宽点：越慢越粗；整体加粗约一倍 */
    head: 0.09, tail: 0.18,                  /* 起 / 收锋所占弧长比例 */
    headLo: 0.58, tailLo: 0.18               /* 起笔藏锋 / 收笔露锋的宽度下限 */
  };

  var cfg = Config.resolve();
  var F = cfg.finals;
  var CSE = F.chengSe;
  var IG = F.ink;
  var W = F.windows;                     /* 锚点判定窗 50/120/400，与判定层同值，零魔法数字 */
  var Clock = Lingmo.Clock || null;      /* 唯一判级时基 */
  var Judge = Lingmo.Judge || null;      /* 判定原语，零改 */
  var P = cfg.ui.palette;
  var UI = cfg.ui;

  function byId(id) { return doc.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ---- ① 色值 / 舞台 ---- */
  function syncCssVars() {
    var root = doc.documentElement;
    Object.keys(P).forEach(function (k) { root.style.setProperty('--' + k, P[k]); });
  }
  function fitStage() {
    var s = Math.max(UI.minScale, Math.min(global.innerWidth / DESIGN_W, global.innerHeight / DESIGN_H));
    var st = byId('stage');
    if (st) st.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }
  function showAct(id) {
    ['act-intro', 'act-play', 'act-result'].forEach(function (a) {
      var n = byId(a);
      if (n) n.classList.toggle('is-active', a === id);
    });
    screen = id === 'act-intro' ? 'intro' : (id === 'act-play' ? 'play' : 'result');
  }
  function goHome() {
    var solid = byId('handoff-solid');
    if (!solid) { global.location.href = 'index.html?enter=1'; return; }
    solid.classList.add('to-index');
    global.setTimeout(function () { global.location.href = 'index.html?enter=1'; }, 210);
  }

  /* ---- ② 数据 + 校验（只读，谱面零改） ----
   * 泠-166：研墨「试写」写 lingmo.feibai.draft，仅 URL 带 draft=1 显式启用；
   * 泠-186：研墨「推送关卡」写 lingmo.feibai.charts（正式谱库），起笔幕与内置「永」并列可选；
   *        推送谱带 tie（本地垫图 dataURL），画面只显示名帖、不显示判定骨骼。 */
  /* 泠-187：草稿与正式谱都升为「多字关卡」容器 {chars:[{glyph,tie,startMs}],...}。
   * 单字旧档自动包成单字关卡；字形稿 schema 零改，每字锚点 t 仍是本字局部时间。 */
  function asChars(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.chars)) {
      var out = [];
      rec.chars.forEach(function (c) {
        if (!c || !c.glyph || c.glyph.mode !== 'feibai' || !Array.isArray(c.glyph.strokes)) return;
        if (Data.Validator && !Data.Validator.validate(c.glyph).ok) return;
        out.push({ glyph: c.glyph, tie: c.tie || '', startMs: num2(c.startMs, 0) });
      });
      return out;
    }
    /* 旧单字档 {glyph,tie,savedAt} */
    if (rec.glyph && rec.glyph.mode === 'feibai' && Array.isArray(rec.glyph.strokes)) {
      if (Data.Validator && !Data.Validator.validate(rec.glyph).ok) return [];
      return [{ glyph: rec.glyph, tie: rec.tie || '', startMs: 0 }];
    }
    return [];
  }
  function num2(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  /* 自动排起点（兼容没有 startMs 的旧关卡）：本字起点 = 上字起点 + 上字跨度 + 1s */
  function layoutChars(chars) {
    var at = 0;
    chars.forEach(function (c, i) {
      if (i > 0) {
        var prev = chars[i - 1].glyph, max = 0;
        (prev.strokes || []).forEach(function (s) {
          (s.anchors || []).forEach(function (a) { if (isFinite(a.t)) max = Math.max(max, a.t); });
        });
        at = Math.ceil(max / 1000) * 1000 + 1000;
      }
      c.startMs = num2(c.startMs, at);
    });
    return chars;
  }

  var draftLesson = null;
  if (/[?&]draft=1(?:&|$)/.test(global.location.search)) {
    try {
      var rawDraft = global.localStorage.getItem('lingmo.feibai.draft');
      var parsed = rawDraft ? JSON.parse(rawDraft) : null;
      var cs = layoutChars(asChars(parsed));
      if (cs.length) draftLesson = { id: (parsed && parsed.id) || 'draft', chars: cs, builtin: false };
    } catch (e) { draftLesson = null; }
  }
  var isDraft = !!draftLesson;

  /* 正式谱库：内置「永」永远第 0 项，其后为研墨推送谱 / 关卡（只列字全通过者）。 */
  function loadCharts() {
    var list = [];
    var yong = Data.Glyphs && Data.Glyphs['yong'];
    if (yong) list.push({ id: yong.id, title: '永', chars: [{ glyph: yong, tie: YONG_TIE, startMs: 0 }], builtin: true });
    try {
      var raw = global.localStorage.getItem(CHART_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) arr.forEach(function (rec) {
        if (!rec) return;
        var cs = layoutChars(asChars(rec));
        if (!cs.length) return;
        var id = rec.id || (cs[0].glyph.id || '').replace(/^c\d+-/, '') || 'zi';
        list.push({ id: id, title: rec.title || cs.map(function (c) { return c.glyph.zi || ''; }).join(''),
                    chars: cs, builtin: false });
      });
    } catch (e) { /* 坏档忽略，内置谱仍可用 */ }
    return list;
  }
  var charts = loadCharts();
  var chartIdx = 0;                          /* 当前选中关卡；草稿模式固定走 draftLesson */
  function currentEntry() {
    return isDraft ? draftLesson : (charts[chartIdx] || { chars: [] });
  }
  function activeChars() { return currentEntry().chars || []; }
  var entry0 = currentEntry();
  var glyph = (entry0.chars[0] && entry0.chars[0].glyph) || null;
  var tieSrc = (entry0.chars[0] && entry0.chars[0].tie) || '';
  function revalidate() {
    validation = (Data.Validator && glyph) ? Data.Validator.validate(glyph) : null;
    dataOk = !!glyph && !!validation && validation.ok;
  }
  var validation = null, dataOk = false;
  revalidate();

  /* ---- ③ 会话状态（律动锚点判定：base + 锚点游标） ---- */
  var screen = 'intro';
  var session = null;

  function newSession() {
    return {
      charIdx: 0,            /* 当前字 0..M-1；写完一字进下一字，末字写完才结算（泠-187） */
      strokeIdx: 0,          /* 当前笔 0..N-1；N = 写完 */
      penDown: false,
      raw: [],               /* 本笔原始采样 {x,y,t}（归一，t 仅渲染用不判级） */
      inked: [],             /* 本笔磁吸后采样 {x,y,t}（归一） */
      ink: IG.max,
      /* 律动判定（泠-186） */
      base: 0,               /* 音频逻辑零点：Clock.now() - base = 曲中毫秒（泠-164 校零） */
      el: null, silent: false, startedAt: 0,
      anchorIdx: 0,          /* 本笔当前待判锚点下标 */
      anchorRes: [],         /* 本笔锚点判定 [{kind,t,verdict,deltaMs,hold}] */
      anchorNear: [],        /* 各锚点「笔尖最接近它」的候选时刻（名帖/path 错位时的兜底到达时刻） */
      strokeTiming: [],      /* 每笔的主判（PERFECT/GOOD/MISS），供气韵/中锋率 */
      stats: { perfect: 0, good: 0, miss: 0, total: 0, breaks: 0 },
      qiyun: 0, qiyunPeak: 0,
      seSum: 0, seCount: 0,
      tianmoHit: false,
      lastTick: 0,
      finished: false,
      reason: null,
      result: null
    };
  }

  /* 音频准备（同风雅泠-164：play 后校回音频逻辑零点，判级不被解码延迟推早）。 */
  function prepareAudio(entry) {
    var g = entry.glyph || glyph;
    var song = g.song || {};
    var ref = {
      chartKey: g.id + ':' + g.difficulty,
      songName: song.songName || g.zi || '永字八法',
      songFile: song.songFile || '',
      source: song.source || 'builtin'
    };
    var note = byId('audio-note');
    if (!Lingmo.Audio || !ref.songFile) {
      if (note) note.textContent = '未随包音频：本局走本地时钟，节奏照猜。';
      return Promise.resolve({ el: null, silent: true });
    }
    return Lingmo.Audio.resolve(ref).then(function (binding) {
      if (!binding || binding.status !== 'READY' || !binding.el) {
        Lingmo.Audio.detach();
        if (note) note.textContent = '音频未就绪（' + ((binding && binding.reason) || 'NO_AUDIO') +
          '）：静音演示，判级走本地时钟。';
        return { el: null, silent: true };
      }
      var el = binding.el;
      if (note) note.textContent = '';
      var p;
      try { p = el.play(); } catch (e) { Lingmo.Audio.detach(); return { el: null, silent: true }; }
      function done() { return { el: el, silent: false, startAt: num(el.currentTime, 0) * 1000 }; }
      if (!p || typeof p.catch !== 'function') return done();
      return p.then(done).catch(function () {
        Lingmo.Audio.detach();
        if (note) note.textContent = '浏览器拦了自动播放：静音演示，判级走本地时钟。';
        return { el: null, silent: true };
      });
    });
  }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }

  /* ---- ④ DOM 搭台：字帖淡描 / 墨迹层 / 笔尖 ---- */
  function ptPx(p) { return { x: p.x * AREA_W, y: p.y * AREA_H }; }
  function svgEl(tag, attrs) {
    var e = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function pathD(points) {
    return points.map(function (p, i) {
      var q = ptPx(p);
      return (i === 0 ? 'M' : 'L') + q.x.toFixed(1) + ' ' + q.y.toFixed(1);
    }).join(' ');
  }
  function buildBoard() {
    var guide = byId('guide-layer'), ink = byId('ink-layer');
    /* 泠-186：画面只显示名帖——内置「永」= 颜体贴图，研墨推送谱 = 其垫图 dataURL；
       无贴图（草稿试写）则整纸留白，绝不画编辑器 path 骨骼（那只是判定数据）。 */
    var c = activeChars()[session ? session.charIdx : 0] || {};
    var img = byId('copybook-tie');
    var src = c.tie || '';
    if (img) { if (src) img.setAttribute('src', src); else img.removeAttribute('src'); }
    var stage = byId('stage');
    if (stage) stage.classList.toggle('has-tie', !!src && dataOk);
    if (guide) guide.innerHTML = '';
    if (ink) ink.innerHTML = '';
    if (!dataOk || !guide || !ink) return;

    /* 字帖：整字淡墨，当前笔朱色 */
    var gsvg = svgEl('svg', { width: AREA_W, height: AREA_H, viewBox: '0 0 ' + AREA_W + ' ' + AREA_H });
    glyph.strokes.forEach(function (s, i) {
      gsvg.appendChild(svgEl('path', { d: pathD(s.path), 'class': 'guide-path', 'data-stroke': i }));
    });
    guide.appendChild(gsvg);

    /* 墨迹：每笔一个 <g>，内部按运笔速度分成若干段 path（慢粗浓 / 快细枯） */
    var isvg = svgEl('svg', { width: AREA_W, height: AREA_H, viewBox: '0 0 ' + AREA_W + ' ' + AREA_H });
    glyph.strokes.forEach(function (s, i) {
      isvg.appendChild(svgEl('g', { 'class': 'stroke-group', 'data-stroke': i }));
    });
    ink.appendChild(isvg);
    highlightCurrent();
  }
  function strokeGroup(si) { return byId('ink-layer').querySelector('g[data-stroke="' + si + '"]'); }
  function inkSmooth01(x) {
    var t = num(x, 0); t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  }
  /* Catmull-Rom 细采样：手迹稀疏点 → 平滑中心线（归一坐标），t 线性插值保留笔速。
   * 手迹是玩家真实落点（不再磁吸到判定骨骼），只有呈现层变曲线，判定零改。 */
  function inkSmoothSamples(src, steps) {
    var pts = (src || []).filter(function (p) { return p && isFinite(p.x) && isFinite(p.y); });
    if (pts.length < 3) return pts.slice();
    var n = Math.max(2, steps || 8), out = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i],
          p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (var k = 0; k < n; k++) {
        var u = k / n, u2 = u * u, u3 = u2 * u;
        out.push({
          x: clamp(0.5 * (2 * p1.x + (-p0.x + p2.x) * u +
             (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
             (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3), 0, 1),
          y: clamp(0.5 * (2 * p1.y + (-p0.y + p2.y) * u +
             (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
             (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3), 0, 1),
          t: num(p1.t, 0) + (num(p2.t, 0) - num(p1.t, 0)) * u
        });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  /* 带毫秒时间戳的手迹 → 一条连续闭合墨形 <path> 的 d（fill 绘制，不是 stroke 拼段）。
   * 速度 = 归一距离/毫秒，中心差分 + 三点平滑 → 连续宽度；中心线两侧法线偏移闭合成形。
   * 与研墨 MoxiCore.inkOutlineFromTimed 同口径；本页不引 moxi-core，故内联同算法。 */
  function inkOutline(pts) {
    var src = inkSmoothSamples(pts, 8);
    if (src.length < 2) return { d: '', min: 0, max: 0 };
    var n = src.length, i;
    var px = src.map(function (p) { return { x: p.x * AREA_W, y: p.y * AREA_H, t: num(p.t, 0) }; });
    var arc = [0];
    for (i = 1; i < n; i++) arc[i] = arc[i - 1] + Math.sqrt(
      Math.pow(px[i].x - px[i - 1].x, 2) + Math.pow(px[i].y - px[i - 1].y, 2));
    var total = arc[n - 1] || 1;
    var vel = [];
    for (i = 0; i < n; i++) {
      var a = px[Math.max(0, i - 1)], b = px[Math.min(n - 1, i + 1)];
      var ua = src[Math.max(0, i - 1)], ub = src[Math.min(n - 1, i + 1)];
      var dt = b.t - a.t;
      var dist = Math.sqrt(Math.pow(ub.x - ua.x, 2) + Math.pow(ub.y - ua.y, 2));
      vel.push(dt > 0 ? dist / dt : 0.0004);
    }
    var widths = vel.map(function (v0, k) {
      var v = (vel[Math.max(0, k - 1)] + v0 + vel[Math.min(n - 1, k + 1)]) / 3;
      var base = INK_PROFILE.min + (INK_PROFILE.max - INK_PROFILE.min) / (1 + v / INK_PROFILE.vMid);
      var f = arc[k] / total;
      var head = INK_PROFILE.headLo + (1 - INK_PROFILE.headLo) * inkSmooth01(f / INK_PROFILE.head);
      var tail = INK_PROFILE.tailLo + (1 - INK_PROFILE.tailLo) * inkSmooth01((1 - f) / INK_PROFILE.tail);
      return Math.max(INK_PROFILE.min / 2, Math.min(INK_PROFILE.max, base * head * tail));
    });
    var left = [], right = [];
    for (i = 0; i < n; i++) {
      var p0 = px[Math.max(0, i - 1)], p1 = px[i], p2 = px[Math.min(n - 1, i + 1)];
      var tx = p2.x - p0.x, ty = p2.y - p0.y, len = Math.sqrt(tx * tx + ty * ty) || 1;
      var nx = -ty / len, ny = tx / len, half = widths[i] / 2;
      left.push({ x: p1.x + nx * half, y: p1.y + ny * half });
      right.unshift({ x: p1.x - nx * half, y: p1.y - ny * half });
    }
    var all = left.concat(right);
    return {
      d: 'M' + all.map(function (q) { return q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' L') + ' Z',
      min: Math.min.apply(null, widths), max: Math.max.apply(null, widths)
    };
  }
  function inkState() {
    var ratio = session.ink / Math.max(1, IG.max);
    return session.ink <= 0 ? 'empty' : (ratio <= INK_MID_AT ? 'dry' : (ratio <= INK_FULL_AT ? 'mid' : 'full'));
  }
  /* 把本笔手迹画成一条连续墨形（泠-188）：不再按速度档切段、不再吸到判定骨骼。
   * 用 session.raw（真实落点）而非 inked（磁吸点）——名帖与判定 path 两套坐标，
   * 照帖写若画磁吸点就是画那根隐藏骨架，玩家看到的应是自己手写的线。 */
  function drawCurrent() {
    var g = strokeGroup(session.strokeIdx);
    if (!g) return;
    g.innerHTML = '';
    var pts = session.raw;
    if (!pts.length) return;
    var st = inkState();
    var dim = (st === 'dry' || st === 'empty');
    var color = dim ? P.zhong : P.jiao;
    if (pts.length === 1) {   /* 落笔一点：画一个圆点 */
      var q = ptPx(pts[0]);
      g.appendChild(svgEl('circle', { cx: q.x.toFixed(1), cy: q.y.toFixed(1),
        r: (INK_PROFILE.min / 2).toFixed(1),
        'class': 'written-path ink-shape', fill: color, 'data-ink': st }));
      return;
    }
    var shape = inkOutline(pts);
    if (!shape.d) return;
    var p = svgEl('path', { d: shape.d, 'class': 'written-path ink-shape',
      fill: color, 'data-ink': st });
    p.style.opacity = dim ? '0.55' : '0.94';
    g.appendChild(p);
  }
  function highlightCurrent() {
    if (!session || session.finished) return;
    var s = glyph.strokes[session.strokeIdx];
    byId('guide-layer').querySelectorAll('.guide-path').forEach(function (e) { e.classList.remove('is-current'); });
    var prog = byId('play-progress');
    if (!s) { if (prog) prog.textContent = ''; return; }
    var gp = byId('guide-layer').querySelector('[data-stroke="' + session.strokeIdx + '"]');
    if (gp) gp.classList.add('is-current');
    /* 泠-187：进度 = 当前字 + 第几笔；多字关卡一眼看到写到第几字 */
    var cs = activeChars();
    var head = (glyph.zi || '字') + (cs.length > 1 ? ' · ' + (session.charIdx + 1) + '/' + cs.length : '');
    if (prog) prog.textContent = head + ' · ' + CN_NUM[session.strokeIdx] + ' ' + s.name;
  }
  function paintBrush(x, y) {
    var b = byId('brush');
    if (!b) return;
    b.classList.add('is-visible');
    b.setAttribute('data-ink', inkState());   /* 笔锋即墨表：墨量长在笔尖上（§7.1） */
    b.style.left = (x * AREA_W) + 'px';
    b.style.top = (y * AREA_H) + 'px';
  }

  /* ---- ⑤ 磁吸描红：点到模板折线最近点 + 软吸附 ---- */
  function nearestOnPath(p, path) {
    var lens = [], total = 0;
    for (var i = 0; i < path.length - 1; i++) {
      var a = path[i], b = path[i + 1];
      var l = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
      lens.push(l); total += l;
    }
    var best = { d: Infinity, x: p.x, y: p.y, u: 0 };
    var run = 0;
    for (var j = 0; j < path.length - 1; j++) {
      var c = path[j], e = path[j + 1];
      var vx = e.x - c.x, vy = e.y - c.y;
      var len2 = vx * vx + vy * vy;
      var t = len2 > 0 ? clamp(((p.x - c.x) * vx + (p.y - c.y) * vy) / len2, 0, 1) : 0;
      var qx = c.x + t * vx, qy = c.y + t * vy;
      var d = Math.sqrt((p.x - qx) * (p.x - qx) + (p.y - qy) * (p.y - qy));
      if (d < best.d) best = { d: d, x: qx, y: qy, u: total > 0 ? (run + t * lens[j]) / total : 0 };
      run += lens[j];
    }
    return best;
  }
  function snapPoint(p, hit) {
    /* 距离越近吸得越紧；超出 SNAP_RADIUS 不吸——保留写歪的手迹 */
    var w = (1 - clamp(hit.d / SNAP_RADIUS, 0, 1)) * SNAP_MAX;
    return { x: p.x + (hit.x - p.x) * w, y: p.y + (hit.y - p.y) * w, u: hit.u, d: hit.d, t: p.t };
  }
  /* ---- ⑤b 律动锚点判定（泠-186，设计稿 §1.3）----
   * 判级粒度 = 锚点：落笔判 start / 拖动过圈判 dun / 收笔判 end / 到寿未判 expire 收走。
   * 一律走 Judge.hit / expire；「中锋/侧锋/败笔」只在此映射，judge.js 零改。
   * 轨迹 + 段速只算成色 se（作品浓淡 / 金黑红），不进判级、不致死。 */
  /* 曲中绝对时刻 → 当前字局部时刻：判级永远拿局部时刻比本字锚点 t。
   * 内置单字 startMs=0，行为与泠-186 完全一致。 */
  function songMs() {
    var abs = Clock ? Clock.now() : ((global.performance ? global.performance.now() : Date.now()));
    return abs - session.base - num2((activeChars()[session.charIdx] || {}).startMs, 0);
  }
  /* 切到下一字：重置本字笔游标 / 墨，换贴图，重建纸面；末字返回 false */
  function advanceChar() {
    var cs = activeChars();
    if (session.charIdx + 1 >= cs.length) return false;
    session.charIdx++;
    glyph = cs[session.charIdx].glyph;
    revalidate();
    session.strokeIdx = 0;
    session.ink = IG.max;
    session.raw = []; session.inked = [];
    session.anchorIdx = 0; session.anchorRes = []; session.anchorNear = [];
    session.penDown = false;
    session.tianmoHit = false;
    buildBoard();
    var pr = byId('play-progress');
    if (pr) pr.textContent = (glyph.zi || '字' + (session.charIdx + 1)) + ' · 第 ' + (session.charIdx + 1) + '/' + cs.length + ' 字';
    return true;
  }
  function mapVerdict(v) {
    return v === 'PERFECT' ? 'PERFECT' : (v === 'GOOD' || v === 'EARLY' ? 'GOOD' : 'MISS');
  }
  function markAnchor(ai, verdict, deltaMs, how, whenMs) {
    var s = glyph.strokes[session.strokeIdx];
    if (!s || ai >= s.anchors.length || session.anchorRes[ai]) return;
    var a = s.anchors[ai];
    session.anchorRes[ai] = { kind: a.kind, t: a.t, at: whenMs, verdict: verdict, deltaMs: deltaMs, how: how || '' };
    var mapped = mapVerdict(verdict), st = session.stats;
    if (mapped === 'PERFECT') st.perfect++;
    else if (mapped === 'GOOD') st.good++;
    else { st.miss++; st.breaks++; session.qiyun = 0; }
    st.total++;
    if (mapped !== 'MISS') {
      session.qiyun++;
      if (session.qiyun > session.qiyunPeak) session.qiyunPeak = session.qiyun;
    }
    if (ai === session.anchorIdx) session.anchorIdx++;
  }
  function judgeAnchorAt(ai, whenMs, how) {
    if (!Judge) return;
    var s = glyph.strokes[session.strokeIdx];
    if (!s || !s.anchors[ai] || session.anchorRes[ai]) return;
    var r = Judge.hit(whenMs, s.anchors[ai].t, W);
    if (r.verdict === 'NONE') return;      /* 窗未开：不判不消耗，等下一个采样/收笔 */
    markAnchor(ai, r.verdict, r.deltaMs, how || 'hit', whenMs);
  }
  /* 每帧扫过寿锚点：时钟到 anchor.t + good 仍未判 → expire 收走（漏点，败笔 + 断气韵） */
  function sweepExpired(nowMs) {
    if (!Judge || session.finished) return;
    var s = glyph.strokes[session.strokeIdx];
    if (!s) return;
    s.anchors.forEach(function (a, i) {
      if (session.anchorRes[i]) return;
      var r = Judge.expire(nowMs, a.t, W);
      if (r.verdict === 'MISS') markAnchor(i, 'MISS', r.deltaMs, 'expire', nowMs);
    });
  }
  /* 笔内成色（§1.3）：轨迹档 = 偏离÷hookWidth；段速档 = 实际耗时÷templateMs；木桶 min。 */
  function strokeGrade(s) {
    var n = session.raw.length;
    if (!n) return { se: 0.2, verdict: 'MISS', avgDev: 1, coverage: 0 };
    var sum = 0, minU = 1, maxU = 0;
    session.raw.forEach(function (p) {
      var hit = nearestOnPath(p, s.path);
      sum += hit.d;
      if (hit.u < minU) minU = hit.u;
      if (hit.u > maxU) maxU = hit.u;
    });
    var avgDev = sum / n;
    var hookRatio = avgDev / Math.max(0.001, s.hookWidth);
    var seTrack = hookRatio <= CSE.hook.bao ? 1 : (hookRatio <= CSE.hook.he ? 0.6 : 0.2);
    var cov = clamp(maxU - minU, 0, 1);
    var seCover = cov >= 0.8 ? 1 : (cov >= 0.5 ? 0.6 : 0.2);
    /* 段速 r：本笔各锚点实际到达时刻差 ÷ 段模板时长；越界的档位拉低成色 */
    var b = CSE.segR.bao, h = CSE.segR.he, seSeg = 1;
    s.segments.forEach(function (seg) {
      var a0 = session.anchorRes[seg.from], a1 = session.anchorRes[seg.to];
      if (!a0 || !a1 || a0.at == null || a1.at == null) return;
      var r = (a1.at - a0.at) / Math.max(1, seg.templateMs);
      var tier = (r >= b[0] && r <= b[1]) ? 1 : ((r >= h[0] && r <= h[1]) ? 0.6 : 0.2);
      if (tier < seSeg) seSeg = tier;
    });
    var se = CSE.rule === 'min' ? Math.min(seTrack, seCover, seSeg) : seTrack;
    /* verdict 仅用于墨迹浓淡呈现；主判级已由锚点 timing 计入 stats */
    var verdict = se >= 0.99 ? 'PERFECT' : (se >= 0.6 ? 'GOOD' : 'MISS');
    return { se: se, verdict: verdict, avgDev: avgDev, coverage: cov };
  }

  /* ---- ⑥ 收笔 / 锚点强制判定 / 统计 ---- */
  function finishStroke() {
    var si = session.strokeIdx;
    var s = glyph.strokes[si];
    if (!s) return;
    var now = songMs();

    /* 收笔兜底：未判锚点用「笔尖最接近它那一刻」判 timing（名帖/path 两套坐标也能照帖写）。
     * 完全没有接近记录的（跳笔没写）留空，交给 sweepExpired 按到寿收走判 MISS。 */
    s.anchors.forEach(function (a, i) {
      if (session.anchorRes[i]) return;
      var near = session.anchorNear[i];
      if (near) judgeAnchorAt(i, near.t, 'near');
    });
    sweepExpired(now + W.good + 1);
    session.strokeTiming.push(lastStrokeVerdict(s));

    session.ink = Math.max(0, session.ink - s.inkCost);
    var gEl = strokeGroup(si);
    var g = strokeGrade(s);
    /* 采样 <2（点按）→ 用模板点列兜底画一条连续墨形，保证写过的笔看得见（只影响显示，不送分） */
    if (session.raw.length < 2) {
      g.se = 0.2;
      if (gEl) {
        gEl.innerHTML = '';
        var tmpl = (s.path || []).map(function (p, k) { return { x: p.x, y: p.y, t: k * 100 }; });
        var fb = inkOutline(tmpl);
        if (fb.d) gEl.appendChild(svgEl('path', { d: fb.d, 'class': 'written-path ink-shape',
          fill: P.jiao, 'data-ink': inkState() }));
      }
    }
    session.seSum += g.se; session.seCount++;

    session.strokeIdx++;
    session.raw = []; session.inked = [];
    session.anchorIdx = 0; session.anchorRes = []; session.anchorNear = [];
    session.penDown = false;
    if (session.ink <= 0) { finish('crash', '墨尽'); return; }
    if (session.strokeIdx >= glyph.strokes.length) {
      /* 泠-187：本字写完 → 下一字；墨量回满但累计成绩不清零。末字才结算。 */
      if (advanceChar()) return;
      finish('done'); return;
    }
    highlightCurrent();
  }
  /* 本笔主判：任一锚点 MISS 即 MISS，否则全 PERFECT 才 PERFECT（供气韵/展示，不二次计分） */
  function lastStrokeVerdict(s) {
    var res = session.anchorRes, allP = true;
    for (var i = 0; i < s.anchors.length; i++) {
      var v = res[i] && mapVerdict(res[i].verdict);
      if (!v || v === 'MISS') return 'MISS';
      if (v !== 'PERFECT') allP = false;
    }
    return allP ? 'PERFECT' : 'GOOD';
  }

  /* ---- ⑦ 输入：触纸落墨 / 拖动留墨 / 提笔收笔 + 砚池蘸墨 ---- */
  function localPoint(e) {
    var area = byId('paper-area');
    var r = area.getBoundingClientRect();
    var cx = (e.clientX != null) ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : r.left + r.width / 2);
    var cy = (e.clientY != null) ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : r.top + r.height / 2);
    return {
      x: clamp((cx - r.left) / Math.max(1, r.width), 0, 1),
      y: clamp((cy - r.top) / Math.max(1, r.height), 0, 1)
    };
  }
  function tianmo() {
    if (session.tianmoHit || session.penDown) return;
    session.ink = Math.min(IG.max, session.ink + (session.ink <= IG.dryAt ? IG.tianmoHeDry : IG.tianmoHe));
    session.tianmoHit = true;
    var pot = byId('inkpot');
    if (pot) pot.style.opacity = '0.25';
  }
  function onDown(e) {
    if (screen !== 'play' || !session || session.finished) return;
    if (e.target && e.target.id === 'inkpot') { tianmo(); return; }
    if (session.penDown || session.strokeIdx >= glyph.strokes.length) return;
    e.preventDefault();
    var p = localPoint(e);
    var now = songMs();
    p.t = now;                                  /* 仅用于笔速渲染，判级不读它 */
    session.penDown = true;
    session.raw = [{ x: p.x, y: p.y, t: now }];
    var hit = nearestOnPath(p, glyph.strokes[session.strokeIdx].path);
    session.inked = [snapPoint(p, hit)];
    /* 落笔 = 起笔锚点：只判时间窗，不判位置（位置是成色，由 strokeGrade 管） */
    judgeAnchorAt(0, now, 'down');
    paintBrush(p.x, p.y);
    drawCurrent();
  }
  function onMove(e) {
    if (screen !== 'play' || !session || session.finished) return;
    var p = localPoint(e);
    paintBrush(p.x, p.y);
    if (!session.penDown) return;
    var now = songMs();
    p.t = now;
    session.raw.push({ x: p.x, y: p.y, t: now });
    var s = glyph.strokes[session.strokeIdx];
    var hit = nearestOnPath(p, s.path);
    session.inked.push(snapPoint(p, hit));
    /* 记录每个锚点「笔尖最接近它」的时刻（兜底到达时刻），供收笔时判 timing。
     * 名帖字形与判定 path 两套坐标（待裁决 D），照帖写可能不进圈，但最接近点仍在；
     * 圈内即时判定保留（手感更跟手），两者一锚只判一次、都走 Judge 原语。 */
    s.anchors.forEach(function (a, i) {
      if (session.anchorRes[i]) return;
      var dx = p.x - a.x, dy = p.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
      var prev = session.anchorNear[i];
      if (!prev || d < prev.d) session.anchorNear[i] = { d: d, t: now };
    });
    /* 当前锚点进圈 → 立即判；笔序强制只走当前笔 */
    while (session.anchorIdx < s.anchors.length && !session.anchorRes[session.anchorIdx]) {
      var a = s.anchors[session.anchorIdx];
      var near = session.anchorNear[session.anchorIdx];
      if (!near || near.d > Math.max(0.04, a.r || 0)) break;
      judgeAnchorAt(session.anchorIdx, near.t, 'pass');
      break;
    }
    drawCurrent();
  }
  function onUp() {
    if (screen !== 'play' || !session || session.finished || !session.penDown) return;
    finishStroke();
  }

  /* ---- ⑧ 结算：九档印章 / 书成·未成 / 存档 / 保存 PNG ---- */
  function finish(reason, why) {
    if (session.finished) return;
    session.finished = true;
    stopLoop();
    session.reason = reason || 'done';

    var st = session.stats;
    var total = Math.max(1, st.total);
    var avgSe = session.seCount ? session.seSum / session.seCount : 0;
    var rate = (st.perfect + st.good) / total;
    var pinOrder = (rate >= F.grade.pin[0] && st.breaks === 0) ? 2 : (rate >= F.grade.pin[1] ? 1 : 0);
    var pinTxt = ['能', '妙', '神'][pinOrder];
    var seTxt = avgSe >= F.grade.se[0] ? '金' : (avgSe >= F.grade.se[1] ? '黑' : '红');
    var failed = session.reason === 'crash' || avgSe < (F.grade.se[2] || 0.2);
    var grade = failed ? null : pinTxt + seTxt;
    var badge = 'Clear';
    if (!failed && st.miss === 0 && st.breaks === 0) badge = st.good === 0 ? 'AP' : 'FC';
    if (failed) badge = 'Crash';
    session.result = {
      grade: grade, badge: badge, se: seTxt, reason: session.reason,
      why: why || (session.reason === 'crash' ? '墨尽' : ''), avgSe: avgSe, rate: rate,
      qiyunPeak: session.qiyunPeak
    };

    if (GStore && glyph) {
      var key = 'rec.feibai.' + glyph.id + '.' + glyph.difficulty;
      var box = GStore.get(key) || { best: null, recent: [] };
      if (!Array.isArray(box.recent)) box.recent = [];
      var pinRank = { '能': 0, '妙': 1, '神': 2 }, seRank = { '红': 0, '黑': 1, '金': 2 };
      function rank(g) { return g ? (pinRank[g.charAt(0)] || 0) * 3 + (seRank[g.charAt(1)] || 0) : -1; }
      var rec = { grade: grade, badge: badge === 'Crash' ? null : badge, qiyunPeak: session.qiyunPeak, ts: Date.now(), acc: rate };
      if (!box.best || rank(rec.grade) > rank(box.best.grade)) box.best = rec;
      box.recent.unshift(rec);
      if (box.recent.length > 5) box.recent.length = 5;
      while (JSON.stringify(box).length > 180000 && box.recent.length > 1) box.recent.pop();
      GStore.set(key, box);
    }
    renderResult();
    showAct('act-result');
  }

  function renderResult() {
    var r = session.result;
    var word = byId('fb-result-word');
    if (word) word.textContent = BadgeWord(r.badge);
    var seal = byId('fb-result-seal');
    if (seal) {
      var failed = r.badge === 'Crash';
      seal.textContent = failed ? '未成' : r.grade.charAt(0);
      seal.setAttribute('data-se', r.se);
      seal.setAttribute('data-fail', failed ? '1' : '0');
      seal.setAttribute('data-grade', r.grade || '');
    }
    /* 结算显示你写的字（临摹的落点就是看见自己的墨迹） */
    var host = byId('fb-result-glyph');
    if (host) {
      host.innerHTML = '';
      var svg = svgEl('svg', { width: 520, height: 405, viewBox: '0 0 ' + AREA_W + ' ' + AREA_H });
      var layer = byId('ink-layer');
      if (layer) {
        layer.querySelectorAll('.written-path').forEach(function (p) {
          var d = p.getAttribute('d') || '';
          if (!d) {  /* 落笔圆点（circle）→ 复制为圆 */
            var cx = p.getAttribute('cx'), cy = p.getAttribute('cy');
            if (cx != null && cy != null) {
              var c0 = svgEl('circle', { cx: cx, cy: cy, r: p.getAttribute('r') || 2,
                'class': 'written-path ink-shape', fill: p.getAttribute('fill') || P.jiao });
              c0.style.opacity = p.style.opacity || '1';
              svg.appendChild(c0);
            }
            return;
          }
          var cp = svgEl('path', { d: d, 'class': 'written-path ink-shape',
            fill: p.getAttribute('fill') || P.jiao });
          cp.style.opacity = p.style.opacity || '1';
          svg.appendChild(cp);
        });
      }
      host.appendChild(svg);
      host.style.opacity = r.badge === 'Crash' ? '0.38' : String(0.72 + r.avgSe * 0.28);
    }
  }
  function BadgeWord(b) { return BADGE_NAME[b] || ''; }

  function savePng() {
    var c = byId('export-canvas');
    if (!c || !session || !session.result) return;
    var ctx = c.getContext('2d');
    var w = c.width, h = c.height;
    ctx.fillStyle = P.paper; ctx.fillRect(0, 0, w, h);
    var layer = byId('ink-layer');
    if (layer) {
      var paths = layer.querySelectorAll('.written-path');
      ctx.save();
      ctx.translate(w / 2 - AREA_W * 0.52, h / 2 - AREA_H * 0.52);
      ctx.scale(1.04, 1.04);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      paths.forEach(function (p) {
        ctx.globalAlpha = parseFloat(p.style.opacity) || 1;
        ctx.fillStyle = p.getAttribute('fill') || P.jiao;
        ctx.beginPath();
        var cx = p.getAttribute('cx'), cy = p.getAttribute('cy');
        if (cx != null && cy != null) {  /* 落笔圆点 */
          ctx.arc(parseFloat(cx), parseFloat(cy), parseFloat(p.getAttribute('r')) || 2, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        var d = p.getAttribute('d') || '';
        if (!d) return;
        /* 闭合墨形：M/L 拆分后去掉末尾 Z，按多边形 fill */
        var pts = d.split(/[ML]/).filter(Boolean).map(function (s) {
          var ab = s.trim().replace(/Z\s*$/i, '').trim().split(/\s+/);
          return { x: parseFloat(ab[0]), y: parseFloat(ab[1]) };
        }).filter(function (q) { return isFinite(q.x) && isFinite(q.y); });
        if (pts.length < 2) return;
        pts.forEach(function (pt, i) { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    var r = session.result;
    ctx.fillStyle = P.dan; ctx.font = '26px ' + FONT_XINGKAI;
    ctx.fillText('泠墨 · 飞白 · 摹永', 60, 64);
    ctx.fillStyle = P.seal; ctx.font = '32px ' + FONT_XINGKAI;
    ctx.fillText(BadgeWord(r.badge), 60, h - 54);
    ctx.fillStyle = r.badge === 'Crash' ? P.qing : (r.se === '金' ? P.gold : (r.se === '红' ? P.seal : P.jiao));
    ctx.font = '86px ' + FONT_XINGKAI;
    ctx.fillText(r.badge === 'Crash' ? '未成' : r.grade.charAt(0), w - 178, 150);
    try {
      var a = doc.createElement('a');
      a.download = '泠墨-飞白-摹永.png';
      a.href = c.toDataURL('image/png');
      a.click();
    } catch (e) { /* file:// 下部分浏览器禁用下载，静默 */ }
  }

  /* ---- ⑨ 择帖 / 开局 / 接线 ---- */
  var rafId = 0;
  function stopLoop() { if (rafId) { global.cancelAnimationFrame(rafId); rafId = 0; } }
  function stopAudio() {
    if (session && session.el) { try { session.el.pause(); } catch (e) {} }
    if (Lingmo.Audio) Lingmo.Audio.detach();
  }
  /* 时钟扫漏：每帧对未判锚点跑 expire（到 t+good 收走），不改 DOM 动画只判级。 */
  function tick() {
    if (!session || session.finished || screen !== 'play') { rafId = 0; return; }
    sweepExpired(songMs());
    rafId = global.requestAnimationFrame(tick);
  }
  function renderPick() {
    var host = byId('chart-pick');
    if (!host) return;
    host.innerHTML = '';
    if (isDraft) return;                    /* 草稿试写模式固定走草稿，不给择帖 */
    charts.forEach(function (c, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pick-item' + (i === chartIdx ? ' is-on' : '');
      btn.textContent = c.title || ((c.chars[0] && c.chars[0].glyph.zi) || c.id);
      var note = doc.createElement('span');
      note.className = 'pick-note';
      note.textContent = (c.builtin ? '名帖' : '推送') + ' · ' + c.chars.length + '字';
      btn.appendChild(note);
      btn.addEventListener('click', function () {
        chartIdx = i;
        glyph = (c.chars[0] && c.chars[0].glyph) || null;
        tieSrc = (c.chars[0] && c.chars[0].tie) || '';
        revalidate();
        renderPick();
        var sub = byId('fb-intro-sub');
        if (sub) sub.textContent = (c.title || (glyph && glyph.zi) || glyph.id) + ' · 摹 ' + c.chars.length + ' 字';
        buildBoard();                       /* 起笔幕预垫首字名帖；真正开局再 build 一次 */
      });
      host.appendChild(btn);
    });
  }
  function begin() {
    if (!dataOk) return;
    stopLoop(); stopAudio();
    session = newSession();
    var entry = currentEntry();
    prepareAudio(entry).then(function (audio) {
      if (screen !== 'intro' && screen !== 'result') return;  /* 期间按了归园 */
      session.el = audio.el;
      session.silent = audio.silent;
      session.base = audio.silent
        ? ((Clock && Clock.now) ? Clock.now() : (global.performance ? global.performance.now() : 0))
        : ((Clock && Clock.now) ? Clock.now() : 0) - num(audio.startAt, 0);
      glyph = (activeChars()[0] && activeChars()[0].glyph) || glyph;
      revalidate();
      buildBoard();
      showAct('act-play');
      var pr = byId('play-progress');
      if (pr) {
        var cur = activeChars()[0] || {};
        pr.textContent = (cur.glyph && cur.glyph.zi || '字') + ' · 第 1/' + activeChars().length + ' 字';
      }
      var b = byId('brush'); if (b) b.classList.remove('is-visible');
      var pot = byId('inkpot'); if (pot) pot.style.opacity = '1';
      rafId = global.requestAnimationFrame(tick);
    });
  }
  function init() {
    syncCssVars();
    fitStage();
    if (isDraft) {
      var sub = byId('fb-intro-sub');
      if (sub) sub.textContent = (glyph.zi || '草稿') + ' · 摹（研墨稿）';
    } else {
      renderPick();
    }
    global.addEventListener('resize', fitStage);
    var b;
    b = byId('btn-start'); if (b) b.addEventListener('click', begin);
    b = byId('btn-again'); if (b) b.addEventListener('click', begin);
    b = byId('btn-save'); if (b) b.addEventListener('click', savePng);
    b = byId('btn-home'); if (b) b.addEventListener('click', function () { stopLoop(); stopAudio(); goHome(); });
    b = byId('btn-home-intro'); if (b) b.addEventListener('click', function () { stopLoop(); stopAudio(); goHome(); });

    var area = byId('paper-area');
    if (area) {
      area.addEventListener('pointerdown', onDown);
      area.addEventListener('pointermove', onMove);
    }
    doc.addEventListener('pointerup', onUp);
    doc.addEventListener('pointercancel', onUp);
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && screen === 'play') {
        e.preventDefault(); stopLoop(); stopAudio(); session = null; showAct('act-intro');
      }
    });
  }

  /* 只读调试接口（dev / CDP 冒烟用，不改状态） */
  Lingmo.Feibai = {
    init: init,
    get glyph() { return glyph; },
    get validation() { return validation; },
    get dataOk() { return dataOk; },
    isDraft: isDraft,
    charts: charts,
    get chartIdx() { return chartIdx; },
    get charCount() { return activeChars().length; },
    get charIdx() { return session ? session.charIdx : 0; },
    /* 泠-187 测试钩子：跳到指定字（跳过书写），供 CDP 验多字推进 / 换帖 / 判级 */
    _gotoChar: function (i) {
      if (!session) return false;
      var cs = activeChars();
      if (i < 0 || i >= cs.length) return false;
      session.charIdx = i;
      glyph = cs[i].glyph;
      session.strokeIdx = 0; session.anchorIdx = 0;
      session.anchorRes = []; session.anchorNear = [];
      session.raw = []; session.inked = []; session.penDown = false;
      revalidate(); buildBoard();
      return true;
    },
    _pick: function (i) { var b = byId('chart-pick'); if (b && b.children[i]) b.children[i].click(); },
    _peek: function () {
      return session ? {
        screen: screen, charIdx: session.charIdx, charCount: activeChars().length,
        strokeIdx: session.strokeIdx, penDown: session.penDown,
        samples: session.raw.length, inked: session.inked.length,
        ink: session.ink, stats: session.stats, qiyunPeak: session.qiyunPeak,
        anchorIdx: session.anchorIdx, anchorRes: session.anchorRes,
        strokeTiming: session.strokeTiming, silent: session.silent, base: session.base,
        finished: session.finished, result: session.result
      } : { screen: screen, session: null };
    },
    /* 测试钩子：直接注入锚点到达时刻（不碰真时钟），供 CDP 验判定映射 */
    _debugAnchor: function (ai, whenMs, how) { if (session) judgeAnchorAt(ai, whenMs, how); },
    _debugNear: function (ai, d, t) { if (session) session.anchorNear[ai] = { d: d, t: t }; },
    _debugFinish: function (reason) { if (session) finish(reason || 'done'); },
    _debugStrokeEnd: function () { if (session && session.penDown) finishStroke(); },
    /* 泠-188：墨形只读钩子（呈现层，不进判级）——供 CDP 验连续宽度 / 无档位边界 */
    _debugInkOutline: function (pts) {
      var r = inkOutline(pts || []);
      return { d: r.d, min: r.min, max: r.max, hasZ: /Z$/.test(r.d) };
    },
    /* 模拟一笔落起（测试用）：置 penDown + 两点极近采样，收笔走正常 finishStroke 链 */
    _debugWriteStroke: function () {
      if (!session || session.finished || !glyph) return false;
      session.penDown = true;
      var s = glyph.strokes[session.strokeIdx];
      if (!s) return false;
      var p0 = s.path[0] || { x: 0.5, y: 0.5 }, p1 = s.path[s.path.length - 1] || p0;
      session.raw = [{ x: p0.x, y: p0.y, t: 0 }, { x: p1.x, y: p1.y, t: 100 }];
      session.inked = session.raw.slice();
      finishStroke();
      return true;
    }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
