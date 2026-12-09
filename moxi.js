/* 泠墨 · moxi.js —— 研墨（飞白手写稿编辑器）运行态，泠-166
 * 依赖顺序：engine 七件 → data/glyph-yong → data/validator → data/moxi-core → 本文件。
 * 纯逻辑全部在 Lingmo.Data.MoxiCore；本文件只管 DOM / 指针 / 存档 / 跳转。
 * 字形稿 schema 与 data/glyph-yong.js 一致，零新增字段；不碰判定层 / config / 飞白玩法。
 */
(function (global) {
  'use strict';

  var doc = global.document;
  var Lingmo = global.Lingmo;
  var D = Lingmo && Lingmo.Data;
  var Core = D && D.MoxiCore;
  if (!Core) throw new Error('研墨纯逻辑槽 data/moxi-core.js 未加载');

  var DESIGN_W = 1920, DESIGN_H = 1080;  /* 舞台设计稿；泠-178 补齐等比缩放 */
  var P_KEY = 'lingmo.moxi.project';
  var DRAFT_KEY = 'lingmo.feibai.draft';
  var CHARTS_KEY = 'lingmo.feibai.charts';   /* 泠-186：正式关卡库，与飞白起笔幕共用 */
  var UNDO_MAX = 60;
  var SVGNS = 'http://www.w3.org/2000/svg';

  var byId = function (id) { return doc.getElementById(id); };
  var W = Core.W, H = Core.H;
  /* 墨色取同一份 Config 调色板（与飞白一致），拿不到时退回稿面色，不新增资源 */
  var PAL = (Lingmo.Config && Lingmo.Config.ui && Lingmo.Config.ui.palette) || {
    jiao: '#26221C', nong: '#433D33', zhong: '#665E4F', dan: '#948B79'
  };
  function nowMs(e) {
    return (e && typeof e.timeStamp === 'number' && e.timeStamp > 0) ? e.timeStamp : Date.now();
  }

  var P = null;
  var undoStack = [], redoStack = [];
  var mode = 'pen';
  var showGrid = false;
  var drag = null;
  var lastValidation = { ok: true, errors: [] };
  var svg = null, layers = {};

  /* ---------- 工程态 ---------- */
  /* 泠-187：工程态从单字 {glyph,ui} 升为多字 {chars:[{glyph,tie}],activeChar,ui}。
   * 字形稿 schema 零改；一字仍是一份 glyph，关卡 = 字序列 + 每字名帖。
   * 旧 v1 存档（单字 + ui.guideImage）自动升为单字工程，不丢草稿。 */
  function blankChar(zi) {
    try { return { glyph: Core.fromChart(Core.blankGlyph(zi || '永')), tie: null }; }
    catch (e) { return { glyph: Core.blankGlyph(zi || '永'), tie: null }; }
  }

  function defaultProject() {
    var builtin = D.Glyphs && D.Glyphs['yong'];
    var g;
    try { g = Core.fromChart(builtin || Core.blankGlyph('永')); }
    catch (e) { g = Core.blankGlyph('永'); }
    return {
      version: 2,
      chars: [{ glyph: g, tie: null }],
      activeChar: 0,
      ui: { selectedStroke: 0, selectedAnchor: -1, selectedSlot: -1,
            drawMode: 'pen', guideOpacity: 35, guideImage: null }
    };
  }

  function normalizeProject(o) {
    var base = defaultProject();
    if (!o || typeof o !== 'object') return base;
    var ui = o.ui || {};
    base.ui.selectedStroke = Core.int(ui.selectedStroke, 0);
    base.ui.selectedAnchor = Core.int(ui.selectedAnchor, -1);
    base.ui.selectedSlot = Core.int(ui.selectedSlot, -1);
    base.ui.drawMode = ui.drawMode === 'select' ? 'select' : 'pen';
    base.ui.guideOpacity = Math.max(0, Math.min(100, Core.int(ui.guideOpacity, 35)));
    var legacyTie = typeof ui.guideImage === 'string' && ui.guideImage.indexOf('data:image/') === 0 ? ui.guideImage : null;
    if (Array.isArray(o.chars) && o.chars.length) {
      var list = [];
      o.chars.forEach(function (c) {
        if (!c) return;
        try {
          list.push({ glyph: Core.fromChart(c.glyph), tie: typeof c.tie === 'string' && c.tie.indexOf('data:image/') === 0 ? c.tie : null });
        } catch (e) { /* 坏字跳过 */ }
      });
      if (list.length) base.chars = list;
    } else if (o.glyph) {
      try { base.chars = [{ glyph: Core.fromChart(o.glyph), tie: legacyTie }]; }
      catch (e) { /* 保留内置稿兜底 */ }
    }
    base.activeChar = Math.max(0, Math.min(base.chars.length - 1, Core.int(o.activeChar, 0)));
    mode = base.ui.drawMode;
    return base;
  }

  function loadProject() {
    try {
      var raw = global.localStorage.getItem(P_KEY);
      if (raw) return normalizeProject(JSON.parse(raw));
    } catch (e) { /* file:// 隐私模式可能禁存储，走默认稿 */ }
    return defaultProject();
  }

  function save() {
    try { global.localStorage.setItem(P_KEY, JSON.stringify(P)); }
    catch (e) { /* 容量不足时静默：仍可在页内编辑与导出 */ }
  }

  /* 垫图 dataURL 不进快照，避免 60 步内存膨胀；刷新仍由 save() 持久化 */
  function snapshotData() {
    var s = JSON.stringify(P, function (k, v) {
      return k === 'guideImage' ? null : v;
    });
    return s;
  }
  function snapshot() {
    undoStack.push(snapshotData());
    if (undoStack.length > UNDO_MAX) undoStack.shift();
    redoStack.length = 0;
  }
  function restore(str) {
    try { P = normalizeProject(JSON.parse(str)); }
    catch (e) { return; }
    mode = P.ui.drawMode;
    commit();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshotData());
    restore(undoStack.pop());
    toast('已撤销');
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshotData());
    restore(redoStack.pop());
    toast('已重做');
  }

  function commit() {
    P.ui.drawMode = mode;
    save();
    renderAll();
  }
  function toast(msg) {
    var t = byId('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    global.clearTimeout(toast._timer);
    toast._timer = global.setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 当前字：所有笔 / 锚点 / 槽逻辑只认 glyph()，字切换对它们完全透明 */
  function curChar() { return P.chars[P.activeChar] || P.chars[0]; }
  function glyph() { return curChar().glyph; }
  function strokes() { return curChar().glyph.strokes; }
  function tie() { return curChar().tie || ''; }
  function selected() {
    var i = P.ui.selectedStroke;
    return i >= 0 && i < strokes().length ? strokes()[i] : null;
  }
  function slotTimeSpan() {
    var ts = [];
    strokes().forEach(function (s) {
      (s.anchors || []).forEach(function (a) { if (a && isFinite(a.t)) ts.push(a.t); });
    });
    (glyph().inkSlots || []).forEach(function (x) { if (x && isFinite(x.t)) ts.push(x.t); });
    if (!ts.length) return { min: 0, max: 1 };
    var min = Math.min.apply(null, ts), max = Math.max.apply(null, ts);
    return { min: min, max: max > min ? max : min + 1 };
  }
  function nextStart() {
    if (!strokes().length) return 2000;
    var last = strokes()[strokes().length - 1];
    var a = last.anchors && last.anchors[last.anchors.length - 1];
    return Core.int(a && a.t, 2000) + 400;
  }

  /* ---------- SVG 搭台 ---------- */
  function svgEl(tag, attrs) {
    var e = doc.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function initCanvas() {
    svg = byId('paper');
    layers.guide = svgEl('g', { 'data-layer': 'guide' });
    layers.grid = svgEl('g', { 'data-layer': 'grid' });
    layers.paths = svgEl('g', { 'data-layer': 'paths' });
    layers.draft = svgEl('g', { 'data-layer': 'draft' });
    layers.hit = svgEl('g', { 'data-layer': 'hit' });
    layers.anchors = svgEl('g', { 'data-layer': 'anchors' });
    [layers.guide, layers.grid, layers.paths, layers.draft, layers.hit, layers.anchors].forEach(function (g) { svg.appendChild(g); });

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('contextmenu', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.stroke-path') : null;
      if (!row) return;
      e.preventDefault();
      var i = Core.int(row.getAttribute('data-stroke'), -1);
      if (i < 0) return;
      snapshot();
      strokes().splice(i, 1);
      Core.resequence(glyph());
      P.ui.selectedStroke = Math.min(i, strokes().length - 1);
      P.ui.selectedAnchor = -1;
      commit();
    });
  }

  function svgPoint(e) {
    if (!svg || !svg.createSVGPoint || !svg.getScreenCTM) return null;
    var p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    var m = svg.getScreenCTM();
    if (!m) return null;
    p = p.matrixTransform(m.inverse());
    return { x: Core.clamp01(p.x / W), y: Core.clamp01(p.y / H) };
  }

  function badStrokeSet() {
    var set = Object.create(null);
    (lastValidation.errors || []).forEach(function (x) {
      if (x && typeof x.index === 'number' && x.index >= 0 && x.code !== 'SLOT_INVALID') set[x.index] = true;
    });
    return set;
  }

  function renderCanvas() {
    if (!svg) return;
    Object.keys(layers).forEach(function (k) { layers[k].innerHTML = ''; });

    if (tie()) {
      layers.guide.appendChild(svgEl('image', {
        href: tie(), x: 0, y: 0, width: W, height: H,
        opacity: String(P.ui.guideOpacity / 100), 'preserveAspectRatio': 'xMidYMid meet'
      }));
    }
    if (showGrid) {
      for (var x = 100; x < W; x += 100) {
        layers.grid.appendChild(svgEl('line', { x1: x, y1: 0, x2: x, y2: H, 'class': 'guide-line' }));
      }
      for (var y = 100; y < H; y += 100) {
        layers.grid.appendChild(svgEl('line', { x1: 0, y1: y, x2: W, y2: y, 'class': 'guide-line' }));
      }
      layers.grid.appendChild(svgEl('line', { x1: 0, y1: 0, x2: W, y2: H, 'class': 'guide-diag' }));
      layers.grid.appendChild(svgEl('line', { x1: W, y1: 0, x2: 0, y2: H, 'class': 'guide-diag' }));
    }

    var bad = badStrokeSet();
    strokes().forEach(function (s, i) {
      if (!s || !Array.isArray(s.path)) return;
      var cls = 'ink-stroke' + (i === P.ui.selectedStroke ? ' is-current' : '') + (bad[i] ? ' is-bad' : '');
      var g = svgEl('g', { 'class': cls, 'data-stroke': i });
      var shape = Core.inkOutline(s);
      if (shape.d) {
        g.appendChild(svgEl('path', {
          d: shape.d, 'class': 'ink-shape', 'fill': PAL.nong || PAL.jiao,
          'data-wmin': shape.min.toFixed(1), 'data-wmax': shape.max.toFixed(1)
        }));
      }
      layers.paths.appendChild(g);
      /* 透明命中层：点选 / 右键删笔照旧，画面上只剩墨迹 */
      layers.hit.appendChild(svgEl('path', {
        d: Core.pathD(s.path), 'class': 'stroke-path', 'data-stroke': i
      }));
    });

    var cur = selected();
    if (cur && Array.isArray(cur.anchors)) {
      cur.anchors.forEach(function (a, i) {
        var q = { x: Core.num(a.x, 0) * W, y: Core.num(a.y, 0) * H };
        var r = i === P.ui.selectedAnchor ? 11 : 8;   /* 编辑手柄，不再按 r×1000 画大圆 */
        var cls = 'anchor-dot' + (i === P.ui.selectedAnchor ? ' sel' : '') + (a.kind === 'start' ? ' start' : '');
        layers.anchors.appendChild(svgEl('circle', {
          cx: q.x.toFixed(1), cy: q.y.toFixed(1), r: r.toFixed(1),
          'class': cls, 'data-stroke': String(P.ui.selectedStroke), 'data-anchor': String(i)
        }));
      });
    }
    renderDraftPath();
    renderSlotRail();
  }

  function renderDraftPath() {
    if (!layers.draft) return;
    layers.draft.innerHTML = '';
    if (!drag || drag.type !== 'draw' || drag.pts.length < 2) return;
    /* 落笔前就按实时笔速出墨：同一条连续墨形，无档位边界 */
    var shape = Core.inkOutlineFromTimed(drag.pts);
    if (shape.d) {
      layers.draft.appendChild(svgEl('path', {
        d: shape.d, 'class': 'draft-line', 'fill': PAL.nong || PAL.jiao
      }));
    }
  }

  function renderSlotRail() {
    var host = byId('slot-rail');
    if (!host) return;
    host.innerHTML = '';
    var span = slotTimeSpan();
    [0, 0.25, 0.5, 0.75, 1].forEach(function (f) {
      var tick = doc.createElement('div');
      tick.className = 'tick';
      tick.style.left = (f * 100) + '%';
      host.appendChild(tick);
    });
    (glyph().inkSlots || []).forEach(function (sl, i) {
      var mark = doc.createElement('div');
      mark.className = 'slot-mark' + (i === P.ui.selectedSlot ? ' sel' : '');
      mark.style.left = (((sl.t - span.min) / (span.max - span.min)) * 100) + '%';
      mark.title = '掭墨 ' + sl.t + 'ms';
      mark.setAttribute('data-slot', String(i));
      mark.addEventListener('click', function () {
        P.ui.selectedSlot = i;
        var inp = byId('slot-t');
        if (inp) inp.value = sl.t;
        commit();
      });
      host.appendChild(mark);
    });
    var label = doc.createElement('div');
    label.className = 'rail-label';
    label.textContent = Math.round(span.min) + ' — ' + Math.round(span.max) + ' ms';
    host.appendChild(label);
  }

  /* ---------- 指针交互 ---------- */
  function onPointerDown(e) {
    var p = svgPoint(e);
    if (!p || e.button === 2) return;
    if (mode === 'pen') {
      e.preventDefault();
      p.t = nowMs(e);
      drag = { type: 'draw', pts: [p], id: e.pointerId };
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* 老浏览器忽略 */ }
      renderDraftPath();
      return;
    }
    var dot = e.target && e.target.closest ? e.target.closest('.anchor-dot') : null;
    if (dot) {
      e.preventDefault();
      var si = Core.int(dot.getAttribute('data-stroke'), -1);
      var ai = Core.int(dot.getAttribute('data-anchor'), -1);
      if (si < 0 || ai < 0) return;
      snapshot();
      P.ui.selectedStroke = si;
      P.ui.selectedAnchor = ai;
      drag = { type: 'anchor', si: si, ai: ai, id: e.pointerId };
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* 老浏览器忽略 */ }
      renderAll();
      return;
    }
    var path = e.target && e.target.closest ? e.target.closest('.stroke-path') : null;
    if (path) {
      P.ui.selectedStroke = Core.int(path.getAttribute('data-stroke'), -1);
      P.ui.selectedAnchor = -1;
      commit();
    }
  }

  function onPointerMove(e) {
    if (!drag) return;
    var p = svgPoint(e);
    if (!p) return;
    if (drag.type === 'draw') {
      var last = drag.pts[drag.pts.length - 1];
      var dx = p.x - last.x, dy = p.y - last.y;
      if (dx * dx + dy * dy < 0.000016) return;   /* 采样稀疏化，约 4/1000 格 */
      p.t = nowMs(e);
      drag.pts.push(p);
      if (drag.pts.length > 160) drag.pts.shift();
      renderDraftPath();
      return;
    }
    if (drag.type === 'anchor') {
      var s = strokes()[drag.si];
      if (!s || !s.anchors || !s.anchors[drag.ai]) return;
      s.anchors[drag.ai].x = p.x;
      s.anchors[drag.ai].y = p.y;
      var pi = Core.nearestPathIndex(s.path, p);
      if (pi >= 0 && s.path[pi]) { s.path[pi].x = p.x; s.path[pi].y = p.y; }
      renderCanvas();
      renderProps();
    }
  }

  function onPointerUp(e) {
    if (!drag) return;
    var d = drag;
    drag = null;
    try { svg.releasePointerCapture(d.id); } catch (err) { /* 忽略 */ }
    if (d.type === 'draw') {
      if (d.pts.length < 2) { toast('笔画太短，未落笔'); renderDraftPath(); return; }
      snapshot();
      var st;
      try {
        st = Core.strokeFromPath(d.pts, {
          order: strokes().length + 1, name: '笔', inkCost: 1,
          hookWidth: 0.035, startT: nextStart(), segMs: 400
        });
      } catch (err) { toast(err.message); return; }
      strokes().push(st);
      Core.resequence(glyph());
      P.ui.selectedStroke = strokes().length - 1;
      P.ui.selectedAnchor = -1;
      commit();
      toast('落第 ' + st.order + ' 笔');
    } else if (d.type === 'anchor') {
      commit();
    }
  }

  /* ---------- 左栏：笔画列表 ---------- */
  function renderList() {
    var host = byId('stroke-list');
    if (!host) return;
    host.innerHTML = strokes().map(function (s, i) {
      return '<div class="stroke-row' + (i === P.ui.selectedStroke ? ' active' : '') + '" data-row="' + i + '">' +
        '<span class="ord">' + (i + 1) + '</span>' +
        '<span class="nm">' + esc(s.name || '笔') + '</span>' +
        '<span class="cnt">锚 ' + ((s.anchors || []).length) + ' · ' + Math.round((s.anchors && s.anchors[0] && s.anchors[0].t) || 0) + 'ms</span>' +
        '<button class="mini" data-act="up" data-i="' + i + '" title="上移">↑</button>' +
        '<button class="mini" data-act="down" data-i="' + i + '" title="下移">↓</button>' +
        '<button class="mini" data-act="del" data-i="' + i + '" title="删笔">×</button>' +
        '</div>';
    }).join('');
  }

  function bindList() {
    var host = byId('stroke-list');
    host.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null;
      var i;
      if (b) {
        e.stopPropagation();
        i = Core.int(b.getAttribute('data-i'), -1);
        var act = b.getAttribute('data-act');
        snapshot();
        if (act === 'del') {
          strokes().splice(i, 1);
          P.ui.selectedStroke = Math.min(i, strokes().length - 1);
        } else if (act === 'up' && i > 0) {
          var t = strokes()[i - 1]; strokes()[i - 1] = strokes()[i]; strokes()[i] = t;
          P.ui.selectedStroke = i - 1;
        } else if (act === 'down' && i < strokes().length - 1) {
          var u = strokes()[i + 1]; strokes()[i + 1] = strokes()[i]; strokes()[i] = u;
          P.ui.selectedStroke = i + 1;
        }
        Core.resequence(glyph());
        P.ui.selectedAnchor = -1;
        commit();
        return;
      }
      var row = e.target.closest ? e.target.closest('.stroke-row') : null;
      if (!row) return;
      P.ui.selectedStroke = Core.int(row.getAttribute('data-row'), -1);
      P.ui.selectedAnchor = -1;
      commit();
    });
  }

  /* ---------- 右栏：属性 ---------- */
  function renderProps() {
    var host = byId('prop-box');
    if (!host) return;
    var s = selected();
    if (!s) {
      host.innerHTML = '<div class="none">未选中笔画 — 点左侧笔画或直接在纸面描一笔。</div>';
      return;
    }
    var a = s.anchors || [], seg = s.segments || [];
    var html = '<div class="prop-grid">' +
      '<label>笔名</label><input type="text" data-f="name" data-i="-1" value="' + esc(s.name) + '">' +
      '<label>耗墨</label><input type="number" min="1" data-f="inkCost" data-i="-1" value="' + Core.int(s.inkCost, 1) + '">' +
      '<label>钩宽</label><input type="number" min="0.005" max="0.2" step="0.005" data-f="hookWidth" data-i="-1" value="' + Core.num(s.hookWidth, 0.035) + '">' +
      '<label>起笔 t</label><input type="number" min="0" step="100" data-f="startT" data-i="-1" value="' + Core.int(a[0] && a[0].t, 2000) + '">' +
      '</div>';

    html += '<div class="prop-title">锚点（点纸面朱圈选中，拖动改位置）</div>';
    html += a.map(function (an, i) {
      var kindOpt = ['start', 'dun', 'end'].map(function (k) {
        return '<option value="' + k + '"' + (an.kind === k ? ' selected' : '') + '>' + k + '</option>';
      }).join('');
      return '<div class="mini-row' + (i === P.ui.selectedAnchor ? ' sel' : '') + '">' +
        '<span class="tag">' + (i + 1) + ' · ' + esc(an.kind) + '</span>' +
        '<input type="number" min="0" step="50" data-f="anchor-t" data-i="' + i + '" value="' + Core.int(an.t, 0) + '">' +
        '<select data-f="anchor-kind" data-i="' + i + '">' + kindOpt + '</select>' +
        '<input type="number" min="0.02" max="0.2" step="0.005" data-f="anchor-r" data-i="' + i + '" value="' + Core.num(an.r, 0.055) + '">' +
        (i > 0 && i < a.length - 1 ? '<button class="tiny" data-act="del-anchor" data-i="' + i + '">×</button>' : '') +
        '</div>';
    }).join('');

    html += '<div class="prop-title">段（templateMs 越短＝运笔越快＝墨迹越细枯；改后自动重算后续锚 t）</div>';
    html += seg.map(function (g, i) {
      return '<div class="mini-row"><span class="tag">' + (i + 1) + ' → ' + (i + 2) + '</span>' +
        '<input type="number" min="1" step="50" data-f="seg-ms" data-i="' + i + '" value="' + Core.int(g.templateMs, 400) + '"> ms</div>';
    }).join('');

    html += '<div class="prop-title">掭墨槽（' + (glyph().inkSlots || []).length + '）</div>';
    html += (glyph().inkSlots || []).map(function (sl, i) {
      return '<div class="mini-row"><span class="tag">槽 ' + (i + 1) + '</span>' +
        '<input type="number" min="0" step="100" data-f="slot-t" data-i="' + i + '" value="' + Core.int(sl.t, 0) + '">' +
        '<button class="tiny" data-act="del-slot" data-i="' + i + '">×</button></div>';
    }).join('') || '<div class="mini-row" style="color:var(--dan)">无</div>';

    html += '<div id="prop-actions">' +
      '<button data-act="add-dun">加顿点</button>' +
      '<button data-act="reseg">重算时间</button>' +
      '<button data-act="del-stroke">删此笔</button>' +
      '</div>';
    host.innerHTML = html;
  }

  function bindProps() {
    var host = byId('prop-box');
    host.addEventListener('change', function (e) {
      var el = e.target, f = el.getAttribute && el.getAttribute('data-f');
      if (!f) return;
      var i = Core.int(el.getAttribute('data-i'), -1);
      var s = selected();
      if (!s && f.indexOf('slot-') !== 0) return;
      snapshot();
      var a = s && s.anchors, seg = s && s.segments;
      if (f === 'name') s.name = el.value;
      else if (f === 'inkCost') s.inkCost = Math.max(1, Core.int(el.value, 1));
      else if (f === 'hookWidth') s.hookWidth = Math.max(0.005, Core.num(el.value, 0.035));
      else if (f === 'startT') Core.resegment(s, Core.int(el.value, 2000));
      else if (f === 'anchor-t' && a && a[i]) {
        var nv = Math.max(0, Core.int(el.value, 0));
        if (i === 0) Core.resegment(s, nv);
        else {
          var prev = a[i - 1];
          var delta = nv - Core.int(prev.t, 0) - Core.int(seg[i - 1] && seg[i - 1].templateMs, 0);
          if (seg[i - 1]) seg[i - 1].templateMs = Math.max(1, Core.int(seg[i - 1].templateMs, 400) + delta);
          Core.resegment(s, Core.int(a[0].t, 2000));
        }
      } else if (f === 'anchor-kind' && a && a[i]) {
        if (i > 0 && i < a.length - 1) a[i].kind = el.value === 'dun' ? 'dun' : 'dun';
      } else if (f === 'anchor-r' && a && a[i]) {
        a[i].r = Math.max(0.02, Core.num(el.value, 0.055));
      } else if (f === 'seg-ms' && seg && seg[i]) {
        seg[i].templateMs = Math.max(1, Core.int(el.value, 400));
        Core.resegment(s, Core.int(a[0].t, 2000));
      } else if (f === 'slot-t' && glyph().inkSlots[i]) {
        glyph().inkSlots[i].t = Math.max(0, Core.int(el.value, 0));
      } else { undoStack.pop(); return; }
      P.ui.selectedSlot = f === 'slot-t' ? i : P.ui.selectedSlot;
      P.ui.selectedAnchor = f.indexOf('anchor-') === 0 ? i : P.ui.selectedAnchor;
      commit();
    });

    host.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!b) return;
      var act = b.getAttribute('data-act');
      var i = Core.int(b.getAttribute('data-i'), -1);
      var s = selected();
      if (!s) return;
      snapshot();
      var a = s.anchors || [], seg = s.segments || [];
      if (act === 'del-stroke') {
        strokes().splice(P.ui.selectedStroke, 1);
        Core.resequence(glyph());
        P.ui.selectedStroke = Math.min(P.ui.selectedStroke, strokes().length - 1);
        P.ui.selectedAnchor = -1;
      } else if (act === 'reseg') {
        Core.resegment(s, Core.int(a[0] && a[0].t, 2000));
      } else if (act === 'add-dun') {
        if (!seg.length) { undoStack.pop(); toast('先落一笔'); return; }
        var maxI = 0;
        for (var k = 1; k < seg.length; k++) if (Core.int(seg[k].templateMs, 0) > Core.int(seg[maxI].templateMs, 0)) maxI = k;
        var p0 = a[maxI], p1 = a[maxI + 1];
        var mid = { x: (Core.num(p0.x, 0) + Core.num(p1.x, 0)) / 2, y: (Core.num(p0.y, 0) + Core.num(p1.y, 0)) / 2 };
        var pi = Core.nearestPathIndex(s.path, mid);
        var q = pi >= 0 && s.path[pi] ? Core.pt(s.path[pi]) : mid;
        var half = Math.max(1, Math.round(Core.int(seg[maxI].templateMs, 400) / 2));
        seg[maxI].templateMs = half;
        a.splice(maxI + 1, 0, {
          t: Core.int(p0.t, 0) + half, kind: 'dun', x: q.x, y: q.y, r: Core.num(p0.r, 0.055)
        });
        seg.splice(maxI + 1, 0, { from: maxI + 1, to: maxI + 2, templateMs: half });
        Core.resegment(s, Core.int(a[0].t, 2000));
        P.ui.selectedAnchor = maxI + 1;
      } else if (act === 'del-anchor' && i > 0 && i < a.length - 1 && a[i].kind === 'dun') {
        var merged = Core.int(seg[i - 1] && seg[i - 1].templateMs, 400) + Core.int(seg[i] && seg[i].templateMs, 400);
        a.splice(i, 1);
        seg.splice(i - 1, 2, { from: i - 1, to: i, templateMs: Math.max(1, merged) });
        Core.resegment(s, Core.int(a[0].t, 2000));
        P.ui.selectedAnchor = -1;
      } else if (act === 'del-slot' && i >= 0) {
        glyph().inkSlots.splice(i, 1);
        P.ui.selectedSlot = -1;
      } else { undoStack.pop(); return; }
      commit();
    });
  }

  /* ---------- 校勘 ---------- */
  function renderIssues() {
    var count = byId('issue-count'), host = byId('issue-list');
    if (count) count.textContent = String(lastValidation.errors.length);
    if (!host) return;
    if (!lastValidation.errors.length) {
      host.innerHTML = '<div class="ok-line">稿面无错：笔序、锚点、段时长、掭墨槽皆合规。</div>';
      return;
    }
    host.innerHTML = lastValidation.errors.map(function (x, i) {
      var where = typeof x.index === 'number' && x.index >= 0 ? '第 ' + (x.index + 1) + ' 笔 / 槽 ' + (x.index + 1) : '全稿';
      return '<div class="issue" data-issue="' + i + '"><span class="code">' + esc(x.code) + '</span>' +
        esc(where) + ' · ' + esc(x.msg) + '</div>';
    }).join('');
  }

  function bindIssues() {
    byId('issue-list').addEventListener('click', function (e) {
      var row = e.target.closest ? e.target.closest('.issue') : null;
      if (!row) return;
      var x = lastValidation.errors[Core.int(row.getAttribute('data-issue'), -1)];
      if (!x || typeof x.index !== 'number') return;
      if (x.code === 'SLOT_INVALID') {
        P.ui.selectedSlot = x.index;
        var inp = byId('slot-t');
        if (inp && glyph().inkSlots[x.index]) inp.value = glyph().inkSlots[x.index].t;
      } else if (x.index >= 0 && x.index < strokes().length) {
        P.ui.selectedStroke = x.index;
        P.ui.selectedAnchor = -1;
      }
      commit();
    });
  }

  /* ---------- 元信息 / 状态 ---------- */
  function renderMeta() {
    var g = glyph();
    var set = function (id, v) { var e = byId(id); if (e && document.activeElement !== e) e.value = v; };
    set('meta-zi', g.zi || '');
    set('meta-id', g.id || '');
    set('meta-bpm', Core.int(g.bpm, 60));
    set('meta-song', g.song && g.song.songFile || '');
    set('meta-songname', g.song && g.song.songName || '');
    set('guide-op', P.ui.guideOpacity);
    var op = byId('guide-op');
    if (op) op.value = P.ui.guideOpacity;

    var anchors = 0;
    strokes().forEach(function (s) { anchors += (s.anchors || []).length; });
    var st = byId('stat');
    if (st) st.textContent = '笔 ' + strokes().length + ' · 锚 ' + anchors + ' · 槽 ' + (g.inkSlots || []).length;
    var span = slotTimeSpan();
    var tm = byId('time-stat');
    if (tm) tm.textContent = Math.round(span.min) + ' — ' + Math.round(span.max) + ' ms';
    var ss = byId('save-state');
    if (ss) {
      ss.classList.remove('dirty');
      ss.textContent = '已存草稿';
    }
    byId('mode-pen').classList.toggle('on', mode === 'pen');
    byId('mode-select').classList.toggle('on', mode === 'select');
    svg.classList.toggle('select-mode', mode === 'select');
  }

  function bindMeta() {
    var g = glyph();
    [['meta-zi', function (v) { glyph().zi = v || '永'; }],
     ['meta-id', function (v) { glyph().id = v.replace(/[^A-Za-z0-9_-]/g, '') || 'new'; }],
     ['meta-bpm', function (v) { glyph().bpm = Math.max(30, Math.min(240, Core.int(v, 60))); }],
     ['meta-song', function (v) { glyph().song.songFile = v; }],
     ['meta-songname', function (v) { glyph().song.songName = v; }]].forEach(function (pair) {
      byId(pair[0]).addEventListener('change', function (e) {
        snapshot(); pair[1](e.target.value); commit();
      });
    });
    byId('guide-op').addEventListener('change', function (e) {
      P.ui.guideOpacity = Math.max(0, Math.min(100, Core.int(e.target.value, 35)));
      commit();
    });
    byId('guide-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new global.FileReader();
      reader.onload = function () {
        snapshot();
        curChar().tie = String(reader.result);
        commit();
        toast('垫图已载入（仅本地）');
      };
      reader.readAsDataURL(f);
    });
    byId('btn-guide-clear').addEventListener('click', function () {
      if (!tie()) return;
      snapshot(); curChar().tie = null; commit(); toast('本字垫图已清');
    });
  }

  /* ---------- 底栏与顶栏 ---------- */
  function bindToolbar() {
    byId('mode-pen').addEventListener('click', function () { mode = 'pen'; commit(); });
    byId('mode-select').addEventListener('click', function () { mode = 'select'; commit(); });
    byId('btn-grid').addEventListener('click', function () {
      showGrid = !showGrid;
      byId('btn-grid').classList.toggle('on', showGrid);
      renderCanvas();
    });
    byId('btn-add').addEventListener('click', function () {
      mode = 'pen'; commit(); toast('在纸面按住拖出一笔');
    });
    byId('btn-reset').addEventListener('click', function () {
      snapshot();
      P = defaultProject();
      P.chars[0].tie = null;
      mode = 'pen';
      commit();
      toast('已复位永字示例');
    });
    byId('btn-slot-add').addEventListener('click', function () {
      var t = Math.max(0, Core.int(byId('slot-t').value, slotTimeSpan().max));
      snapshot();
      glyph().inkSlots.push({ t: t, kind: 'tianmo' });
      P.ui.selectedSlot = glyph().inkSlots.length - 1;
      commit();
      toast('掭墨槽 ' + t + 'ms 已加');
    });
    byId('btn-slot-del').addEventListener('click', function () {
      var i = P.ui.selectedSlot;
      if (i < 0 || i >= glyph().inkSlots.length) { toast('先点时间尺上的朱砂槽'); return; }
      snapshot(); glyph().inkSlots.splice(i, 1); P.ui.selectedSlot = -1; commit();
    });
    byId('btn-home').addEventListener('click', goHome);
    byId('btn-char-add').addEventListener('click', addChar);
    byId('btn-char-del').addEventListener('click', delChar);
    byId('btn-trial').addEventListener('click', trial);
    byId('btn-push').addEventListener('click', pushChart);
    byId('btn-import').addEventListener('click', function () { openIo('import'); });
    byId('btn-export').addEventListener('click', function () { openIo('export'); });
  }

  function goHome() {
    var solid = byId('handoff-solid');
    if (!solid) { global.location.href = 'index.html?enter=1'; return; }
    solid.classList.add('to-index');
    global.setTimeout(function () { global.location.href = 'index.html?enter=1'; }, 210);
  }

  function trial() {
    /* 泠-187：试写推整帖（所有字），草稿 = 多字关卡容器；飞白侧 draft=1 兼容新旧 */
    var bad = -1, nBad = 0;
    for (var i = 0; i < P.chars.length; i++) {
      var v = Core.validate(P.chars[i].glyph);
      if (!v.ok) { if (bad < 0) bad = i + 1; nBad += v.errors.length; }
    }
    if (bad > 0) { toast('第 ' + bad + ' 字校勘未过（共 ' + nBad + ' 处），修好才能试写'); return; }
    var chars = P.chars.map(function (c, j) {
      var g = Core.toChart(c.glyph);
      g.id = 'c' + (j + 1) + '-' + g.id;
      return { glyph: g, tie: c.tie || '' };
    });
    var draft = Core.toLesson('draft-' + Date.now().toString(36), chars, Date.now());
    draft.savedAt = Date.now();
    try { global.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }
    catch (e) { toast('草稿写入失败，请检查浏览器存储权限'); return; }
    var st = byId('trial-state');
    if (st) st.textContent = '草稿已送 · ' + chars.length + ' 字';
    global.location.href = 'feibai.html?enter=1&draft=1';
  }

  /* 泠-187 一键推送多字关卡：整帖所有字一起推，每字带自己的名帖垫图 + 曲中起点。
   * 字形稿 schema 零改：chars[] 里每字仍是逐字段同构的 glyph；startMs 由 Core 布局。
   * 旧单字记录 {glyph,tie} 飞白侧自动升级为单字关卡，不破坏历史推送。 */
  function pushChart() {
    /* 逐字校验：一字不过就指出第几字，不推半个关卡 */
    var bad = -1, nBad = 0;
    for (var i = 0; i < P.chars.length; i++) {
      var v = Core.validate(P.chars[i].glyph);
      if (!v.ok) { if (bad < 0) bad = i + 1; nBad += v.errors.length; }
    }
    if (bad > 0) {
      toast('第 ' + bad + ' 字校勘未过（共 ' + nBad + ' 处），修好才能推送');
      return;
    }
    var chars = [];
    for (var j = 0; j < P.chars.length; j++) {
      var c = P.chars[j];
      var g = Core.toChart(c.glyph);
      g.id = 'c' + (j + 1) + '-' + g.id;      /* 字级稿号带序号，避免多字互撞 */
      if (!g.song || !g.song.songFile) {
        g.song = { source: 'builtin', songName: (g.zi || '字') + '帖', songFile: 'yong.mp3' };
      }
      chars.push({ glyph: g, tie: c.tie || '' });
    }
    var id = String(glyph().id || '').trim();
    id = id.replace(/^c\d+-/, '');
    if (!id || id === 'new') id = 'zi-' + Date.now().toString(36);
    id = id.replace(/[^A-Za-z0-9_-]/g, '') || ('zi-' + Date.now().toString(36));
    if (id === 'yong') { toast('「yong」是内置稿号，请另起一个'); return; }
    var lesson = Core.toLesson(id, chars, Date.now());
    var list = [];
    try {
      var raw = global.localStorage.getItem(CHARTS_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) list = arr.filter(function (x) {
        if (!x) return false;
        var old = x.id || (x.glyph && x.glyph.id);
        return old !== 'yong' && old !== id;
      });
    } catch (e) { list = []; }
    list.push(lesson);
    try { global.localStorage.setItem(CHARTS_KEY, JSON.stringify(list)); }
    catch (e) { toast('推送失败，浏览器存储可能已满'); return; }
    var st = byId('trial-state');
    var title = lesson.chars.map(function (c) { return c.glyph.zi || ''; }).join('');
    if (st) st.textContent = '已推送 ' + lesson.chars.length + ' 字「' + title + '」· 飞白起笔幕可选';
    toast('已推送关卡「' + title + '」· ' + lesson.chars.length + ' 字');
  }

  /* ---------- 导入导出 ---------- */
  var ioMode = 'export';
  function openIo(m) {
    ioMode = m;
    var modal = byId('io-modal');
    var g = Core.toChart(glyph());
    byId('io-title').textContent = m === 'export' ? '导出字形稿' : '导入字形稿';
    byId('io-note').textContent = m === 'export'
      ? '导出 data/glyph-' + g.id + '.js（<script> 直连格式）或 JSON。垫图 / 工程 ui 不写入。'
      : '粘贴 JSON / 研墨导出的 JS 全文，或选本地文件（file:// 下粘贴最稳）。';
    byId('io-text').value = m === 'export' ? Core.exportJs(g.id, g) : '';
    byId('io-copy').style.display = m === 'export' ? '' : 'none';
    byId('io-download').style.display = m === 'export' ? '' : 'none';
    byId('io-apply').style.display = m === 'import' ? '' : 'none';
    modal.classList.add('open');
  }
  function closeIo() { byId('io-modal').classList.remove('open'); }

  function bindIo() {
    byId('io-close').addEventListener('click', closeIo);
    byId('io-modal').addEventListener('click', function (e) {
      if (e.target === byId('io-modal')) closeIo();
    });
    byId('io-copy').addEventListener('click', function () {
      var ta = byId('io-text');
      ta.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      toast(ok ? '全文已复制' : '请手动全选复制');
    });
    byId('io-download').addEventListener('click', function () {
      var g = Core.toChart(glyph());
      var isJs = ioMode === 'export';
      var text = isJs ? Core.exportJs(g.id, g) : JSON.stringify(g, null, 2);
      var blob = new global.Blob([text], { type: 'text/plain;charset=utf-8' });
      var a = doc.createElement('a');
      a.href = global.URL.createObjectURL(blob);
      a.download = 'glyph-' + g.id + (isJs ? '.js' : '.json');
      doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
      global.setTimeout(function () { global.URL.revokeObjectURL(a.href); }, 2000);
      toast('已下载 ' + a.download);
    });
    byId('io-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new global.FileReader();
      reader.onload = function () { byId('io-text').value = String(reader.result); toast('文件已读入，点「导入这段」'); };
      reader.readAsText(f);
    });
    byId('io-apply').addEventListener('click', function () {
      try {
        var g = Core.parseChart(byId('io-text').value);
        snapshot();
        curChar().glyph = g;
        P.ui.selectedStroke = 0; P.ui.selectedAnchor = -1; P.ui.selectedSlot = -1;
        commit(); closeIo(); toast('字形稿已导入');
      } catch (err) { toast('导入失败：' + err.message); }
    });
  }

  /* ---------- 键盘 ---------- */
  function bindKeys() {
    doc.addEventListener('keydown', function (e) {
      if (byId('io-modal').classList.contains('open')) {
        if (e.key === 'Escape') closeIo();
        return;
      }
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        var n = strokes().length;
        if (!n) return;
        var d = e.key === 'ArrowLeft' ? -1 : 1;
        P.ui.selectedStroke = (P.ui.selectedStroke + d + n) % n;
        P.ui.selectedAnchor = -1;
        commit();
      }
    });
  }

  /* ---------- 汇总渲染 ---------- */
  /* 泠-187：字序列——点 chip 切字，加字 / 删字。切字只改 activeChar，字形稿零改。 */
  function renderCharBar() {
    var host = byId('char-list');
    if (!host) return;
    host.innerHTML = '';
    P.chars.forEach(function (c, i) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'char-chip' + (i === P.activeChar ? ' active' : '');
      b.setAttribute('data-char', String(i));
      b.textContent = (c.glyph && c.glyph.zi) || '字' + (i + 1);
      var n = doc.createElement('span');
      n.className = 'cn';
      n.textContent = ((c.glyph && c.glyph.strokes) ? c.glyph.strokes.length : 0) + '笔';
      b.appendChild(n);
      b.addEventListener('click', function () {
        if (i === P.activeChar) return;
        snapshot();
        P.activeChar = i;
        P.ui.selectedStroke = 0; P.ui.selectedAnchor = -1; P.ui.selectedSlot = -1;
        commit();
        toast('第 ' + (i + 1) + ' 字「' + ((c.glyph && c.glyph.zi) || '') + '」');
      });
      host.appendChild(b);
    });
  }
  function addChar() {
    snapshot();
    var c = blankChar('字' + (P.chars.length + 1));
    P.chars.push(c);
    P.activeChar = P.chars.length - 1;
    P.ui.selectedStroke = 0; P.ui.selectedAnchor = -1; P.ui.selectedSlot = -1;
    commit();
    toast('已加第 ' + P.chars.length + ' 字：拖出一笔开始');
  }
  function delChar() {
    if (P.chars.length <= 1) { toast('关卡至少留一个字'); return; }
    snapshot();
    var zi = (glyph().zi || '').slice(0, 1);
    P.chars.splice(P.activeChar, 1);
    P.activeChar = Math.max(0, Math.min(P.activeChar, P.chars.length - 1));
    P.ui.selectedStroke = 0; P.ui.selectedAnchor = -1; P.ui.selectedSlot = -1;
    commit();
    toast('已删字「' + zi + '」');
  }

  function renderAll() {
    lastValidation = Core.validate(glyph());
    renderCharBar();
    renderMeta();
    renderList();
    renderProps();
    renderIssues();
    renderCanvas();
  }

  /* 泠-178：舞台等比缩放，与 index.js / fengya.js / feibai.js 同算法。
   * 此前本页只有 translate(-50%,-50%) 没有 scale，1920 画布在 1366×768 下
   * 左右各溢出 277px、上下各 156px，顶栏按钮被切到屏外。minScale 走 config 统一值。 */
  function fitStage() {
    var st = byId('stage');
    if (!st) return;
    var ui = Lingmo.Config && Lingmo.Config.ui;
    var minScale = (ui && typeof ui.minScale === 'number') ? ui.minScale : 0.66;
    var s = Math.max(minScale, Math.min(global.innerWidth / DESIGN_W, global.innerHeight / DESIGN_H));
    st.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }

  function boot() {
    fitStage();
    global.addEventListener('resize', fitStage);
    P = loadProject();
    initCanvas();
    bindList(); bindProps(); bindIssues(); bindMeta(); bindToolbar(); bindIo(); bindKeys();
    commit();
  }

  /* 只读调试接口（CDP / dev 核查推送通道，不改内部状态） */
  Lingmo.Moxi = {
    CHARTS_KEY: CHARTS_KEY,
    DRAFT_KEY: DRAFT_KEY,
    pushChart: pushChart,
    getProject: function () { return P; },
    /* 泠-187 测试钩子：加字 / 切字 / 垫图，供 CDP 验多字推送 */
    _addChar: addChar,
    _delChar: delChar,
    _setZi: function (i, zi) { if (P.chars[i]) { P.chars[i].glyph.zi = zi; commit(); } },
    _setTie: function (i, url) { if (P.chars[i]) { P.chars[i].tie = url; commit(); } }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
