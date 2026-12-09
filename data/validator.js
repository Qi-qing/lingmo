/* 泠墨 · data/validator.js —— 谱面校验器（M2 前置，交接稿 §3.7 / 泠-83）
 * 槽位：Lingmo.Data.Validator
 * 通道：script 标签内置（零 fetch）；只读不写，绝不改传入的谱面数据。
 * 依赖：lingmo.js（命名空间）；可选读 Lingmo.Config 取同轨最小间距（窗口复用，不自创字段）。
 *
 * validate(chart, options?) → { ok:boolean, errors:[ { code, index, t, msg } ] }
 *   options.minGapMs 可覆盖同轨最小间距（不给则复用 CONFIG 判定窗 windows.good）。
 *
 * 同轨最小间距为何复用 windows.good：交接稿 §3.7 只写「间距进 CONFIG」而未给字段名，
 * §3.3 的 finals 亦无此键。为遵守「开发端不得自创字段」，这里用已定死的判定窗 good
 * （两颗 note 间隔小于判级窗即会互相吞判定，属客观冲突），不新增 CONFIG 键。
 * 已在 PROMPTS 第 22 轮如实登记，待设计线追认。
 *
 * 防御性 code `CHART_INVALID`（入参结构损坏）非谱面语义码，不影响 §3.7 既定七条。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  if (!Lingmo) return;
  var D = Lingmo.Data || (Lingmo.Data = {});

  var CODES = [
    'SAME_LANE_GAP', 'COLLISION', 'KEY_INVALID', 'PROJECTION_MISMATCH',
    'ZI_IDX_INVALID', 'HOLD_INVALID', 'ANCHOR_ORDER'
  ];
  var MARKS = ['，', '。', '？', '！'];

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function minGap(options) {
    if (options && isNum(options.minGapMs)) return options.minGapMs;
    var C = Lingmo.Config;
    if (C && C.resolve) {
      var f = C.resolve().finals;
      if (f && f.windows && isNum(f.windows.good)) return f.windows.good;
    }
    if (C && C.DEFAULTS && C.DEFAULTS.judge && isNum(C.DEFAULTS.judge.good)) {
      return C.DEFAULTS.judge.good;
    }
    return 120;
  }

  function err(list, code, index, t, msg) {
    list.push({
      code: code,
      index: index,
      t: isNum(t) ? t : null,
      msg: msg
    });
  }

  /* ---------- 风雅：B 线逐字母全拼 ---------- */
  function validatePoem(chart, options) {
    var errors = [];
    var zi = chart.zi;
    var notes = chart.notes;
    if (!Array.isArray(zi) || !Array.isArray(notes)) {
      err(errors, 'CHART_INVALID', 0, null, 'zi[] 字组表 / notes[] 缺失或非数组');
      return { ok: false, errors: errors };
    }

    for (var z = 0; z < zi.length; z++) {
      var g = zi[z];
      if (!g || typeof g.zi !== 'string' || typeof g.pinyin !== 'string' ||
          !/^[a-z]+$/.test(g.pinyin)) {
        err(errors, 'PROJECTION_MISMATCH', z, null,
          'zi[' + z + '] 不合法：zi / pinyin 缺失，或 pinyin 非小写字母串（ü→v）');
      }
    }

    var gap = minGap(options);
    var groups = Object.create(null);  // ziIdx → 拼出的字母串
    var groupOrder = [];               // 压缩后的字组出现序列
    var seenT = Object.create(null);   // t → 首次下标
    var prev = null;

    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n || typeof n !== 'object') {
        err(errors, 'CHART_INVALID', i, null, 'note 缺失或非对象');
        continue;
      }
      var t = n.t;
      if (!isNum(t)) err(errors, 'CHART_INVALID', i, null, 't 必须是有限数字（毫秒）');

      /* COLLISION：两颗 note 同 t */
      if (isNum(t)) {
        var tk = String(t);
        if (seenT[tk] !== undefined) {
          err(errors, 'COLLISION', i, t, '与第 ' + seenT[tk] + ' 颗 note 同 t（相撞）');
        } else {
          seenT[tk] = i;
        }
      }

      /* SAME_LANE_GAP：相邻 note 间隔不足；负差（t 非升序）同样落这条 */
      if (prev && isNum(t) && isNum(prev.t) && (t - prev.t) < gap) {
        err(errors, 'SAME_LANE_GAP', i, t,
          '相邻 note 间隔 ' + (t - prev.t) + 'ms < 同轨最小间距 ' + gap + 'ms（或 t 非升序）');
      }

      var isJudou = (n.key === ' ');

      /* KEY_INVALID */
      if (!isJudou && !(typeof n.key === 'string' && /^[a-z]$/.test(n.key))) {
        err(errors, 'KEY_INVALID', i, t, 'key 必须是单个小写字母（ü→v）或句读空格');
      }
      if (!isJudou && n.mark !== undefined) {
        err(errors, 'KEY_INVALID', i, t, 'mark 只能出现在句读 note');
      }
      if (isJudou && n.mark !== undefined && MARKS.indexOf(n.mark) < 0) {
        err(errors, 'KEY_INVALID', i, t, 'mark 取值须为 ，。？！ 之一');
      }

      /* ZI_IDX_INVALID：越界 / 句读非 -1 */
      if (isJudou) {
        if (n.ziIdx !== -1) {
          err(errors, 'ZI_IDX_INVALID', i, t, '句读 note 的 ziIdx 必须为 -1');
        }
      } else if (!(isNum(n.ziIdx) && n.ziIdx >= 0 && n.ziIdx < zi.length &&
                   Math.floor(n.ziIdx) === n.ziIdx)) {
        err(errors, 'ZI_IDX_INVALID', i, t,
          'ziIdx 越界或非整数（字组表长度 ' + zi.length + '）');
      } else {
        if (groups[n.ziIdx] === undefined) groups[n.ziIdx] = '';
        groups[n.ziIdx] += n.key;
        if (groupOrder.length === 0 || groupOrder[groupOrder.length - 1] !== n.ziIdx) {
          groupOrder.push(n.ziIdx);
        }
      }

      /* HOLD_INVALID */
      if (!isNum(n.hold) || n.hold < 0) {
        err(errors, 'HOLD_INVALID', i, t, 'hold 必须是 ≥0 的毫秒数');
      }
      if (isJudou && n.hold !== 0) {
        err(errors, 'HOLD_INVALID', i, t, '句读 note 的 hold 必须为 0');
      }
      if (!isJudou && isNum(n.hold) && n.hold > 0) {
        var nx = notes[i + 1];
        if (nx && nx.ziIdx === n.ziIdx) {
          err(errors, 'HOLD_INVALID', i, t,
            'hold note 之后紧接的仍是同一 ziIdx（hold 只能挂字组末字母）');
        }
      }

      prev = n;
    }

    /* ZI_IDX_INVALID：同字组字母 note 被其他字组插入（压缩序列里重复出现） */
    var closed = Object.create(null);
    for (var q = 0; q < groupOrder.length; q++) {
      var gidx = groupOrder[q];
      if (closed[gidx]) {
        err(errors, 'ZI_IDX_INVALID', -1, null,
          '字组 ' + gidx + ' 的字母 note 被其他字组插入（同 ziIdx 不连续）');
      }
      closed[gidx] = true;
    }

    /* PROJECTION_MISMATCH：按 ziIdx 分组拼全拼，比对 zi[].pinyin / altPinyin */
    Object.keys(groups).forEach(function (idxStr) {
      var idx = Number(idxStr);
      var g2 = zi[idx];
      if (!g2 || typeof g2.pinyin !== 'string') return;
      var joined = groups[idxStr];
      var alts = Array.isArray(g2.altPinyin) ? g2.altPinyin : [];
      if (joined !== g2.pinyin && alts.indexOf(joined) < 0) {
        err(errors, 'PROJECTION_MISMATCH', idx, null,
          '字组 ' + idx + '「' + g2.zi + '」投影 ' + joined + ' ≠ 全拼 ' + g2.pinyin);
      }
    });

    return { ok: errors.length === 0, errors: errors };
  }

  /* ---------- 飞白：句>字>笔>段（本版数据后置，校验分支先就位，供 dev.html 用例） ---------- */
  function validateGlyph(chart) {
    var errors = [];
    var strokes = chart.strokes;
    if (!Array.isArray(strokes)) {
      err(errors, 'CHART_INVALID', 0, null, 'strokes[] 缺失或非数组');
      return { ok: false, errors: errors };
    }
    var seenT = Object.create(null);
    strokes.forEach(function (s, i) {
      if (!s || typeof s !== 'object') {
        err(errors, 'ANCHOR_ORDER', i, null, 'stroke 缺失或非对象');
        return;
      }
      var a = s.anchors;
      var seg = s.segments;
      if (s.order !== i + 1) {
        err(errors, 'ANCHOR_ORDER', i, null, 'order 必须等于下标 + 1（笔序强制）');
      }
      if (!Array.isArray(a) || a.length < 2) {
        err(errors, 'ANCHOR_ORDER', i, null, 'anchors.length 必须 ≥ 2（起笔 + 收笔）');
      }
      if (!Array.isArray(seg) || (Array.isArray(a) && seg.length !== a.length - 1)) {
        err(errors, 'ANCHOR_ORDER', i, null, 'segments.length 必须 = anchors.length − 1');
      }
      if (Array.isArray(a)) {
        a.forEach(function (an, j) {
          if (an && isNum(an.t)) {
            var k = String(an.t);
            if (seenT[k] !== undefined) {
              err(errors, 'COLLISION', j, an.t, '锚点与第 ' + seenT[k] + ' 笔同 t（相撞）');
            } else {
              seenT[k] = i;
            }
          }
        });
      }
    });
    return { ok: errors.length === 0, errors: errors };
  }

  D.Validator = {
    CODES: CODES,
    validate: function (chart, options) {
      if (!chart || typeof chart !== 'object') {
        return {
          ok: false,
          errors: [{ code: 'CHART_INVALID', index: -1, t: null, msg: 'chart 缺失或非对象' }]
        };
      }
      if (chart.mode === 'feibai') return validateGlyph(chart);
      return validatePoem(chart, options);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
