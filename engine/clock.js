/* 泠墨 · engine/clock.js —— 主时钟 + 暂停恢复（泠-40：音频时钟为唯一判级时基）
 * 槽位：Lingmo.Clock
 * 依赖：lingmo.js、audio.js（element() 取时基；引擎内部两条依赖边之一）
 *
 * now()：音频元素在绑 → el.currentTime × 1000（与歌曲同源，判级才准）；
 *       否则退 performance.now()（dev 页 / 无音频环境兜底，非对局形态）。
 * 暂停/恢复：offset 记账——暂停时记下当时读数，恢复时把暂停的时长攒进 offset，
 *           判定窗与歌都停在原地，恢复后严丝合缝。重复 pause/重复 resume 均为无害空操作。
 * 失焦自动暂停：bindAutoPause() 挂 visibilitychange / blur → 只暂停时钟；
 *           音频元素的同步暂停由模式页负责（v0.0 骨架，页面接入随模式版充实）。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;

  var offsetMs = 0;   /* 累计暂停时长 */
  var pausedAt = null; /* 暂停发生时的原始时基读数；null = 未暂停 */

  function raw() {
    var el = Lingmo.Audio ? Lingmo.Audio.element() : null;
    if (el && typeof el.currentTime === 'number' && isFinite(el.currentTime)) {
      return el.currentTime * 1000;
    }
    return global.performance ? global.performance.now() : Date.now();
  }

  var Clock = {
    now: function () {
      return (pausedAt !== null ? pausedAt : raw()) - offsetMs;
    },

    pause: function () {
      if (pausedAt !== null) return false; /* 已在暂停，空操作 */
      pausedAt = raw();
      return true;
    },

    resume: function () {
      if (pausedAt === null) return false; /* 本来没暂停，空操作 */
      offsetMs += raw() - pausedAt;
      pausedAt = null;
      return true;
    },

    isPaused: function () {
      return pausedAt !== null;
    },

    reset: function () {
      offsetMs = 0;
      pausedAt = null;
    },

    /* 失焦自动暂停（只管「时间不再走」；音频元素暂停归模式页） */
    bindAutoPause: function () {
      var doc = global.document;
      if (doc && doc.addEventListener) {
        doc.addEventListener('visibilitychange', function () {
          if (doc.hidden) Clock.pause();
        });
      }
      if (global.addEventListener) {
        global.addEventListener('blur', function () { Clock.pause(); });
      }
    }
  };

  Lingmo.Clock = Clock;
})(typeof window !== 'undefined' ? window : globalThis);
