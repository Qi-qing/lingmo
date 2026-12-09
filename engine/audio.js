/* 泠墨 · engine/audio.js —— 双模式音频加载器（泠-64 + 泠-87 来源二分）
 * 槽位：Lingmo.Audio
 * 依赖：lingmo.js（命名空间）
 *
 * 对外统一形态（来源与纪律解耦，clock 只认 element()，不问音频从哪来）：
 *   probe()             同步环境体检：{ protocol, mode, idbOk, mediaOk, pathOk }
 *                       —— 只报「环境能做什么」；通道不由它决定（泠-87.3）
 *   resolve(ref)         要音频 → Promise<Binding>；ref = { chartKey, songName, songFile, source }
 *   adopt(file, ref)     玩家手势拿到 File → 存 IndexedDB → 此后同谱不再询问
 *   clear(target)        清缓存：'lingmo-audio' 库整清（'*'）或按 chartKey 删
 *   detach()             解除当前绑定（音频不可播 / 换谱 / 静音演示降级时用）
 *   element()            当前绑定的 <audio>（clock.js 取时基用）
 * Binding = { status:'READY'|'NEED_AUDIO'|'ERROR', el?, from?, hint?, reason? }
 *   READY from:'path'|'idb'|'adopt'；NEED_AUDIO hint=曲名；ERROR reason=机器码。
 *
 * 【通道判定 = 谱面来源，不是协议】（泠-87，交接稿修订一）：
 *   source:'builtin'（内置谱，AI 生成 / 免版权 / 随发行）→ **任何环境**走 songs/ 直连，
 *     玩家零准备、不弹选择框；https 下同源静态资源合法（泠-87.2）。
 *   source:'user'（缺省，玩家自制谱）→ file:// 走 songs/ 路径；https 走 IDB 缓存优先
 *     → 未命中 NEED_AUDIO 引导选择 / 拖拽导入。
 *   song.source 字段名已由用户冻结（'builtin'|'user'，缺省 'user'），不得改名或自创等价字段。
 *
 * 【可播放性确认】：resolve() 只有确认 <audio> 真的能解码才绑定 element()。
 *   原因：clock.js 一旦拿到 element() 就用 currentTime 作唯一时基；若音频文件缺货
 *   （期末首版内置 mp3 尚未随包）而仍然绑定，currentTime 恒为 0 → 时间轴不走、对局僵死。
 *   确认失败返回 ERROR/SONG_UNPLAYABLE，由模式页走「静音演示」降级（不弹选择框）。
 *
 * file:// 下 <audio> 坚决不接 MediaElementAudioSourceNode（KD-14 教训）。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;

  /* 标识性常量（库名/版本号），非手感数值，故住本文件头部；手感数值一律在 config.js */
  var DB_NAME = 'lingmo-audio';
  var DB_VERSION = 1;
  var STORE = 'audio';         /* keyPath = chartKey，value = { chartKey, blob } */
  var SONG_DIR = 'songs/';     /* songFile 是「songs/ 相对文件名」（交接稿 §3.1） */
  var READY_TIMEOUT_MS = 2500; /* 可播放性确认兜底；file:// 本地通常远早于此 */

  var current = null;          /* 当前绑定的 <audio>（一次只绑一首） */

  function isFile() {
    return !!(global.location && global.location.protocol === 'file:');
  }

  function idbSupported() {
    return typeof global.indexedDB !== 'undefined';
  }

  function probe() {
    var file = isFile();
    return {
      protocol: global.location ? global.location.protocol : 'unknown:',
      /* mode = 环境默认通道，**仅供 user 谱参考**；builtin 恒走 PATH，不读这个字段 */
      mode: file ? 'PATH' : 'IDB',
      idbOk: !file && idbSupported(),
      mediaOk: typeof global.Audio !== 'undefined',
      pathOk: true
    };
  }

  /* ---------- IndexedDB 薄封装（仅 user + https 路使用） ---------- */

  function _openDB() {
    return new Promise(function (resolve, reject) {
      var req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        req.result.createObjectStore(STORE, { keyPath: 'chartKey' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function _tx(mode, work) {
    return _openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode);
        var rq = work(tx.objectStore(STORE));
        rq.onsuccess = function () { resolve(rq.result); };
        rq.onerror = function () { reject(rq.error); };
      });
    });
  }

  function _dbGet(chartKey) {
    return _tx('readonly', function (store) { return store.get(chartKey); })
      .then(function (rec) { return rec || null; });
  }

  function _dbPut(record) {
    return _tx('readwrite', function (store) { return store.put(record); });
  }

  function _dbDel(chartKey) {
    return _tx('readwrite', function (store) { return store.delete(chartKey); });
  }

  function _dbClear() {
    return _tx('readwrite', function (store) { return store.clear(); });
  }

  /* ---------- 音频元素与绑定 ---------- */

  function songUrl(ref) {
    var f = ref.songFile || '';
    return f.indexOf(SONG_DIR) === 0 ? f : SONG_DIR + f;
  }

  function _makeEl(src) {
    var el = new global.Audio(src);
    el.preload = 'auto';
    return el;
  }

  /* 只有真的能解码才绑定；失败/超时返回 false，绝不让坏 element 污染 clock 时基 */
  function _confirm(el) {
    return new Promise(function (resolve) {
      var settled = false, timer = null;
      function done(ok) {
        if (settled) return;
        settled = true;
        if (timer !== null) global.clearTimeout(timer);
        el.removeEventListener('loadedmetadata', onOk);
        el.removeEventListener('canplay', onOk);
        el.removeEventListener('error', onBad);
        resolve(ok);
      }
      function onOk() { done(true); }
      function onBad() { done(false); }
      el.addEventListener('loadedmetadata', onOk);
      el.addEventListener('canplay', onOk);
      el.addEventListener('error', onBad);
      if (el.readyState >= 1) { done(true); return; }
      timer = global.setTimeout(function () { done(false); }, READY_TIMEOUT_MS);
    });
  }

  function _bind(el, from) {
    current = el;
    return { status: 'READY', el: el, from: from };
  }

  function _bindIfPlayable(el, from, ref) {
    return _confirm(el).then(function (ok) {
      if (ok) return _bind(el, from);
      return { status: 'ERROR', reason: 'SONG_UNPLAYABLE', hint: ref && ref.songName };
    });
  }

  /* ---------- 对外接口 ---------- */

  function resolve(ref) {
    ref = ref || {};
    /* 缺省 'user'（用户冻结口径）：未标 source 的谱按玩家自制谱处理 */
    var source = ref.source === 'builtin' ? 'builtin' : 'user';
    var usePath = (source === 'builtin') || isFile();

    if (usePath) {
      /* builtin 任何环境 / user 在 file://：songs/ 相对路径直连 */
      if (!ref.songFile) return Promise.resolve({ status: 'ERROR', reason: 'NO_SONG_FILE' });
      return _bindIfPlayable(_makeEl(songUrl(ref)), 'path', ref);
    }

    /* user + https：IDB 缓存优先 → 未命中引导选择 */
    if (!idbSupported()) return Promise.resolve({ status: 'ERROR', reason: 'NO_IDB' });
    if (!ref.chartKey) return Promise.resolve({ status: 'ERROR', reason: 'NO_CHART_KEY' });
    return _dbGet(ref.chartKey).then(function (rec) {
      if (rec) {
        return _bindIfPlayable(_makeEl(global.URL.createObjectURL(rec.blob)), 'idb', ref);
      }
      return { status: 'NEED_AUDIO', hint: ref.songName || ref.chartKey };
    });
  }

  function adopt(file, ref) {
    ref = ref || {};
    /* 内置谱与 file:// 都不接受玩家上传：内置谱随发行、file:// 本就走路径直连 */
    if (ref.source === 'builtin' || isFile()) {
      return Promise.resolve({ status: 'ERROR', reason: 'PATH_MODE_NO_ADOPT' });
    }
    if (!ref.chartKey) return Promise.resolve({ status: 'ERROR', reason: 'NO_CHART_KEY' });
    return _dbPut({ chartKey: ref.chartKey, blob: file }).then(function () {
      return resolve(ref); /* 存完立刻回读绑定，from 落 'idb' */
    });
  }

  function clear(target) {
    if (isFile()) return Promise.resolve(0); /* PATH 路无缓存可清 */
    if (target === '*') return _dbClear().then(function () { return -1; });
    return _dbDel(target).then(function () { return 1; });
  }

  function detach() {
    var had = current !== null;
    if (had) {
      try { current.pause(); } catch (e) { /* 忽略：解绑优先 */ }
      current = null;
    }
    return had;
  }

  function element() {
    return current;
  }

  Lingmo.Audio = {
    probe: probe,
    resolve: resolve,
    adopt: adopt,
    clear: clear,
    detach: detach,
    element: element
  };
})(typeof window !== 'undefined' ? window : globalThis);
