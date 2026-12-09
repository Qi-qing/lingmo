/* 泠墨 · data/tuiqiao-core.js —— 推敲编辑器的纯逻辑槽（泠-165）
 * 槽位：window.Lingmo.Data.TuiqiaoCore
 * 依赖：engine/lingmo.js（命名空间）、data/validator.js（validate 用）
 * 零 DOM、零 fetch、零可变全局；dev.html 与 tuiqiao.js 共用同一份实现，
 * 保证「断言测到的」就是「编辑器跑的」。
 * 契约：docs/泠墨-v0.3-推敲编辑器稿.md §三
 */
(function (global) {
  'use strict';

  var L = global.Lingmo || (global.Lingmo = {});
  var D = L.Data || (L.Data = {});

  var GRID_MS = 100;
  var START_MS = 2000;
  var MARKS = ['，', '。', '？', '！'];
  /* 泠-184：吸附档由「固定毫秒」改为「拍的分数」。四档仍与 75BPM 下的
   * 100/200/400/800ms 一一对应，但 BPM 一改实际步长就跟着变：
   * 一拍 = 60000 / bpm，步长 = 一拍 × div。 */
  var SNAP_DIVS = [0.125, 0.25, 0.5, 1];

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function quant(ms, grid) { var g = Math.max(1, num(grid, GRID_MS)); return Math.max(0, Math.round(ms / g) * g); }
  /* 拍分数 → 实际吸附毫秒；bpm 缺省 72，div 缺省 1 拍，最小 1ms。 */
  function snapMs(bpm, div) {
    var bp = num(bpm, 72);
    if (!(bp > 0)) bp = 72;              /* 非法 / 0 / 负 BPM 回退 72，避免算出荒谬步长 */
    var beat = 60000 / bp;
    return Math.max(1, Math.round(beat * num(div, 1)));
  }
  /* 旧草稿的固定毫秒档 → 最接近的拍分数（迁移用，取绝对差最小档）。 */
  function nearestDiv(bpm, oldMs) {
    var ms = num(oldMs, 800), best = 1, bd = Infinity;
    for (var i = 0; i < SNAP_DIVS.length; i++) {
      var diff = Math.abs(snapMs(bpm, SNAP_DIVS[i]) - ms);
      if (diff < bd) { bd = diff; best = SNAP_DIVS[i]; }
    }
    return best;
  }
  function pinyinLetters(py) {
    var s = String(py == null ? '' : py).toLowerCase();
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === 'ü' || c === 'ǖ' || c === 'ǘ' || c === 'ǚ' || c === 'ǜ') out += 'v';
      else if (/^[a-z]$/.test(c)) out += c;
    }
    return out;
  }
  function altList(v) {
    if (Array.isArray(v)) return v.map(function (x) { return pinyinLetters(x); }).filter(Boolean);
    if (typeof v === 'string' && v.trim()) return v.split(/[,，\s]+/).map(pinyinLetters).filter(Boolean);
    return [];
  }

  /* 诗行 → 字组 + 句读标记（marks 属工程态 ui 段，不进谱面） */
  function splitPoem(text) {
    var lines = String(text == null ? '' : text).split(/\r?\n/);
    var zi = [], marks = [];
    for (var li = 0; li < lines.length; li++) {
      var s = lines[li].trim();
      if (!s) continue;
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i);
        if (/[\u3400-\u9fff]/.test(ch)) {
          zi.push({ zi: ch, pinyin: '', altPinyin: [] });
          marks.push('');
        } else if (MARKS.indexOf(ch) >= 0 && zi.length) {
          marks[zi.length - 1] = ch;
        }
      }
    }
    return { zi: zi, marks: marks };
  }

  /* 字组 → 字母 note：输入加速器，只排字母与等距起点，不代人判断节奏（泠-54 / 83） */
  function layNotes(zi, marks, gridMs, startMs) {
    var g = Math.max(1, num(gridMs, GRID_MS));
    var t = Math.max(0, num(startMs, START_MS));
    var notes = [];
    for (var i = 0; i < zi.length; i++) {
      var letters = pinyinLetters(zi[i] && zi[i].pinyin);
      for (var k = 0; k < letters.length; k++) {
        notes.push({ t: t, key: letters.charAt(k), ziIdx: i, hold: 0 });
        t += g;
      }
      var mk = marks && marks[i];
      if (mk && MARKS.indexOf(mk) >= 0) {
        notes.push({ t: t, key: ' ', ziIdx: -1, hold: 0, mark: mk });
        t += g;
      }
    }
    return notes;
  }

  function defaultUi() {
    return {
      gridDiv: 1, pxPerMs: 0.18, selected: -1, viewMs: START_MS,
      currentZi: 0, metro: false, metroVol: 25, marks: []
    };
  }

  function blankProject() {
    return {
      version: 1,
      meta: {
        id: 'untitled', title: '未题', author: '', difficulty: 'yao', bpm: 72,
        song: { source: 'user', songName: '未题', songFile: '' }
      },
      zi: [], notes: [], ui: defaultUi()
    };
  }

  function fromChart(chart) {
    var c = chart || {};
    var s = c.song || {};
    var p = blankProject();
    p.meta = {
      id: String(c.id || 'untitled'), title: String(c.title || '未题'),
      author: String(c.author || ''), difficulty: String(c.difficulty || 'yao'),
      bpm: num(c.bpm, 72),
      song: {
        source: s.source === 'builtin' ? 'builtin' : 'user',
        songName: String(s.songName || c.title || '未题'),
        songFile: String(s.songFile || '')
      }
    };
    p.zi = (Array.isArray(c.zi) ? c.zi : []).map(function (z) {
      var o = { zi: String(z.zi || ''), pinyin: String(z.pinyin || ''), altPinyin: altList(z.altPinyin) };
      if (!o.altPinyin.length) delete o.altPinyin;
      return o;
    });
    p.notes = (Array.isArray(c.notes) ? c.notes : []).map(function (n) {
      var o = { t: Math.max(0, Math.round(num(n.t, 0))), key: String(n.key || ''), ziIdx: Math.round(num(n.ziIdx, 0)), hold: Math.max(0, Math.round(num(n.hold, 0))) };
      if (n.key === ' ' || n.mark) o.mark = MARKS.indexOf(n.mark) >= 0 ? n.mark : '，';
      o.key = (n.key === ' ') ? ' ' : (pinyinLetters(o.key).slice(0, 1) || '?');
      return o;
    });
    var marks = [];
    p.zi.forEach(function () { marks.push(''); });
    p.notes.forEach(function (n) {
      if (n.key === ' ' && n.ziIdx >= 0 && n.ziIdx < marks.length) marks[n.ziIdx] = n.mark || '，';
    });
    p.ui.marks = marks;
    p.ui.gridDiv = 1;
    p.ui.viewMs = p.notes.length ? p.notes[0].t : START_MS;
    return p;
  }

  /* 工程 → 谱面：字段顺序固定；ui / marks / savedAt 一律不导出 */
  function toChart(p) {
    var m = p.meta, s = m.song;
    return {
      id: String(m.id || 'untitled'),
      mode: 'fengya',
      title: String(m.title || '未题'),
      author: String(m.author || ''),
      difficulty: String(m.difficulty || 'yao'),
      bpm: num(m.bpm, 72),
      song: {
        source: s.source === 'builtin' ? 'builtin' : 'user',
        songName: String(s.songName || m.title || '未题'),
        songFile: String(s.songFile || '')
      },
      zi: p.zi.map(function (z) {
        var o = { zi: String(z.zi || ''), pinyin: pinyinLetters(z.pinyin) };
        var alts = altList(z.altPinyin);
        if (alts.length) o.altPinyin = alts;
        return o;
      }),
      notes: p.notes.map(function (n) {
        var o = { t: Math.round(num(n.t, 0)), key: n.key === ' ' ? ' ' : pinyinLetters(n.key).slice(0, 1), ziIdx: Math.round(num(n.ziIdx, 0)), hold: Math.max(0, Math.round(num(n.hold, 0))) };
        if (o.key === ' ') o.mark = MARKS.indexOf(n.mark) >= 0 ? n.mark : '，';
        return o;
      })
    };
  }

  /* 导出为可 <script> 直连的 data/*.js 文本（JSON 字面量即合法 JS 表达式） */
  function exportJs(chart) {
    var c = chart || {};
    return '/* 推敲导出 · ' + (c.title || '未题') + ' · 普通 script 直连，零 fetch */\n' +
      '(function () {\n' +
      '  var L = window.Lingmo = window.Lingmo || {};\n' +
      '  var D = L.Data = L.Data || {};\n' +
      '  var P = D.Poems = D.Poems || {};\n' +
      '  P[' + JSON.stringify(String(c.id || 'untitled')) + '] = ' + JSON.stringify(c, null, 2) + ';\n' +
      '})();\n';
  }

  /* 导入：JSON 或上述 JS 代码文本；不 eval，只截取最外层花括号做 JSON.parse */
  function parseChart(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) throw new Error('内容为空');
    var obj = null;
    try { obj = JSON.parse(s); }
    catch (e) {
      /* 导出 JS 里 (function(){ 也有花括号，先跳过它，从 P[id] = { 起截取 */
      var eq = s.indexOf('] = ');
      var a = eq >= 0 ? s.indexOf('{', eq) : s.indexOf('{');
      /* 结尾 })(); 也有 }，要用 JSON 赋值收尾的 }; 定位（导出模板固定） */
      var b = eq >= 0 ? s.lastIndexOf('};') : s.lastIndexOf('}');
      if (a < 0 || b <= a) throw new Error('不是 JSON，也不是推敲导出的 JS');
      obj = JSON.parse(s.slice(a, b + 1));
    }
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.zi) || !Array.isArray(obj.notes)) {
      throw new Error('缺少 zi[] / notes[]');
    }
    var c = clone(obj);
    c.mode = 'fengya';
    return c;
  }

  function validate(chart) {
    if (!D.Validator || typeof D.Validator.validate !== 'function') return { ok: true, errors: [] };
    return D.Validator.validate(chart);
  }

  D.TuiqiaoCore = {
    version: 1,
    num: num, clone: clone, quant: quant, pinyinLetters: pinyinLetters, altList: altList,
    snapMs: snapMs, nearestDiv: nearestDiv, SNAP_DIVS: SNAP_DIVS,
    splitPoem: splitPoem, layNotes: layNotes,
    defaultUi: defaultUi, blankProject: blankProject, fromChart: fromChart, toChart: toChart,
    exportJs: exportJs, parseChart: parseChart, validate: validate,
    MARKS: MARKS, START_MS: START_MS
  };
})(typeof window !== 'undefined' ? window : globalThis);
