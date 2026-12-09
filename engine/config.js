/* 泠墨 · engine/config.js —— 全局默认与参数合并（泠-63）
 * 槽位：Lingmo.Config
 * 依赖：lingmo.js（命名空间）
 * 纪律：一切手感数值住这里，禁止魔法数字散落（泠-63.5 附带纪律）。
 * 合并链（优先级从低到高）：DEFAULTS < 难度配置 difficulty < 关卡覆盖 level。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;

  /* 判定窗口（毫秒）：|Δ| ≤ perfect → PERFECT；≤ good → GOOD；
   * 早侧 good < |早按| ≤ early → EARLY 抢拍判（用户拍板：飞白 v0.0 要用）；
   * early 置 0 即整区塌缩为 NONE，原语不用动。
   * 数值暂定 50/120/400（KD 平移），等 playtest 定夺。 */
  var DEFAULTS = {
    judge: { perfect: 50, good: 120, early: 400 },

    /* v0.1 全局框架 UI 参数（泠-70 / 泠-72 /《v0.1 开始页设计稿》§3.2 字段名定死）。
     * 页面脚本读 Lingmo.Config.ui；resolve() 亦带此段，关卡 / 难度可按合并链覆盖。 */
    ui: {
      inkColor: '#141414',            // 标题笔画归一色（泠-72.4「泠」墨黑）
      paperColor: '#F5F0E6',          // 纸色基准
      inkAlpha: { jiao: 1.0, nong: 0.8, zhong: 0.6, dan: 0.4, qing: 0.25 },
      washCount: 2,                   // 墨晕丛数 2–4（泠-78）
      washCycleMs: [20000, 40000],    // 单丛呼吸周期区间
      washScale: [0.95, 1.08],        // 呼吸缩放区间
      transitionRiseMs: 1000,         // 扬（进入类）：入园 / 进入模式，泠-121 豁免
      transitionSinkMs: 300,          // 抑（系统类）：原 600ms 的一半（泠-121；旧值留文本）
      transitionSettingsMs: 500,      // 设置页开合：原入园同款 1000ms 的一半（泠-121；泠-125 改飞入飞出后仅留档）
      transitionSettingsFlyInMs: 420, // 〔泠-127 留档〕泠-125 整页飞入（已回退，不再读取）
      transitionSettingsFlyOutMs: 360,// 〔泠-127 留档〕泠-125 整页飞出（已回退，不再读取）
      transitionSubpageOutMs: 240,    // 泠-127：设置内部子页向上滚出
      transitionSubpageInMs: 260,     // 泠-127：新子页自下方滚入（落定后才晕墨）
      hoverInkMs: 400,                // hover 洇开（0.3–0.5s 中值）
      impactBloomMs: 300,             // 撞击晕开（入场动画关 / 笔顺数据缺货降级）
      entranceWriteMs: [2000, 4000],  // 笔顺写作时长区间
      volumeDefault: 0.8,             // lingmo.volume 出厂值（泠-72 定型）
      minScale: 0.66,                 // 1280×720 下 1920 设计稿的等比缩放兜底值
      versionText: '泠墨 v0.1.0',     // 设置面板底部版本号
      /* 设计系统八色（泠-81，验收参考；纯代码元素用，贴图仍走 multiply + alpha） */
      palette: {
        paper: '#F5F0E6', jiao: '#26221C', nong: '#433D33', zhong: '#665E4F',
        dan: '#948B79', qing: '#B3AA97', seal: '#B02E23', gold: '#C9A34E'
      }
    },

    /* v0.2 期末数值（交接稿 §3.3，字段名定死；走同一条合并链：关卡覆盖 > 难度 > 默认）。
     * 判定段 judge 与 UI 段零改动；finals 只服务风雅 / 飞白模式层。 */
    finals: {
      ink: {
        max: 100,          // 墨量上限
        shiLv: -10,        // 失律扣墨（溅墨，泠-36/43）
        heLv: 4,           // 合律回墨（回吸）
        judouHe: 2,        // 句读命中回墨（风雅，泠-43）
        tianmoHe: 2,       // 掭墨命中回墨（飞白，泠-36）
        tianmoHeDry: 4,    // 枯笔态掭墨翻倍（飞白）
        dryAt: 30          // 枯笔阈值（≤ 此值转枯）
      },
      chengSe: {          // 成色查表（泠-46，仅飞白用）
        segR: { bao: [0.85, 1.25], he: [0.75, 1.4] },
        hook: { bao: 0.5, he: 1.0 },
        rule: 'min'
      },
      /* 品级九档阈值（§3.5 首版建议值，待裁决 C；playtest 后可调，仍走 CONFIG）。
       * 交接稿 §3.3 此处原为空壳、§3.5 未定字段名——开发端按建议值落占位键，
       * 已在 PROMPTS 第 22 轮如实登记，设计线 / 用户可随时改名或改值。 */
      grade: {
        pin: [0.95, 0.80],                    // 中锋率（合律占比）档界：≥.95 上品 / ≥.80 中品 / 其余下品
        se: [0.85, 0.65],                     // 成色均值档界：≥.85 金 / ≥.65 黑 / 其余红
        weight: { perfect: 1, good: 0.6, miss: 0.2 } // 判级 → 成色分量（首版占位）
      },
      windows: { perfect: 50, good: 120, early: 400 }, // 覆盖判定窗（与 DEFAULTS.judge 同值）
      calibRange: [-300, 300],  // 延迟校准滑杆范围（ms）
      flowRange: [0.5, 1.5],    // 流速滑杆范围（风雅，泠-71）
      rollAvgN: 3,               // 飞白滚动成色「最近 N 字」的 N（泠-28）

      /* 风雅「键盘三行位置 + 归中轨迹」数值（泠-104 修订：用户第三轮打回，原文不删、此处为生效值）。
       * 裁决演进：
       *   泠-100 三行对应键盘，仅远处生成端有高低差、随后归中央；
       *   泠-103 ① 范围 = 屏幕上下两端更远处（gapPx 48→440）；② 单轨没有判定线，
       *          只有一条中央轨迹线 + 轨迹线上的墨珠「判定点」；
       *   泠-104 ① 其他行 note 出场不应「平移一段时间后再向中间靠拢」，应以
       *          **抛物线 / 滚摆线轨迹快速流畅归中**，且**水平速度与中行 note 一致**；
       *          ② 所有 note 都应**从屏幕外飞入**，而非突然出现。
       * 故：
       *   - spawnX = 屏幕外生成点（#lane 内 x，绝对 x = left(100)+spawnX > 舞台 1920）。
       *     note 靠 #stage `overflow:hidden` 空间裁切飞入，取消 opacity 淡入（不再凭空浮现）。
       *   - progress 由 spawnX 起算（p=0 屏幕外 / p=1 墨珠判定点），全程单调、无钳制平台期；
       *     fade 用连续曲线族，p=0 即快速出发、p=1 处切线水平平滑贴合轨迹线，
       *     不再有「先平移 → 再收拢 → 归中后再平移」的分段。
       *   - x 仍 = JUDGE_X + (n.t-now)*speed（所有 note 同一式 ⇒ 水平速度严格一致）；
       *     y 只是 x 的函数 y=f(x)（抛物线 / 摆线），**不是沿弧长等速运动**，
       *     故顶 / 底行的水平速度与中行完全一致，屏幕内速度亦与修订前一致（判级手感零改）。
       * 纯位置数据 / 曲线参数住这里，计算逻辑在 data/keyrows.js；Note 四项字段零新增（泠-92）。
       * gapPx 推导（泠-103）：舞台固定 1920×1080，中央轨迹线绝对 y = #lane.top(430) + 190/2 = 525；
       *   取 440 ⇒ 顶行远端 y≈85（近屏幕上缘）/ 底行 y≈965（近屏幕下缘），
       *   note 半高 37 仍在画内（顶上沿 48 / 底下沿 1002）。舞台尺寸若变需按比例调整。
       * convergeAt / power 字段保留，但**仅 curve:'power'（泠-100 旧式幂曲线）兼容使用**；
       *   新默认 curve:'parabola' 与 'cycloid' 不读这两个键（字段不删、原文不删）。 */
      lanes: {
        rows: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], // 同 KD 序：0 顶 / 1 中 / 2 底
        gapPx: 440,         // 远端顶/底行到中央轨迹线的半幅（px）：顶 -440 / 中 0 / 底 +440
        spawnX: 1920,       // 屏幕外生成点（#lane 内 x；绝对 2020 > 舞台 1920 ⇒ 从屏幕外飞入）
        curve: 'parabola',  // 归中曲线族：'parabola'（默认）| 'cycloid'（滚摆线）| 'power'（旧式兼容）
        convergeAt: 0.55,   // 仅 curve:'power' 使用（兼容旧式，不再默认）
        power: 1.6          // 仅 curve:'power' 使用
      }
    }
  };

  function isPlainObject(v) {
    return Object.prototype.toString.call(v) === '[object Object]';
  }

  /* 深合并：src 覆盖 into；嵌套纯对象一律深拷贝进 fresh 对象（绝不共享引用，
   * 否则 DEFAULTS 会被 resolve 的产物污染）；数组与标量整体替换。不污染入参。 */
  function deepMerge(into, src) {
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      if (isPlainObject(src[k])) {
        if (!isPlainObject(into[k])) into[k] = {};
        deepMerge(into[k], src[k]);
      } else {
        into[k] = src[k];
      }
    }
    return into;
  }

  Lingmo.Config = {
    DEFAULTS: DEFAULTS,
    /* 框架页常用：直读默认 UI 段（泠-70 / 泠-81）；需要覆盖链时用 resolve().ui */
    ui: DEFAULTS.ui,
    merge: deepMerge,

    /* resolve(level, difficulty) → 合并后的整份配置。
     * 关卡覆盖 > 难度配置 > 默认（泠-63 载入顺序之外的唯一数值优先级法则）。 */
    resolve: function (level, difficulty) {
      var out = deepMerge({}, DEFAULTS);
      if (difficulty) deepMerge(out, difficulty);
      if (level) deepMerge(out, level);
      return out;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
