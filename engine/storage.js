/* 泠墨 · engine/storage.js —— lingmo.* 键空间封口（泠-53 / 泠-58）
 * 槽位：Lingmo.Storage
 * 依赖：lingmo.js（命名空间）
 * 落键分界（泠-58）：
 *   跟着「手感输入」走的（延迟校准）= 模式级：lingmo.<模式>.<设置>；
 *   跟着「设备/环境」走的（音量、语言）= 全局级：lingmo.<设置>。
 * file:// 下个别浏览器 localStorage 受限：所有访问包 try/catch，静默降级不炸页。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;
  var PREFIX = 'lingmo.'; /* 泠-53 命名纪律：全部落键以 lingmo. 开头 */

  function keyOf(mode, key) {
    return mode ? PREFIX + mode + '.' + key : PREFIX + key;
  }

  function get(mode, key) {
    try {
      var raw = global.localStorage.getItem(keyOf(mode, key));
      return raw === null ? null : JSON.parse(raw);
    } catch (e) { return null; }
  }

  function set(mode, key, value) {
    try {
      global.localStorage.setItem(keyOf(mode, key), JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  }

  function remove(mode, key) {
    try {
      global.localStorage.removeItem(keyOf(mode, key));
      return true;
    } catch (e) { return false; }
  }

  /* scope(mode)：绑定一个模式级的读写器；mode 传 null = 全局级。 */
  function scope(mode) {
    return {
      get: function (key) { return get(mode, key); },
      set: function (key, value) { return set(mode, key, value); },
      remove: function (key) { return remove(mode, key); }
    };
  }

  Lingmo.Storage = {
    keyOf: keyOf,                 /* keyOf('feibai','calibration') → 'lingmo.feibai.calibration' */
    scope: scope,                  /* Lingmo.Storage.scope('feibai').get(...) */
    global: scope(null),          /* 全局级：Lingmo.Storage.global.set('volume', 0.8) */

    /* 环境体检：localStorage 到底能不能用（dev 页与各模式页开页自检用） */
    available: function () {
      try {
        global.localStorage.setItem(PREFIX + '__probe', '1');
        global.localStorage.removeItem(PREFIX + '__probe');
        return true;
      } catch (e) { return false; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
