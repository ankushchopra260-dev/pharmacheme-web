/* PharmaChemE project planner: user interface. Needs planner-core.js and planner-templates.js. */
(function () {
  'use strict';
  var C = window.PlannerCore, TPL = window.PlannerTemplates, app = document.getElementById('pl-app');
  if (!C || !app) return;
  var NS = 'http://www.w3.org/2000/svg', ROW = 30, HEAD = 44, DAY = 86400000, KEY = 'pcp-projects', CUR = 'pcp-current';
  var P = null, S = null, sel = 0, view = 'gantt', zoom = null, critOnly = false, undo = [], redo = [], pid = null, lastLink = null, COLKEY = 'pcp-cols', shown = null;

  /* ---------- small helpers ---------- */
  function h(tag, attrs, html) { var e = document.createElement(tag); if (attrs) for (var k in attrs) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); } if (html != null) e.innerHTML = html; return e; }
  function sv(tag, at, txt) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function money(v) { return (P.currency || '₹') + ' ' + Math.round(v).toLocaleString('en-IN'); }
  function uid() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var toastT = 0;
  function toast(msg, bad) { var t = app.querySelector('.pl-toast'); t.textContent = msg; t.className = 'pl-toast show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(function () { t.className = 'pl-toast'; }, 3200); }
  function unitWord() { return P.unit === 'h' ? 'hours' : 'working days'; }

  /* ---------- storage ---------- */
  function store() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function saveLocal() {
    try { var nd = new Date(), all = store(); all[pid] = { name: P.name, saved: nd.getFullYear() + '-' + ('0' + (nd.getMonth() + 1)).slice(-2) + '-' + ('0' + nd.getDate()).slice(-2) + 'T' + ('0' + nd.getHours()).slice(-2) + ':' + ('0' + nd.getMinutes()).slice(-2), data: P }; localStorage.setItem(KEY, JSON.stringify(all)); localStorage.setItem(CUR, pid); } catch (e) { /* private mode: keep going in memory */ }
  }
  var saveT = 0; function autosave() { clearTimeout(saveT); saveT = setTimeout(saveLocal, 400); }
  function blank() {
    var now = new Date(), d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    return { v: 1, name: 'New project', unit: 'd', start: C.ymd(d), cal: { work: [0, 1, 1, 1, 1, 1, 1], holidays: [] }, currency: '₹', resources: [], tasks: [{ id: uid(), lvl: 0, name: 'First task', dur: 5, pred: [], res: [], pc: 0 }] };
  }
  function load(p, id) { P = p; pid = id || ('p' + Date.now().toString(36)); undo = []; redo = []; sel = 0; zoom = null; fixIds(); recalc(); renderAll(); saveLocal(); }
  function fixIds() { var seen = {}; P.tasks.forEach(function (t) { if (!t.id || seen[t.id]) t.id = uid(); seen[t.id] = 1; t.pred = t.pred || []; t.res = t.res || []; }); P.resources = P.resources || []; P.cal = P.cal || { work: [0, 1, 1, 1, 1, 1, 1], holidays: [] }; }

  /* ---------- change tracking ---------- */
  function change(fn, keepRedo) {
    var before = JSON.stringify(P);
    fn();
    if (JSON.stringify(P) === before) return;
    undo.push(before); if (undo.length > 100) undo.shift(); if (!keepRedo) redo = [];
    recalc(); renderAll(); autosave();
  }
  function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(P)); P = JSON.parse(undo.pop()); recalc(); renderAll(); autosave(); }
  function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(P)); P = JSON.parse(redo.pop()); recalc(); renderAll(); autosave(); }
  function recalc() { S = C.schedule(P); if (sel >= P.tasks.length) sel = P.tasks.length - 1; if (sel < 0) sel = 0; }
  function rowOf() { var m = {}; P.tasks.forEach(function (t, i) { m[t.id] = i + 1; }); return m; }

  /* ---------- shell ---------- */
  app.innerHTML =
    '<div class="pl-bar" role="toolbar" aria-label="Project">' +
    '<div class="pl-grp"><button type="button" class="pl-b" data-a="menu" aria-haspopup="true" aria-expanded="false">Project ▾</button>' +
    '<div class="pl-menu" hidden><button type="button" data-a="new">New blank project</button><div class="pl-mh">Start from a template</div>' + TPL.list.map(function (t) { return '<button type="button" data-a="tpl" data-k="' + t.key + '"><b>' + esc(t.title) + '</b><span>' + esc(t.desc) + '</span></button>'; }).join('') +
    '<div class="pl-mh">Your projects in this browser</div><div class="pl-saved"></div><div class="pl-mh">Files</div><button type="button" data-a="savefile">Save project file</button><button type="button" data-a="openfile">Open project file</button><button type="button" data-a="delete" class="pl-danger">Delete this project from the browser</button></div></div>' +
    '<div class="pl-grp"><button type="button" class="pl-b" data-a="undo" title="Undo (Ctrl+Z)">Undo</button><button type="button" class="pl-b" data-a="redo" title="Redo (Ctrl+Y)">Redo</button></div>' +
    '<div class="pl-grp"><button type="button" class="pl-b pl-pri" data-a="add" title="Add a task below the selected one (Ctrl+Enter)">+ Task</button><button type="button" class="pl-b" data-a="ms">+ Milestone</button><button type="button" class="pl-b" data-a="out" title="Outdent (Alt+Shift+Left)">◂ Outdent</button><button type="button" class="pl-b" data-a="in" title="Indent under the task above (Alt+Shift+Right)">Indent ▸</button><button type="button" class="pl-b" data-a="up" title="Move up (Alt+Up)">↑</button><button type="button" class="pl-b" data-a="down" title="Move down (Alt+Down)">↓</button><button type="button" class="pl-b" data-a="del" title="Delete the selected task">Delete</button><button type="button" class="pl-b" data-a="paste" title="Paste task rows copied from Excel">Paste rows</button></div>' +
    '<div class="pl-grp" role="group" aria-label="Zoom"><button type="button" class="pl-b" data-z="0">Zoom in</button><button type="button" class="pl-b" data-z="1">Mid</button><button type="button" class="pl-b" data-z="2">Zoom out</button></div>' +
    '<div class="pl-grp"><label class="pl-chk"><input type="checkbox" data-a="crit"> Critical path only</label></div>' +
    '<div class="pl-grp"><button type="button" class="pl-b" data-a="base">Set baseline</button><button type="button" class="pl-b" data-a="lev">Level resources</button><button type="button" class="pl-b" data-a="print">Print or PDF</button></div>' +
    '</div>' +
    '<details class="pl-set"><summary>Project settings: name, start, calendar, status date</summary><div class="pl-setgrid"></div></details>' +
    '<div class="pl-sum" aria-live="polite"></div>' +
    '<div class="pl-tabs" role="tablist" aria-label="View"><button type="button" role="tab" data-v="gantt" aria-selected="true">Tasks and Gantt</button><button type="button" role="tab" data-v="res" aria-selected="false">Resources</button><button type="button" role="tab" data-v="load" aria-selected="false">Resource load</button><button type="button" role="tab" data-v="net" aria-selected="false">Network diagram</button><div class="pl-cols"><button type="button" class="pl-b" data-a="colmenu" aria-haspopup="true" aria-expanded="false">Columns ▾</button><div class="pl-colmenu" hidden></div></div></div>' +
    '<div class="pl-pastebox" hidden><label for="pl-pt">Paste rows copied from Excel or another plan. Columns are read from a header row (Task name, Duration, Predecessors, Resources, % complete, WBS or Outline level). Without a header row, the first column is the task name (after an optional ID column), followed by duration, predecessors and resources; date columns are skipped.</label><textarea id="pl-pt" rows="6" placeholder="Task name&#9;Duration&#9;Predecessors&#9;Resources"></textarea><div><button type="button" class="pl-b pl-pri" data-pp="add">Add the rows below task <span class="pl-ppat"></span></button> <button type="button" class="pl-b" data-pp="cancel">Cancel</button></div></div>' +
    '<div class="pl-view"></div><div class="pl-detail"></div>' +
    '<input type="file" accept=".json,application/json" class="pl-file" hidden><div class="pl-toast" role="status"></div><div class="pl-print" aria-hidden="true"></div>';
  var bar = app.querySelector('.pl-bar'), menu = app.querySelector('.pl-menu'), vw = app.querySelector('.pl-view');
  document.body.appendChild(app.querySelector('.pl-print')); /* printed on its own, outside the page layout */

  /* ---------- settings ---------- */
  function renderSettings() {
    var g = app.querySelector('.pl-setgrid'), w = P.cal.work, isH = P.unit === 'h';
    g.innerHTML = '<label>Project name<input data-s="name" value="' + esc(P.name) + '"></label>' +
      '<label>Plan in<select data-s="unit"><option value="d"' + (isH ? '' : ' selected') + '>Working days</option><option value="h"' + (isH ? ' selected' : '') + '>Hours, round the clock (shutdowns)</option></select></label>' +
      '<label>Project start<input data-s="start" type="' + (isH ? 'datetime-local' : 'date') + '" value="' + esc(isH ? P.start.slice(0, 16) : P.start.slice(0, 10)) + '"></label>' +
      '<label>Status date (for progress)<input data-s="status" type="date" value="' + esc(P.status || '') + '"></label>' +
      '<label>Currency<input data-s="currency" value="' + esc(P.currency || '₹') + '" maxlength="4" style="width:5em"></label>' +
      (isH ? '' : '<fieldset><legend>Working days</legend>' + C.DOW.map(function (d, i) { return '<label class="pl-chk"><input type="checkbox" data-w="' + i + '"' + (w[i] ? ' checked' : '') + '> ' + d + '</label>'; }).join('') + '</fieldset>' +
      '<label class="pl-wide">Holidays (dates, comma separated)<input data-s="hol" placeholder="2027-01-26, 2027-03-22" value="' + esc((P.cal.holidays || []).join(', ')) + '"></label>');
  }
  app.querySelector('.pl-set').addEventListener('change', function (ev) {
    var t = ev.target, k = t.dataset.s;
    change(function () {
      if (t.dataset.w != null) { P.cal.work[+t.dataset.w] = t.checked ? 1 : 0; if (!P.cal.work.some(Boolean)) { P.cal.work[+t.dataset.w] = 1; toast('Keep at least one working day.', true); } return; }
      if (k === 'name') P.name = t.value.trim() || 'Project';
      if (k === 'currency') P.currency = t.value.trim() || '₹';
      if (k === 'status') P.status = t.value || null;
      if (k === 'start' && t.value) P.start = P.unit === 'h' ? t.value.slice(0, 13) + ':00' : t.value;
      if (k === 'hol') { var bad = []; P.cal.holidays = t.value.split(/[,\s]+/).filter(function (x) { if (!x) return false; var d0 = C.parseYmd(x); if (!d0 || C.ymd(d0) !== x) { bad.push(x); return false; } return true; }).map(function (x) { return C.ymd(C.parseYmd(x)); }); if (bad.length) toast('Not a date: ' + bad.join(', ') + '. Use YYYY-MM-DD.', true); }
      if (k === 'unit' && t.value !== P.unit) {
        var toH = t.value === 'h', f = toH ? 24 : 1 / 24;
        P.tasks.forEach(function (x) { if (x.dur) x.dur = Math.max(1, Math.round(x.dur * f)); (x.pred || []).forEach(function (l) { l.lag = Math.round(l.lag * f); }); x.lvlDelay = 0; if (x.snet && !toH) x.snet = x.snet.slice(0, 10); ['as', 'af', 'cd'].forEach(function (k) { if (!x[k]) return; if (!toH) x[k] = x[k].slice(0, 10); else if (k === 'af' || (k === 'cd' && /^F|MFO/.test(x.ct || ''))) { var dd = C.parseYmd(x[k].slice(0, 10)); x[k] = C.ymd(new Date(dd.getTime() + DAY)) + 'T00:00'; } else x[k] = x[k].slice(0, 10) + 'T00:00'; }); });
        P.resources.forEach(function (r) { r.rate = Math.round((+r.rate || 0) / f * 100) / 100; });
        P.unit = t.value; P.start = toH ? P.start.slice(0, 10) + 'T08:00' : P.start.slice(0, 10); P.baseline = null; zoom = null;
        toast(toH ? 'Durations converted to hours (1 day = 24 h). Rates were converted too. The baseline was cleared.' : 'Durations converted to days. Rates were converted too. The baseline was cleared.');
      }
    });
  });

  /* ---------- summary strip ---------- */
  function renderSum() {
    var cal = S.cal, f = S.finish, crit = S.rows.filter(function (r) { return r.crit && !r.sum; }).length, b = P.baseline;
    var parts = ['<div><span>Finish</span><b>' + (f ? cal.finishText(f - 1 < 0 ? 0 : f - 1, f) : '-') + '</b></div>',
      '<div><span>Duration</span><b>' + f + ' ' + (P.unit === 'h' ? 'h' : 'working days') + '</b></div>',
      '<div><span>Cost</span><b>' + money(S.cost) + '</b></div>',
      '<div><span>Complete</span><b>' + Math.round(S.pc) + ' %</b></div>',
      '<div><span>Critical tasks</span><b>' + crit + '</b></div>'];
    if (b) { var v = f - b.finish; parts.push('<div><span>Against baseline (' + C.fmtDate(C.parseYmd(b.at)) + ')</span><b class="' + (v > 0 ? 'bad' : 'ok') + '">' + (v > 0 ? v + (P.unit === 'h' ? ' h late' : ' days late') : v < 0 ? (-v) + (P.unit === 'h' ? ' h early' : ' days early') : 'on time') + ', cost ' + (S.cost - b.cost >= 0 ? '+' : '−') + money(Math.abs(S.cost - b.cost)) + '</b></div>'); }
    var warn = [];
    if (S.overRes.length) warn.push('Overloaded: ' + S.overRes.map(esc).join(', ') + '. Use Level resources, or add people.');
    if (S.unknownRes.length) warn.push('Not on the Resources tab (no cost): ' + S.unknownRes.map(esc).join(', ') + '.');
    if (S.loops) warn.push('Some tasks are linked in a loop. Check the red tasks.');
    app.querySelector('.pl-sum').innerHTML = parts.join('') + (warn.length ? '<p class="pl-warn">' + warn.join(' ') + '</p>' : '');
    bar.querySelector('[data-a="base"]').textContent = P.baseline ? 'Update baseline' : 'Set baseline';
    bar.querySelector('[data-a="lev"]').textContent = P.tasks.some(function (t) { return t.lvlDelay; }) ? 'Clear leveling' : 'Level resources';
    bar.querySelector('[data-a="undo"]').disabled = !undo.length; bar.querySelector('[data-a="redo"]').disabled = !redo.length;
  }

  /* ---------- time scale ---------- */
  var ZD = [{ px: 30 / DAY, top: 'month', bot: 'day' }, { px: 9 / DAY, top: 'month', bot: 'week' }, { px: 2.4 / DAY, top: 'year', bot: 'month' }];
  var ZH = [{ px: 26 / 3600000, top: 'day', bot: 'hour' }, { px: 7 / 3600000, top: 'day', bot: 'h6' }, { px: 1.6 / 3600000, top: 'month', bot: 'day' }];
  function zlist() { return P.unit === 'h' ? ZH : ZD; }
  function autoZoom() { var span = S.finish * (P.unit === 'h' ? 1 : 1.4); if (P.unit === 'h') return span > 240 ? 2 : span > 60 ? 1 : 0; return span > 200 ? 2 : span > 45 ? 1 : 0; }
  var T0 = 0, T1 = 0, PX = 1;
  function scale() {
    if (zoom == null) zoom = autoZoom();
    var z = zlist()[zoom], cal = S.cal, s = cal.at(0).getTime(), e = S.finish ? cal.span(Math.max(0, S.finish - 1), S.finish)[1] : s + DAY;
    var pad = P.unit === 'h' ? 3 * 3600000 : 2 * DAY;
    T0 = s - pad; T1 = Math.max(e + (e - s) * 0.12 + 4 * pad, s + 20 * pad); PX = z.px;
    if (zoom === 2 && P.unit === 'd') { var d = new Date(T0); T0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
    return z;
  }
  function X(t) { return Math.round((t - T0) * PX); }
  function ticks(kind) {
    var out = [], d = new Date(T0), t;
    if (kind === 'day') { t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); for (; t < T1; t += DAY) out.push(t); }
    else if (kind === 'week') { t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); while (new Date(t).getUTCDay() !== 1) t += DAY; for (; t < T1; t += 7 * DAY) out.push(t); }
    else if (kind === 'month') { var y = d.getUTCFullYear(), m = d.getUTCMonth(); for (t = Date.UTC(y, m, 1); t < T1; t = Date.UTC(y, ++m, 1)) out.push(t); }
    else if (kind === 'year') { var yy = d.getUTCFullYear(); for (t = Date.UTC(yy, 0, 1); t < T1; t = Date.UTC(++yy, 0, 1)) out.push(t); }
    else if (kind === 'hour' || kind === 'h6') { var st = kind === 'hour' ? 1 : 6; t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours()); while (new Date(t).getUTCHours() % st) t += 3600000; for (; t < T1; t += st * 3600000) out.push(t); }
    return out;
  }
  function label(kind, t) {
    var d = new Date(t);
    if (kind === 'day') return P.unit === 'h' ? C.fmtDate(d) : String(d.getUTCDate());
    if (kind === 'week') return d.getUTCDate() + ' ' + C.MON[d.getUTCMonth()];
    if (kind === 'month') return C.MON[d.getUTCMonth()] + (P.unit === 'h' ? '' : ' ' + d.getUTCFullYear());
    if (kind === 'year') return String(d.getUTCFullYear());
    return String(d.getUTCHours()).padStart(2, '0') + ':00';
  }

  /* ---------- table + gantt ---------- */
  var COLS = [
    ['n', '#', 'fixed'], ['wbs', 'WBS', 0], ['name', 'Task name', 'fixed'], ['dur', 'Duration', 'fixed'], ['start', 'Start', 'fixed'], ['fin', 'Finish', 1],
    ['pred', 'Predecessors', 1], ['res', 'Resources', 1], ['pc', '% done', 0], ['as', 'Actual start', 0], ['af', 'Actual finish', 0], ['ct', 'Constraint', 0],
    ['bs', 'Baseline start', 0], ['bf', 'Baseline finish', 0], ['vf', 'Finish variance', 0], ['cost', 'Cost', 0], ['tf', 'Total float', 0], ['ff', 'Free float', 0]];
  var CTSHORT = { SNET: 'SNET', SNLT: 'SNLT', FNET: 'FNET', FNLT: 'FNLT', MSO: 'MSO', MFO: 'MFO' };
  function colsShown() {
    if (!shown) { try { shown = JSON.parse(localStorage.getItem(COLKEY)); } catch (e) { shown = null; } }
    if (!shown || typeof shown !== 'object') { shown = {}; COLS.forEach(function (c) { if (c[2] !== 'fixed') shown[c[0]] = !!c[2]; }); }
    return shown;
  }
  function colStyle() {
    var sh = colsShown(), css = COLS.filter(function (c) { return c[2] !== 'fixed' && !sh[c[0]]; }).map(function (c) { return '#pl-app .c-' + c[0]; }).join(',');
    var st = document.getElementById('pl-colstyle'); if (!st) { st = document.createElement('style'); st.id = 'pl-colstyle'; document.head.appendChild(st); }
    st.textContent = css ? css + '{display:none}' : '';
  }
  function dateVal(v) { var d = typeof v === 'string' ? C.parseYmd(v) : null; return d ? (P.unit === 'h' ? C.fmtHour(d) : C.fmtDate(d)) : ''; }
  function visibleRows() { return S.rows.filter(function (r) { return !critOnly || r.crit; }); }
  function renderGantt() {
    var z = scale(), rows = visibleRows(), W = X(T1), H = rows.length * ROW, ro = rowOf(), cal = S.cal, u = P.unit === 'h' ? 'h' : 'days';
    colStyle();
    var wrap = h('div', { class: 'pl-split' });
    /* table */
    var tb = '<table class="pl-tbl"><thead><tr>' + COLS.map(function (c) { return '<th scope="col" class="c-' + c[0] + '">' + c[1] + (/^(dur|tf|ff|vf)$/.test(c[0]) ? '<small>' + u + '</small>' : c[0] === 'cost' ? '<small>' + esc(P.currency || '₹') + '</small>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      var t = P.tasks[r.i], cls = (r.i === sel ? 'sel ' : '') + (r.sum ? 'sum ' : '') + (r.crit && !r.sum ? 'crit ' : '') + (r.done ? 'done ' : '') + (r.warn.length ? 'warn ' : '');
      if (r.sum && r.ct !== 'SNET') r = Object.assign({}, r, { ct: null });
      var ctxt = r.ct ? C.CTYPES[r.ct] + ' ' + dateVal(r.ct === 'SNET' ? t.snet : t.cd) : '';
      var flags = (r.over ? '<i class="fl-over" title="A resource on this task is overloaded">!</i>' : '') + (r.ct ? '<i class="fl-con" title="' + esc(ctxt) + '">⚑</i>' : '') + (r.done ? '<i class="fl-done" title="Finished">✓</i>' : '') + (r.leveled ? '<i class="fl-lev" title="Delayed by resource leveling">≈</i>' : '') + (r.warn.length ? '<i class="fl-warn" title="' + esc(r.warn.join(' ')) + '">✕</i>' : '');
      var ro_ = function (x) { return '<span class="ro">' + x + '</span>'; };
      var cell = {
        n: '<button type="button" class="pl-rn" data-sel="' + r.i + '" aria-label="Select task ' + (r.i + 1) + '">' + (r.i + 1) + '</button>',
        wbs: ro_(r.wbs),
        name: '<div class="pl-nm" style="padding-left:' + (r.lvl * 16) + 'px">' + (r.sum ? '<span class="pl-tw">▾</span>' : '') + '<input data-f="name" aria-label="Task name" value="' + esc(t.name) + '">' + flags + '</div>',
        dur: r.sum || r.done ? ro_(r.dur) : '<input data-f="dur" aria-label="Duration" value="' + r.dur + '">',
        start: r.sum || r.started ? ro_(cal.startText(r.es)) : '<input data-f="start" aria-label="Start" value="' + esc(cal.startText(r.es)) + '" title="Type a date to set start no earlier than">',
        fin: ro_(cal.finishText(r.es, r.ef)),
        pred: '<input data-f="pred" aria-label="Predecessors" value="' + esc(C.fmtPred(t.pred || [], ro, cal)) + '">',
        res: r.sum ? '' : '<input data-f="res" aria-label="Resources" value="' + esc((t.res || []).map(function (a) { return a.name + (a.u !== 1 ? '[' + a.u + ']' : ''); }).join(', ')) + '">',
        pc: r.sum || r.done ? ro_(Math.round(r.pc)) : '<input data-f="pc" type="number" min="0" max="100" step="5" aria-label="Percent complete" value="' + Math.round(r.pc) + '">',
        as: r.sum ? '' : '<input data-f="as" aria-label="Actual start" value="' + esc(dateVal(t.as)) + '" placeholder="NA">',
        af: r.sum ? '' : '<input data-f="af" aria-label="Actual finish" value="' + esc(dateVal(t.as ? t.af : null)) + '" placeholder="NA">',
        ct: ro_(r.ct ? '<abbr title="' + esc(ctxt) + '">' + CTSHORT[r.ct] + '</abbr> ' + dateVal(r.ct === 'SNET' ? t.snet : t.cd) : ''),
        bs: ro_(r.base ? cal.startText(r.base.es) : ''),
        bf: ro_(r.base ? cal.finishText(r.base.es, r.base.ef) : ''),
        vf: ro_(r.varF == null ? '' : (r.varF > 0 ? '+' : '') + r.varF),
        cost: ro_(Math.round(r.cost).toLocaleString('en-IN')),
        tf: ro_(r.tf == null ? '' : r.tf),
        ff: ro_(r.ff == null ? '' : r.ff)
      };
      tb += '<tr class="' + cls + '" data-i="' + r.i + '">' + COLS.map(function (c) { return '<td class="c-' + c[0] + '">' + cell[c[0]] + '</td>'; }).join('') + '</tr>';
    });
    tb += '</tbody></table>';
    var left = h('div', { class: 'pl-left' }, tb);
    /* gantt */
    var right = h('div', { class: 'pl-right' });
    var head = sv('svg', { class: 'pl-gh', width: W, height: HEAD, 'aria-hidden': 'true' });
    var g = sv('svg', { class: 'pl-gb', width: W, height: Math.max(H, ROW), role: 'img', 'aria-label': 'Gantt chart of ' + rows.length + ' tasks' });
    /* off days and grid */
    if (P.unit === 'd' && zoom < 2) ticks('day').forEach(function (t) { if (!cal.isWork(t)) g.appendChild(sv('rect', { x: X(t), y: 0, width: Math.max(1, X(t + DAY) - X(t)), height: H, class: 'off' })); });
    ticks(z.bot).forEach(function (t, i, a) {
      var x = X(t); head.appendChild(sv('line', { x1: x, x2: x, y1: 22, y2: HEAD, class: 'tk' }));
      var nx = i + 1 < a.length ? X(a[i + 1]) : x + 30; if (nx - x > 14) head.appendChild(sv('text', { x: x + 3, y: 38, class: 'tl' }, label(z.bot, t)));
      g.appendChild(sv('line', { x1: x, x2: x, y1: 0, y2: H, class: 'gl' }));
    });
    ticks(z.top).forEach(function (t) { var x = X(t); head.appendChild(sv('line', { x1: x, x2: x, y1: 0, y2: 22, class: 'tk' })); head.appendChild(sv('text', { x: Math.max(x, 0) + 4, y: 15, class: 'tt' }, label(z.top, t))); });
    head.appendChild(sv('line', { x1: 0, x2: W, y1: 22, y2: 22, class: 'tk' }));
    rows.forEach(function (r, k) { if (r.i === sel) g.appendChild(sv('rect', { x: 0, y: k * ROW, width: W, height: ROW, class: 'selrow' })); });
    /* today and status lines */
    var now = Date.now(); if (now > T0 && now < T1) g.appendChild(sv('line', { x1: X(now), x2: X(now), y1: 0, y2: H, class: 'today' }));
    if (S.statusIdx != null) { var sx = X(cal.at(S.statusIdx).getTime()); g.appendChild(sv('line', { x1: sx, x2: sx, y1: 0, y2: H, class: 'status' })); }
    var lk = sv('g', { class: 'links' }); g.appendChild(lk);
    /* bars */
    var pos = {}, idOf = {}; S.rows.forEach(function (x) { idOf[x.id] = x.i; });
    rows.forEach(function (r, k) {
      var y = k * ROW, sp = cal.span(r.es, r.ef), x1 = X(sp[0]), x2 = Math.max(X(sp[1]), x1 + (r.milestone ? 0 : 2)), t = P.tasks[r.i];
      pos[r.i] = { x1: x1, x2: x2, y: y + ROW / 2, ms: r.milestone };
      if (r.base) { var bs = cal.span(r.base.es, r.base.ef); g.appendChild(sv('rect', { x: X(bs[0]), y: y + 21, width: Math.max(2, X(bs[1]) - X(bs[0])), height: 4, class: 'base' })); }
      if (r.sum) {
        g.appendChild(sv('path', { d: 'M' + x1 + ' ' + (y + 9) + 'H' + x2 + 'V' + (y + 19) + 'l-5 -4H' + (x1 + 5) + 'l-5 4Z', class: 'sumbar' + (r.crit && critOnly ? ' crit' : '') }));
      } else if (r.milestone) {
        var cx = x1, cy = y + ROW / 2; g.appendChild(sv('path', { d: 'M' + cx + ' ' + (cy - 7) + 'l7 7l-7 7l-7 -7Z', class: 'ms' + (r.crit ? ' crit' : ''), 'data-i': r.i }));
        g.appendChild(sv('text', { x: cx + 10, y: cy + 4, class: 'bl' }, cal.startText(r.es)));
      } else {
        var cls = 'bar' + (r.crit ? ' crit' : '') + (r.over ? ' over' : '') + (r.done ? ' done' : '');
        g.appendChild(sv('rect', { x: x1, y: y + 7, width: x2 - x1, height: 14, rx: 3, class: cls, 'data-i': r.i }));
        if (r.pc > 0) g.appendChild(sv('rect', { x: x1, y: y + 12, width: Math.max(1, (x2 - x1) * r.pc / 100), height: 4, class: 'prog' }));
        if (r.tf > 0 && !r.done) { var fe = cal.span(r.ef, r.ef + r.tf)[1]; g.appendChild(sv('line', { x1: x2, x2: X(fe), y1: y + 24, y2: y + 24, class: 'float' })); }
        if (x2 - x1 >= 12) g.appendChild(sv('rect', { x: x2 - 5, y: y + 7, width: 7, height: 14, class: 'rh', 'data-i': r.i, 'data-h': 'size' }));
        g.appendChild(sv('circle', { cx: x2 + 8, cy: y + 14, r: 4, class: 'lh', 'data-i': r.i, 'data-h': 'link' }));
        var lab = (t.res || []).map(function (a) { return a.name + (a.u !== 1 ? '[' + a.u + ']' : ''); }).join(', ');
        if (lab) g.appendChild(sv('text', { x: x2 + 16, y: y + 19, class: 'bl' }, lab));
      }
      if (r.warn.length) g.appendChild(sv('text', { x: x1 - 12, y: y + 19, class: 'bw' }, '✕'));
    });
    /* links */
    rows.forEach(function (r) {
      (P.tasks[r.i].pred || []).forEach(function (l) {
        var a = pos[idOf[l.id]], b = pos[r.i]; if (!a || !b) return;
        var fromEnd = l.type === 'FS' || l.type === 'FF', toEnd = l.type === 'FF' || l.type === 'SF';
        var ax = fromEnd ? a.x2 : a.x1, bx = toEnd ? b.x2 : b.x1, ay = a.y, by = b.y, d;
        var crit = S.rows[r.i].crit && S.rows[idOf[l.id]].crit;
        if (!toEnd && bx - 6 >= ax + 6) d = 'M' + ax + ' ' + ay + 'H' + (bx - 6 > ax + 8 ? ax + 8 : ax + 4) + 'V' + by + 'H' + (bx - 1);
        else if (toEnd) d = 'M' + ax + ' ' + ay + 'H' + (Math.max(ax, bx) + 10) + 'V' + by + 'H' + (bx + 1);
        else d = 'M' + ax + ' ' + ay + 'H' + (ax + 8) + 'V' + (by - (by > ay ? 11 : -11)) + 'H' + (bx - 10) + 'V' + by + 'H' + (bx - 1);
        lk.appendChild(sv('path', { d: d, class: 'lk' + (crit ? ' crit' : ''), 'marker-end': 'url(#pl-arrow' + (crit ? 'c' : '') + ')' }));
      });
    });
    var defs = sv('defs', {});
    defs.innerHTML = '<marker id="pl-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="ah"/></marker><marker id="pl-arrowc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="ah crit"/></marker>';
    g.insertBefore(defs, g.firstChild);
    var gh = h('div', { class: 'pl-ghw' }); gh.appendChild(head); right.appendChild(gh); right.appendChild(g);
    wrap.appendChild(left); wrap.appendChild(right);
    var old = vw.querySelector('.pl-split'), sx2 = old ? old.scrollLeft : null, sy = old ? old.scrollTop : 0;
    vw.innerHTML = ''; vw.appendChild(wrap);
    wrap.scrollTop = sy;
    if (sx2 != null) wrap.scrollLeft = sx2;
    if (!rows.length) vw.insertAdjacentHTML('beforeend', '<p class="pl-empty">No tasks to show.</p>');
    bindGantt(g, rows);
  }

  /* ---------- editing the grid ---------- */
  vw.addEventListener('change', function (ev) { setTimeout(function () { gridChange(ev); }, 0); });
  function gridChange(ev) {
    var inp = ev.target, tr = inp.closest('tr[data-i]'); if (!tr || !inp.dataset.f) return;
    var i = +tr.dataset.i, f = inp.dataset.f, v = inp.value, t = P.tasks[i], cal = S.cal;
    if (view !== 'gantt') return;
    if (f === 'dur') { var d = C.parseDur(v, cal); if (d == null) { inp.value = inp.defaultValue; toast('Duration: type a whole number of ' + unitWord() + (P.unit === 'h' ? ' (or 2d for 48 h)' : ' (or 2w for weeks)') + '. 0 makes a milestone.', true); return; } }
    if (f === 'pred') {
      var pr = C.parsePred(v, cal), n = P.tasks.length, out = [];
      if (pr.bad.length) { inp.value = inp.defaultValue; toast('Could not read "' + pr.bad.join(', ') + '". Use row numbers, like 3, 5SS, 7FS+2.', true); return; }
      for (var k = 0; k < pr.links.length; k++) { var l = pr.links[k]; if (l.row < 1 || l.row > n || l.row === i + 1) { inp.value = inp.defaultValue; toast('Row ' + l.row + ' is not another task in this plan.', true); return; } out.push({ id: P.tasks[l.row - 1].id, type: l.type, lag: l.lag }); }
    }
    if ((f === 'as' || f === 'af') && v.trim()) {
      var dA = parseLoose(v); if (!dA) { inp.value = inp.defaultValue; toast('Type a date like 2027-01-15 or 15-Jan-27' + (P.unit === 'h' ? ' 14:00' : '') + '.', true); return; }
      if (dA < S.cal.at(0)) { inp.value = inp.defaultValue; toast('That is before the project start (' + S.cal.startText(0) + '). Move the project start first.', true); return; }
      var sA = f === 'as' ? dA : (t.as ? C.parseYmd(t.as) : S.cal.at(S.rows[i].es)), fA = f === 'af' ? dA : (t.af ? C.parseYmd(t.af) : null);
      if (fA && fA < sA) { inp.value = inp.defaultValue; toast('The actual finish cannot be before the actual start.', true); return; }
    }
    if (f === 'start' && v.trim()) { var dt = parseLoose(v); if (!dt) { inp.value = inp.defaultValue; toast('Start: type a date like 2027-01-15 or 15-Jan-27' + (P.unit === 'h' ? ' 14:00' : '') + '.', true); return; } }
    change(function () {
      if (f === 'name') t.name = v;
      else if (f === 'dur') t.dur = C.parseDur(v, cal);
      else if (f === 'pred') t.pred = out;
      else if (f === 'res') {
        var pr2 = C.parseRes(v); t.res = pr2.list; if (pr2.bad.length) setTimeout(function () { toast('Could not read "' + pr2.bad.join(', ') + '". Use a name and optional units, like Fitter[2].', true); }, 0);
        pr2.list.forEach(function (a) { if (!P.resources.some(function (r) { return r.name.toLowerCase() === a.name.toLowerCase(); })) P.resources.push({ name: a.name, rate: 0, max: 1, perUse: 0 }); });
      }
      else if (f === 'pc') t.pc = Math.max(0, Math.min(100, +v || 0));
      else if (f === 'start') { t.lvlDelay = 0; if (!v.trim()) t.snet = null; else { if (t.ct && t.ct !== 'SNET') { var oc = C.CTYPES[t.ct].toLowerCase(); setTimeout(function () { toast('The ' + oc + ' constraint was replaced by start no earlier than.'); }, 0); } t.snet = stamp(parseLoose(v)); t.ct = null; t.cd = null; } }
      else if (f === 'as') { if (!v.trim()) { t.as = null; t.af = null; } else t.as = stamp(parseLoose(v)); t.lvlDelay = 0; }
      else if (f === 'af') { if (!v.trim()) { t.af = null; if (t.pc >= 100) t.pc = 90; } else { if (!t.as) t.as = stamp(S.cal.at(S.rows[i].es)); t.af = stamp(parseLoose(v)); t.pc = 100; } }
    });
    if (f === 'res') { var nw = (C.parseRes(v).list || []).filter(function (a) { return P.resources.some(function (r) { return r.name.toLowerCase() === a.name.toLowerCase() && !r.rate; }); }); if (nw.length) toast('Set rates for ' + nw.map(function (a) { return a.name; }).join(', ') + ' on the Resources tab.'); }
  }
  function stamp(d) { return P.unit === 'h' ? C.ymd(d) + 'T' + String(d.getUTCHours()).padStart(2, '0') + ':00' : C.ymd(d); }
  function parseLoose(s) {
    s = s.trim(); var d = C.parseYmd(s); if (d) return d;
    var m = /^(\d{1,2})[-\/ ]([A-Za-z]{3}|\d{1,2})[-\/ ](\d{2,4})(?:\s+(\d{1,2})(?::(\d{2}))?)?$/.exec(s);
    if (!m) { m = /^(\d{1,2})[-\/ ]([A-Za-z]{3})(?:\s+(\d{1,2}):(\d{2}))$/.exec(s); if (m) { var y0 = S.cal.at(0).getUTCFullYear(); var mi0 = C.MON.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()); if (mi0 < 0) return null; return new Date(Date.UTC(y0, mi0, +m[1], +m[3])); } return null; }
    var mo = /\d/.test(m[2]) ? +m[2] - 1 : C.MON.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()); if (mo < 0 || mo > 11) return null;
    var y = +m[3]; if (y < 100) y += 2000;
    var r = new Date(Date.UTC(y, mo, +m[1], +(m[4] || 0))); return r.getUTCDate() === +m[1] ? r : null;
  }
  function focusCell(i, f) { var e = vw.querySelector('tr[data-i="' + i + '"] [data-f="' + f + '"]'); if (e && document.activeElement !== e) { try { e.focus({ preventScroll: true }); } catch (x) { e.focus(); } } }
  vw.addEventListener('focusin', function (ev) { var tr = ev.target.closest('tr[data-i]'); if (tr && view === 'gantt' && +tr.dataset.i !== sel) { sel = +tr.dataset.i; markSel(); } });
  vw.addEventListener('click', function (ev) { var b = ev.target.closest('[data-sel]'); if (b) { sel = +b.dataset.sel; markSel(); } });
  vw.addEventListener('keydown', function (ev) {
    var inp = ev.target; if (!inp.dataset || !inp.dataset.f || view !== 'gantt') return;
    var tr = inp.closest('tr[data-i]'); if (!tr) return;
    if (ev.key === 'Enter' && !ev.ctrlKey) {
      ev.preventDefault(); var f = inp.dataset.f, nx = tr.nextElementSibling, ni = nx ? nx.dataset.i : null;
      var go = ni != null ? vw.querySelector('tr[data-i="' + ni + '"] [data-f="' + f + '"]') : null;
      if (go) go.focus(); else inp.blur();
    }
    if (ev.key === 'Escape') { inp.blur(); }
  });
  function markSel() {
    vw.querySelectorAll('tr.sel').forEach(function (r) { r.classList.remove('sel'); });
    var tr = vw.querySelector('tr[data-i="' + sel + '"]'); if (tr) tr.classList.add('sel');
    var g = vw.querySelector('.pl-gb'); if (g) { var old = g.querySelector('.selrow'); if (old) old.remove(); var rows = visibleRows(), k = rows.findIndex(function (r) { return r.i === sel; }); if (k >= 0) { var rc = sv('rect', { x: 0, y: k * ROW, width: g.getAttribute('width'), height: ROW, class: 'selrow' }); g.insertBefore(rc, g.querySelector('.links')); } }
    renderDetail();
    if (!pbox.hidden) pbox.querySelector('.pl-ppat').textContent = String(sel + 1);
  }

  /* ---------- dragging bars ---------- */
  function bindGantt(g, rows) {
    var drag = null;
    function rowAt(y) { var k = Math.floor(y / ROW); return rows[k] ? rows[k].i : -1; }
    function pt(ev) { var r = g.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    g.addEventListener('pointerdown', function (ev) {
      var tgt = ev.target, i = tgt.getAttribute && tgt.getAttribute('data-i'); if (i == null) { var yy = pt(ev).y, ri = rowAt(yy); if (ri >= 0) { sel = ri; markSel(); } return; }
      i = +i; sel = i; markSel();
      var r = S.rows[i]; if (r.sum) return;
      var mode = tgt.getAttribute('data-h') || 'move';
      if (mode === 'move' && r.milestone) mode = 'move';
      drag = { i: i, mode: mode, x0: pt(ev).x, y0: pt(ev).y, es: r.es, dur: r.dur, moved: false, ghost: null };
      try { g.setPointerCapture(ev.pointerId); } catch (e) {}
      ev.preventDefault();
    });
    g.addEventListener('pointermove', function (ev) {
      if (!drag) return; var p = pt(ev), dx = p.x - drag.x0; if (Math.abs(dx) > 3 || Math.abs(p.y - drag.y0) > 3) drag.moved = true; if (!drag.moved) return;
      var cal = S.cal, r = S.rows[drag.i], sp = cal.span(r.es, r.ef), x1 = X(sp[0]), x2 = X(sp[1]), k = rows.findIndex(function (q) { return q.i === drag.i; }), y = k * ROW;
      if (!drag.ghost) { drag.ghost = sv(drag.mode === 'link' ? 'line' : 'rect', { class: drag.mode === 'link' ? 'glink' : 'ghost' }); g.appendChild(drag.ghost); }
      if (drag.mode === 'link') { drag.ghost.setAttribute('x1', x2 + 8); drag.ghost.setAttribute('y1', y + 14); drag.ghost.setAttribute('x2', p.x); drag.ghost.setAttribute('y2', p.y); return; }
      var nx1 = drag.mode === 'move' ? x1 + dx : x1, nx2 = drag.mode === 'move' ? x2 + dx : Math.max(x1 + 2, x2 + dx);
      drag.ghost.setAttribute('x', nx1); drag.ghost.setAttribute('y', y + 5); drag.ghost.setAttribute('width', Math.max(2, nx2 - nx1)); drag.ghost.setAttribute('height', 18);
    });
    function end(ev) {
      if (!drag) return; var d = drag; drag = null; if (d.ghost) d.ghost.remove(); if (!d.moved) return;
      var p = pt(ev), cal = S.cal, t = P.tasks[d.i], dx = p.x - d.x0, dt = dx / PX;
      if (d.mode === 'link') {
        var to = rowAt(p.y); if (to < 0 || to === d.i) return;
        if (S.st.ancestors(to).indexOf(d.i) >= 0 || S.st.ancestors(d.i).indexOf(to) >= 0) { toast('A task cannot be linked to its own summary.', true); return; }
        if ((P.tasks[to].pred || []).some(function (l) { return l.id === t.id; })) { toast('These tasks are already linked.'); return; }
        change(function () { P.tasks[to].pred = (P.tasks[to].pred || []).concat([{ id: t.id, type: 'FS', lag: 0 }]); });
        toast('Linked: task ' + (d.i + 1) + ' finishes before task ' + (to + 1) + ' starts.');
        return;
      }
      if (t.as) { toast('This task has an actual start date. Change it in the Actual start column.', true); return; }
      if (d.mode === 'move') {
        var newStart = cal.span(d.es, d.es + 1)[0] + dt, idx = cal.index(new Date(newStart - (P.unit === 'h' ? 1800000 : DAY / 2)));
        change(function () { t.lvlDelay = 0; t.snet = stamp(cal.at(idx)); t.ct = null; t.cd = null; });
        var r2 = S.rows[d.i]; if (r2.es > idx) toast('Moved, but its links keep it at ' + cal.startText(r2.es) + '.');
      } else {
        var endT = cal.span(d.es, d.es + d.dur)[1] + dt, eIdx = cal.index(new Date(endT - (P.unit === 'h' ? 1800000 : DAY / 2)));
        change(function () { t.dur = Math.max(1, eIdx - d.es); });
      }
    }
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', function () { if (drag && drag.ghost) drag.ghost.remove(); drag = null; });
  }

  /* ---------- task details ---------- */
  function renderDetail() {
    var box = app.querySelector('.pl-detail'); if ((view !== 'gantt' && view !== 'net') || !P.tasks.length) { box.innerHTML = ''; return; }
    var t = P.tasks[sel], r = S.rows[sel], cal = S.cal, ro = rowOf();
    var info = r.sum ? 'Group of ' + S.st.leaves(sel).length + ' tasks. Its dates come from the tasks inside it.' :
      'Early start ' + cal.startText(r.es) + ', late start ' + cal.startText(r.ls) + '. Total float ' + r.tf + ', free float ' + r.ff + ' ' + (P.unit === 'h' ? 'h' : 'days') + (r.crit ? '. <b class="bad">On the critical path</b>: any delay moves the project finish.' : '.');
    if (r.base) info += ' Baseline finish ' + cal.finishText(r.base.es, r.base.ef) + (r.varF ? ' (' + (r.varF > 0 ? r.varF : -r.varF) + (P.unit === 'h' ? ' h ' : ' days ') + (r.varF > 0 ? 'late' : 'early') + ')' : ' (on time)') + '.';
    if (r.planned != null && !r.sum) info += ' Planned by the status date: ' + Math.round(r.planned) + ' %; done: ' + Math.round(r.pc) + ' %' + (r.pc + 0.5 < r.planned ? ' <b class="bad">(behind)</b>' : '') + '.';
    box.innerHTML = '<h3>Task ' + (sel + 1) + ': ' + esc(t.name) + '</h3><p class="pl-info">' + info + '</p>' +
      '<div class="pl-dgrid">' +
      (r.sum ? '' : (function () {
        var it = P.unit === 'h' ? 'datetime-local' : 'date', cv = r.ct === 'SNET' ? t.snet : t.cd, iv = function (x) { return x ? (P.unit === 'h' ? x.slice(0, 16) : x.slice(0, 10)) : ''; };
        return '<label>Constraint<select data-d="ct"><option value="">As soon as possible</option>' + Object.keys(C.CTYPES).map(function (k) { return '<option value="' + k + '"' + (r.ct === k ? ' selected' : '') + '>' + C.CTYPES[k] + '</option>'; }).join('') + '</select></label>' +
          (r.ct ? '<label>Constraint date<input type="' + it + '" data-d="cd" value="' + esc(iv(cv)) + '"></label>' : '') +
          '<label>Actual start<input type="' + it + '" data-d="as" value="' + esc(iv(t.as)) + '"></label>' +
          '<label>Actual finish<input type="' + it + '" data-d="af" value="' + esc(iv(t.as ? t.af : null)) + '"' + (t.as ? '' : ' disabled title="Enter the actual start first"') + '></label>';
      })()) +
      '<label>Fixed cost (' + esc(P.currency || '₹') + ')<input type="number" min="0" step="any" data-d="fixed" value="' + (+t.fixed || '') + '"></label>' +
      '<label class="pl-wide">Notes<textarea data-d="note" rows="2">' + esc(t.note || '') + '</textarea></label></div>' +
      (t.pred && t.pred.length ? '<p class="pl-links">Links: ' + t.pred.map(function (l) { var nm = P.tasks[ro[l.id] - 1]; return nm ? '<span>' + ro[l.id] + ' ' + esc(nm.name) + ' <em>' + l.type + (l.lag ? (l.lag > 0 ? '+' : '') + l.lag : '') + '</em> <button type="button" data-unlink="' + esc(l.id) + '" aria-label="Remove link from task ' + ro[l.id] + '">×</button></span>' : ''; }).join('') + '</p>' : '');
  }
  app.querySelector('.pl-detail').addEventListener('change', function (ev) {
    var f = ev.target.dataset.d, t = P.tasks[sel], v = ev.target.value; if (!f) return;
    var dv = function (x) { return P.unit === 'h' ? x.slice(0, 13) + ':00' : x.slice(0, 10); }, r = S.rows[sel], cal = S.cal;
    if ((f === 'as' || f === 'af') && v) {
      var sA = f === 'as' ? C.parseYmd(dv(v)) : (t.as ? C.parseYmd(t.as) : null), fA = f === 'af' ? C.parseYmd(dv(v)) : (t.af ? C.parseYmd(t.af) : null);
      if (sA && fA && fA < sA) { toast('The actual finish cannot be before the actual start.', true); renderDetail(); return; }
      if ((sA && sA < cal.at(0)) || (fA && fA < cal.at(0))) { toast('That is before the project start (' + cal.startText(0) + '). Move the project start first.', true); renderDetail(); return; }
    }
    change(function () {
      if (f === 'ct') {
        var oldT = t.ct && t.ct !== 'SNET' ? t.ct : (t.snet ? 'SNET' : ''), wasFin = /^F|MFO/.test(oldT), isFin = /^F|MFO/.test(v), old = oldT && wasFin === isFin ? (t.ct && t.ct !== 'SNET' ? t.cd : t.snet) : null, def = old || stamp(isFin ? (P.unit === 'h' ? cal.at(r.ef) : cal.at(Math.max(r.es, r.ef - 1))) : cal.at(r.es));
        t.snet = null; t.ct = null; t.cd = null; t.lvlDelay = 0;
        if (v === 'SNET') t.snet = def; else if (v) { t.ct = v; t.cd = def; }
      }
      else if (f === 'cd') { if (!v) return; if (t.ct && t.ct !== 'SNET') t.cd = dv(v); else t.snet = dv(v); t.lvlDelay = 0; }
      else if (f === 'as') { if (!v) { t.as = null; t.af = null; } else t.as = dv(v); t.lvlDelay = 0; }
      else if (f === 'af') { if (!v) { t.af = null; if (t.pc >= 100) t.pc = 90; } else { t.af = dv(v); t.pc = 100; } }
      else if (f === 'fixed') t.fixed = Math.max(0, +v || 0); else if (f === 'note') t.note = v;
    });
  });
  app.querySelector('.pl-detail').addEventListener('click', function (ev) { var b = ev.target.closest('[data-unlink]'); if (!b) return; var id = b.dataset.unlink; change(function () { P.tasks[sel].pred = P.tasks[sel].pred.filter(function (l) { return l.id !== id; }); }); });

  /* ---------- resources ---------- */
  function renderRes() {
    var per = P.unit === 'h' ? 'hour' : 'day', used = {}, cost = {};
    S.rows.forEach(function (r) { if (r.sum) return; (P.tasks[r.i].res || []).forEach(function (a) { var k = a.name.toLowerCase(); used[k] = (used[k] || 0) + a.u * r.dur; }); });
    var html = '<div class="pl-restab"><table class="pl-tbl pl-rt"><thead><tr><th>Resource</th><th>Available (max units)</th><th>Rate per ' + per + ' (' + esc(P.currency || '₹') + ')</th><th>Cost per use</th><th>Work (' + (P.unit === 'h' ? 'hours' : 'days') + ')</th><th>Cost</th><th></th></tr></thead><tbody>';
    P.resources.forEach(function (r, i) {
      var k = r.name.toLowerCase(), w = used[k] || 0, c = 0;
      S.rows.forEach(function (x) { if (x.sum) return; (P.tasks[x.i].res || []).forEach(function (a) { if (a.name.toLowerCase() === k) c += (+r.rate || 0) * a.u * x.dur + (+r.perUse || 0); }); });
      cost[k] = c;
      html += '<tr data-r="' + i + '" class="' + (S.overRes.indexOf(r.name) >= 0 ? 'over' : '') + '"><td><input data-rf="name" aria-label="Resource name" value="' + esc(r.name) + '"></td><td><input data-rf="max" type="number" min="0" step="any" aria-label="Maximum units" value="' + (r.max == null ? 1 : r.max) + '"></td><td><input data-rf="rate" type="number" min="0" step="any" aria-label="Rate" value="' + (+r.rate || 0) + '"></td><td><input data-rf="perUse" type="number" min="0" step="any" aria-label="Cost per use" value="' + (+r.perUse || 0) + '"></td><td class="num">' + (+w.toFixed(1)) + '</td><td class="num">' + Math.round(c).toLocaleString('en-IN') + '</td><td><button type="button" class="pl-b" data-rdel="' + i + '" aria-label="Delete resource ' + esc(r.name) + '">Delete</button></td></tr>';
    });
    html += '</tbody></table></div><p><button type="button" class="pl-b pl-pri" data-radd>+ Resource</button></p><p class="pl-hint">A resource can be a person, a crew, a contractor or a machine such as a crane. "Available" is how many can work at once: 2 fitters means two tasks with one fitter each can run together. Assign them on the task list as <code>Fitter[2], Welder</code>. Renaming a resource here renames it on every task.</p>';
    vw.innerHTML = html;
  }
  vw.addEventListener('change', function (ev) { if (view === 'res') setTimeout(function () { resChange(ev); }, 0); });
  function resChange(ev) {
    if (view !== 'res') return; var inp = ev.target, tr = inp.closest('tr[data-r]'); if (!tr || !inp.dataset.rf) return;
    var i = +tr.dataset.r, f = inp.dataset.rf, v = inp.value, r = P.resources[i];
    if (f === 'name') {
      var nn = v.trim().replace(/[\[\],;]/g, ''); if (!nn) { toast('A resource needs a name.', true); renderRes(); return; }
      if (P.resources.some(function (x, j) { return j !== i && x.name.toLowerCase() === nn.toLowerCase(); })) { toast('There is already a resource called ' + nn + '.', true); renderRes(); return; }
      var old = r.name.toLowerCase();
      change(function () { r.name = nn; P.tasks.forEach(function (t) { (t.res || []).forEach(function (a) { if (a.name.toLowerCase() === old) a.name = nn; }); }); });
    } else change(function () { r[f] = Math.max(0, +v || 0); });
  }
  vw.addEventListener('click', function (ev) {
    if (view !== 'res') return;
    if (ev.target.closest('[data-radd]')) { change(function () { var n = 1; while (P.resources.some(function (r) { return r.name === 'Resource ' + n; })) n++; P.resources.push({ name: 'Resource ' + n, rate: 0, max: 1, perUse: 0 }); }); var ins = vw.querySelectorAll('[data-rf="name"]'); if (ins.length) { ins[ins.length - 1].focus(); ins[ins.length - 1].select(); } }
    var d = ev.target.closest('[data-rdel]');
    if (d) { var i = +d.dataset.rdel, nm = P.resources[i].name.toLowerCase(), n2 = P.tasks.filter(function (t) { return (t.res || []).some(function (a) { return a.name.toLowerCase() === nm; }); }).length;
      change(function () { P.resources.splice(i, 1); P.tasks.forEach(function (t) { t.res = (t.res || []).filter(function (a) { return a.name.toLowerCase() !== nm; }); }); });
      if (n2) toast('Removed from ' + n2 + ' task' + (n2 > 1 ? 's' : '') + '. Undo brings it back.'); }
  });

  /* ---------- resource load ---------- */
  function renderLoad() {
    var z = scale(), cal = S.cal, names = P.resources.map(function (r) { return r.name; }), RH = 64, W = X(T1);
    if (!names.length) { vw.innerHTML = '<p class="pl-empty">No resources yet. Add them on the Resources tab or type them on the task list.</p>'; return; }
    var wrap = h('div', { class: 'pl-split pl-loadv' }), left = h('div', { class: 'pl-left pl-ll' }), right = h('div', { class: 'pl-right' });
    left.innerHTML = '<div class="pl-llh">Resource</div>' + P.resources.map(function (r) { return '<div class="pl-llr' + (S.overRes.indexOf(r.name) >= 0 ? ' over' : '') + '" style="height:' + RH + 'px"><b>' + esc(r.name) + '</b><span>max ' + (r.max == null ? 1 : r.max) + '</span></div>'; }).join('');
    var head = sv('svg', { class: 'pl-gh', width: W, height: HEAD, 'aria-hidden': 'true' }), g = sv('svg', { class: 'pl-gb', width: W, height: names.length * RH, role: 'img', 'aria-label': 'Resource load over time' });
    ticks(z.bot).forEach(function (t, i, a) { var x = X(t); head.appendChild(sv('line', { x1: x, x2: x, y1: 22, y2: HEAD, class: 'tk' })); var nx = i + 1 < a.length ? X(a[i + 1]) : x + 30; if (nx - x > 14) head.appendChild(sv('text', { x: x + 3, y: 38, class: 'tl' }, label(z.bot, t))); g.appendChild(sv('line', { x1: x, x2: x, y1: 0, y2: names.length * RH, class: 'gl' })); });
    ticks(z.top).forEach(function (t) { var x = X(t); head.appendChild(sv('line', { x1: x, x2: x, y1: 0, y2: 22, class: 'tk' })); head.appendChild(sv('text', { x: Math.max(x, 0) + 4, y: 15, class: 'tt' }, label(z.top, t))); });
    P.resources.forEach(function (r, k) {
      var L = S.load[r.name.toLowerCase()] || [], mx = r.max == null ? 1 : +r.max, top = Math.max(mx, Math.max.apply(null, L.concat([0]))) || 1, y0 = (k + 1) * RH - 6, sc = (RH - 16) / top;
      g.appendChild(sv('line', { x1: 0, x2: W, y1: (k + 1) * RH, y2: (k + 1) * RH, class: 'gl' }));
      for (var t = 0; t < L.length; t++) {
        if (!L[t]) continue; var sp = cal.span(t, t + 1), hgt = L[t] * sc;
        g.appendChild(sv('rect', { x: X(sp[0]), y: y0 - hgt, width: Math.max(1, X(sp[1]) - X(sp[0]) - (zoom === 0 ? 1 : 0)), height: hgt, class: L[t] > mx + 1e-9 ? 'ld over' : 'ld' }));
      }
      g.appendChild(sv('line', { x1: 0, x2: W, y1: y0 - mx * sc, y2: y0 - mx * sc, class: 'mxl' }));
    });
    var gh = h('div', { class: 'pl-ghw' }); gh.appendChild(head); right.appendChild(gh); right.appendChild(g);
    wrap.appendChild(left); wrap.appendChild(right); vw.innerHTML = ''; vw.appendChild(wrap);
    vw.insertAdjacentHTML('beforeend', '<p class="pl-hint">Bars above the dashed line are overloads: more work than the resource can do at once. Level resources delays the later-starting tasks (those with more float first when two start together) until the loads fit.</p>');
  }

  /* ---------- render ---------- */
  function renderAll() {
    var ae = document.activeElement, keep = null;
    if (ae && vw.contains(ae)) { var tr0 = ae.closest('tr'); if (tr0) keep = { i: tr0.dataset.i, r: tr0.dataset.r, f: ae.dataset.f, rf: ae.dataset.rf, s: ae.selectionStart, e: ae.selectionEnd, type: ae.type }; }
    renderSettings(); renderSum();
    app.querySelectorAll('.pl-tabs [role="tab"]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.v === view); b.tabIndex = b.dataset.v === view ? 0 : -1; });
    app.querySelector('.pl-cols').hidden = view !== 'gantt';
    app.querySelector('.pl-colmenu').hidden = true;
    bar.querySelectorAll('[data-z]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.z === zoom); });
    if (view === 'gantt') renderGantt(); else if (view === 'res') renderRes(); else if (view === 'net') renderNet(); else renderLoad();
    bar.querySelectorAll('[data-z]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.z === zoom); });
    renderDetail();
    if (keep) {
      var q = keep.f ? 'tr[data-i="' + keep.i + '"] [data-f="' + keep.f + '"]' : keep.rf ? 'tr[data-r="' + keep.r + '"] [data-rf="' + keep.rf + '"]' : null, el = q && vw.querySelector(q);
      if (el) { try { el.focus({ preventScroll: true }); if (keep.s != null && keep.type === 'text') el.setSelectionRange(keep.s, keep.e); } catch (x) {} }
    }
  }

  /* ---------- paste rows from a spreadsheet ---------- */
  function tsv(text, sep) {
    var rows = [], row = [], cell = '', q = false, str = String(text || '').replace(/\r\n?/g, '\n');
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (q) { if (ch === '"') { if (str[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"' && cell === '') q = true; else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
    }
    row.push(cell); rows.push(row);
    return rows.filter(function (r) { return r.join('').trim(); }).map(function (r) { return r.map(function (c) { return c.replace(/\s*\n\s*/g, ' '); }); });
  }
  function isDate(v) { v = String(v || '').trim(); return !!v && /\d/.test(v) && !!parseLoose(v.replace(/^[A-Za-z]{3}\s+/, '').replace(/\s+\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?$/i, '')); }
  function importRows(text, at) {
    var sep = /\t/.test(text) ? '\t' : (/,/.test(text) ? ',' : '\t'), rows = tsv(text, sep);
    if (!rows.length) return 0;
    var ncol = Math.max.apply(null, rows.map(function (r) { return r.length; })), role = {}, hdr = rows[0].map(function (c) { return c.trim().toLowerCase(); });
    var test = { id: /^(id|#|s\.? ?no\.?|sr\.? ?no\.?|no\.?|task id|unique id)$/, wbs: /^(wbs|outline number)$/, ol: /^outline level$/, name: /^((task|activity) ?name|name|task|activity|activities|description|task description)$/, dur: /^dur(ation|\.)?\b/, pred: /^predecessors?$/, res: /^(resources?( names?)?|who|crew|assigned to)$/, pc: /^%|% ?complete|^progress$|^done$/ };
    hdr.forEach(function (c, k) { Object.keys(test).forEach(function (key) { if (role[key] == null && test[key].test(c)) role[key] = k; }); });
    var header = (role.name != null || role.dur != null) && !hdr.some(function (c) { return c && C.parseDur(c.replace(/\?/g, ''), S.cal) != null; });
    if (header) rows.shift();
    else {
      role = {};
      var col = 0, n = rows.length, vals = function (k) { return rows.map(function (r) { return (r[k] || '').trim(); }); };
      if (ncol > 1 && rows.every(function (r) { return /^\s*\d+\s*$/.test(r[0] || ''); })) { role.id = 0; col = 1; }
      role.name = col++;
      var durOk = function (k) { var ok = 0, m = 0; vals(k).forEach(function (v) { v = v.replace(/\?/g, ''); if (!v) return; m++; if (C.parseDur(v, S.cal) != null) ok++; }); return m && ok / m >= 0.6; };
      if (col < ncol && durOk(col)) role.dur = col++;
      for (; col < ncol; col++) {
        var v = vals(col), filled = v.filter(Boolean);
        if (!filled.length) continue;
        if (filled.every(isDate)) continue; /* start and finish dates are worked out, not copied */
        var predLike = filled.every(function (x) { return x.split(/[,;]/).every(function (part) { var m2 = /^\s*(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\s*\d+(\.\d+)?\s*[a-z]*)?\s*$/i.exec(part); return m2 && +m2[1] >= 1 && +m2[1] <= n; }); });
        if (role.pred == null && predLike) { role.pred = col; continue; }
        if (role.res == null && filled.some(function (x) { return /[A-Za-z]/.test(x); })) role.res = col;
      }
    }
    if (role.name == null) return 0;
    var made = [], idmap = {}, badD = 0, lostLinks = 0, badLinks = 0, badRes = 0, cal = S.cal;
    rows.forEach(function (r) {
      var raw = r[role.name] || '', name = raw.trim(); if (!name) return;
      var lvl;
      if (role.ol != null && +r[role.ol] >= 1) lvl = Math.min(6, (+r[role.ol] | 0) - 1);
      else if (role.wbs != null && r[role.wbs]) lvl = Math.min(6, Math.max(0, String(r[role.wbs]).trim().split('.').length - 1));
      else lvl = Math.min(6, Math.floor((raw.length - raw.replace(/^\s+/, '').length) / 2));
      var dTxt = role.dur != null ? (r[role.dur] || '').trim().replace(/\?/g, '') : '', d = dTxt ? C.parseDur(dTxt, cal) : null;
      if (dTxt && d == null) badD++;
      var rp = role.res != null ? C.parseRes((r[role.res] || '').replace(/\[\s*(\d+(?:\.\d+)?)\s*%\s*\]/g, function (m, x) { return '[' + (+x / 100) + ']'; })) : { list: [], bad: [] };
      badRes += rp.bad.length;
      var t = { id: uid(), lvl: lvl, name: name.slice(0, 200), dur: d == null ? (P.unit === 'h' ? 4 : 5) : d, pred: [], res: rp.list, pc: role.pc != null ? Math.max(0, Math.min(100, parseFloat(r[role.pc]) || 0)) : 0, _p: role.pred != null ? (r[role.pred] || '') : '' };
      made.push(t); idmap[role.id != null ? String(parseInt(r[role.id], 10)) : String(made.length)] = t.id;
    });
    if (!made.length) return 0;
    made.forEach(function (t) {
      var pr = C.parsePred(t._p, cal); delete t._p; badLinks += pr.bad.length;
      pr.links.forEach(function (l) { var id = idmap[String(l.row)]; if (id && id !== t.id) t.pred.push({ id: id, type: l.type, lag: l.lag }); else lostLinks++; });
    });
    change(function () {
      if (P.tasks.length === 1 && P.tasks[0].name === 'First task' && !(P.tasks[0].pred || []).length) { P.tasks = []; at = 0; }
      var base = at > 0 && S.rows[at - 1] && P.tasks[at - 1] ? P.tasks[at - 1].lvl + (S.rows[at - 1].sum ? 1 : 0) : 0;
      made.forEach(function (t) { t.lvl += base; });
      Array.prototype.splice.apply(P.tasks, [at, 0].concat(made));
      made.forEach(function (t) { t.res.forEach(function (a) { if (!P.resources.some(function (x) { return x.name.toLowerCase() === a.name.toLowerCase(); })) P.resources.push({ name: a.name, rate: 0, max: 1, perUse: 0 }); }); });
    });
    var pl = function (k, one, many) { return k + ' ' + (k === 1 ? one : many); };
    toast('Added ' + pl(made.length, 'task', 'tasks') + '.' + (role.pred != null ? ' Predecessor numbers were read as row numbers in the pasted list.' : '') +
      (badD ? ' ' + pl(badD, 'duration was', 'durations were') + ' not readable and set to ' + (P.unit === 'h' ? '4 h.' : '5 days.') : '') +
      (badLinks ? ' ' + pl(badLinks, 'predecessor entry', 'predecessor entries') + ' could not be read.' : '') +
      (lostLinks ? ' ' + pl(lostLinks, 'link pointed', 'links pointed') + ' outside the pasted rows and ' + (lostLinks === 1 ? 'was' : 'were') + ' left out.' : '') +
      (badRes ? ' ' + pl(badRes, 'resource entry', 'resource entries') + ' could not be read.' : ''));
    return made.length;
  }
  vw.addEventListener('paste', function (ev) {
    var inp = ev.target; if (view !== 'gantt' || !inp.dataset || inp.dataset.f !== 'name') return;
    var txt = (ev.clipboardData || window.clipboardData).getData('text'); if (!/\t|\n./.test(txt)) return;
    ev.preventDefault(); var tr = inp.closest('tr[data-i]'); importRows(txt, +tr.dataset.i + 1);
  });
  var pbox = app.querySelector('.pl-pastebox');
  pbox.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-pp]'); if (!b) return;
    if (b.dataset.pp === 'add') { var n = importRows(pbox.querySelector('textarea').value, P.tasks.length ? sel + 1 : 0); if (!n) { toast('Nothing to add: paste rows with at least a task name.', true); return; } pbox.querySelector('textarea').value = ''; }
    pbox.hidden = true;
  });

  /* ---------- network diagram ---------- */
  function renderNet() {
    var leaves = S.rows.filter(function (r) { return !r.sum && (!critOnly || r.crit); }), cal = S.cal, BW = 190, BH = 78, GX = 56, GY = 18, M = 16;
    if (!leaves.length) { vw.innerHTML = '<p class="pl-empty">No tasks to show.</p>'; return; }
    var inSet = {}; leaves.forEach(function (r) { inSet[r.i] = 1; });
    var seen = {}, E = [];
    S.edges.forEach(function (e) { if (!inSet[e.a] || !inSet[e.b]) return; var k = e.a + '>' + e.b; if (seen[k]) return; seen[k] = 1; E.push(e); });
    var rank = {}; leaves.forEach(function (r) { rank[r.i] = 0; });
    for (var it = 0; it < leaves.length + 1; it++) { var ch = false; E.forEach(function (e) { if (rank[e.b] < rank[e.a] + 1 && rank[e.a] + 1 <= leaves.length) { rank[e.b] = rank[e.a] + 1; ch = true; } }); if (!ch) break; }
    var cols = {}; leaves.forEach(function (r) { (cols[rank[r.i]] = cols[rank[r.i]] || []).push(r); });
    var pos = {}, maxRows = 0, nc = 0;
    Object.keys(cols).forEach(function (c) { cols[c].sort(function (a, b) { return a.es - b.es || a.i - b.i; }); cols[c].forEach(function (r, k) { pos[r.i] = { x: M + (+c) * (BW + GX), y: M + k * (BH + GY) }; }); maxRows = Math.max(maxRows, cols[c].length); nc = Math.max(nc, +c + 1); });
    var W = M * 2 + nc * (BW + GX) - GX, Hh = M * 2 + maxRows * (BH + GY) - GY, u = P.unit === 'h' ? 'h' : 'd';
    var svg = sv('svg', { class: 'pl-net', width: W, height: Hh, role: 'group', 'aria-label': 'Network diagram of ' + leaves.length + ' tasks' });
    var defs = sv('defs', {}); defs.innerHTML = '<marker id="pl-narrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="ah"/></marker><marker id="pl-narrowc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="ah crit"/></marker>'; svg.appendChild(defs);
    E.forEach(function (e) {
      var a = pos[e.a], b = pos[e.b]; if (!a || !b) return;
      var ra = S.rows[e.a], rb = S.rows[e.b], drv = e.type === 'FS' ? ra.ef + e.lag === rb.es : e.type === 'SS' ? ra.es + e.lag === rb.es : e.type === 'FF' ? ra.ef + e.lag === rb.ef : ra.es + e.lag === rb.ef;
      var crit = ra.crit && rb.crit && drv, ax = a.x + BW, ay = a.y + BH / 2, bx = b.x, by = b.y + BH / 2, mx = bx - GX / 2;
      var skip = rank[e.b] - rank[e.a] > 1, gy = Math.min(a.y, b.y) - GY / 2;
      var d = !(bx > ax) ? 'M' + ax + ' ' + ay + 'h10V' + (Math.max(ay, by) + BH / 2 + GY / 2) + 'H' + (bx - 10) + 'V' + by + 'H' + (bx - 1)
        : skip ? 'M' + ax + ' ' + ay + 'h' + (GX / 4) + 'V' + gy + 'H' + mx + 'V' + by + 'H' + (bx - 1)
        : 'M' + ax + ' ' + ay + 'H' + mx + 'V' + by + 'H' + (bx - 1);
      svg.appendChild(sv('path', { d: d, class: 'lk' + (crit ? ' crit' : ''), 'marker-end': 'url(#pl-narrow' + (crit ? 'c' : '') + ')' }));
      if (e.type !== 'FS' || e.lag) svg.appendChild(sv('text', { x: mx + 3, y: by - 4, class: 'nl' }, e.type + (e.lag ? (e.lag > 0 ? '+' : '') + e.lag : '')));
    });
    leaves.forEach(function (r) {
      var p = pos[r.i], t = P.tasks[r.i], nm = (r.i + 1) + '  ' + t.name; if (nm.length > 27) nm = nm.slice(0, 26) + '…';
      var g = sv('g', { class: 'nb' + (r.crit ? ' crit' : '') + (r.done ? ' done' : '') + (r.i === sel ? ' sel' : '') + (r.milestone ? ' ms' : ''), transform: 'translate(' + p.x + ' ' + p.y + ')', tabindex: '0', role: 'button', 'data-i': r.i, 'aria-label': 'Task ' + (r.i + 1) + ', ' + t.name + ', ' + cal.startText(r.es) + ' to ' + cal.finishText(r.es, r.ef) + (r.crit ? ', critical' : '') });
      g.appendChild(sv('rect', { width: BW, height: BH, rx: r.milestone ? 14 : 4 }));
      g.appendChild(sv('text', { x: 8, y: 17, class: 'nt' }, nm));
      g.appendChild(sv('line', { x1: 0, x2: BW, y1: 24, y2: 24 }));
      g.appendChild(sv('text', { x: 8, y: 41 }, 'Start ' + cal.startText(r.es)));
      g.appendChild(sv('text', { x: 8, y: 56 }, 'Finish ' + cal.finishText(r.es, r.ef)));
      g.appendChild(sv('text', { x: 8, y: 71 }, (r.milestone ? 'Milestone' : 'Duration ' + r.dur + ' ' + u) + (r.done ? '' : ' · Float ' + r.tf) + (r.done ? ' · done' : r.pc ? ' · ' + Math.round(r.pc) + ' %' : '')));
      svg.appendChild(g);
    });
    var old = vw.querySelector('.pl-netw'), sl = old ? old.scrollLeft : 0, st0 = old ? old.scrollTop : 0;
    var wrap = h('div', { class: 'pl-netw' }); wrap.appendChild(svg); vw.innerHTML = ''; vw.appendChild(wrap); wrap.scrollLeft = sl; wrap.scrollTop = st0;
    vw.insertAdjacentHTML('beforeend', '<p class="pl-hint">Each box is a task, placed after the tasks it waits for. Red boxes and arrows are the critical path. Click a box (or press Enter) to see its details; double-click (or Shift+Enter) to find it on the Gantt chart. Groups are not shown here: their tasks are.</p>');
    function pick(g, toGantt) { sel = +g.getAttribute('data-i'); if (toGantt) { view = 'gantt'; renderAll(); var tr = vw.querySelector('tr[data-i="' + sel + '"]'); if (tr) tr.scrollIntoView({ block: 'center' }); } else { renderAll(); var ng = vw.querySelector('.nb[data-i="' + sel + '"]'); if (ng) ng.focus(); } }
    svg.addEventListener('click', function (ev) { var g = ev.target.closest('.nb'); if (g) pick(g, false); });
    svg.addEventListener('dblclick', function (ev) { var g = ev.target.closest('.nb'); if (g) pick(g, true); });
    svg.addEventListener('keydown', function (ev) { var g = ev.target.closest('.nb'); if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); pick(g, ev.key === 'Enter' && ev.shiftKey); } });
  }

  /* ---------- toolbar actions ---------- */
  function insertAt(i, task) { P.tasks.splice(i, 0, task); }
  function blockEnd(i) { var lv = P.tasks[i].lvl, j = i + 1; while (j < P.tasks.length && P.tasks[j].lvl > lv) j++; return j; }
  var ACT = {
    add: function (ms) {
      var i = P.tasks.length ? sel : -1, lv = i >= 0 ? (S.rows[i].sum ? P.tasks[i].lvl + 1 : P.tasks[i].lvl) : 0, at = i >= 0 ? i + 1 : 0;
      var t = { id: uid(), lvl: lv, name: ms ? 'Milestone' : 'New task', dur: ms ? 0 : (P.unit === 'h' ? 4 : 5), pred: [], res: [], pc: 0 };
      change(function () { insertAt(at, t); }); sel = at; markSel(); focusCell(at, 'name'); var e = vw.querySelector('tr[data-i="' + at + '"] [data-f="name"]'); if (e) e.select();
    },
    del: function () {
      if (!P.tasks.length) return; var i = sel, end = blockEnd(i), n = end - i;
      if (n > 1 && !confirm('Delete "' + P.tasks[i].name + '" and the ' + (n - 1) + ' tasks inside it?')) return;
      var ids = P.tasks.slice(i, end).map(function (t) { return t.id; });
      change(function () { P.tasks.splice(i, n); P.tasks.forEach(function (t) { t.pred = (t.pred || []).filter(function (l) { return ids.indexOf(l.id) < 0; }); }); if (!P.tasks.length) P.tasks.push({ id: uid(), lvl: 0, name: 'New task', dur: 5, pred: [], res: [], pc: 0 }); });
    },
    in: function () { var i = sel; if (i === 0) { toast('The first task cannot be indented.'); return; } var prev = P.tasks[i - 1].lvl; if (P.tasks[i].lvl > prev) { toast('Already as far in as it can go.'); return; } var end = blockEnd(i); change(function () { for (var k = i; k < end; k++) P.tasks[k].lvl++; }); },
    out: function () { var i = sel; if (!P.tasks[i].lvl) { toast('Already at the top level.'); return; } var end = blockEnd(i); change(function () { for (var k = i; k < end; k++) P.tasks[k].lvl--; }); },
    up: function () {
      var i = sel, lv = P.tasks[i].lvl, end = blockEnd(i), j = i - 1; while (j >= 0 && P.tasks[j].lvl > lv) j--; if (j < 0 || P.tasks[j].lvl < lv) return;
      change(function () { var blk = P.tasks.splice(i, end - i); Array.prototype.splice.apply(P.tasks, [j, 0].concat(blk)); }); sel = j; markSel();
    },
    down: function () {
      var i = sel, lv = P.tasks[i].lvl, end = blockEnd(i); if (end >= P.tasks.length || P.tasks[end].lvl !== lv) return; var end2 = blockEnd(end);
      change(function () { var blk = P.tasks.splice(i, end - i); Array.prototype.splice.apply(P.tasks, [i + (end2 - end), 0].concat(blk)); }); sel = i + (end2 - end); markSel();
    },
    base: function () { change(function () { C.setBaseline(P); }); toast('Baseline saved. Grey bars under the tasks show it.'); },
    lev: function () {
      if (P.tasks.some(function (t) { return t.lvlDelay; })) { change(function () { P.tasks.forEach(function (t) { t.lvlDelay = 0; }); }); toast('Leveling cleared.'); return; }
      var before = S.finish, res;
      change(function () { res = C.level(P); });
      if (!res || !res.moved) toast(S.overRes.length ? 'Some loads cannot fit: a task needs more of a resource than is available. Raise its maximum.' : 'No overloads to fix.');
      else toast(res.moved + ' task' + (res.moved > 1 ? 's' : '') + ' delayed. Finish moved by ' + (S.finish - before) + ' ' + (P.unit === 'h' ? 'h' : 'working days') + '.' + (S.overRes.length ? ' Some loads still cannot fit.' : ''));
    },
    print: function () { buildPrint(); window.print(); },
    paste: function () { pbox.hidden = !pbox.hidden; if (!pbox.hidden) { pbox.querySelector('.pl-ppat').textContent = P.tasks.length ? String(sel + 1) : ''; pbox.querySelector('textarea').focus(); } },
    undo: doUndo, redo: doRedo
  };
  bar.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.z != null) { zoom = +b.dataset.z; renderAll(); return; }
    var a = b.dataset.a; if (!a) return;
    if (a === 'menu') { var open = menu.hidden; menu.hidden = !open; b.setAttribute('aria-expanded', open); if (open) { fillSaved(); var f = menu.querySelector('button'); if (f) f.focus(); } return; }
    if (menu.contains(b)) { menu.hidden = true; bar.querySelector('[data-a="menu"]').setAttribute('aria-expanded', 'false'); return menuAct(a, b); }
    if (a === 'ms') return ACT.add(true);
    if (ACT[a]) ACT[a]();
  });
  bar.addEventListener('change', function (ev) { if (ev.target.dataset.a === 'crit') { critOnly = ev.target.checked; renderAll(); } });
  app.querySelector('.pl-tabs').addEventListener('click', function (ev) { var b = ev.target.closest('[role="tab"]'); if (b) { view = b.dataset.v; renderAll(); } });
  app.querySelector('.pl-tabs').addEventListener('keydown', function (ev) { var tabs = [].slice.call(app.querySelectorAll('.pl-tabs [role="tab"]')), k = tabs.indexOf(ev.target); if (k < 0 || (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft')) return; ev.preventDefault(); var nb = tabs[(k + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; view = nb.dataset.v; renderAll(); nb.focus(); });
  var colBtn = app.querySelector('[data-a="colmenu"]'), colMenu = app.querySelector('.pl-colmenu');
  colBtn.addEventListener('click', function () {
    var open = colMenu.hidden, sh = colsShown();
    colMenu.innerHTML = '<p class="pl-mh">Show columns</p>' + COLS.filter(function (c) { return c[2] !== 'fixed'; }).map(function (c) { return '<label class="pl-chk"><input type="checkbox" data-col="' + c[0] + '"' + (sh[c[0]] ? ' checked' : '') + '> ' + c[1] + '</label>'; }).join('') + '<button type="button" class="pl-b" data-colall>Show all</button> <button type="button" class="pl-b" data-colreset>Default</button>';
    colMenu.hidden = !open; colBtn.setAttribute('aria-expanded', open); if (open) colMenu.querySelector('input').focus();
  });
  colMenu.addEventListener('change', function (ev) { var k = ev.target.dataset.col; if (!k) return; colsShown()[k] = ev.target.checked; try { localStorage.setItem(COLKEY, JSON.stringify(shown)); } catch (e) {} colStyle(); });
  colMenu.addEventListener('click', function (ev) {
    var all = ev.target.closest('[data-colall]'), rs = ev.target.closest('[data-colreset]'); if (!all && !rs) return;
    shown = {}; COLS.forEach(function (c) { if (c[2] !== 'fixed') shown[c[0]] = all ? true : !!c[2]; });
    try { localStorage.setItem(COLKEY, JSON.stringify(shown)); } catch (e) {} colStyle(); colMenu.querySelectorAll('[data-col]').forEach(function (i) { i.checked = shown[i.dataset.col]; });
  });
  document.addEventListener('click', function (ev) { if (!colMenu.hidden && !colMenu.contains(ev.target) && ev.target !== colBtn) { colMenu.hidden = true; colBtn.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('click', function (ev) { if (!menu.hidden && !menu.contains(ev.target) && !ev.target.closest('[data-a="menu"]')) { menu.hidden = true; bar.querySelector('[data-a="menu"]').setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', function (ev) {
    if (!app.contains(document.activeElement) && document.activeElement !== document.body) return;
    if (ev.key === 'Escape' && !colMenu.hidden) { colMenu.hidden = true; colBtn.setAttribute('aria-expanded', 'false'); colBtn.focus(); return; }
    if (ev.key === 'Escape' && !menu.hidden) { menu.hidden = true; bar.querySelector('[data-a="menu"]').focus(); return; }
    var mod = ev.ctrlKey || ev.metaKey;
    if (mod && !ev.shiftKey && ev.key.toLowerCase() === 'z') { if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.value !== document.activeElement.defaultValue) return; ev.preventDefault(); doUndo(); }
    else if (mod && (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'))) { ev.preventDefault(); doRedo(); }
    else if (mod && ev.key === 'Enter' && view === 'gantt') { ev.preventDefault(); ACT.add(); }
    else if (ev.altKey && ev.shiftKey && ev.key === 'ArrowRight' && view === 'gantt') { ev.preventDefault(); ACT.in(); }
    else if (ev.altKey && ev.shiftKey && ev.key === 'ArrowLeft' && view === 'gantt') { ev.preventDefault(); ACT.out(); }
    else if (ev.altKey && !ev.shiftKey && ev.key === 'ArrowUp' && view === 'gantt') { ev.preventDefault(); ACT.up(); }
    else if (ev.altKey && !ev.shiftKey && ev.key === 'ArrowDown' && view === 'gantt') { ev.preventDefault(); ACT.down(); }
  });

  /* ---------- project menu ---------- */
  function fillSaved() {
    var all = store(), ids = Object.keys(all).sort(function (a, b) { return (all[b].saved || '').localeCompare(all[a].saved || ''); });
    menu.querySelector('.pl-saved').innerHTML = ids.length ? ids.map(function (id) { return '<button type="button" data-a="open" data-id="' + esc(id) + '"' + (id === pid ? ' aria-current="true"' : '') + '><b>' + esc(all[id].name) + '</b><span>Saved ' + esc((all[id].saved || '').slice(0, 16).replace('T', ' ')) + '</span></button>'; }).join('') : '<p class="pl-hint">None yet.</p>';
  }
  function menuAct(a, b) {
    if (a === 'new') { saveLocal(); load(blank()); toast('New project started. The previous one is saved in this browser.'); }
    else if (a === 'tpl') { saveLocal(); load(TPL.build(b.dataset.k, C, new Date())); toast('Template loaded. Edit the tasks, durations and rates to suit your project.'); }
    else if (a === 'open') { saveLocal(); var all = store(), it = all[b.dataset.id]; if (it) load(it.data, b.dataset.id); }
    else if (a === 'savefile') {
      var blob = new Blob([JSON.stringify(P, null, 1)], { type: 'application/json' }), u = URL.createObjectURL(blob), l = document.createElement('a');
      l.href = u; l.download = (P.name || 'project').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.plan.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
      toast('Project file saved to your downloads. Open it here again with Project, then Open project file.');
    }
    else if (a === 'openfile') app.querySelector('.pl-file').click();
    else if (a === 'delete') { if (!confirm('Delete "' + P.name + '" from this browser? Saved project files are not affected.')) return; var all2 = store(); delete all2[pid]; try { localStorage.setItem(KEY, JSON.stringify(all2)); } catch (e) {} var ids = Object.keys(all2).sort(function (a, b) { return (all2[b].saved || '').localeCompare(all2[a].saved || ''); }); if (ids.length) load(all2[ids[0]].data, ids[0]); else load(blank()); toast('Deleted.'); }
  }
  app.querySelector('.pl-file').addEventListener('change', function (ev) {
    var f = ev.target.files[0]; if (!f) return; var rd = new FileReader();
    rd.onload = function () {
      var p; try {
        p = JSON.parse(rd.result); if (!p || !Array.isArray(p.tasks) || !p.tasks.length || !C.parseYmd(p.start)) throw 0;
        p.name = typeof p.name === 'string' && p.name.trim() ? p.name : f.name.replace(/(\.plan)?\.json$/i, '');
        p.unit = p.unit === 'h' ? 'h' : 'd';
        p.resources = (Array.isArray(p.resources) ? p.resources : []).filter(function (r) { return r && typeof r.name === 'string' && r.name.trim(); });
        p.tasks.forEach(function (t) { if (!t || typeof t !== 'object') throw 0; if (typeof t.name !== 'string') t.name = String(t.name || 'Task'); t.dur = Math.max(0, +t.dur || 0); t.lvl = Math.max(0, t.lvl | 0);
          t.pred = (Array.isArray(t.pred) ? t.pred : []).filter(function (l) { return l && l.id != null; }); ['as', 'af', 'cd', 'snet'].forEach(function (k) { if (t[k] != null && !(typeof t[k] === 'string' && C.parseYmd(t[k]))) t[k] = null; }); if (t.ct && !C.CTYPES[t.ct]) t.ct = null; t.res = (Array.isArray(t.res) ? t.res : []).filter(function (a) { return a && typeof a.name === 'string'; }); });
        C.schedule(JSON.parse(JSON.stringify(p)));
      } catch (e) { toast('That file is not a project file from this planner.', true); ev.target.value = ''; return; }
      saveLocal(); load(p); toast('Opened ' + f.name + '.'); ev.target.value = '';
    };
    rd.readAsText(f);
  });

  /* ---------- print ---------- */
  function buildPrint() {
    var box = document.querySelector('.pl-print'), cal = S.cal, rows = visibleRows(), PW = 1060, NW = 330, CW = PW - NW, per = 26;
    var s = cal.at(0).getTime(), e = S.finish ? cal.span(Math.max(0, S.finish - 1), S.finish)[1] : s + DAY, span = Math.max(e - s, DAY), t0 = s - span * 0.02, px = CW / (span * 1.06);
    var px0 = function (t) { return NW + (t - t0) * px; };
    var kinds = P.unit === 'h' ? (span > 10 * DAY ? ['day'] : ['h6']) : (span > 400 * DAY ? ['month'] : span > 60 * DAY ? ['month'] : ['week']);
    var tk = kinds[0], oldT0 = T0, oldT1 = T1; T0 = t0; T1 = t0 + span * 1.06; var tks = ticks(tk); T0 = oldT0; T1 = oldT1;
    var html = '<h1>' + esc(P.name) + '</h1><p>Start ' + cal.startText(0) + ' · Finish ' + (S.finish ? cal.finishText(S.finish - 1, S.finish) : '-') + ' · ' + S.finish + ' ' + (P.unit === 'h' ? 'h' : 'working days') + ' · Cost ' + money(S.cost) + ' · ' + Math.round(S.pc) + ' % complete' + (P.baseline ? ' · Baseline ' + C.fmtDate(C.parseYmd(P.baseline.at)) : '') + '. Red: critical path. Printed ' + C.fmtDate(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()))) + ' from pharmacheme.in project planner.</p>';
    for (var p0 = 0; p0 < Math.max(1, rows.length); p0 += per) {
      var part = rows.slice(p0, p0 + per), H = 26 + part.length * 22, svg = '<svg viewBox="0 0 ' + PW + ' ' + H + '" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Arial, sans-serif" font-size="10">';
      tks.forEach(function (t) { var x = px0(t); if (x < NW || x > PW) return; svg += '<line x1="' + x + '" x2="' + x + '" y1="0" y2="' + H + '" stroke="#ddd"/><text x="' + (x + 2) + '" y="16" fill="#444">' + esc(label(tk, t)) + '</text>'; });
      svg += '<text x="2" y="16" font-weight="bold">#  Task</text><text x="' + (NW - 128) + '" y="16" font-weight="bold">Start</text><text x="' + (NW - 62) + '" y="16" font-weight="bold">Finish</text><line x1="0" x2="' + PW + '" y1="22" y2="22" stroke="#999"/>';
      part.forEach(function (r, k) {
        var y = 26 + k * 22, t = P.tasks[r.i], sp = cal.span(r.es, r.ef), a = px0(sp[0]), b = Math.max(px0(sp[1]), a + 1.5), nm = (r.i + 1) + '  ' + t.name;
        if (nm.length > 34 - r.lvl * 2) nm = nm.slice(0, 33 - r.lvl * 2) + '…';
        svg += '<text x="' + (2 + r.lvl * 8) + '" y="' + (y + 13) + '"' + (r.sum ? ' font-weight="bold"' : '') + '>' + esc(nm) + '</text><text x="' + (NW - 128) + '" y="' + (y + 13) + '">' + esc(cal.startText(r.es)) + '</text><text x="' + (NW - 62) + '" y="' + (y + 13) + '">' + esc(cal.finishText(r.es, r.ef)) + '</text>';
        if (r.sum) svg += '<path d="M' + a + ' ' + (y + 5) + 'H' + b + 'V' + (y + 13) + 'l-4 -3H' + (a + 4) + 'l-4 3Z" fill="#222"/>';
        else if (r.milestone) svg += '<path d="M' + a + ' ' + (y + 3) + 'l6 6l-6 6l-6 -6Z" fill="' + (r.crit ? '#C0392B' : '#222') + '"/>';
        else { if (r.base) { var bs = cal.span(r.base.es, r.base.ef); svg += '<rect x="' + px0(bs[0]) + '" y="' + (y + 15) + '" width="' + Math.max(1.5, px0(bs[1]) - px0(bs[0])) + '" height="3" fill="#aaa"/>'; } svg += '<rect x="' + a + '" y="' + (y + 4) + '" width="' + (b - a) + '" height="10" rx="2" fill="' + (r.crit ? '#E8A39B' : '#9DBBDD') + '" stroke="' + (r.crit ? '#C0392B' : '#2E6DB4') + '"/>'; if (r.pc > 0) svg += '<rect x="' + a + '" y="' + (y + 8) + '" width="' + ((b - a) * r.pc / 100) + '" height="3" fill="#222"/>'; }
        svg += '<line x1="0" x2="' + PW + '" y1="' + (y + 20) + '" y2="' + (y + 20) + '" stroke="#eee"/>';
      });
      html += '<div class="pp-page">' + svg + '</svg></div>';
    }
    box.innerHTML = html;
  }

  window.addEventListener('beforeprint', buildPrint);
  window.addEventListener('pagehide', function () { clearTimeout(saveT); saveLocal(); });
  /* ---------- start ---------- */
  var all0 = store(), cur = null; try { cur = localStorage.getItem(CUR); } catch (e) {}
  if (cur && all0[cur]) load(all0[cur].data, cur);
  else load(TPL.build('equip', C, new Date()));
  window.__planner = { get P() { return P; }, get S() { return S; }, act: ACT, load: load, select: function (i) { sel = i; markSel(); } };
})();
