/* 泠墨 · index.js —— 园门：一页两幕编排 + 框架页通用组件（泠-70 / 泠-76 / 泠-77 / 泠-78）
 * 槽位：Lingmo.Index
 * 依赖：lingmo.js（命名空间）、config.js（Lingmo.Config.ui）、storage.js（Lingmo.Storage.global）。
 *       不接 audio / judge / clock / input：本页无音频、无判定、无判级时基；
 *       「任意键入园」是框架层键盘语义，不并入对局输入骨架（设计稿 §3.4）。
 * 纪律：一文件 = 一 IIFE = 一槽位；纯 file://，零 fetch / 零 XHR / 零外链 / 零构建。
 *       时序 / 缩放 / 色值一律取 Lingmo.Config.ui，本文件不留手感魔法数字。
 * 通用组件：mountWash（墨晕呼吸）/ transition（墨向转场）/ makeSeal（朱文印章）。
 * 数据缺货降级：data/strokes-title.js 未到位时，入场开态亦走撞击晕开（泠-72.3，正式策略）。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  var doc = global.document;
  if (!doc || !Lingmo || !Lingmo.Config || !Lingmo.Config.ui || !Lingmo.Storage) return;
  var UI = Lingmo.Config.ui;
  var Store = Lingmo.Storage.global;

  /* ---- 结构性常量（非手感数值，住所属文件头部；泠-63） ---- */
  var DESIGN_W = 1920, DESIGN_H = 1080;
  var WASH_SOURCES = [
    'assets/paper/wash-01-norm.png',
    'assets/paper/wash-02-norm.png',
    'assets/paper/wash-03-norm.png'
  ];
  /* 构图权重固定：墨心只在四组锚点附近小幅游走，不随机撒满全屏（泠-78） */
  var WASH_ANCHORS = [
    { x: 24, y: 70 }, { x: 76, y: 28 }, { x: 60, y: 78 }, { x: 18, y: 26 }
  ];
  var LANGS = { 'zh-CN': '简体中文', 'zh-TW': '繁體中文', 'en-US': 'English' };
  /* 转场层（2026-11-30 第 23 轮 · 整屏墨幕版）：
   * 只有一张满屏实墨图 + 一条 opacity 动画，没有视频、没有位移缩放。
   * 之前「播放原片 + 外层 scale」= 两重运动叠加，实机就是抽动，已彻底放弃该做法。 */
  /* 目录 hover 洇开贴图：仅可玩项挂洇开层。
   * 主体图案 + 外围不规则墨点，透明底 RGBA（白底已在资产层抠净，无需混合模式）；
   * 按 data-id 注入，锚定文字右下角、纯 opacity 淡化进入；缺图项走 CSS 渐变兜底。
   * 泠-153 飞白点亮：笔砚贴图 hover-biyan.png 接入（此前暂留资产不接入）。 */
  var HOVER_BLOOM_SOURCES = {
    fengya: 'assets/ui/hover-jiandu.png',
    feibai: 'assets/ui/hover-biyan.png',
    /* 泠-165：文房开放推敲；泠-178 园门直呼「推敲」，器物引子沿用笔砚 */
    wenfang: 'assets/ui/hover-biyan.png',
    /* 泠-166：文房·研墨（飞白手写稿编辑器）同用笔砚引子 */
    moxi: 'assets/ui/hover-biyan.png'
  };
  /* 接线（交接稿 §1.1 + 泠-153 飞白点亮）：可玩项点击 → 经「扬」转场进对局页。
   * 未启 / 远期项不在此表 = 点击无跳转（泠-70 未启无响应）。
   * 泠-180 层级修正：园门「文房」不再直接跳页，改为进文房子幕；推敲/研墨
   * 在子幕内各占一项，仍走本表接播墨幕同协议。wenfang 键保留供子幕复用。 */
  var NAV_TARGETS = {
    /* enter=1：目标页首帧盖全墨、接播 V3 后半段，跨页不断墨（2026-12-01） */
    fengya: 'fengya.html?enter=1',
    /* 泠-153：飞白摹档从园门正式进入，接播墨幕同风雅协议 */
    feibai: 'feibai.html?enter=1',
    /* 泠-165：推敲（风雅谱面编辑器），泠-180 起由文房子幕进入；接播墨幕同协议 */
    wenfang: 'tuiqiao.html?enter=1',
    /* 泠-166：研墨（飞白手写稿编辑器），泠-180 起由文房子幕进入；接播墨幕同协议 */
    moxi: 'moxi.html?enter=1'
  };
  /* 文房子幕的两件器物（泠-180）：label 即显示名，id 复用 NAV_TARGETS 接线。 */
  var WENFANG_MENU = [
    { id: 'wenfang', label: '推敲' },
    { id: 'moxi',    label: '研墨' }
  ];

  /* 目录项：state ∈ playable | unstarted | future（设计稿 §3.4 字段名定死）。
   * 本版按开工稿 §1.4 / §3 + 泠-153 / 泠-165 / 泠-166 / 泠-180：风雅 / 飞白 / 文房可玩（焦墨 + hover 洇开），
   * 丹青「未启」，书斋/雅集「远期」。泠-180 层级修正：推敲 / 研墨收进文房子幕，不再与风雅/飞白平级；
   * 园门只显示「文房」一个入口（id 沿用 wenfang 不改接线），点入后由 WENFANG_MENU 列两件器物。 */
  var MENU = [
    { id: 'fengya',  label: '风雅', col: 'mode', state: 'playable',  note: '' },
    { id: 'feibai',  label: '飞白', col: 'mode', state: 'playable',  note: '' },
    { id: 'danqing', label: '丹青', col: 'mode', state: 'unstarted', note: '未启' },
    { id: 'shuzhai', label: '书斋', col: 'func', state: 'future',    note: '远期' },
    { id: 'yaji',    label: '雅集', col: 'func', state: 'future',    note: '远期' },
    { id: 'wenfang', label: '文房', col: 'func', state: 'playable',  note: '' }
  ];

  /* ---- 小工具 ---- */
  function el(id) { return doc.getElementById(id); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function getBool(key, fallback) {
    var v = Store.get(key);
    return v === null ? fallback : (v === true);
  }
  function getNum(key, fallback) {
    var v = Store.get(key);
    return (typeof v === 'number' && isFinite(v)) ? v : fallback;
  }
  function getStr(key, fallback) {
    var v = Store.get(key);
    return (typeof v === 'string' && v) ? v : fallback;
  }

  /* ---- ① 色值 / 时序变量同步（唯一真源在 config.js，泠-81） ---- */
  function syncCssVars() {
    var root = doc.documentElement;
    var p = UI.palette;
    for (var k in p) {
      if (Object.prototype.hasOwnProperty.call(p, k)) root.style.setProperty('--' + k, p[k]);
    }
    root.style.setProperty('--ink-title', p.jiao);
    root.style.setProperty('--rise-ms', UI.transitionRiseMs + 'ms');
    root.style.setProperty('--sink-ms', UI.transitionSinkMs + 'ms');
    root.style.setProperty('--set-rise-ms', (UI.transitionSettingsMs || UI.transitionRiseMs) + 'ms');
    root.style.setProperty('--hover-ms', UI.hoverInkMs + 'ms');
    root.style.setProperty('--bloom-ms', UI.impactBloomMs + 'ms');
    root.style.setProperty('--wash-min', String(UI.washScale[0]));
    root.style.setProperty('--wash-max', String(UI.washScale[1]));
  }

  /* ---- ② 舞台等比缩放（设计稿验收 7，最小 minScale） ---- */
  function fitStage() {
    var stage = el('stage');
    if (!stage) return;
    var s = Math.max(UI.minScale,
      Math.min(global.innerWidth / DESIGN_W, global.innerHeight / DESIGN_H));
    stage.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }

  /* ---- ③ 墨晕呼吸底图渲染器（框架页通用，泠-78） ----
   * 低清源图放大 + blur 近似「离屏低清放大」；周期 / 相位 / 位置噪声错相；
   * 贴图为离线白场归一化产物（wash-*-norm.png），运行时零像素读取、零 fetch。 */
  function mountWash(host, opts) {
    if (!host) return [];
    opts = opts || {};
    var count = clamp(opts.count || UI.washCount, 2, WASH_SOURCES.length);
    var offset = opts.offset || 0;
    var made = [];
    for (var i = 0; i < count; i++) {
      var a = WASH_ANCHORS[i % WASH_ANCHORS.length];
      var d = doc.createElement('div');
      d.className = 'wash';
      d.style.left = (a.x + rand(-6, 6)).toFixed(2) + '%';
      d.style.top = (a.y + rand(-6, 6)).toFixed(2) + '%';
      d.style.backgroundImage = 'url("' + WASH_SOURCES[(i + offset) % WASH_SOURCES.length] + '")';
      d.style.setProperty('--cycle', Math.round(rand(UI.washCycleMs[0], UI.washCycleMs[1])) + 'ms');
      d.style.setProperty('--delay', -Math.round(rand(0, UI.washCycleMs[1])) + 'ms');
      host.appendChild(d);
      made.push(d);
    }
    return made;
  }

  // /* ---- ④ 墨向转场组件（框架页通用，泠-77） ----
   // * dir='rise' 扬（进入类）/ 'sink' 抑（系统类）。
   // * 2026-11-30 第 24 轮（修订）：点扩散版。#ink-spread（墨花）全程连续减速放大
   // * （无停顿段），#ink-solid（垫底墨）24–70% 平滑爬坡保证四角浓度；onMid 在 72%
   // * （铺满后）切幕。单一运动（transform / opacity），无视频播放、无滤镜重算。 */
  // function transition(dir, onMid, done) {
    // var mask = el('ink-solid');
    // var spread = el('ink-spread');
    // if (!mask) { if (onMid) onMid(); if (done) done(); return null; }
    // var rising = dir === 'rise';
    // var ms = rising ? UI.transitionRiseMs : UI.transitionSinkMs;

    // /* 类切换 + 强制回流：同方向连续触发也能重放（两层同起） */
    // mask.classList.remove('rising', 'sinking');
    // if (spread) spread.classList.remove('rising', 'sinking');
    // void mask.offsetWidth;
    // mask.classList.add(rising ? 'rising' : 'sinking');
    // if (spread && rising) spread.classList.add('rising');

    // /* onMid 在 70% 执行：此刻垫底墨已全浓（66–80% 不透明窗口内），切幕看不见 */
    // var t1 = global.setTimeout(function () { if (onMid) onMid(); }, Math.round(ms * 0.70));
    // var t2 = global.setTimeout(function () {
      // mask.classList.remove('rising', 'sinking');
      // if (spread) spread.classList.remove('rising', 'sinking');
      // if (done) done();
    // }, ms);
    // return { cancel: function () {
      // global.clearTimeout(t1); global.clearTimeout(t2);
      // mask.classList.remove('rising', 'sinking');
      // if (spread) spread.classList.remove('rising', 'sinking');
    // } };
  // }

  // /* ---- ④-V2 墨向转场（2026-12-01）：旧版完整留在上方注释文本，随时可切回 ----
   // * 只换墨形素材与关键帧（见 index.html 新版 CSS）；机制不变：
   // * 单重运动（墨花只 transform、垫底墨只 opacity）、无视频、无 filter，
   // * onMid 仍在 70% 的 66–80% 不透明窗口内瞬时换幕，避免旧幕残影。
   // */
  // function transition(dir, onMid, done) {
    // var mask = el('ink-solid');
    // var spread = el('ink-spread');
    // if (!mask) { if (onMid) onMid(); if (done) done(); return null; }
    // var rising = dir === 'rise';
    // var ms = rising ? UI.transitionRiseMs : UI.transitionSinkMs;

    // mask.classList.remove('rising', 'sinking');
    // if (spread) spread.classList.remove('rising', 'sinking');
    // void mask.offsetWidth;
    // mask.classList.add(rising ? 'rising' : 'sinking');
    // if (spread && rising) spread.classList.add('rising');

    // var t1 = global.setTimeout(function () { if (onMid) onMid(); }, Math.round(ms * 0.70));
    // var t2 = global.setTimeout(function () {
      // mask.classList.remove('rising', 'sinking');
      // if (spread) spread.classList.remove('rising', 'sinking');
      // if (done) done();
    // }, ms);
    // return { cancel: function () {
      // global.clearTimeout(t1); global.clearTimeout(t2);
      // mask.classList.remove('rising', 'sinking');
      // if (spread) spread.classList.remove('rising', 'sinking');
    // } };
  // }

  /* 〔泠-120 旧版留档〕V3 无时长覆写的版本，勿删，随时可切回：
  function transition(dir, onMid, done) {
    var mask = el('ink-solid');
    var spread = el('ink-spread');
    var dissolve = el('ink-dissolve');
    if (!mask) { if (onMid) onMid(); if (done) done(); return null; }
    var rising = dir === 'rise';
    var ms = rising ? UI.transitionRiseMs : UI.transitionSinkMs;

    mask.classList.remove('rising', 'sinking');
    if (spread) spread.classList.remove('rising', 'sinking');
    if (dissolve) dissolve.classList.remove('rising');
    void mask.offsetWidth;
    mask.classList.add(rising ? 'rising' : 'sinking');
    if (spread && rising) spread.classList.add('rising');
    if (dissolve && rising) dissolve.classList.add('rising');

    var t1 = global.setTimeout(function () { if (onMid) onMid(); }, Math.round(ms * 0.70));
    var t2 = global.setTimeout(function () {
      mask.classList.remove('rising', 'sinking');
      if (spread) spread.classList.remove('rising', 'sinking');
      if (dissolve) dissolve.classList.remove('rising');
      if (done) done();
    }, ms);
    return { cancel: function () {
      global.clearTimeout(t1); global.clearTimeout(t2);
      mask.classList.remove('rising', 'sinking');
      if (spread) spread.classList.remove('rising', 'sinking');
      if (dissolve) dissolve.classList.remove('rising');
    } };
  }
  */
  /* ---- ④-V4 墨向转场（2026-12-01）：新增可选时长覆写，专供设置页「略加快」 ----
   * 机制不变：V3 三层墨幕、70% 全墨窗口切幕、只动 transform/opacity。
   * msOverride 只在本场以内联 animation-duration 覆写 CSS 真源，结束后清空；
   * 入园 / 导航仍走 UI.transitionRiseMs（1000ms），不受影响。 */
  function transition(dir, onMid, done, msOverride) {
    var mask = el('ink-solid');
    var spread = el('ink-spread');
    var dissolve = el('ink-dissolve');
    if (!mask) { if (onMid) onMid(); if (done) done(); return null; }
    var rising = dir === 'rise';
    var baseMs = rising ? UI.transitionRiseMs : UI.transitionSinkMs;
    var ms = (typeof msOverride === 'number' && msOverride > 0) ? msOverride : baseMs;
    var layers = [mask, spread, dissolve];
    function clearLayers() {
      layers.forEach(function (e) {
        if (!e) return;
        e.classList.remove('rising', 'sinking');
        e.style.animationDuration = '';
      });
    }
    clearLayers();
    void mask.offsetWidth;
    mask.classList.add(rising ? 'rising' : 'sinking');
    if (spread && rising) spread.classList.add('rising');
    if (dissolve && rising) dissolve.classList.add('rising');
    if (ms !== baseMs) layers.forEach(function (e) {
      if (e) e.style.animationDuration = ms + 'ms';
    });

    var t1 = global.setTimeout(function () { if (onMid) onMid(); }, Math.round(ms * 0.70));
    var t2 = global.setTimeout(function () { clearLayers(); if (done) done(); }, ms);
    return { cancel: function () {
      global.clearTimeout(t1); global.clearTimeout(t2);
      clearLayers();
    } };
  }

  /* ---- ⑤ 印章组件（代码 + 字体 + 噪声残边，朱文形制，泠-76 / 泠-80） ---- */
  function makeSeal(text, opts) {
    opts = opts || {};
    var s = doc.createElement('span');
    s.className = 'seal' + (opts.small ? ' seal-small' : '');
    s.textContent = text;
    if (opts.filter !== false) s.style.filter = 'url(#seal-rough)';
    if (opts.rotate) s.style.transform = 'rotate(' + opts.rotate + 'deg)';
    return s;
  }
  function initSeals() {
    var t = el('seal-title');
    if (t && t.parentNode) {
      var a = makeSeal('泠墨', { rotate: -3 });
      a.id = 'seal-title';
      t.parentNode.replaceChild(a, t);
    }
    var small = doc.querySelector('.ticket .seal-small');
    if (small && small.parentNode) {
      small.parentNode.replaceChild(makeSeal('印', { small: true }), small);
    }
  }

  /* ---- ⑥ 目录生成（竖排右起双列，状态三档） ---- */
  function buildMenu(host) {
    if (!host) return;
    var cols = {};
    ['mode', 'func'].forEach(function (c) {
      var col = doc.createElement('div');
      col.className = 'menu-col menu-col-' + c;
      cols[c] = col;
      host.appendChild(col);          /* flex row-reverse：mode 先 → 排右 */
    });
    MENU.forEach(function (item) {
      var b = doc.createElement('div');
      b.className = 'menu-item is-' + item.state;
      b.setAttribute('data-id', item.id);
      if (item.state === 'playable') {
        b.setAttribute('tabindex', '0');
        /* 泠-180：「文房」进子幕，其余仍直接扬幕换页 */
        var go = item.id === 'wenfang' ? enterWenfang : function () { enterChart(item.id); };
        b.addEventListener('click', go);
        b.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
        });
      }
      /* 洇开层仅可玩项挂（泠-153 起飞白也挂）；先入 DOM 衬在文字下，字永远清晰 */
      var src = HOVER_BLOOM_SOURCES[item.id];
      if (item.state === 'playable') {
        var bloom = doc.createElement('span');
        bloom.className = 'ink-bloom';
        if (src) bloom.style.backgroundImage = 'url("' + src + '")';
        b.appendChild(bloom);
      }
      b.appendChild(doc.createTextNode(item.label));
      if (item.note) {
        var n = doc.createElement('span');
        n.className = 'note';
        n.textContent = item.note;
        b.appendChild(n);
      }
      cols[item.col].appendChild(b);
    });
  }

  /* ---- ⑥b 文房子幕菜单（泠-180）：推敲 / 研墨两件器物，共用 .menu-item 基因 ---- */
  function buildWenfangMenu(host) {
    if (!host) return;
    WENFANG_MENU.forEach(function (item) {
      var b = doc.createElement('div');
      b.className = 'menu-item is-playable';
      b.setAttribute('data-id', item.id);
      b.setAttribute('tabindex', '0');
      b.addEventListener('click', function () { enterChart(item.id); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enterChart(item.id); }
      });
      var src = HOVER_BLOOM_SOURCES[item.id];
      var bloom = doc.createElement('span');
      bloom.className = 'ink-bloom';
      if (src) bloom.style.backgroundImage = 'url("' + src + '")';
      b.appendChild(bloom);
      b.appendChild(doc.createTextNode(item.label));
      host.appendChild(b);
    });
  }

  /* ---- ⑦ 入场两态（泠-70 三.2 / 泠-72.3 / 第 13 轮冲突 3） ---- */
  function hasStrokeData() {
    var D = Lingmo.Data;
    return !!(D && D.strokeTitle && D.strokeTitle.ling && D.strokeTitle.mo);
  }
  function impactBloom() {
    var act = el('act-title');
    if (!act) return;
    act.classList.remove('is-impacting');
    void act.offsetWidth;
    act.classList.add('is-impacting');
    global.setTimeout(function () { act.classList.remove('is-impacting'); }, UI.impactBloomMs);
  }
  /* 笔顺逐笔写成：仅当 data/strokes-title.js 到位且开关为开时走此路。
   * 用内联 SVG path + stroke-dashoffset 动画，写完回落到 mask 字；零外链。 */
  function strokeWriting() {
    var data = Lingmo.Data.strokeTitle;
    var stack = el('title-stack');
    if (!stack || !data) { impactBloom(); return; }
    var total = Math.round((UI.entranceWriteMs[0] + UI.entranceWriteMs[1]) / 2);
    var hidden = [];
    ['title-ling', 'title-mo'].forEach(function (id) {
      var n = el(id); if (n) { hidden.push(n); n.style.opacity = '0'; }
    });
    var holder = doc.createElement('div');
    holder.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;' +
      'align-items:center;justify-content:center;gap:26px;pointer-events:none;';
    var NS = 'http://www.w3.org/2000/svg';
    ['ling', 'mo'].forEach(function (key) {
      var g = data[key]; if (!g) return;
      var svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + g.viewW + ' ' + g.viewH);
      svg.setAttribute('width', '300');
      svg.setAttribute('height', '268');
      svg.style.cssText = 'overflow:visible;';
      var n = g.strokes.length;
      g.strokes.forEach(function (d, i) {
        var p = doc.createElementNS(NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', UI.palette.jiao);
        p.setAttribute('stroke-width', '18');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
        try {
          var len = p.getTotalLength();
          p.style.strokeDasharray = String(len);
          p.style.strokeDashoffset = String(len);
          p.style.animation = 'lingmo-write ' + Math.round(total / n) + 'ms ease-out ' +
            Math.round(total * i / n) + 'ms forwards';
        } catch (e) { /* 不支持 getTotalLength：整笔直出，不炸页 */ }
        svg.appendChild(p);
      });
      holder.appendChild(svg);
    });
    var style = doc.createElement('style');
    style.textContent = '@keyframes lingmo-write { to { stroke-dashoffset: 0; } }';
    doc.head.appendChild(style);
    stack.appendChild(holder);
    global.setTimeout(function () {
      if (holder.parentNode) holder.parentNode.removeChild(holder);
      if (style.parentNode) style.parentNode.removeChild(style);
      hidden.forEach(function (n) { n.style.opacity = ''; });
    }, total);
  }
  /* 入场墨晕视频：整支播完自然散尽后淡出（泠-97 用户裁决「要么消失要么不动」，
   * 废 78% 定格——那帧墨已淡化收拢成一颗浅灰圆点，观感突兀）。
   * 视频尾帧墨几乎散尽，淡出只为兜底；播放失败/加载失败直接隐藏（字仍清晰，不影响可读）。 */
  function playEntryInk() {
    var v = el('title-ink-video');
    if (!v) return;
    function gone() {
      v.style.transition = 'opacity 600ms ease';
      v.style.opacity = '0';
    }
    function start() {
      try {
        var p = v.play();
        if (p && typeof p.catch === 'function') p.catch(gone);
      } catch (e) { gone(); }
      v.addEventListener('ended', gone, { once: true });
      v.addEventListener('error', gone, { once: true });
    }
    if (v.readyState >= 1) start();
    else v.addEventListener('loadedmetadata', start, { once: true });
  }

  function playEntrance() {
    playEntryInk();
    if (getBool('entranceAnim', true) && hasStrokeData()) strokeWriting();
    else impactBloom();   /* 关态，或开态但笔顺数据缺货的正式降级 */
  }

  /* ---- ⑧ 入园提示（2026-11-30 改 bug：常驻直到入园，不再首访即隐） ----
   * 原逻辑用 sessionStorage 标记「首访已见」，刷新后提示直接消失，用户反馈
   * 「第一次浮现后就消失了」。改为标题幕常驻（CSS 呼吸），仅 enterMenu 时淡出。 */

  /* ---- ⑨ 设置面板（旧版三键小面板逻辑保留为文本，勿删） ----
  function initSettings() {
    var cb = el('set-entrance');
    var rg = el('set-volume');
    var lang = el('set-lang');
    var ver = el('version-text');
    if (ver) ver.textContent = UI.versionText;
    if (lang) lang.textContent = LANGS[getStr('lang', 'zh-CN')] || LANGS['zh-CN'];
    if (cb) {
      cb.checked = getBool('entranceAnim', true);
      cb.addEventListener('change', function () { Store.set('entranceAnim', cb.checked); });
    }
    if (rg) {
      rg.value = clamp(getNum('volume', UI.volumeDefault), 0, 1);
      rg.addEventListener('input', function () { Store.set('volume', Number(rg.value)); });
    }
  }
  */

  /* 全屏设置大页：全局键 + 风雅模式键（键名与 fengya.js 一致：flow / calibration）。
   * 飞白 / 丹青页未启，只有占位；分区目录点击切换，Esc 仍由 toggleSettings 统一收起。 */
  function bindRange(id, valId, get, set, fmt) {
    var input = el(id), out = el(valId);
    if (!input) return;
    /* 泠-121：把当前值写成 --pct，滑杆用纯 CSS 画「细墨轨迹 + 墨珠」，零新增 DOM。 */
    function paint() {
      var lo = Number(input.min) || 0, hi = Number(input.max) || 1;
      var pct = hi > lo ? clamp((Number(input.value) - lo) / (hi - lo) * 100, 0, 100) : 0;
      input.style.setProperty('--pct', pct.toFixed(2) + '%');
    }
    var v = get();
    input.value = String(v);
    paint();
    if (out) out.textContent = fmt(v);
    input.addEventListener('input', function () {
      var n = Number(input.value);
      set(n);
      paint();
      if (out) out.textContent = fmt(n);
    });
  }
  function initSettings() {
    var lang = el('set-lang'), ver = el('version-text');
    if (ver) ver.textContent = UI.versionText;
    if (lang) lang.textContent = LANGS[getStr('lang', 'zh-CN')] || LANGS['zh-CN'];

    var cb = el('set-entrance');
    if (cb) {
      cb.checked = getBool('entranceAnim', true);
      cb.addEventListener('change', function () { Store.set('entranceAnim', cb.checked); });
    }
    bindRange('set-volume', 'set-volume-val',
      function () { return clamp(getNum('volume', UI.volumeDefault), 0, 1); },
      function (n) { Store.set('volume', n); },
      function (n) { return Math.round(n * 100) + '%'; });

    /* 修正：finals 只在 DEFAULTS 内，需走 resolve()（与 fengya.js 同口径）。
     * 曾误写 Lingmo.Config.finals → undefined，initSettings 抛错打断了
     * playEntrance() 与键盘绑定，导致「开场动画没了 + 任意键无反应」。 */
    var F = Lingmo.Config.resolve().finals;
    var fy = Lingmo.Storage.scope('fengya');
    bindRange('set-flow', 'set-flow-val',
      function () { return clamp(Number(fy.get('flow')) || 1, F.flowRange[0], F.flowRange[1]); },
      function (n) { fy.set('flow', n); },
      function (n) { return n.toFixed(1) + '×'; });
    bindRange('set-calib', 'set-calib-val',
      function () { return clamp(Number(fy.get('calibration')) || 0, F.calibRange[0], F.calibRange[1]); },
      function (n) { fy.set('calibration', n); },
      function (n) { return (n > 0 ? '+' : '') + n + ' ms'; });

    /* 泠-131：子页晕墨的形状 / 数量 / 位置 / 尺寸 / 错峰全随机。
     * 旧静态三摊（.b1/.b2/.b3 固定贴图与坐标）留文本在 HTML/CSS 注释。
     * 6 张异形墨团由离线脚本生成本地资产，运行时只按索引读取，零 DOM/fetch 依赖。 */
    var BLOOM_SRCS = [
      'assets/ink/ink-bloom-0.png', 'assets/ink/ink-bloom-1.png',
      'assets/ink/ink-bloom-2.png', 'assets/ink/ink-bloom-3.png',
      'assets/ink/ink-bloom-4.png', 'assets/ink/ink-bloom-5.png'
    ];
    var bloomPrev = -1;
    function seedBlooms() {
      var box = el('set-drops');
      if (!box) return;
      box.textContent = '';
      var n = 2 + Math.floor(Math.random() * 3);       /* 2~4 摊 */
      var slot = 28 / n;                                /* 右上区 58%~86% 分槽，避免堆叠 */
      for (var i = 0; i < n; i++) {
        var idx = Math.floor(Math.random() * BLOOM_SRCS.length);
        if (idx === bloomPrev) idx = (idx + 1 + Math.floor(Math.random() * (BLOOM_SRCS.length - 1))) % BLOOM_SRCS.length;
        bloomPrev = idx;
        var e = doc.createElement('i');
        e.className = 'bloom';
        var size = Math.round(rand(60, 84));
        e.style.left = (58 + slot * i + rand(0, slot * 0.5)).toFixed(1) + '%';
        e.style.top = Math.round(rand(12, 110)) + 'px';  /* 避开标题与滑杆行 */
        e.style.width = size + 'px';
        e.style.height = size + 'px';
        e.style.background = 'url("' + BLOOM_SRCS[idx] + '") center / 100% 100% no-repeat';
        e.style.setProperty('--bloom-delay', Math.round(i * rand(120, 180)) + 'ms');
        box.appendChild(e);
      }
    }

    var switching = false;
    var tabs = doc.querySelectorAll('#settings-nav .set-tab');
    Array.prototype.forEach.call(tabs, function (tab) {
      tab.addEventListener('click', function () {
        if (switching) return;
        var target = doc.getElementById(tab.getAttribute('data-page'));
        if (!target || target.classList.contains('is-active')) return;
        var body = el('settings-body');
        var prevPage = doc.querySelector('#settings-body .set-page.is-active');
        var prevTab = doc.querySelector('#settings-nav .set-tab.is-active');
        var OUT = Number(UI.transitionSubpageOutMs) || 240;
        var IN = Number(UI.transitionSubpageInMs) || 260;
        switching = true;
        if (body) body.classList.remove('is-settled');
        seedBlooms();                    /* 泠-131：每次切页重新抽形状/数量/位置 */
        /* 泠-127：旧朱笔先自上而下擦除 340ms，擦完才让新朱笔自上而下擦开（不重叠）。
         * is-leaving 结束后回到底部全遮空态，两段 clip 都不可见，不会跳帧。 */
        if (prevTab && prevTab !== tab) {
          prevTab.classList.remove('is-active');
          prevTab.classList.add('is-leaving');
          global.setTimeout(function () {
            prevTab.classList.remove('is-leaving');
            tab.classList.add('is-active');
          }, 340);
        } else tab.classList.add('is-active');

        /* 泠-127：子目录切页 = 旧页向上滚出 → 新页自下方滚入 → 落定后才晕 3 摊浓墨。
         * 顺序执行，任一时刻只有一页在动；泠-123 的整块淡墨洇已回退（留文本）。 */
        if (!prevPage || !body) {
          target.classList.add('is-active');
          body && body.classList.add('is-settled');
          global.setTimeout(function () { switching = false; }, 800);
          /* 泠-130：墨点晕开后常驻，不再 2200ms 自动消散；下次切页时统一清掉。 */
          return;
        }
        prevPage.classList.remove('is-active');
        prevPage.classList.add('page-fly-out');
        global.setTimeout(function () {
          prevPage.classList.remove('page-fly-out');
          target.classList.add('page-fly-in');
          global.setTimeout(function () {
            target.classList.remove('page-fly-in');
            target.classList.add('is-active');
            body.classList.add('is-settled');          /* 新子页落定后才晕墨 */
            global.setTimeout(function () { switching = false; }, 800);
            /* 泠-130：同上，墨点留驻，切页入口（本函数开头）会先清 is-settled。 */
          }, IN);
        }, OUT);
      });
    });
  }

  /* 泠-123：每次打开设置页随机截宣纸的一段。210% 放大后换 background-position，
   * 不新增 DOM、不加载新图、不写 localStorage——关掉再开就是另一段纸纹。 */
  function randomizeSettingsPaper() {
    var sheet = el('settings-sheet');
    if (!sheet) return;
    var x = (8 + Math.random() * 84).toFixed(1);
    var y = (8 + Math.random() * 84).toFixed(1);
    sheet.style.setProperty('--set-paper-pos', x + '% ' + y + '%');
  }

  /* ---- ⑩ 页面状态机 ---- */
  var inMenu = false, panelOpen = false, entered = false, busy = false;
  var inWenfang = false;         /* 泠-180：文房子幕态 */

  /* 期末接线：可玩项 → 扬转场 → 对局页（交接稿 §1.1 / M1） */
  function enterChart(id) {
    if (!inMenu || busy || !NAV_TARGETS[id]) return;
    busy = true;
    var target = NAV_TARGETS[id];
    /* onMid 在 70% 的全墨窗口内瞬时换页；目标页用 ?enter=1 接播后半段墨散 */
    transition('rise', function () { global.location.href = target; }, null);
  }

  function enterMenu() {
    if (entered || busy) return;
    entered = true; busy = true;
    var hint = el('hint');
    if (hint) hint.classList.add('is-gone');
    transition('rise', function () {
      var t = el('act-title'), m = el('act-menu');
      /* 瞬时换幕（泠-96 修订二）：.act 自带 500ms 交叉溶解，若不关掉，溶解会在
       * 墨化开之后才走完，旧标题残影叠在新目录上——用户看到的「卡了一帧主界面」。
       * 墨不透明窗口（66–80%）内换幕必须同帧完成：显式关 transition → 换 class
       * → 强制回流提交 → 恢复 transition。 */
      if (t) { t.style.transition = 'none'; t.classList.remove('is-active'); }
      if (m) { m.style.transition = 'none'; m.classList.add('is-active'); }
      void (m || t || doc.body).offsetWidth;
      if (t) t.style.transition = '';
      if (m) m.style.transition = '';
      var ticket = el('ticket');
      if (ticket) ticket.classList.add('is-landed');
      inMenu = true;
    }, function () { busy = false; });
  }

  /* ---- 文房子幕进出（泠-180）----
   * 与 enterMenu 同一纪律：先关 .act 交叉溶解、全墨窗口内瞬时换幕、再恢复 transition。
   * 只做幕间切换（transform/opacity 由墨幕与 .act 承担），零新运动。 */
  function enterWenfang() {
    if (!inMenu || busy || inWenfang) return;
    busy = true;
    transition('rise', function () {
      var m = el('act-menu'), w = el('act-wenfang');
      if (m) { m.style.transition = 'none'; m.classList.remove('is-active'); }
      if (w) { w.style.transition = 'none'; w.classList.add('is-active'); }
      void (w || m || doc.body).offsetWidth;
      if (m) m.style.transition = '';
      if (w) w.style.transition = '';
      inWenfang = true;
    }, function () { busy = false; });
  }

  function leaveWenfang() {
    if (!inMenu || busy || !inWenfang) return;
    busy = true;
    transition('rise', function () {
      var m = el('act-menu'), w = el('act-wenfang');
      if (w) { w.style.transition = 'none'; w.classList.remove('is-active'); }
      if (m) { m.style.transition = 'none'; m.classList.add('is-active'); }
      void (m || w || doc.body).offsetWidth;
      if (w) w.style.transition = '';
      if (m) m.style.transition = '';
      inWenfang = false;
    }, function () { busy = false; });
  }

  /* 旧版小面板显隐逻辑保留为文本，勿删：
  function toggleSettings() {
    if (!inMenu || busy) return;
    var panel = el('settings-panel');
    if (!panel) return;
    busy = true;
    transition('sink', null, function () { busy = false; });
    panelOpen = !panelOpen;
    if (panelOpen) panel.classList.add('is-open');
    else panel.classList.remove('is-open');
  }
  */

  /* 〔泠-117 旧版留档〕sink 墨压 + 18% 定时切页，被用户指出"先看见方框再等墨"，
   * 且墨压不是入园动画。新版见后，旧函数勿删。
  function toggleSettings() {
    if (!inMenu || busy) return;
    var screen = el('settings-screen');
    if (!screen) return;
    busy = true;
    panelOpen = !panelOpen;
    var ms = UI.transitionSinkMs;
    transition('sink', null, function () { busy = false; });
    global.setTimeout(function () {
      if (panelOpen) screen.classList.add('is-open');
      else screen.classList.remove('is-open');
    }, Math.round(ms * 0.18));
  }
  */
  /* 〔泠-120 旧版留档〕泠-117 原函数（跟随 1000ms 入园 rise），勿删：
  function toggleSettings() {
    if (!inMenu || busy) return;
    var screen = el('settings-screen');
    if (!screen) return;
    busy = true;
    panelOpen = !panelOpen;
    transition('rise', function () {
      if (panelOpen) screen.classList.add('is-open');
      else screen.classList.remove('is-open');
    }, function () { busy = false; });
  }
  */
  /* 〔泠-125 旧版留档〕墨幕 rise 遮切 + 70% 全墨窗口换页，勿删：
  function toggleSettings() {
    if (!inMenu || busy) return;
    var screen = el('settings-screen');
    if (!screen) return;
    busy = true;
    panelOpen = !panelOpen;
    transition('rise', function () {
      if (panelOpen) {
        randomizeSettingsPaper();
        screen.classList.add('is-open');
      } else screen.classList.remove('is-open');
    }, function () { busy = false; }, UI.transitionSettingsMs || UI.transitionRiseMs);
  }
  */
  /* 〔泠-127 回退〕泠-125 整页飞入飞出 + 落墨完整留文本，勿删：
   * function toggleSettings() {
   *   var FIN = Number(UI.transitionSettingsFlyInMs) || 420;
   *   var FOUT = Number(UI.transitionSettingsFlyOutMs) || 360;
   *   screen.style.setProperty('--set-fly-in-ms', FIN + 'ms');
   *   screen.style.setProperty('--set-fly-out-ms', FOUT + 'ms');
   *   if (panelOpen) { screen.classList.add('is-open','fly-in');
   *     setTimeout(function(){ screen.classList.add('dropping'); }, FIN); }
   *   else { screen.classList.add('fly-out'); ... }
   * }
   * 用户澄清「改的是设置内部子页面」，整页开合恢复泠-117/121 的 rise 墨幕。 */
  function toggleSettings() {
    if (!inMenu || busy) return;
    var screen = el('settings-screen');
    if (!screen) return;
    busy = true;
    panelOpen = !panelOpen;
    transition('rise', function () {
      if (panelOpen) {
        randomizeSettingsPaper();                    /* 泠-123：全墨窗口里换纸纹段 */
        screen.classList.add('is-open');
      } else screen.classList.remove('is-open');
    }, function () { busy = false; }, UI.transitionSettingsMs || UI.transitionRiseMs);
  }

  function onKeyDown(e) {
    if (e.repeat) return;
    if (e.key === 'Escape') {             /* Esc = 唯一系统层入口；幕一不入园 */
      e.preventDefault();
      if (panelOpen) { toggleSettings(); return; }   /* 设置开着 → 先关设置 */
      if (inWenfang) { leaveWenfang(); return; }     /* 泠-180：文房子幕 → 退回目录 */
      if (inMenu) toggleSettings();
      return;
    }
    if (inMenu) return;
    e.preventDefault();
    enterMenu();                           /* 任意键入园 */
  }
  function onPointerDown(e) {
    if (inMenu) return;
    var t = e.target;
    if (t && t.closest && t.closest('#settings-panel')) return;
    enterMenu();                           /* 指针轻触等价于任意键（便捷，不改语义） */
  }

  /* ---- 初始化 ---- */
  function init() {
    if (!el('stage')) return;              /* 非园门页加载本脚本时静默退出 */
    syncCssVars();
    fitStage();
    global.addEventListener('resize', fitStage);
    mountWash(el('wash-layer'));
    buildMenu(el('menu'));
    buildWenfangMenu(el('wenfang-menu'));
    /* 文房页脚「Esc 归园门」可点可键盘；与 Esc 键同走 leaveWenfang */
    (function () {
      var back = el('wenfang-back');
      if (!back) return;
      back.addEventListener('click', leaveWenfang);
      back.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); leaveWenfang(); }
      });
    })();
    initSeals();
    /* 设置页属附加功能，不得阻断入园：异常只记警告，入场动画与键盘照常接线。 */
    try { initSettings(); } catch (err) {
      if (global.console && global.console.warn) global.console.warn('[lingmo] 设置页初始化失败：', err);
    }
    /* 提示常驻：不再因 sessionStorage 首访标记隐藏（2026-11-30 改 bug） */
    /* 泠墨二字均已改 CSS background 直显（泠字 mask 路线 file:// 下不可靠，已弃用） */
    playEntrance();
    doc.addEventListener('keydown', onKeyDown);
    doc.addEventListener('pointerdown', onPointerDown);
  }

  Lingmo.Index = {
    MENU: MENU,
    WENFANG_MENU: WENFANG_MENU,
    enterWenfang: enterWenfang,
    leaveWenfang: leaveWenfang,
    WASH_SOURCES: WASH_SOURCES,
    mountWash: mountWash,
    transition: transition,
    makeSeal: makeSeal,
    enterMenu: enterMenu,
    toggleSettings: toggleSettings,
    init: init
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
