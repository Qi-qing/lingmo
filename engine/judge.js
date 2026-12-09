/* 泠墨 · engine/judge.js —— 判定原语（泠-42：模式逻辑永不进判定层）
 * 槽位：Lingmo.Judge
 * 依赖：lingmo.js（命名空间）。不吃 config、零数值、零状态、零模式词表：
 *       —— 窗口宽度由调用方从 Lingmo.Config 取后传入（judge 自身一个数字都没有）；
 *       —— 判级词是通用词，「中锋 / 合律」等模式名目由各模式页自行映射。
 *
 * 语义（Δ = inputMs − noteMs，毫秒；正 = 按迟了，负 = 按早了）：
 *   hit(inputMs, noteMs, windows)     答「这次输入判成什么」：
 *       |Δ| ≤ perfect                     → { verdict:'PERFECT', deltaMs }
 *       |Δ| ≤ good                        → { verdict:'GOOD',    deltaMs }
 *       Δ > good（按迟了）               → { verdict:'MISS',    deltaMs, origin:'hit' }   防御路径
 *       −early ≤ Δ < −good（抢拍）       → { verdict:'EARLY',   deltaMs }
 *       Δ < −early（窗口未开）           → { verdict:'NONE',    deltaMs }   不判级、不消耗
 *   expire(nowMs, noteMs, windows)    答「这颗 note 到没到寿」：
 *       now − note > good                → { verdict:'MISS', deltaMs, origin:'expire' }  时钟收走（漏按）
 *       否则                              → { verdict:'NONE', deltaMs }                  还没轮到它
 *
 * 调用方如何区分状态：
 *   判没判只看 verdict === 'NONE'（NONE = 该 note 零后果、保留等下次；其余四个都算判了、note 消耗）；
 *   MISS 的两个来路看 origin：'expire' = 漏按被时钟收走，'hit' = 按到时已迟。
 *
 * 调用循环（与 KD 同构）：每帧先 expire 扫漏、再 hit 对键；两个都是纯函数，先后皆可。
 */
(function (global) {
  'use strict';

  var Lingmo = global.Lingmo;

  var VERDICT = {
    PERFECT: 'PERFECT',
    GOOD: 'GOOD',
    EARLY: 'EARLY',
    MISS: 'MISS',
    NONE: 'NONE'
  };

  var ORIGIN = {
    HIT: 'hit',       /* 按到时已迟（防御路径：时钟驱动正确时走不到这里） */
    EXPIRE: 'expire'  /* 到寿被时钟收走（漏按） */
  };

  Lingmo.Judge = {
    VERDICT: VERDICT,
    ORIGIN: ORIGIN,

    hit: function (inputMs, noteMs, windows) {
      var d = inputMs - noteMs;
      var ad = Math.abs(d);
      if (ad <= windows.perfect) return { verdict: VERDICT.PERFECT, deltaMs: d };
      if (ad <= windows.good) return { verdict: VERDICT.GOOD, deltaMs: d };
      if (d > windows.good) return { verdict: VERDICT.MISS, deltaMs: d, origin: ORIGIN.HIT };
      if (d >= -windows.early) return { verdict: VERDICT.EARLY, deltaMs: d };
      return { verdict: VERDICT.NONE, deltaMs: d };
    },

    expire: function (nowMs, noteMs, windows) {
      var d = nowMs - noteMs;
      if (d > windows.good) return { verdict: VERDICT.MISS, deltaMs: d, origin: ORIGIN.EXPIRE };
      return { verdict: VERDICT.NONE, deltaMs: d };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
