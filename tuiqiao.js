/* 泠墨 · 推敲（风雅谱面编辑器）· 泠-165
 * 槽位：window.Lingmo.Tuiqiao
 * 依赖：engine 七件（storage / config / validator 由 data/validator.js 提供）
 * 纪律：谱面真源 = notes；文本 = 谱面投影；人定拍位；打字铺谱仅输入加速器。
 *       file:// 普通 script 串联，零 fetch、零 module、零构建。
 * 契约：docs/泠墨-v0.3-推敲编辑器稿.md §三（字段定死）
 */
(function (global) {
  'use strict';

  var L = global.Lingmo || (global.Lingmo = {});
  var D = L.Data || (L.Data = {});
  var Store = L.Storage.scope('tuiqiao');
  var GStore = L.Storage.global;

  var DESIGN_W = 1920, DESIGN_H = 1080;  /* 舞台设计稿；泠-178 补齐等比缩放 */
  var JUDGE_X = 220;              /* 与风雅对局判定点同坐标 */
  var GRID_MS = 100;              /* quant 兜底；实际吸附步长泠-184 起按 BPM × 拍分数算 */
  var START_MS = 2000;            /* 铺谱起点：音频逻辑零点后 2s（仅摆放起点，拍位人定） */
  var MARKS = ['，', '。', '？', '！'];
  var ROW_COLORS = ['#26221C', '#433D33', '#665E4F', '#948B79'];
  var HISTORY_LIMIT = 60;

  /* ---------- 纯工具：与 dev 断言共用 data/tuiqiao-core.js（泠-165） ---------- */
  var Core = D.TuiqiaoCore;
  if (!Core) throw new Error('推敲纯逻辑槽 data/tuiqiao-core.js 未加载');
  function byId(id) { return document.getElementById(id); }
  var num = Core.num, clone = Core.clone;
  var quant = Core.quant, pinyinLetters = Core.pinyinLetters, altList = Core.altList;
  var snapMs = Core.snapMs, nearestDiv = Core.nearestDiv, SNAP_DIVS = Core.SNAP_DIVS;
  var splitPoem = Core.splitPoem, layNotes = Core.layNotes;
  var defaultUi = Core.defaultUi, blankProject = Core.blankProject;
  var fromChart = Core.fromChart, toChart = Core.toChart;
  var exportJs = Core.exportJs, parseChart = Core.parseChart, validate = Core.validate;

  /* ---------- 工程状态 ---------- */
  var P = blankProject();
  var undoStack = [], redoStack = [];
  var issues = [];
  var selected = -1;
  var drag = null;
  var headMs = START_MS;
  var playing = false;
  var audio = null;
  var actx = null;
  var lastBeat = -1;
  var ioMode = 'export';
  var toastTimer = null;
  var saveTimer = null;

  /* 泠-184：吸附步长 = 一拍(60000/bpm) × 拍分数档，改 BPM 立即生效。 */
  function gridMs() { return snapMs(P.meta.bpm, P.ui.gridDiv); }
  function snapLabel() {
    var d = num(P.ui.gridDiv, 1);
    return (d === 1 ? '1 拍' : '1/' + Math.round(1 / d) + ' 拍') + ' · ' + gridMs() + 'ms';
  }
  function refreshSnapLabel() {
    var el = byId('snap-read');
    if (el) el.textContent = snapLabel();
  }
  function pxPerMs() { return Math.max(0.02, num(P.ui.pxPerMs, 0.18)); }
  function rowY(i, h) {
    if (i === -1) return h * 0.55;
    return h * (0.32 + (i % 3) * 0.23);
  }
  function tToX(t) { return JUDGE_X + (t - headMs) * pxPerMs(); }
  function xToT(x) { return headMs + (x - JUDGE_X) / pxPerMs(); }

  function pushUndo() {
    undoStack.push({ meta: clone(P.meta), zi: clone(P.zi), notes: clone(P.notes), ui: clone(P.ui) });
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack.length = 0;
  }
  function restore(snap) {
    P.meta = clone(snap.meta); P.zi = clone(snap.zi);
    P.notes = clone(snap.notes); P.ui = clone(snap.ui);
    selected = -1; headMs = num(P.ui.viewMs, START_MS);
    refreshAll();
  }
  function undo() {
    if (!undoStack.length) { toast('没有可撤销的一步'); return; }
    redoStack.push({ meta: clone(P.meta), zi: clone(P.zi), notes: clone(P.notes), ui: clone(P.ui) });
    restore(undoStack.pop());
  }
  function redo() {
    if (!redoStack.length) { toast('没有可重做的一步'); return; }
    undoStack.push({ meta: clone(P.meta), zi: clone(P.zi), notes: clone(P.notes), ui: clone(P.ui) });
    restore(redoStack.pop());
  }

  function markDirty() {
    var el = byId('save-state');
    if (el) { el.textContent = '未存…'; el.classList.add('dirty'); }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      P.ui.selected = selected;
      P.ui.viewMs = headMs;
      Store.set('project', P);
      if (el) { el.textContent = '已存草稿'; el.classList.remove('dirty'); }
    }, 280);
  }
  function toast(msg) {
    var el = byId('toast');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1900);
  }

  /* ---------- 渲染 ---------- */
  function renderZiList() {
    var host = byId('zi-list');
    if (!host) return;
    host.innerHTML = '';
    if (!P.zi.length) {
      var em = document.createElement('div');
      em.style.cssText = 'font-size:16px;color:var(--dan);padding:18px 8px;';
      em.textContent = '还没有字组。粘贴诗行后点「拆字组」，或按「空白」从零开始。';
      host.appendChild(em);
      return;
    }
    P.zi.forEach(function (z, i) {
      var row = document.createElement('div');
      row.className = 'zi-row' + (i === num(P.ui.currentZi, 0) ? ' active' : '');
      row.dataset.i = String(i);
      var ix = document.createElement('span'); ix.className = 'idx'; ix.textContent = String(i + 1);
      var ch = document.createElement('span'); ch.className = 'zi'; ch.textContent = z.zi;
      var py = document.createElement('input'); py.type = 'text'; py.value = z.pinyin || '';
      py.placeholder = '拼音'; py.dataset.i = String(i); py.dataset.field = 'pinyin';
      var al = document.createElement('input'); al.type = 'text'; al.className = 'alt';
      al.value = (z.altPinyin || []).join(','); al.placeholder = '又音'; al.dataset.i = String(i); al.dataset.field = 'alt';
      var cnt = document.createElement('span'); cnt.className = 'cnt';
      cnt.textContent = String(pinyinLetters(z.pinyin).length);
      row.appendChild(ix); row.appendChild(ch); row.appendChild(py); row.appendChild(al); row.appendChild(cnt);
      host.appendChild(row);
    });
  }

  function renderProp() {
    var host = byId('prop-box');
    if (!host) return;
    var n = P.notes[selected];
    if (!n) {
      host.innerHTML = '<div class="none">未选中 note — 点时间轴上的字母，或按字母键新落一颗。</div>';
      return;
    }
    var isJudou = n.key === ' ';
    host.innerHTML =
      '<div class="prop-grid">' +
      '<label>拍位 t</label><input id="p-t" type="number" min="0" step="' + gridMs() + '" value="' + n.t + '">' +
      '<label>字母</label>' + (isJudou ? '<input id="p-key" type="text" value=" " readonly>' : '<input id="p-key" type="text" maxlength="1" value="' + String(n.key || '') + '">') +
      '<label>字组</label><input id="p-zi" type="number" min="-1" max="' + Math.max(0, P.zi.length - 1) + '" value="' + n.ziIdx + '">' +
      '<label>按住</label><input id="p-hold" type="number" min="0" step="50" value="' + n.hold + '">' +
      (isJudou ? '<label>句读</label><select id="p-mark">' + MARKS.map(function (m) {
        return '<option value="' + m + '"' + (m === n.mark ? ' selected' : '') + '>' + m + '</option>';
      }).join('') + '</select>' : '') +
      '</div>' +
      '<div id="prop-actions"><button id="p-prev">◀ 前移</button><button id="p-next">后移 ▶</button><button id="p-del">删去</button></div>';

    function bindNum(id, field, min) {
      var el = byId(id);
      if (!el) return;
      el.addEventListener('change', function () {
        pushUndo();
        var v = num(el.value, min);
        P.notes[selected][field] = Math.max(min, Math.round(v));
        markDirty(); refreshAll();
      });
    }
    bindNum('p-t', 't', 0);
    bindNum('p-zi', 'ziIdx', -1);
    bindNum('p-hold', 'hold', 0);
    var keyEl = byId('p-key');
    if (keyEl && !isJudou) keyEl.addEventListener('change', function () {
      var k = pinyinLetters(keyEl.value).slice(0, 1);
      if (!k) { toast('只能填 a–z 字母'); keyEl.value = n.key; return; }
      pushUndo(); P.notes[selected].key = k; markDirty(); refreshAll();
    });
    var markEl = byId('p-mark');
    if (markEl) markEl.addEventListener('change', function () {
      pushUndo(); P.notes[selected].mark = markEl.value; markDirty(); refreshAll();
    });
    byId('p-prev').addEventListener('click', function () {
      pushUndo(); P.notes[selected].t = Math.max(0, P.notes[selected].t - gridMs()); markDirty(); refreshAll();
    });
    byId('p-next').addEventListener('click', function () {
      pushUndo(); P.notes[selected].t += gridMs(); markDirty(); refreshAll();
    });
    byId('p-del').addEventListener('click', function () { deleteSelected(); });
  }

  function renderIssues() {
    var host = byId('issue-list'), cnt = byId('issue-count');
    if (!host) return;
    var chart = toChart(P);
    var v = validate(chart);
    issues = v.ok ? [] : v.errors.slice();
    if (cnt) cnt.textContent = String(issues.length);
    host.innerHTML = '';
    if (!issues.length) {
      var ok = document.createElement('div'); ok.className = 'ok-line';
      ok.textContent = '谱无疵 — 拍位、字母、字组、句读、按住皆合律。';
      host.appendChild(ok);
      return;
    }
    issues.forEach(function (e) {
      var d = document.createElement('div'); d.className = 'issue';
      d.innerHTML = '<span class="code">' + String(e.code || '') + '</span>' +
        '<span class="mt">' + (typeof e.t === 'number' ? (e.t / 1000).toFixed(3) + 's' : '—') + '</span>' +
        '<div>' + String(e.msg || '') + '</div>';
      d.addEventListener('click', function () {
        var idx = typeof e.index === 'number' ? e.index : -1;
        if (idx >= 0 && idx < P.notes.length) {
          selected = idx; headMs = quant(P.notes[idx].t, gridMs());
          renderProp(); draw();
        }
      });
      host.appendChild(d);
    });
  }

  function renderProjection() {
    var host = byId('projection');
    if (!host) return;
    var badZi = {};
    issues.forEach(function (e) {
      if (e.code === 'PROJECTION_MISMATCH' && typeof e.index === 'number') {
        var z = P.notes[e.index] && P.notes[e.index].ziIdx;
        if (z >= 0) badZi[z] = true;
      }
    });
    var h = '';
    for (var i = 0; i < P.zi.length; i++) {
      h += '<span class="' + (badZi[i] ? 'bad' : '') + '" title="' + (P.zi[i].pinyin || '') + '">' + (P.zi[i].zi || '？') + '</span>';
      P.notes.forEach(function (n) {
        if (n.key === ' ' && n.ziIdx === i) h += '<span class="judu">' + (n.mark || '') + '</span>';
      });
    }
    host.innerHTML = h || '<span style="color:var(--dan);font-size:17px;">谱面投影：拆字组后点「铺谱」，诗文由 note 序列自己长出来。</span>';
  }

  function draw() {
    var cv = byId('timeline');
    if (!cv) return;
    var rect = cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dpr = global.devicePixelRatio || 1;
    var W = rect.width, H = rect.height;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    /* 纸底 + 朱丝行痕 */
    g.fillStyle = 'rgba(255,253,247,.34)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(176,46,35,.14)'; g.lineWidth = 1;
    [0.32, 0.55, 0.78].forEach(function (f) {
      g.beginPath(); g.moveTo(0, H * f); g.lineTo(W, H * f); g.stroke();
    });

    /* 网格 + 秒标 */
    var step = gridMs();
    var t0 = xToT(0) - step, t1 = xToT(W) + step;
    var first = Math.floor(t0 / step) * step;
    g.font = '14px "华文行楷","STXingkai",serif';
    g.textAlign = 'center';
    for (var t = first; t <= t1; t += step) {
      if (t < 0) continue;
      var x = tToX(t);
      if (x < -2 || x > W + 2) continue;
      var major = Math.round(t / step) % 4 === 0;
      g.strokeStyle = major ? 'rgba(102,94,79,.36)' : 'rgba(148,139,121,.17)';
      g.beginPath(); g.moveTo(x, major ? 40 : 48); g.lineTo(x, H); g.stroke();
      if (major) {
        g.fillStyle = 'rgba(102,94,79,.85)';
        g.fillText((t / 1000).toFixed(1), x, 26);
      }
    }
    g.fillStyle = 'rgba(102,94,79,.55)'; g.fillText('拍位 · 秒', 62, 26);

    /* 判定线（与对局 x=220 同坐标） */
    g.strokeStyle = '#B02E23'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(JUDGE_X, 34); g.lineTo(JUDGE_X, H); g.stroke();
    g.fillStyle = '#B02E23'; g.font = '15px "华文行楷","STXingkai",serif';
    g.fillText('判', JUDGE_X, 26);

    /* 字组边界：字组开头一条朱砂短刻 */
    var lastZi = -2;
    P.notes.forEach(function (n) {
      if (n.key === ' ' || n.ziIdx === lastZi) return;
      lastZi = n.ziIdx;
      var x = tToX(n.t);
      if (x < 0 || x > W) return;
      g.strokeStyle = 'rgba(176,46,35,.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, 48); g.lineTo(x, H); g.stroke();
    });

    /* notes */
    var errIdx = {};
    issues.forEach(function (e) { if (typeof e.index === 'number') errIdx[e.index] = true; });
    P.notes.forEach(function (n, i) {
      var x = tToX(n.t);
      if (x < -40 || x > W + 40) return;
      var y = rowY(n.ziIdx, H);
      var judou = n.key === ' ';
      var w = judou ? 40 : 30, h = judou ? 30 : 42;
      var color = ROW_COLORS[Math.max(0, n.ziIdx % ROW_COLORS.length)];
      g.fillStyle = color;
      g.globalAlpha = 0.90;
      g.fillRect(x - w / 2, y - h / 2, w, h);
      g.globalAlpha = 1;
      if (n.hold > 0) {
        g.fillStyle = 'rgba(176,46,35,.42)';
        g.fillRect(x + w / 2, y - 6, Math.max(8, n.hold * pxPerMs()), 12);
      }
      g.fillStyle = '#F5F0E6';
      g.font = (judou ? '24px' : 'bold 20px') + ' "华文行楷","STXingkai",serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(judou ? (n.mark || '，') : String(n.key || '?'), x, y + 1);
      if (errIdx[i]) {
        g.strokeStyle = '#B02E23'; g.lineWidth = 2.5;
        g.strokeRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6);
      }
      if (i === selected) {
        g.strokeStyle = '#C9A34E'; g.lineWidth = 2.5;
        g.strokeRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
      }
    });
    g.textBaseline = 'alphabetic';

    var rd = byId('time-read');
    if (rd) rd.textContent = (Math.max(0, headMs) / 1000).toFixed(3) + ' s';
  }

  function refreshAll() {
    headMs = Math.max(0, headMs);
    P.ui.viewMs = headMs;
    P.ui.selected = selected;
    renderZiList(); renderProp(); renderIssues(); renderProjection(); draw();
  }

  /* ---------- 编辑操作 ---------- */
  function hitNote(x, y, h) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < P.notes.length; i++) {
      var n = P.notes[i], nx = tToX(n.t), ny = rowY(n.ziIdx, h);
      var dx = Math.abs(nx - x), dy = Math.abs(ny - y);
      if (dx <= (n.key === ' ' ? 22 : 17) && dy <= 24 && dx + dy < bd) { bd = dx + dy; best = i; }
    }
    return best;
  }
  function addNote(key, ziIdx) {
    pushUndo();
    var t = quant(headMs, gridMs());
    var n = { t: t, key: key, ziIdx: ziIdx, hold: 0 };
    if (key === ' ') { n.ziIdx = -1; n.mark = '，'; }
    P.notes.push(n);
    P.notes.sort(function (a, b) { return a.t - b.t || a.ziIdx - b.ziIdx; });
    selected = P.notes.indexOf(n);
    markDirty(); refreshAll();
  }
  function deleteSelected() {
    if (selected < 0) { toast('先选一颗 note'); return; }
    pushUndo(); P.notes.splice(selected, 1);
    selected = -1; markDirty(); refreshAll();
  }
  function seekByGrid(dir) {
    headMs = quant(headMs + dir * gridMs(), gridMs());
    P.ui.viewMs = headMs; draw();
    var rd = byId('time-read');
    if (rd) rd.textContent = (Math.max(0, headMs) / 1000).toFixed(3) + ' s';
  }

  /* ---------- 试听 / 节拍器 ---------- */
  function ensureAudio() {
    if (audio) return audio;
    audio = document.createElement('audio');
    audio.id = 'audio-tuiqiao';
    audio.preload = 'metadata';
    audio.src = 'songs/' + (P.meta.song.songFile || 'jingyesi.mp3');
    audio.addEventListener('error', function () {
      var s = byId('audio-state');
      if (s) s.textContent = '音频未随包 · 静音排谱';
    });
    audio.addEventListener('loadedmetadata', function () {
      var s = byId('audio-state');
      if (s) s.textContent = '曲目已载 ' + (isFinite(audio.duration) ? audio.duration.toFixed(1) + 's' : '');
    });
    return audio;
  }
  function ensureCtx() {
    if (actx) return actx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    return actx;
  }
  function blip(high) {
    var c = ensureCtx();
    if (!c) return;
    var v = num(P.ui.metroVol, 25) / 100 * 0.18;
    if (v <= 0) return;
    var o = c.createOscillator(), gn = c.createGain();
    o.type = 'sine'; o.frequency.value = high ? 1320 : 880;
    gn.gain.setValueAtTime(v, c.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.055);
    o.connect(gn); gn.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.06);
  }
  function togglePlay() {
    var a = ensureAudio(), b = byId('btn-play');
    if (!playing) {
      ensureCtx();
      try { a.currentTime = Math.max(0, headMs / 1000); } catch (e) { /* 元数据未到 */ }
      var pr = a.play();
      if (pr && typeof pr.catch === 'function') pr.catch(function () { toast('音频不可用，仍可静音排谱'); });
      playing = true; lastBeat = -1;
      if (b) { b.textContent = '暂停 ‖'; b.classList.add('on'); }
    } else {
      a.pause(); playing = false;
      if (b) { b.textContent = '试听 ▶'; b.classList.remove('on'); }
    }
  }
  function frame() {
    if (playing && audio) {
      headMs = audio.currentTime * 1000;
      if (P.ui.metro) {
        var beatMs = 60000 / Math.max(1, num(P.meta.bpm, 72));
        var beat = Math.floor(headMs / beatMs);
        if (beat !== lastBeat) { lastBeat = beat; blip(beat % 4 === 0); }
      }
      draw();
    }
    global.requestAnimationFrame(frame);
  }

  /* ---------- 导入 / 导出 / 试打 / 导航 ---------- */
  function openIo(mode) {
    ioMode = mode;
    var modal = byId('io-modal'), txt = byId('io-text');
    var title = byId('io-title'), note = byId('io-note');
    modal.classList.add('open');
    txt.value = '';
    if (mode === 'export') {
      title.textContent = '导出谱面 · data/poem-*.js';
      note.textContent = '下载后放进项目 data/ 目录并在页面脚本清单中引用；也可直接复制全文粘贴为新文件。改过拍位的谱不再对齐内置《静夜思》音频，请自备曲目并填「曲」栏。';
      txt.value = exportJs(toChart(P));
    } else {
      title.textContent = '导入谱面 · JSON 或推敲导出的 JS';
      note.textContent = '粘贴 JSON / 导出的 JS 全文，或用左下「选文件」读取本地 .json / .js（FileReader 通道，file:// 下不 fetch）。';
    }
    byId('io-copy').style.display = mode === 'export' ? '' : 'none';
    byId('io-download').style.display = mode === 'export' ? '' : 'none';
    byId('io-apply').style.display = mode === 'import' ? '' : 'none';
    byId('io-file').style.display = mode === 'import' ? '' : 'none';
    txt.focus();
  }
  function closeIo() { byId('io-modal').classList.remove('open'); }
  function copyIo() {
    var t = byId('io-text');
    try { t.select(); document.execCommand('copy'); toast('已复制全文'); }
    catch (e) { toast('复制未成功，请手动选中'); }
  }
  function downloadIo() {
    var name = 'poem-' + String(P.meta.id || 'untitled').replace(/[^\w\u4e00-\u9fff-]/g, '') + '.js';
    var blob = new Blob([byId('io-text').value], { type: 'text/javascript;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('已下载 ' + name);
  }
  function applyIo() {
    try {
      var c = parseChart(byId('io-text').value);
      pushUndo(); P = fromChart(c);
      selected = -1; headMs = num(P.ui.viewMs, START_MS);
      closeIo(); markDirty(); refreshAll(); toast('已导入 ' + c.zi.length + ' 字 / ' + c.notes.length + ' 颗');
    } catch (e) { toast('导入失败：' + (e && e.message ? e.message : '格式不对')); }
  }
  function go(url, toIndex) {
    var solid = byId('handoff-solid');
    if (solid && toIndex) solid.classList.add('to-index');
    setTimeout(function () { location.href = url; }, toIndex ? 260 : 560);
  }
  function trial() {
    var chart = toChart(P);
    var v = validate(chart);
    if (!v.ok) { toast('校验还有 ' + v.errors.length + ' 处，先改好再试打'); return; }
    GStore.set('fengya.draft', chart);
    toast('草稿已送风雅 · 正在过墨');
    go('fengya.html?enter=1&draft=1', false);
  }

  /* ---------- 事件接线 ---------- */
  function bind() {
    var addBtn = document.createElement('button');
    addBtn.textContent = '空白';
    addBtn.title = '新建空白工程（现有工程仍可撤销找回）';
    addBtn.addEventListener('click', function () {
      pushUndo(); P = blankProject(); P.ui.gridDiv = num(byId('snap-sel').value, 1);
      selected = -1; headMs = START_MS; byId('poem-input').value = '';
      markDirty(); refreshAll(); toast('已建空白工程');
    });
    var rowBtns = document.querySelector('.row-btns');
    if (rowBtns) rowBtns.appendChild(addBtn);

    byId('btn-split').addEventListener('click', function () {
      var r = splitPoem(byId('poem-input').value);
      if (!r.zi.length) { toast('先写几句诗文'); return; }
      pushUndo(); P.zi = r.zi; P.ui.marks = r.marks;
      P.ui.currentZi = 0; selected = -1;
      markDirty(); refreshAll(); toast('拆出 ' + r.zi.length + ' 字组，请逐个填拼音');
    });
    byId('btn-lay').addEventListener('click', function () {
      if (!P.zi.length) { toast('还没有字组'); return; }
      var empty = P.zi.filter(function (z) { return !pinyinLetters(z.pinyin); }).length;
      if (empty) { toast('还有 ' + empty + ' 字没填拼音'); return; }
      pushUndo(); P.notes = layNotes(P.zi, P.ui.marks, gridMs(), START_MS);
      selected = -1; headMs = quant(P.notes[0].t, gridMs());
      markDirty(); refreshAll(); toast('已铺 ' + P.notes.length + ' 颗 · 拍位请逐颗自定');
    });
    var ziList = byId('zi-list');
    ziList.addEventListener('click', function (e) {
      var row = e.target.closest ? e.target.closest('.zi-row') : null;
      if (!row || e.target.tagName === 'INPUT') return;
      P.ui.currentZi = num(row.dataset.i, 0); markDirty(); renderZiList();
    });
    ziList.addEventListener('input', function (e) {
      var t = e.target, i = num(t.dataset.i, -1), f = t.dataset.field;
      if (i < 0 || !f || !P.zi[i]) return;
      if (f === 'pinyin') P.zi[i].pinyin = pinyinLetters(t.value);
      else P.zi[i].altPinyin = altList(t.value);
      var cnt = t.parentNode.querySelector('.cnt');
      if (cnt && f === 'pinyin') cnt.textContent = String(P.zi[i].pinyin.length);
      markDirty(); renderIssues(); renderProjection(); draw();
    });

    var cv = byId('timeline');
    cv.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      var r = cv.getBoundingClientRect(), i = hitNote(e.clientX - r.left, e.clientY - r.top, r.height);
      if (i >= 0) { selected = i; deleteSelected(); }
    });
    cv.addEventListener('pointerdown', function (e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var i = hitNote(x, y, r.height);
      if (i >= 0) {
        selected = i;
        pushUndo();
        drag = { i: i, grab: P.notes[i].t - xToT(x), moved: false };
        cv.setPointerCapture(e.pointerId);
        renderProp(); draw();
      } else {
        selected = -1;
        headMs = quant(Math.max(0, xToT(x)), gridMs());
        renderProp(); draw();
      }
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left;
      P.notes[drag.i].t = quant(Math.max(0, xToT(x) + drag.grab), gridMs());
      drag.moved = true; markDirty(); renderProp(); renderIssues(); renderProjection(); draw();
    });
    cv.addEventListener('pointerup', function () {
      if (!drag) return;
      if (!drag.moved) undoStack.pop();   /* 只选中不算一步 */
      drag = null; markDirty();
    });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      seekByGrid(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    byId('snap-sel').addEventListener('change', function () {
      P.ui.gridDiv = num(this.value, 1); markDirty(); refreshSnapLabel(); renderProp(); draw();
      toast('吸附 = ' + snapLabel());
    });
    byId('zoom-sel').addEventListener('change', function () {
      P.ui.pxPerMs = num(this.value, 0.18); markDirty(); draw();
    });
    byId('btn-zoom-out').addEventListener('click', function () { seekByGrid(-10); });
    byId('btn-zoom-home').addEventListener('click', function () { headMs = START_MS; draw(); });
    byId('btn-zoom-in').addEventListener('click', function () { seekByGrid(10); });

    byId('btn-play').addEventListener('click', togglePlay);
    byId('btn-metro').addEventListener('click', function () {
      P.ui.metro = !P.ui.metro;
      this.classList.toggle('on', P.ui.metro);
      if (P.ui.metro) ensureCtx();
      markDirty();
      toast(P.ui.metro ? '节拍器开 · 整拍咔哒' : '节拍器关');
    });
    byId('metro-vol').addEventListener('input', function () {
      P.ui.metroVol = num(this.value, 25); markDirty();
    });
    [['meta-id', 'id'], ['meta-title', 'title'], ['meta-author', 'author']].forEach(function (pair) {
      byId(pair[0]).addEventListener('input', function () { P.meta[pair[1]] = this.value; markDirty(); renderProjection(); });
    });
    byId('meta-bpm').addEventListener('input', function () {
      P.meta.bpm = Math.max(30, Math.min(240, num(this.value, 72))); markDirty();
      /* 泠-184：拍一变，吸附网格 / 步进 / 属性面板 step 全部跟着变 */
      refreshSnapLabel(); renderProp(); draw();
    });
    byId('meta-song').addEventListener('input', function () {
      P.meta.song.songFile = this.value.trim(); markDirty();
      if (audio) { audio.src = 'songs/' + (P.meta.song.songFile || 'jingyesi.mp3'); }
    });

    byId('btn-import').addEventListener('click', function () { openIo('import'); });
    byId('btn-export').addEventListener('click', function () { openIo('export'); });
    byId('btn-trial').addEventListener('click', trial);
    byId('btn-home').addEventListener('click', function () { go('index.html?enter=1', true); });
    byId('io-close').addEventListener('click', closeIo);
    byId('io-copy').addEventListener('click', copyIo);
    byId('io-download').addEventListener('click', downloadIo);
    byId('io-apply').addEventListener('click', applyIo);
    byId('io-file').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        byId('io-text').value = String(rd.result || '');
        toast('已读 ' + f.name + ' · 点「导入这段」落地');
      };
      rd.readAsText(f, 'utf-8');
    });

    document.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ioMode && byId('io-modal').classList.contains('open')) {
        if (e.key === 'Escape') closeIo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault(); e.shiftKey ? redo() : undo(); return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); seekByGrid(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); seekByGrid(1); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); deleteSelected(); return; }
      if (e.key === ' ') { e.preventDefault(); addNote(' ', -1); return; }
      if (/^[a-z]$/.test(e.key)) { e.preventDefault(); addNote(e.key, num(P.ui.currentZi, 0)); return; }
      if (e.key === 'Enter') { e.preventDefault(); togglePlay(); }
    });

    global.addEventListener('resize', draw);
  }

  /* 泠-178：舞台等比缩放，与 index.js / fengya.js / feibai.js 同算法。
   * 此前本页只有 translate(-50%,-50%) 没有 scale，1920 画布在 1366×768 下
   * 左右各溢出 277px、上下各 156px，顶栏按钮被切到屏外。minScale 走 config 统一值。 */
  function fitStage() {
    var st = byId('stage');
    if (!st) return;
    var ui = L.Config && L.Config.ui;
    var minScale = (ui && typeof ui.minScale === 'number') ? ui.minScale : 0.66;
    var s = Math.max(minScale, Math.min(global.innerWidth / DESIGN_W, global.innerHeight / DESIGN_H));
    st.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }

  /* ---------- 启动 ---------- */
  function init() {
    fitStage();
    global.addEventListener('resize', fitStage);
    var saved = Store.get('project');
    if (saved && saved.version === 1 && Array.isArray(saved.zi) && Array.isArray(saved.notes)) {
      P = saved;
      P.ui = Object.assign(defaultUi(), saved.ui || {});
      /* 泠-184：旧草稿存的是固定 gridMs，按当前 BPM 折算成最近的拍分数档 */
      if (typeof P.ui.gridMs === 'number') {
        P.ui.gridDiv = nearestDiv(P.meta.bpm, P.ui.gridMs);
        delete P.ui.gridMs;
      }
      if (SNAP_DIVS.indexOf(num(P.ui.gridDiv, 1)) < 0) P.ui.gridDiv = 1;
      if (!Array.isArray(P.ui.marks)) {
        P.ui.marks = [];
        P.zi.forEach(function () { P.ui.marks.push(''); });
      }
    } else {
      var seed = D.Poems && D.Poems.jingyesi;
      P = seed ? fromChart(seed) : blankProject();
    }
    selected = -1; headMs = num(P.ui.viewMs, START_MS);
    byId('poem-input').value = P.zi.map(function (z) { return z.zi; }).join('') +
      (function () {
        var s = '';
        for (var i = 0; i < P.zi.length; i++) if (P.ui.marks[i]) s += P.ui.marks[i];
        return s;
      })();
    byId('snap-sel').value = String(num(P.ui.gridDiv, 1));
    refreshSnapLabel();
    var zoom = String(P.ui.pxPerMs);
    if (byId('zoom-sel').querySelector('option[value="' + zoom + '"]')) byId('zoom-sel').value = zoom;
    byId('meta-id').value = P.meta.id || '';
    byId('meta-title').value = P.meta.title || '';
    byId('meta-author').value = P.meta.author || '';
    byId('meta-song').value = P.meta.song.songFile || '';
    byId('meta-bpm').value = String(num(P.meta.bpm, 72));
    byId('metro-vol').value = String(num(P.ui.metroVol, 25));
    byId('btn-metro').classList.toggle('on', !!P.ui.metro);
    var st = byId('save-state');
    if (st) st.textContent = saved ? '草稿已恢复' : '示例谱 · 未改动';
    bind(); refreshAll(); global.requestAnimationFrame(frame);
  }

  /* 可测接口：dev 断言与控制台自检用，只读入口 + 纯函数，不改运行态 */
  L.Tuiqiao = {
    version: 1,
    splitPoem: splitPoem,
    layNotes: layNotes,
    toChart: toChart,
    fromChart: fromChart,
    exportJs: exportJs,
    parseChart: parseChart,
    validate: validate,
    quant: quant,
    snapMs: snapMs, nearestDiv: nearestDiv,
    pinyinLetters: pinyinLetters,
    blankProject: blankProject,
    project: function () { return clone(P); },
    storeKeys: function () { return { project: L.Storage.keyOf('tuiqiao', 'project'), draft: L.Storage.keyOf(null, 'fengya.draft') }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
