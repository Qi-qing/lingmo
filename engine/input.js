/* 泠墨 · engine/input.js —— 指针键盘统一骨架（触纸 = 按下，提笔 = 松开）
 * 槽位：Lingmo.Input
 * 依赖：lingmo.js、clock.js（回调里的时间戳由调用方取 Lingmo.Clock.now()，
 *       引擎内部两条依赖边之二）
 *
 * 语义：pointerdown / keydown = 按下（触纸）；pointerup / keyup = 松开（提笔）。
 * 统一回调形：{ source:'pointer'|'key', id, nativeEvent }
 *   —— id：pointer 恒为 'pointer'（v0.0 单指针语义）；key 为规范化后的 e.key 小写。
 *   —— 时间戳不读事件对象的 timeStamp（那是另一条时基）：调用方在回调里取
 *      Lingmo.Clock.now()，与判级同时基，两条时基不打架。
 *
 * v0.0 只立骨架与挂载机制（首次 on() 时才挂原生监听）；v1.x 充实：
 * 压感 / pointerType 过滤 / 按键位映射表（泠-42：模式相关的键位映射住模式页，不住这里）。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;

  var handlers = { down: [], up: [] };
  var bound = false; /* 原生监听只挂一次 */

  function fire(type, info) {
    var list = handlers[type];
    for (var i = 0; i < list.length; i++) list[i](info);
  }

  function keyId(e) {
    return String(e.key || '').toLowerCase();
  }

  function bind() {
    if (bound) return;
    bound = true;
    var doc = global.document;
    if (!doc || !doc.addEventListener) return;

    doc.addEventListener('pointerdown', function (e) {
      fire('down', { source: 'pointer', id: 'pointer', nativeEvent: e });
    });
    doc.addEventListener('pointerup', function (e) {
      fire('up', { source: 'pointer', id: 'pointer', nativeEvent: e });
    });
    doc.addEventListener('keydown', function (e) {
      if (e.repeat) return; /* 长按的自动重复不算新按下 */
      fire('down', { source: 'key', id: keyId(e), nativeEvent: e });
    });
    doc.addEventListener('keyup', function (e) {
      fire('up', { source: 'key', id: keyId(e), nativeEvent: e });
    });
  }

  Lingmo.Input = {
    /* on('down'|'up', handler) → 是否注册成功（type 不合法返回 false） */
    on: function (type, handler) {
      if (!handlers[type] || typeof handler !== 'function') return false;
      handlers[type].push(handler);
      bind();
      return true;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
