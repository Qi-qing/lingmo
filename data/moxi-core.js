/* 泠墨 · data/moxi-core.js —— 研墨编辑器纯逻辑槽（泠-166）
 * 槽位：Lingmo.Data.MoxiCore
 * 通道：script 标签内置（file:// 零 fetch）；零 DOM、零事件、零持久化。
 * 依赖：lingmo.js（命名空间）、data/validator.js（只读校验）；dev.html 与 moxi.js 共用同一实现。
 *
 * 字形稿 schema 与 data/glyph-yong.js 逐字段一致，零新增字段；
 * 工程态 ui / 垫图 / savedAt 只留在调用方，绝不进 toChart() / exportJs()。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  if (!Lingmo) return;
  var D = Lingmo.Data || (Lingmo.Data = {});

  var W = 1000, H = 780;  /* 与 feibai.js AREA_W / AREA_H 严格同尺度 */

  function num(v, d) {
    var n = Number(v);
    return isFinite(n) ? n : d;
  }
  function int(v, d) { return Math.round(num(v, d)); }
  function positiveInt(v, d) {
    var n = Math.round(num(v, d));
    return n > 0 ? n : d;
  }
  function clamp01(v) {
    var n = num(v, 0);
    return n < 0 ? 0 : (n > 1 ? 1 : n);
  }
  function round4(v) { return Math.round(num(v, 0) * 10000) / 10000; }
  function clone(o) {
    return o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  }
  function pt(p) { return { x: clamp01(p && p.x), y: clamp01(p && p.y) }; }

  /* 归一坐标 → 对局像素路径（与 feibai.js pathD 同口径） */
  function pathD(points) {
    if (!Array.isArray(points) || !points.length) return '';
    return points.map(function (q, i) {
      var p = pt(q);
      return (i === 0 ? 'M' : 'L') + (p.x * W).toFixed(1) + ' ' + (p.y * H).toFixed(1);
    }).join(' ');
  }

  function nearestPathIndex(path, p) {
    if (!Array.isArray(path) || !path.length) return -1;
    var q = pt(p), best = 0, bd = Infinity;
    for (var i = 0; i < path.length; i++) {
      var dx = num(path[i].x, 0) - q.x, dy = num(path[i].y, 0) - q.y;
      var d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* ---- 笔速 → 连续笔锋（泠-183，推翻泠-182 的四档硬边；设计通报 §5.6 呈现层，不进判级）----
   * 稿面只有稀疏采样点，切成四档就是几根接起来的棍子。改为沿中心线的连续宽度轮廓：
   * 速度仍取自锚点 t / 段 templateMs，经平滑函数映射为 4~34px，无档位边界；
   * 两端收锋、顿笔微涨。零新增字段、零数据回写。 */
  var INK_PROFILE = {
    min: 4, max: 34, vMid: 0.00025,   // vMid = 速度半宽点，越慢越粗
    head: 0.09, tail: 0.18,           // 起 / 收锋所占弧长比例
    headLo: 0.58, tailLo: 0.18,       // 起笔藏锋 / 收笔露锋的宽度下限
    dunGain: 0.18, dunSpan: 0.07      // 顿笔微涨的幅度与弧宽
  };
  function smooth01(x) {
    var t = num(x, 0);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  }

  /* Catmull-Rom 细采样：编辑稿的稀疏折线只在呈现层变成曲线，path 本体零改。
   * 每点带 si / u = 原 path 段号与段内比例，供下面按锚点时间插值。 */
  function smoothSamples(points, steps) {
    var src = (Array.isArray(points) ? points : []).map(pt);
    if (src.length < 3) {
      return src.map(function (p, i) { return { x: p.x, y: p.y, si: Math.max(0, i - 1), u: i ? 1 : 0 }; });
    }
    var n = Math.max(2, int(steps, 12)), out = [];
    for (var i = 0; i < src.length - 1; i++) {
      var p0 = src[Math.max(0, i - 1)], p1 = src[i],
          p2 = src[i + 1], p3 = src[Math.min(src.length - 1, i + 2)];
      for (var k = 0; k < n; k++) {
        var u = k / n, u2 = u * u, u3 = u2 * u;
        out.push({
          x: clamp01(0.5 * (2 * p1.x + (-p0.x + p2.x) * u +
             (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
             (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3)),
          y: clamp01(0.5 * (2 * p1.y + (-p0.y + p2.y) * u +
             (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
             (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3)),
          si: i, u: u
        });
      }
    }
    var tail = src[src.length - 1];
    out.push({ x: tail.x, y: tail.y, si: src.length - 2, u: 1 });
    return out;
  }

  /* 把稿面时间铺到细采样点上：锚点落在 path 的哪个采样点，就用哪段的 templateMs 插值。
   * 只有呈现时间，锚点 t / segment.templateMs / path 全部保持原样。 */
  function timedSamples(stroke, steps) {
    var s = stroke || {};
    var path = Array.isArray(s.path) ? s.path : [];
    var a = Array.isArray(s.anchors) ? s.anchors : [];
    var seg = Array.isArray(s.segments) ? s.segments : [];
    var pts = smoothSamples(path, steps);
    if (!pts.length) return [];
    if (a.length < 2 || !seg.length) {
      return pts.map(function (p, i) { return { x: p.x, y: p.y, t: i * 100 }; });
    }
    var idx = a.map(function (an) { return nearestPathIndex(path, an); });
    var lastIdx = idx[idx.length - 1];
    return pts.map(function (p) {
      var i = p.si, u = p.u, t = num(a[0].t, 0);
      for (var k = 0; k < idx.length - 1; k++) {
        var lo = idx[k], hi = idx[k + 1];
        if (hi > lo && i >= lo && i < hi) {
          var f = ((i - lo) + u) / (hi - lo);
          t = num(a[k].t, 0) + f * positiveInt(seg[k] && seg[k].templateMs, 400);
          break;
        }
        if (hi === lo && i === lo) { t = num(a[k].t, 0); break; }
      }
      if (i >= lastIdx) t = num(a[a.length - 1].t, 0);
      return { x: p.x, y: p.y, t: t };
    });
  }

  /* 带时间戳的点列 → 一条闭合墨形轮廓（fill 绘制，不是 stroke 拼段）。
   * dunFracs 为顿笔所在的弧长比例数组，用于局部微涨；描笔实时通道不传。 */
  function inkOutlineFromTimed(pts, dunFracs) {
    var src = (Array.isArray(pts) ? pts : []).filter(function (p) {
      return p && isFinite(p.x) && isFinite(p.y);
    });
    if (src.length < 2) return { d: '', widths: [], min: 0, max: 0 };
    var n = src.length, i;
    var px = src.map(function (p) { return { x: p.x * W, y: p.y * H, t: num(p.t, 0) }; });
    var arc = [0];
    for (i = 1; i < n; i++) {
      arc[i] = arc[i - 1] + Math.sqrt(
        Math.pow(px[i].x - px[i - 1].x, 2) + Math.pow(px[i].y - px[i - 1].y, 2));
    }
    var total = arc[n - 1] || 1;
    /* 中心差分求速，再做三点平滑：档位没了，粗细不会在段界跳变 */
    var vel = [];
    for (i = 0; i < n; i++) {
      var a = px[Math.max(0, i - 1)], b = px[Math.min(n - 1, i + 1)];
      var ua = src[Math.max(0, i - 1)], ub = src[Math.min(n - 1, i + 1)];
      var dt = b.t - a.t;
      /* 归一距离 / 毫秒，与飞白 SPEED_BANDS 同口径；几何偏移才用像素 */
      var dist = Math.sqrt(Math.pow(ub.x - ua.x, 2) + Math.pow(ub.y - ua.y, 2));
      vel.push(dt > 0 ? dist / dt : 0.0004);
    }
    var widths = vel.map(function (v0, k) {
      var v = (vel[Math.max(0, k - 1)] + v0 + vel[Math.min(n - 1, k + 1)]) / 3;
      var base = INK_PROFILE.min + (INK_PROFILE.max - INK_PROFILE.min) / (1 + v / INK_PROFILE.vMid);
      var f = arc[k] / total;
      var head = INK_PROFILE.headLo + (1 - INK_PROFILE.headLo) *
        smooth01(f / INK_PROFILE.head);
      var tail = INK_PROFILE.tailLo + (1 - INK_PROFILE.tailLo) *
        smooth01((1 - f) / INK_PROFILE.tail);
      var dun = 1;
      (dunFracs || []).forEach(function (df) {
        var z = (f - df) / INK_PROFILE.dunSpan;
        dun = Math.max(dun, 1 + INK_PROFILE.dunGain * Math.exp(-z * z));
      });
      return Math.max(2, Math.min(INK_PROFILE.max, base * head * tail * dun));
    });
    /* 中心线两侧按法线偏移半宽，正序一侧 + 逆序另一侧闭合成形 */
    var left = [], right = [];
    for (i = 0; i < n; i++) {
      var p0 = px[Math.max(0, i - 1)], p1 = px[i], p2 = px[Math.min(n - 1, i + 1)];
      var tx = p2.x - p0.x, ty = p2.y - p0.y;
      var len = Math.sqrt(tx * tx + ty * ty) || 1;
      var nx = -ty / len, ny = tx / len, half = widths[i] / 2;
      left.push({ x: p1.x + nx * half, y: p1.y + ny * half });
      right.unshift({ x: p1.x - nx * half, y: p1.y - ny * half });
    }
    var all = left.concat(right);
    return {
      d: 'M' + all.map(function (q) { return q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' L') + ' Z',
      widths: widths,
      min: Math.min.apply(null, widths),
      max: Math.max.apply(null, widths)
    };
  }

  /* 一稿之笔 → 连续墨形；顿笔锚映射到细采样点的弧长比例（只读，不改 stroke） */
  function inkOutline(stroke, steps) {
    var s = stroke || {};
    var pts = timedSamples(s, steps);
    if (pts.length < 2) return { d: '', widths: [], min: 0, max: 0 };
    var sm = smoothSamples(s.path, steps);
    var path = Array.isArray(s.path) ? s.path : [];
    var dun = (Array.isArray(s.anchors) ? s.anchors : []).map(function (a, k) {
      if (!a || a.kind !== 'dun') return -1;
      var pi = nearestPathIndex(path, a);
      for (var j = 0; j < sm.length; j++) if (sm[j].si >= pi) return j;
      return k;
    }).filter(function (f) { return f >= 0; }).map(function (j) {
      return j / Math.max(1, sm.length - 1);
    });
    return inkOutlineFromTimed(pts, dun);
  }

  /* 采样路径 → 一笔（起 / 顿 / 收三锚 + 两段），仅输入加速器，时间由人改 */
  function strokeFromPath(path, opts) {
    var o = opts || {};
    var src = (Array.isArray(path) ? path : []).map(pt);
    if (src.length < 2) throw new Error('一笔至少需要两个采样点');
    if (src.length === 2) {
      src = [src[0], { x: round4((src[0].x + src[1].x) / 2), y: round4((src[0].y + src[1].y) / 2) }, src[1]];
    }
    var startT = int(o.startT, 2000);
    var segMs = positiveInt(o.segMs, 400);
    var mid = Math.floor((src.length - 1) / 2);
    var last = src.length - 1;
    var r = num(o.r, 0.055);
    var anchors = [
      { t: startT, kind: 'start', x: src[0].x, y: src[0].y, r: r },
      { t: startT + segMs, kind: 'dun', x: src[mid].x, y: src[mid].y, r: r },
      { t: startT + segMs * 2, kind: 'end', x: src[last].x, y: src[last].y, r: r }
    ];
    return {
      order: positiveInt(o.order, 1),
      name: typeof o.name === 'string' && o.name ? o.name : '笔',
      inkCost: positiveInt(o.inkCost, 1),
      hookWidth: num(o.hookWidth, 0.035),
      path: src,
      anchors: anchors,
      segments: [
        { from: 0, to: 1, templateMs: segMs },
        { from: 1, to: 2, templateMs: segMs }
      ]
    };
  }

  /* 改起始 t 或某段 templateMs 后，重算后续锚点绝对 t（判级轴零改） */
  function resegment(stroke, startT) {
    if (!stroke || !Array.isArray(stroke.anchors)) return stroke;
    var a = stroke.anchors;
    var seg = Array.isArray(stroke.segments) ? stroke.segments : [];
    var t = int(startT, int(a[0] && a[0].t, 2000));
    if (a[0]) a[0].t = t;
    for (var i = 1; i < a.length; i++) {
      var s = seg[i - 1];
      if (!s) {
        s = { from: i - 1, to: i, templateMs: 400 };
        seg.push(s);
      }
      s.from = i - 1; s.to = i;
      s.templateMs = positiveInt(s.templateMs, 400);
      t += s.templateMs;
      a[i].t = t;
    }
    if (seg.length > a.length - 1) seg.length = a.length - 1;
    stroke.segments = seg;
    return stroke;
  }

  /* 只重排 order，不动 t / path / 锚点 */
  function resequence(glyph) {
    if (!glyph || !Array.isArray(glyph.strokes)) return glyph;
    glyph.strokes.forEach(function (s, i) { if (s) s.order = i + 1; });
    return glyph;
  }

  function blankGlyph(zi) {
    var glyph = {
      id: 'new', mode: 'feibai', zi: typeof zi === 'string' && zi ? zi : '永', difficulty: 'mo', bpm: 60,
      song: { source: 'builtin', songName: '新稿', songFile: 'yong.mp3' },
      strokes: [],
      inkSlots: []
    };
    glyph.strokes.push(strokeFromPath(
      [{ x: 0.35, y: 0.22 }, { x: 0.50, y: 0.22 }, { x: 0.65, y: 0.22 }],
      { order: 1, name: '勒', startT: 2000, segMs: 400 }
    ));
    return glyph;
  }

  function fromChart(glyph) {
    if (!glyph || typeof glyph !== 'object' || glyph.mode !== 'feibai') {
      throw new Error('不是飞白字形稿（mode 必须为 feibai）');
    }
    var g = clone(glyph);
    if (!Array.isArray(g.strokes)) g.strokes = [];
    if (!Array.isArray(g.inkSlots)) g.inkSlots = [];
    return resequence(g);
  }

  function toChart(project) {
    var g = project && project.glyph ? project.glyph : project;
    return fromChart(g);
  }

  /* 导出与 glyph-yong.js 同构的 script 文本；ui / guideImage / savedAt 全部不写入 */
  function exportJs(id, glyph) {
    var g = toChart(glyph);
    var key = String(id || g.id || 'new').replace(/[^A-Za-z0-9_-]/g, '') || 'new';
    g.id = key;
    return [
      '/* 泠墨 · data/glyph-' + key + '.js —— 研墨导出的飞白字形稿（泠-166） */',
      '/* 双击可用：放进项目 data/ 并在页面脚本清单引用；字段与 data/glyph-yong.js 一致。 */',
      '(function (global) {',
      "  'use strict';",
      '  var Lingmo = global.Lingmo;',
      '  if (!Lingmo) return;',
      '  var D = Lingmo.Data || (Lingmo.Data = {});',
      '  D.Glyphs = D.Glyphs || {};',
      "  D.Glyphs['" + key + "'] = " + JSON.stringify(g, null, 2) + ';',
      '})(typeof window !== \'undefined\' ? window : globalThis);',
      ''
    ].join('\n');
  }

  function parseChart(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) throw new Error('内容为空');
    var obj = null;
    try {
      obj = JSON.parse(s);
    } catch (e) {
      /* 导出 JS 形如 D.Glyphs['id'] = { ... }; 取最后一个 = 后的第一个 {，
       * 再用花括号配对找对象真正闭合处（避开 IIFE 的 `})` 与注释里的花括号）。 */
      /* 不能用 lastIndexOf('=')：IIFE 末尾的 !== 也带 =。取最后一个 `= {` 作为谱面赋值。 */
      var re = /=\s*\{/g, m, lastEq = -1;
      while ((m = re.exec(s))) lastEq = m.index;
      var a = lastEq >= 0 ? s.indexOf('{', lastEq) : s.indexOf('{');
      if (a < 0) throw new Error('不是 JSON，也不是研墨导出的 JS');
      var depth = 0, inStr = false, escaped = false, end = -1;
      for (var i = a; i < s.length; i++) {
        var c = s.charAt(i);
        if (inStr) {
          if (escaped) escaped = false;
          else if (c === '\\') escaped = true;
          else if (c === '"') inStr = false;
          continue;
        }
        if (c === '"') { inStr = true; continue; }
        if (c === '{') depth++;
        else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
      }
      if (end < 0) throw new Error('不是 JSON，也不是研墨导出的 JS');
      obj = JSON.parse(s.slice(a, end + 1));
    }
    return fromChart(obj);
  }

  /* ---- 多字关卡容器（泠-187）----
   * 字形稿 schema 零改：一字仍是一份 glyph（strokes/anchors t 为「本字局部时间」）。
   * 关卡只在外面装 chars[]：{glyph, tie, startMs}，startMs = 该字在曲中的全局起点。
   * 飞白判级时 songMs − startMs 得局部时刻，再比锚点 t；全程 Judge 原语零改。 */
  function charSpan(glyph) {
    var max = 0;
    (glyph && Array.isArray(glyph.strokes) ? glyph.strokes : []).forEach(function (s) {
      (s && Array.isArray(s.anchors) ? s.anchors : []).forEach(function (a) {
        if (a && isFinite(num(a.t, NaN))) max = Math.max(max, num(a.t, 0));
      });
    });
    return Math.ceil(max / 1000) * 1000 + 1000;   /* 整秒跨度 + 1s 留白，给下一字起笔 */
  }

  /* 自动排每字起点：从 0 起逐字累加 span；已有 startMs 的字按其值并顺延后续 */
  function layoutChars(chars) {
    var out = [], at = 0;
    (Array.isArray(chars) ? chars : []).forEach(function (c) {
      if (!c) return;
      var g = c.glyph || c;
      var given = num(c.startMs, NaN);
      var st = isFinite(given) ? Math.max(0, Math.round(given)) : at;
      out.push({
        glyph: g,
        tie: typeof c.tie === 'string' ? c.tie : '',
        startMs: st
      });
      at = st + charSpan(g);
    });
    return out;
  }

  /* 旧单字记录 {glyph,tie} → 单字关卡 chars[]；已是 chars[] 则照排 */
  function asChars(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.chars)) {
      return layoutChars(rec.chars.filter(function (c) {
        return c && c.glyph && c.glyph.mode === 'feibai' && Array.isArray(c.glyph.strokes);
      }));
    }
    if (rec.glyph && rec.glyph.mode === 'feibai' && Array.isArray(rec.glyph.strokes)) {
      return layoutChars([{ glyph: rec.glyph, tie: rec.tie || '' }]);
    }
    return [];
  }

  /* 关卡 = 字序列 + 曲目（曲目取首字，字形稿内 song 字段保持原样） */
  function toLesson(id, chars, pushedAt) {
    var list = layoutChars(chars);
    var first = list.length ? list[0].glyph : null;
    var song = (first && first.song) ? clone(first.song) : { source: 'builtin', songName: '帖', songFile: 'yong.mp3' };
    var zi = list.map(function (c) { return (c.glyph && c.glyph.zi) || ''; }).join('');
    return {
      id: String(id || (first && first.id) || 'new').replace(/[^A-Za-z0-9_-]/g, '') || 'new',
      title: zi || String(id || '自作帖'),
      song: song,
      chars: list,
      pushedAt: isFinite(pushedAt) ? pushedAt : Date.now()
    };
  }

  function err(list, code, index, t, msg) {
    list.push({ code: code, index: index, t: isFinite(t) ? t : null, msg: msg });
  }

  /* 编辑器侧结构检查；Validator 原样只读复用，不改其规则 */
  function validate(glyph) {
    var errors = [];
    var base = null;
    try {
      base = D.Validator && D.Validator.validate ? D.Validator.validate(glyph) : null;
    } catch (e) {
      base = null;
    }
    if (base && Array.isArray(base.errors)) {
      base.errors.forEach(function (x) { errors.push(x); });
    } else if (!base) {
      err(errors, 'CHART_INVALID', -1, null, 'Validator 未加载，无法校验');
    }

    if (!glyph || !Array.isArray(glyph.strokes)) {
      err(errors, 'CHART_INVALID', -1, null, 'strokes[] 缺失或非数组');
      return { ok: false, errors: errors };
    }

    glyph.strokes.forEach(function (s, i) {
      if (!s || typeof s !== 'object') return;
      if (!Array.isArray(s.path) || s.path.length < 2) {
        err(errors, 'PATH_INVALID', i, null, '第 ' + (i + 1) + ' 笔 path 采样点少于 2');
      } else {
        s.path.forEach(function (p, j) {
          if (!p || !isFinite(num(p.x, NaN)) || !isFinite(num(p.y, NaN)) ||
              num(p.x, -1) < 0 || num(p.x, 2) > 1 || num(p.y, -1) < 0 || num(p.y, 2) > 1) {
            err(errors, 'RANGE_INVALID', i, null, '第 ' + (i + 1) + ' 笔 path[' + j + '] 坐标须为 0..1');
          }
        });
      }
      var a = Array.isArray(s.anchors) ? s.anchors : [];
      if (a.length < 2) {
        err(errors, 'ANCHOR_INVALID', i, null, '第 ' + (i + 1) + ' 笔锚点少于 2');
      } else {
        if (!a[0] || a[0].kind !== 'start') err(errors, 'ANCHOR_INVALID', i, null, '首锚必须为 start');
        if (!a[a.length - 1] || a[a.length - 1].kind !== 'end') err(errors, 'ANCHOR_INVALID', i, null, '末锚必须为 end');
        a.forEach(function (an, j) {
          if (!an) return;
          if (j > 0 && j < a.length - 1 && an.kind !== 'dun') {
            err(errors, 'ANCHOR_INVALID', i, an.t, '中间锚只能用 dun');
          }
          if (!isFinite(num(an.t, NaN)) || an.t < 0 || Math.round(num(an.t, -1)) !== num(an.t, -1)) {
            err(errors, 'ANCHOR_INVALID', i, an.t, '锚 t 必须是非负整数毫秒');
          }
          if (!isFinite(num(an.x, NaN)) || !isFinite(num(an.y, NaN)) ||
              num(an.x, -1) < 0 || num(an.x, 2) > 1 || num(an.y, -1) < 0 || num(an.y, 2) > 1) {
            err(errors, 'RANGE_INVALID', i, an.t, '锚坐标须为 0..1');
          }
        });
      }
      var seg = Array.isArray(s.segments) ? s.segments : [];
      if (seg.length !== a.length - 1) {
        err(errors, 'SEGMENT_INVALID', i, null, '第 ' + (i + 1) + ' 笔段数须 = 锚数 − 1');
      }
      seg.forEach(function (g, j) {
        if (!g || g.from !== j || g.to !== j + 1) {
          err(errors, 'SEGMENT_INVALID', i, null, '第 ' + (i + 1) + ' 笔段 ' + j + ' from/to 不连续');
        }
        if (!g || !isFinite(num(g.templateMs, NaN)) || g.templateMs <= 0 || Math.round(g.templateMs) !== g.templateMs) {
          err(errors, 'SEGMENT_INVALID', i, null, '第 ' + (i + 1) + ' 笔段 ' + j + ' templateMs 须为正整数');
        }
      });
      for (var k = 1; k < a.length; k++) {
        var prev = a[k - 1], cur = a[k], sg = seg[k - 1];
        if (prev && cur && sg && num(prev.t, 0) + num(sg.templateMs, 0) !== num(cur.t, -1)) {
          err(errors, 'SEGMENT_INVALID', i, cur.t, '第 ' + (i + 1) + ' 笔锚 t 与段时长不符，请重算');
        }
      }
    });

    var slots = Array.isArray(glyph.inkSlots) ? glyph.inkSlots : [];
    slots.forEach(function (sl, i) {
      if (!sl || sl.kind !== 'tianmo' || !isFinite(num(sl.t, NaN)) || sl.t < 0) {
        err(errors, 'SLOT_INVALID', i, sl && sl.t, '掭墨槽须为 {t:非负整数, kind:"tianmo"}');
      }
    });

    return { ok: errors.length === 0, errors: errors };
  }

  D.MoxiCore = {
    W: W, H: H,
    num: num, int: int, clone: clone, round4: round4, clamp01: clamp01,
    pt: pt, pathD: pathD, nearestPathIndex: nearestPathIndex,
    INK_PROFILE: INK_PROFILE, smooth01: smooth01, smoothSamples: smoothSamples,
    timedSamples: timedSamples, inkOutlineFromTimed: inkOutlineFromTimed,
    inkOutline: inkOutline,
    strokeFromPath: strokeFromPath, resegment: resegment, resequence: resequence,
    blankGlyph: blankGlyph, fromChart: fromChart, toChart: toChart,
    charSpan: charSpan, layoutChars: layoutChars, asChars: asChars, toLesson: toLesson,
    exportJs: exportJs, parseChart: parseChart, validate: validate
  };
})(typeof window !== 'undefined' ? window : globalThis);
