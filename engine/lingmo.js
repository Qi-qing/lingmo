/* 泠墨 · engine/lingmo.js —— 命名空间与版本（泠-63）
 * 槽位：Lingmo（根命名空间 + 版本号 + 槽位登记表）
 * 依赖：无。本文件永远是每页脚本清单的第一颗 script。
 * 纪律：一文件 = 一 IIFE = window.Lingmo 上一槽位（泠-63.4）；
 *       禁止跨文件可变全局、禁止探入他文件内部；data/ 内置数据文件自行充填 Lingmo.Data。
 * 版本纪元：自泠墨重新计数（泠-01），主版本.次版本.修订。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo || (global.Lingmo = {});

  Lingmo.version = '0.0.0';

  /* 引擎槽位登记表：各引擎文件自行认领（Lingmo.Config = ...），
   * 此处只提供检查表，dev.html 冒烟页据此断言槽位齐全。 */
  Lingmo.ENGINE_SLOTS = ['Config', 'Storage', 'Judge', 'Audio', 'Clock', 'Input'];

  Lingmo.assertSlots = function () {
    var missing = [];
    for (var i = 0; i < Lingmo.ENGINE_SLOTS.length; i++) {
      if (!Lingmo[Lingmo.ENGINE_SLOTS[i]]) missing.push(Lingmo.ENGINE_SLOTS[i]);
    }
    return { ok: missing.length === 0, missing: missing };
  };
})(typeof window !== 'undefined' ? window : globalThis);
