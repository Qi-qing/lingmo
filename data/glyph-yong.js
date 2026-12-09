/* 泠墨 · data/glyph-yong.js —— 飞白「永」字八法（期末交接稿 §1.3 / §3.2）
 * 槽位：Lingmo.Data.Glyphs['yong']
 * 通道：script 标签内置（file:// 零 fetch）；只读谱面数据，运行时不改。
 * 依赖：lingmo.js（命名空间）；本文件只定义数据，零逻辑、零 DOM。
 *
 * 字段定死（§3.2，开发端不自创）：
 *   Glyphs['yong'] = { id, mode:'feibai', zi:'永', difficulty:'mo', bpm, song, strokes[8], inkSlots[] }
 *   Stroke = { order 1..8, name 八法名, inkCost, path[{x,y}] 归一0..1, hookWidth, anchors[], segments[] }
 *   Anchor = { t(ms), kind 'start'|'dun'|'end', x, y, r(归一) }
 *   Segment = { from, to, templateMs }；InkSlot = { t, kind:'tianmo' }
 *
 * ⚠️ 待用户逐笔验（交接稿 §1.8 / 待裁决 D）：path 与 anchors 坐标是**可玩的示例稿**，
 *    笔序 / 八法名 / 字段结构按台账定死不动；具体点位是「看得像永字、能按节奏写完」的自洽稿，
 *    请用户双击验收时逐笔核对笔顺与位置，要改只改 x/y/t/templateMs，不改字段名与结构。
 *
 * 节奏口径：bpm 60 → 每拍 1000ms。8 笔从 t=2000 起，每笔一笔起收约 2 拍。
 *   笔1 侧 2000–2600 / 笔2 勒 3000–3800 / 笔3 努 4200–5200 / 笔4 趯 5600–6200 /
 *   笔5 策 6600–7200 / 笔6 掠 7600–8600 / 笔7 啄 9000–9600 / 笔8 磔 10000–11200。
 *   掭墨槽 1 处 t=6400（笔4 与笔5 之间的换气口，提笔态命中）。
 *   收笔 11200 → 尾奏留 800ms → 全曲约 12s（短谱，演示用；内置音频 yong.mp3 未随包时静音降级）。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  if (!Lingmo) return;
  var D = Lingmo.Data || (Lingmo.Data = {});

  /* 永字八法归一坐标（0..1 方格）；x 向右、y 向下，与舞台左上原点一致。 */
  D.Glyphs = D.Glyphs || {};
  D.Glyphs['yong'] = {
    id: 'yong',
    mode: 'feibai',
    zi: '永',
    difficulty: 'mo',
    bpm: 60,
    song: { source: 'builtin', songName: '永字八法', songFile: 'yong.mp3' },

    strokes: [
      /* 1 · 侧（点）：顶部一点，右上斜下 */
      {
        order: 1, name: '侧', inkCost: 1, hookWidth: 0.035,
        path: [{ x: 0.53, y: 0.10 }, { x: 0.56, y: 0.15 }, { x: 0.55, y: 0.19 }],
        anchors: [
          { t: 2000, kind: 'start', x: 0.53, y: 0.10, r: 0.055 },
          { t: 2300, kind: 'dun',   x: 0.56, y: 0.15, r: 0.055 },
          { t: 2600, kind: 'end',   x: 0.55, y: 0.19, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 300 },
          { from: 1, to: 2, templateMs: 300 }
        ]
      },
      /* 2 · 勒（横）：横画，左→右略上拱 */
      {
        order: 2, name: '勒', inkCost: 2, hookWidth: 0.03,
        path: [{ x: 0.34, y: 0.26 }, { x: 0.50, y: 0.24 }, { x: 0.66, y: 0.26 }],
        anchors: [
          { t: 3000, kind: 'start', x: 0.34, y: 0.26, r: 0.055 },
          { t: 3400, kind: 'dun',   x: 0.50, y: 0.24, r: 0.055 },
          { t: 3800, kind: 'end',   x: 0.66, y: 0.26, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 400 },
          { from: 1, to: 2, templateMs: 400 }
        ]
      },
      /* 3 · 努（竖）：中竖，自上而下略左弧 */
      {
        order: 3, name: '努', inkCost: 3, hookWidth: 0.03,
        path: [{ x: 0.50, y: 0.20 }, { x: 0.48, y: 0.50 }, { x: 0.47, y: 0.76 }],
        anchors: [
          { t: 4200, kind: 'start', x: 0.50, y: 0.20, r: 0.055 },
          { t: 4700, kind: 'dun',   x: 0.48, y: 0.50, r: 0.055 },
          { t: 5200, kind: 'end',   x: 0.47, y: 0.76, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 500 },
          { from: 1, to: 2, templateMs: 500 }
        ]
      },
      /* 4 · 趯（钩）：竖末向左上挑钩 */
      {
        order: 4, name: '趯', inkCost: 1, hookWidth: 0.035,
        path: [{ x: 0.47, y: 0.76 }, { x: 0.42, y: 0.72 }, { x: 0.38, y: 0.68 }],
        anchors: [
          { t: 5600, kind: 'start', x: 0.47, y: 0.76, r: 0.055 },
          { t: 5900, kind: 'end',   x: 0.38, y: 0.68, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 300 }
        ]
      },
      /* 5 · 策（提）：左中向右上挑 */
      {
        order: 5, name: '策', inkCost: 2, hookWidth: 0.03,
        path: [{ x: 0.26, y: 0.50 }, { x: 0.36, y: 0.46 }, { x: 0.45, y: 0.42 }],
        anchors: [
          { t: 6600, kind: 'start', x: 0.26, y: 0.50, r: 0.055 },
          { t: 6900, kind: 'end',   x: 0.45, y: 0.42, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 300 }
        ]
      },
      /* 6 · 掠（撇）：右上向左下长撇 */
      {
        order: 6, name: '掠', inkCost: 4, hookWidth: 0.03,
        path: [{ x: 0.55, y: 0.30 }, { x: 0.40, y: 0.55 }, { x: 0.22, y: 0.84 }],
        anchors: [
          { t: 7600, kind: 'start', x: 0.55, y: 0.30, r: 0.055 },
          { t: 8100, kind: 'dun',   x: 0.40, y: 0.55, r: 0.055 },
          { t: 8600, kind: 'end',   x: 0.22, y: 0.84, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 500 },
          { from: 1, to: 2, templateMs: 500 }
        ]
      },
      /* 7 · 啄（短撇）：右上短撇 */
      {
        order: 7, name: '啄', inkCost: 1, hookWidth: 0.035,
        path: [{ x: 0.62, y: 0.38 }, { x: 0.56, y: 0.46 }, { x: 0.50, y: 0.52 }],
        anchors: [
          { t: 9000, kind: 'start', x: 0.62, y: 0.38, r: 0.055 },
          { t: 9600, kind: 'end',   x: 0.50, y: 0.52, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 600 }
        ]
      },
      /* 8 · 磔（捺）：中向右下长捺，末端舒展 */
      {
        order: 8, name: '磔', inkCost: 4, hookWidth: 0.03,
        path: [{ x: 0.50, y: 0.50 }, { x: 0.62, y: 0.66 }, { x: 0.78, y: 0.84 }],
        anchors: [
          { t: 10000, kind: 'start', x: 0.50, y: 0.50, r: 0.055 },
          { t: 10600, kind: 'dun',   x: 0.62, y: 0.66, r: 0.055 },
          { t: 11200, kind: 'end',   x: 0.78, y: 0.84, r: 0.055 }
        ],
        segments: [
          { from: 0, to: 1, templateMs: 600 },
          { from: 1, to: 2, templateMs: 600 }
        ]
      }
    ],

    /* 掭墨槽 1 处（§1.3 / 泠-36 / 47）：笔4 与笔5 之间的换气口，需提笔态命中。 */
    inkSlots: [
      { t: 6400, kind: 'tianmo' }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
