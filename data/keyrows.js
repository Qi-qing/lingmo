/* 泠墨 · data/keyrows.js —— 风雅「键盘三行位置 + 归中轨迹」纯函数
 * 通道：script 标签内置数据（泠-63 四通道），零 fetch / 零 XHR / 零外链 / 零构建 / 零 DOM。
 * 槽位：window.Lingmo.Data.KeyRows
 * 依赖：lingmo.js → config.js（唯一数值真源 finals.lanes）；不依赖任何页面脚本、不依赖谱面。
 *
 * 【裁决演进（原文不删，以最新为准）】
 *   泠-100：风雅 note 做「类似 KD 的对应键盘三行位置」，仅远处生成端有高低差，随后归中央。
 *   泠-103：① 范围应是屏幕上下两端更远处（gapPx 48→440）；② 单轨没有判定线，
 *           只有一条中央轨迹线 + 轨迹线上的墨珠「判定点」（x=judgeX）。
 *   泠-104：① 其他行 note 出场不应「平移一段时间后再向中间靠拢」，应以
 *           抛物线 / 滚摆线轨迹快速流畅归中，且水平速度与中行 note 一致；
 *           ② 所有 note 都应从屏幕外飞入，而非突然出现。
 *   ⇒ 生成点移到屏幕外 spawnX；progress 从 spawnX 起算、全程连续无平台期；
 *     fade 改曲线族（parabola / cycloid / power），p=0 即出发、p=1 水平切线平滑贴线；
 *     y 只是 x 的函数 y=f(x)（曲线几何），不是沿弧长等速运动 ⇒ 水平速度不受纵向影响。
 *   KD 是三条恒定平行轨 + 竖直判定线；风雅是「屏幕上下两端 → 中央一个点」的漏斗。
 * 【字段纪律】Note 四项 { t, key, ziIdx, hold } 已冻结（泠-92），绝不新增 row 字段；
 *   行号一律由 key 实时派生。字级 / 行级信息都不进谱面数据。
 * 【分工】贴图 / UI / 打击视效交美术端同步开发；本文件只提供位置计算与配置快照，
 *   接口约定见 docs/泠墨-v0.2-风雅三行位置接口约定.md。
 *
 * 坐标约定（供美术端对齐）：
 *   progress 0 = 屏幕外生成点（x = spawnX），1 = 墨珠判定点（x = judgeX，位于中央轨迹线上）；
 *   offsetY 单位 px，相对中央轨迹线，上负下正（顶行上移 / 底行下移，与键盘物理布局一致）；
 *   句读 key=' ' 与未知 key 一律 0（始终在轨迹线上，对应 KD 鼓点跨三轨居中）。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  if (!Lingmo) return;
  var D = Lingmo.Data || (Lingmo.Data = {});

  function num(v, fb) { return (typeof v === 'number' && isFinite(v)) ? v : fb; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 唯一真源：rows / gapPx / spawnX / curve / convergeAt / power 全住 engine/config.js 的 finals.lanes。
   * 本文件只做计算，不复制数值；模块加载时取一次默认快照（resolve() 走同一条合并链），
   * 调用方可显式传 lanesCfg（= Config.resolve(level, difficulty).finals.lanes）让关卡覆盖生效。
   * FALLBACK 与 config.js 生效值一致，仅在 Config 缺失时兜底。 */
  var C = Lingmo.Config;
  var f = (C && C.resolve) ? C.resolve().finals : null;
  var FALLBACK = {
    rows: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
    gapPx: 440, spawnX: 1920, curve: 'parabola', convergeAt: 0.55, power: 1.6
  };
  var DEFAULT = (f && f.lanes) ||
    (C && C.DEFAULTS && C.DEFAULTS.finals && C.DEFAULTS.finals.lanes) || FALLBACK;

  /* QWERTY 三行分组与 KD 同序：0 顶 / 1 中 / 2 底。
   * 键盘物理布局属结构常量，表在模块加载时构建一次；关卡一般只覆盖 gapPx / curve / spawnX。 */
  var ROWS = (Array.isArray(DEFAULT.rows) ? DEFAULT.rows : FALLBACK.rows).slice();
  var LETTER_ROW = Object.create(null);
  ROWS.forEach(function (s, i) {
    for (var j = 0; j < s.length; j++) LETTER_ROW[s.charAt(j)] = i;
  });

  /* key → 行号 0/1/2；句读、未知、多字符 → -1（-1 一律归中央轨迹线）。ü 已统一写 v（泠-92）。 */
  function rowOf(key) {
    if (typeof key !== 'string' || key.length !== 1) return -1;
    var r = LETTER_ROW[key.toLowerCase()];
    return r === undefined ? -1 : r;
  }

  /* 归中曲线族（泠-104）：p=0 屏幕外生成点 / p=1 墨珠判定点。
   * 三种曲线都满足 fade(0)=1、fade(1)=0、单调不增，且 p=1 处切线水平（平滑贴轨迹线、无折角）：
   *   'parabola'（默认）：(1-p)^2 —— y 是 x 的二次函数 ⇒ 抛物线轨迹；p=0 斜率 -2 快速出发。
   *   'cycloid'（滚摆线）：摆线半拱 θ∈[0,π]，u=(θ-sinθ)/π=p，fade=(1+cosθ)/2；
   *     起点垂直切线（最速降线，最快归中），终点水平；θ 由 p 二分反解（无闭式解，24 次 ≈1e-7）。
   *   'power'（旧式，兼容）：p>=convergeAt ? 0 : (1-p/convergeAt)^power —— 泠-100 原曲线，
   *     有平台期与折角，用户已打回；保留供对照 / 下游引用，不再默认。
   * ⚠️ y 只是 x 的函数（曲线几何），不是沿弧长等速运动；水平速度由 render 的 x 公式单独保证，
   *    因此顶 / 底行的水平速度与中行严格一致（用户裁决）。 */
  function fade(progress, lanesCfg) {
    var c = lanesCfg || DEFAULT;
    var p = clamp(num(progress, 0), 0, 1);
    if (p >= 1) return 0;   /* 端点精确化：摆线二分反解有 1e-15 级尾数，不能留给美术端 */
    if (p <= 0) return 1;
    var kind = c.curve || 'parabola';
    if (kind === 'cycloid') {
      var lo = 0, hi = Math.PI, th = 0;
      for (var i = 0; i < 24; i++) {
        th = (lo + hi) / 2;
        if ((th - Math.sin(th)) / Math.PI < p) lo = th; else hi = th;
      }
      th = (lo + hi) / 2;
      return (1 + Math.cos(th)) / 2;
    }
    if (kind === 'power') {
      var at = Math.max(0.0001, num(c.convergeAt, 0.55));
      if (p >= at) return 0;
      return Math.pow(1 - p / at, Math.max(0, num(c.power, 1.6)));
    }
    var q = 1 - p;         /* parabola */
    return q * q;
  }

  /* 相对中央轨迹线的纵向偏移（px）：(行号-1) × gapPx × fade(p)。
   * 判定窗内 p≈1 ⇒ y 恒 0，墨珠判定点 / 溅墨 / 诗面投影全在中央轨迹线，不干扰判级。 */
  function offsetY(key, progress, lanesCfg) {
    var r = rowOf(key);
    if (r < 0) return 0;
    var c = lanesCfg || DEFAULT;
    return (r - 1) * num(c.gapPx, 440) * fade(progress, c);
  }

  /* x（#lane 内绝对坐标）→ progress；舞台尺寸由调用方给，本模块不碰 DOM。
   * judgeX 是「墨珠判定点」在轨迹线上的 x（不是一条线）；第三参为远端生成点 x
   * （泠-104 起 = 屏幕外 spawnX，不再是 #lane 可见宽度 laneRight）。 */
  function progressOfX(x, judgeX, laneRight) {
    var span = laneRight - judgeX;
    if (span <= 0) return 1;
    return clamp((laneRight - x) / span, 0, 1);
  }

  /* 美术端只读配置快照（rows 为副本，改它不影响内部表）。 */
  function config() {
    return {
      rows: ROWS.slice(),
      gapPx: num(DEFAULT.gapPx, 440),
      spawnX: num(DEFAULT.spawnX, 1920),
      curve: DEFAULT.curve || 'parabola',
      convergeAt: num(DEFAULT.convergeAt, 0.55),
      power: num(DEFAULT.power, 1.6)
    };
  }

  D.KeyRows = {
    ROWS: ROWS,
    rowOf: rowOf,
    fade: fade,
    offsetY: offsetY,
    progressOfX: progressOfX,
    config: config
  };
})(typeof window !== 'undefined' ? window : globalThis);
