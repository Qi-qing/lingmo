/* 泠墨 · data/poem-jingyesi.js —— 风雅首谱《静夜思》（B 线逐字母全拼，泠-92 → 泠-171 重排 → 泠-185 对齐音乐拍网格）
 * 通道：script 标签内置数据（泠-63 四通道），零 fetch / 零 XHR / 零外链 / 零构建。
 * 槽位：window.Lingmo.Data.Poems['jingyesi']
 *
 * 数据模型（字段名定死，见 docs/泠墨-v0.2-期末冲刺交接稿.md §3.1）：
 *   zi[]    字组表 { zi, pinyin, altPinyin? } —— 字级信息，不进 note
 *   notes[] 一 note 四项 { t, key, ziIdx, hold }；句读另带 mark
 *   一个汉字 = 它全拼的 N 颗字母 note（「床」chuang → c/h/u/a/n/g 六颗，同 ziIdx）
 *
 * 【拍位表 · 泠-185 对齐音乐拍网格（2026-12-08）】
 *   病根：泠-171 谱面按 75 BPM / 800ms 等距，而当前内置音频《Samurai Nights》
 *   实测约 129 BPM（一拍 60000/129≈465.116ms，onset 相位从曲首起拍）。
 *   800ms 不是 465ms 的整数倍 ⇒ note 逐颗漂离音乐拍点，越打越「怪」（用户原话）。
 *   本版把全部 74 颗 note 的 t 落在 129 BPM 拍网格（拍号×BEAT 取整）上：
 *     BEAT = 60000/129 ≈ 465.116ms；一切间隔都是整数拍，逐拍踩中音乐律动。
 *   节奏型（有疏密、非空拍铺满，用户「要节奏型变化 + 空拍」）：
 *     前奏 4 拍（≈1860ms）→ 字母间隔 2 拍为主；4 字母以上的长字第 2 个字母后
 *     插 1 拍、6 字母以上第 4 个字母后再插 1 拍（形成 465/930ms 两档疏密）→
 *     字间留 2 拍、句末字母→句读 2 拍、句读→下一句首 5 拍（≈2326ms 四句断开）。
 *   74 颗 note 首 t=1860ms / 末 t=68837ms（句读收尾），四句读 20000/37674/53953/68837ms；
 *   全部 t 落在 465.116ms 网格上（最大偏差 0.49ms）。末 note + good 窗 =68957ms，
 *   留 5.4s 尾奏播到 74400ms。note 字段仍四项，不新增；谱面结构（20 字组 / 74 颗 /
 *   4 hold / 4 句读）零变，只改 note.t 与 bpm 值。
 *
 * 【内置音频规格 · 泠-177 起沿用】
 *   songs/jingyesi.mp3 · 74.4s · mono 44.1kHz · 《Samurai Nights》by Majadroid（CC-BY 3.0）。
 *   判级时基恒 audio.currentTime×1000（泠-40），故 t 轴即音频轴。
 *   finish('clear') 不停音，尾奏播完，用户离开结算页时再停。
 *   授权链见 assets/manifest.md；谱面历史拍位备份在 data/poem-jingyesi.js.bak-pling185。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  if (!Lingmo) return;
  var D = Lingmo.Data || (Lingmo.Data = {});
  var Poems = D.Poems || (D.Poems = {});

  /* 字组表：按诗序一字一档；重复字（「明」「头」）靠不同下标区分，不复用 ziIdx */
  var ZI = [
    { zi: '床', pinyin: 'chuang' },
    { zi: '前', pinyin: 'qian' },
    { zi: '明', pinyin: 'ming' },
    { zi: '月', pinyin: 'yue' },
    { zi: '光', pinyin: 'guang' },
    { zi: '疑', pinyin: 'yi' },
    { zi: '是', pinyin: 'shi' },
    { zi: '地', pinyin: 'di' },
    { zi: '上', pinyin: 'shang' },
    { zi: '霜', pinyin: 'shuang' },
    { zi: '举', pinyin: 'ju' },
    { zi: '头', pinyin: 'tou' },
    { zi: '望', pinyin: 'wang' },
    { zi: '明', pinyin: 'ming' },
    { zi: '月', pinyin: 'yue' },
    { zi: '低', pinyin: 'di' },
    { zi: '头', pinyin: 'tou' },
    { zi: '思', pinyin: 'si' },
    { zi: '故', pinyin: 'gu' },
    { zi: '乡', pinyin: 'xiang' }
    /* 多音字示例（本谱无）：{ zi:'长', pinyin:'chang', altPinyin:['zhang'] } */
  ];

  /* 拍位表：每句起止字组下标 + 句读标点（人定；改这里即可整体调拍） */
  var PHRASES = [
    { from: 0,  to: 4,  mark: '，' },
    { from: 5,  to: 9,  mark: '。' },
    { from: 10, to: 14, mark: '，' },
    { from: 15, to: 19, mark: '。' }
  ];

  /* 泠-185：拍网格参数（一切间隔都是整数拍，t = 拍号 × BEAT 取整，踩 129BPM 音乐拍点） */
  var BPM            = 129;                  /* 与内置音频《Samurai Nights》实测拍速一致 */
  var BEAT           = 60000 / BPM;          /* 465.116ms / 拍 */
  var PRE_BEATS      = 4;                    /* 前奏 4 拍 */
  var HOLD_MS        = 300;                  /* 韵脚按住时长，< 465ms 最小间隔不越界 */
  var WORD_GAP_BEATS = 2;                    /* 字间留 2 拍 */
  var JUDU_BEATS     = 2;                    /* 句末字母 → 句读 2 拍 */
  var PHRASE_BEATS   = 5;                    /* 句读 → 下一句首 5 拍（四句断开） */

  /* 一字内的字母间隔（拍）：2 拍为主，长字插 1 拍形成 465/930ms 节奏型 */
  function letterSpans(py) {
    var n = py.length, s = [];
    for (var i = 0; i < n - 1; i++) s.push(2);
    if (n >= 4) s[1] = 1;
    if (n >= 6) s[3] = 1;
    return s;
  }

  /* 格式翻译：拍位表 → notes[]（纯展开，不产生第五项字段） */
  var notes = [];
  var beat = PRE_BEATS;
  PHRASES.forEach(function (ph, pi) {
    for (var i = ph.from; i <= ph.to; i++) {
      var py = ZI[i].pinyin;
      var spans = letterSpans(py);
      var isLastZi = (i === ph.to);
      for (var k = 0; k < py.length; k++) {
        notes.push({
          t: Math.round(beat * BEAT),
          key: py.charAt(k),
          ziIdx: i,
          hold: (isLastZi && k === py.length - 1) ? HOLD_MS : 0
        });
        if (k < spans.length) beat += spans[k];
      }
      if (!isLastZi) beat += WORD_GAP_BEATS;
    }
    beat += JUDU_BEATS;
    notes.push({ t: Math.round(beat * BEAT), key: ' ', ziIdx: -1, hold: 0, mark: ph.mark });
    if (pi < PHRASES.length - 1) beat += PHRASE_BEATS;
  });

  Poems['jingyesi'] = {
    id: 'jingyesi',
    mode: 'fengya',
    title: '静夜思',
    author: '李白',
    difficulty: 'yao',
    bpm: 129,  /* 泠-185：与内置音频实测拍速一致（原 75 与音乐 129 差 1.7 倍，note 逐颗漂离拍点） */
    song: {
      source: 'builtin',              // 内置谱：AI 生成、免版权、随发行，任何环境 songs/ 直连（泠-87）
      songName: '静夜思',
      songFile: 'jingyesi.mp3'
    },
    zi: ZI,
    notes: notes
  };
})(typeof window !== 'undefined' ? window : globalThis);
