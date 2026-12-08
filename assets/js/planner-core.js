/* PharmaChemE project planner: scheduling engine (no DOM).
   Time is counted in whole units from the project start: working days (unit 'd') or clock hours (unit 'h').
   A task with start index es and duration d occupies units es .. es+d-1; ef = es + d (exclusive).
   Works in the browser (window.PlannerCore) and in Node (module.exports). */
(function (root) {
  'use strict';
  var DAY = 86400000;
  var TYPES = { FS: 1, SS: 1, FF: 1, SF: 1 };
  var CTYPES = { SNET: 'Start no earlier than', SNLT: 'Start no later than', FNET: 'Finish no earlier than', FNLT: 'Finish no later than', MSO: 'Must start on', MFO: 'Must finish on' };

  /* ---------- dates ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function parseYmd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):?(\d{2})?)?/.exec(s || ''); if (!m) return null; return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function fmtDate(d) { return pad(d.getUTCDate()) + '-' + MON[d.getUTCMonth()] + '-' + String(d.getUTCFullYear()).slice(2); }
  function fmtHour(d) { return pad(d.getUTCDate()) + '-' + MON[d.getUTCMonth()] + ' ' + pad(d.getUTCHours()) + ':00'; }

  /* Calendar: maps unit index <-> date. Working days skip off days and holidays; hours run round the clock. */
  function Calendar(p) {
    this.unit = p.unit === 'h' ? 'h' : 'd';
    this.start = parseYmd(p.start) || new Date(Date.UTC(2027, 0, 4));
    var w = p.cal && p.cal.work; this.work = w && w.length === 7 && w.some(Boolean) ? w.map(Boolean) : [false, true, true, true, true, true, true];
    this.hol = {}; ((p.cal && p.cal.holidays) || []).forEach(function (h) { this.hol[h] = 1; }, this);
    this.days = []; /* working-day index -> UTC midnight ms */
    if (this.unit === 'd') { this.start = new Date(Date.UTC(this.start.getUTCFullYear(), this.start.getUTCMonth(), this.start.getUTCDate())); }
    else { this.start = new Date(Date.UTC(this.start.getUTCFullYear(), this.start.getUTCMonth(), this.start.getUTCDate(), this.start.getUTCHours())); }
  }
  Calendar.prototype.isWork = function (t) { var d = new Date(t); return this.work[d.getUTCDay()] && !this.hol[ymd(d)]; };
  Calendar.prototype.ensure = function (i) {
    var a = this.days, t = a.length ? a[a.length - 1] + DAY : this.start.getTime(), guard = 0;
    while (a.length <= i && guard < 200000) { if (this.isWork(t)) a.push(t); t += DAY; guard++; }
  };
  Calendar.prototype.weekLen = function () { return this.unit === 'h' ? 168 : this.work.filter(Boolean).length; };
  /* date (start of unit i) */
  Calendar.prototype.at = function (i) {
    if (this.unit === 'h') return new Date(this.start.getTime() + i * 3600000);
    if (i < 0) i = 0; this.ensure(i); return new Date(this.days[i]);
  };
  /* first unit index starting on or after date */
  Calendar.prototype.index = function (date) {
    var t = date.getTime();
    if (this.unit === 'h') return Math.max(0, Math.ceil((t - this.start.getTime()) / 3600000 - 1e-9));
    if (t <= this.start.getTime()) return 0;
    var lo = 0; this.ensure(64); while (this.days[this.days.length - 1] < t) this.ensure(this.days.length * 2);
    var hi = this.days.length - 1; while (lo < hi) { var m = (lo + hi) >> 1; if (this.days[m] < t) lo = m + 1; else hi = m; } return lo;
  };
  Calendar.prototype.startText = function (i) { return this.unit === 'h' ? fmtHour(this.at(i)) : fmtDate(this.at(i)); };
  /* finish shown as the last working unit (days) or the end clock time (hours) */
  Calendar.prototype.finishText = function (es, ef) {
    if (this.unit === 'h') return fmtHour(this.at(ef));
    return fmtDate(this.at(ef > es ? ef - 1 : es));
  };
  /* calendar span for drawing: [start ms, end ms) */
  Calendar.prototype.span = function (es, ef) {
    if (this.unit === 'h') return [this.at(es).getTime(), this.at(ef).getTime()];
    var a = this.at(es).getTime(); if (ef <= es) return [a, a];
    return [a, this.at(ef - 1).getTime() + DAY];
  };

  /* ---------- parsing ---------- */
  function parseDur(txt, cal) {
    var s = String(txt == null ? '' : txt).trim().toLowerCase().replace(/\s+/g, '');
    if (s === '') return null;
    var m = /^(-?\d+(?:\.\d+)?)(d|day|days|w|wk|wks|week|weeks|h|hr|hrs|hour|hours|m|mo|mon|month|months)?$/.exec(s);
    if (!m) return null;
    var v = +m[1], u = (m[2] || '')[0] || '', wl = cal.weekLen();
    if (v < 0) return null;
    if (cal.unit === 'h') { v = u === 'd' ? v * 24 : u === 'w' ? v * 168 : u === 'm' ? v * 720 : v; }
    else { if (u === 'h') return null; v = u === 'w' ? v * wl : u === 'm' ? v * Math.round(wl * 52 / 12) : v; }
    return Math.round(v);
  }
  function fmtDur(d, cal) {
    if (d === 0) return '0 (milestone)';
    return d + (cal.unit === 'h' ? ' h' : ' d');
  }
  /* "3, 4SS+2, 7FF-1d" -> [{row:3,type:'FS',lag:0}, ...]; rows are 1-based row numbers */
  function parsePred(txt, cal) {
    var out = [], bad = [];
    String(txt || '').split(/[,;]/).forEach(function (part) {
      var s = part.trim().toUpperCase().replace(/\s+/g, ''); if (!s) return;
      var m = /^(\d+)(FS|SS|FF|SF)?(?:([+-])(\d+(?:\.\d+)?)(D|DAYS?|W|WKS?|WEEKS?|H|HRS?|HOURS?|M|MOS?|MONS?|MONTHS?)?)?$/.exec(s);
      if (!m) { bad.push(part.trim()); return; }
      var lag = 0;
      if (m[3]) { var l = parseDur(m[4] + (m[5] || '').charAt(0).toLowerCase(), cal); if (l == null) { bad.push(part.trim()); return; } lag = m[3] === '-' ? -l : l; }
      out.push({ row: +m[1], type: m[2] || 'FS', lag: lag });
    });
    return { links: out, bad: bad };
  }
  function fmtPred(links, rowOf, cal) {
    return links.map(function (l) {
      var r = rowOf[l.id]; if (!r) return null;
      var s = String(r) + (l.type !== 'FS' || l.lag ? l.type : '');
      if (l.lag) s += (l.lag > 0 ? '+' : '') + l.lag + (cal.unit === 'h' ? 'h' : 'd');
      return s;
    }).filter(Boolean).join(', ');
  }
  /* "Fitter[2], Welder" -> [{name:'Fitter',u:2},{name:'Welder',u:1}] */
  function parseRes(txt) {
    var out = [], bad = [];
    String(txt || '').split(/[,;]/).forEach(function (part) {
      var s = part.trim(); if (!s) return;
      var m = /^(.+?)\s*(?:\[\s*(\d+(?:\.\d+)?)\s*\])?$/.exec(s);
      if (!m || !m[1].trim() || /[\[\]]/.test(m[1])) { bad.push(s); return; }
      out.push({ name: m[1].trim(), u: m[2] ? +m[2] : 1 });
    });
    return { list: out, bad: bad };
  }

  /* ---------- structure ---------- */
  function structure(tasks) {
    var n = tasks.length, parent = new Array(n), kids = [], isSum = new Array(n), stack = [], wbs = new Array(n), cnt = [];
    for (var i = 0; i < n; i++) {
      var lv = Math.max(0, Math.min(tasks[i].lvl | 0, stack.length)); tasks[i].lvl = lv;
      stack.length = lv; parent[i] = lv ? stack[lv - 1] : -1; stack.push(i);
      cnt.length = lv + 1; cnt[lv] = (cnt[lv] || 0) + 1; wbs[i] = cnt.slice(0, lv + 1).join('.');
      kids[i] = [];
      if (parent[i] >= 0) kids[parent[i]].push(i);
    }
    for (i = 0; i < n; i++) isSum[i] = kids[i].length > 0;
    function leaves(i) { if (!isSum[i]) return [i]; var r = []; kids[i].forEach(function (k) { r = r.concat(leaves(k)); }); return r; }
    function ancestors(i) { var a = []; while (parent[i] >= 0) { i = parent[i]; a.push(i); } return a; }
    return { parent: parent, kids: kids, isSum: isSum, wbs: wbs, leaves: leaves, ancestors: ancestors };
  }

  /* ---------- schedule ---------- */
  function schedule(p, opt) {
    opt = opt || {};
    var cal = new Calendar(p), T = p.tasks || [], n = T.length, st = structure(T), idx = {}, i, j;
    T.forEach(function (t, k) { idx[t.id] = k; });
    var R = {}; (p.resources || []).forEach(function (r) { R[r.name.toLowerCase()] = r; });
    var dur = T.map(function (t, k) { return st.isSum[k] ? 0 : Math.max(0, Math.round(+t.dur || 0)); });
    var cons = T.map(function (t) { return t.snet ? cal.index(parseYmd(t.snet)) : 0; });
    /* other constraint types and actual dates; finish dates are converted to an exclusive end index */
    function sIdx(d) { var x = parseYmd(d); return x ? cal.index(x) : null; }
    function fIdx(d) { var x = parseYmd(d); if (!x) return null; return cal.unit === 'h' ? cal.index(x) : cal.index(new Date(x.getTime() + DAY)); }
    var CT = T.map(function (t, k) { return t.ct && t.cd && CTYPES[t.ct] && t.ct !== 'SNET' ? { type: t.ct, s: sIdx(t.cd), f: dur[k] === 0 ? sIdx(t.cd) : fIdx(t.cd) } : null; });
    var AS = T.map(function (t) { return t.as ? sIdx(t.as) : null; }), AF = T.map(function (t, k) { if (!(t.as && t.af)) return null; return dur[k] === 0 && sIdx(t.af) === AS[k] ? AS[k] : fIdx(t.af); });
    var lvl = T.map(function (t) { return opt.noLevel ? 0 : (t.lvlDelay | 0); });
    var warn = T.map(function () { return []; });
    /* expanded leaf edges */
    var edges = [], out = T.map(function () { return []; }), inn = T.map(function () { return []; });
    T.forEach(function (t, k) {
      (t.pred || []).forEach(function (l) {
        var s = idx[l.id]; if (s == null) return;
        if (!TYPES[l.type]) l.type = 'FS';
        if (s === k || st.ancestors(k).indexOf(s) >= 0 || st.ancestors(s).indexOf(k) >= 0) { warn[k].push('A task cannot be linked to its own summary or subtask.'); return; }
        var srcs = st.leaves(s), tgts = st.leaves(k);
        tgts.forEach(function (b) { srcs.forEach(function (a) {
          var e = { a: a, b: b, type: l.type, lag: +l.lag || 0, sum: st.isSum[s] ? s : -1, owner: k };
          edges.push(e); out[a].push(e); inn[b].push(e);
        }); });
      });
    });
    /* topological order of leaves */
    var leaf = [], indeg = new Array(n).fill(0); for (i = 0; i < n; i++) if (!st.isSum[i]) leaf.push(i);
    edges.forEach(function (e) { indeg[e.b]++; });
    var q = leaf.filter(function (k) { return !indeg[k]; }), order = [];
    while (q.length) { var k = q.shift(); order.push(k); out[k].forEach(function (e) { if (--indeg[e.b] === 0) q.push(e.b); }); }
    var cyc = [];
    if (order.length < leaf.length) {
      leaf.forEach(function (k2) { if (indeg[k2] > 0) { cyc.push(k2); warn[k2].push('This task is in a loop of links, or follows one. Remove the link that closes the loop.'); } });
      /* schedule the rest; tasks in the loop ignore links from the loop */
      cyc.forEach(function (k2) { order.push(k2); });
    }
    var inCyc = {}; cyc.forEach(function (k2) { inCyc[k2] = 1; });
    var es = new Array(n).fill(0), ef = new Array(n).fill(0), done = new Array(n).fill(false);
    function sumES(s) { var m = Infinity; st.leaves(s).forEach(function (a) { if (es[a] < m) m = es[a]; }); return m; }
    function sumEF(s) { var m = -Infinity; st.leaves(s).forEach(function (a) { if (ef[a] > m) m = ef[a]; }); return m; }
    /* inherited constraints: a start-no-earlier-than on a summary applies to its tasks */
    var inh = T.map(function (t, k2) { var c = cons[k2]; st.ancestors(k2).forEach(function (a) { if (cons[a] > c) c = cons[a]; }); return c; });
    order.forEach(function (b) {
      var x = Math.max(0, inh[b], lvl[b]);
      inn[b].forEach(function (e) {
        if (inCyc[b] && !done[e.a]) return;
        var a = e.a, aES = e.sum >= 0 ? sumES(e.sum) : es[a], aEF = e.sum >= 0 ? sumEF(e.sum) : ef[a], v;
        if (e.type === 'FS') v = aEF + e.lag; else if (e.type === 'SS') v = aES + e.lag; else if (e.type === 'FF') v = aEF + e.lag - dur[b]; else v = aES + e.lag - dur[b];
        if (v > x) x = v;
      });
      if (x < 0) x = 0;
      var c = CT[b];
      if (c && c.s != null) {
        if (c.type === 'FNET') x = Math.max(x, c.f - dur[b]);
        else if (c.type === 'MSO' || c.type === 'MFO') { var forced = Math.max(0, c.type === 'MSO' ? c.s : c.f - dur[b]); if (x > forced) warn[b].push('Its links want it later than the date it must ' + (c.type === 'MSO' ? 'start' : 'finish') + ' on.'); x = forced; }
      }
      if (AS[b] != null) { x = AS[b]; es[b] = x; ef[b] = AF[b] != null ? Math.max(AF[b], x) : x + dur[b]; dur[b] = ef[b] - es[b]; }
      else { es[b] = x; ef[b] = x + dur[b]; }
      done[b] = true;
    });
    var finish = 0; leaf.forEach(function (k2) { if (ef[k2] > finish) finish = ef[k2]; });
    /* backward pass (leaf level) */
    var lf = new Array(n).fill(finish), ls = new Array(n).fill(0);
    for (j = order.length - 1; j >= 0; j--) {
      var a = order[j], x2 = finish;
      out[a].forEach(function (e) {
        var b = e.b, v; if (inCyc[b] && inCyc[a]) return;
        if (e.sum >= 0 && (e.type === 'SS' || e.type === 'SF') && es[a] > sumES(e.sum)) return;
        if (e.type === 'FS') v = ls[b] - e.lag; else if (e.type === 'SS') v = ls[b] - e.lag + dur[a]; else if (e.type === 'FF') v = lf[b] - e.lag; else v = lf[b] - e.lag + dur[a];
        if (v < x2) x2 = v;
      });
      var c2 = CT[a];
      if (c2 && c2.s != null) { if (c2.type === 'SNLT' || c2.type === 'MSO') x2 = Math.min(x2, c2.s + dur[a]); else if (c2.type === 'FNLT' || c2.type === 'MFO') x2 = Math.min(x2, c2.f); }
      lf[a] = x2; ls[a] = x2 - dur[a];
      if (c2 && (c2.type === 'SNLT' || c2.type === 'FNLT') && ls[a] < es[a] && AF[a] == null) warn[a].push('It cannot meet its "' + (c2.type === 'SNLT' ? 'start' : 'finish') + ' no later than" date: it is ' + (es[a] - ls[a]) + (cal.unit === 'h' ? ' h' : ' days') + ' late.');
    }
    var tf = new Array(n).fill(0), ff = new Array(n).fill(0);
    leaf.forEach(function (a) {
      tf[a] = ls[a] - es[a];
      var f = finish - ef[a];
      out[a].forEach(function (e) {
        var b = e.b, v;
        if (e.sum >= 0 && (e.type === 'SS' || e.type === 'SF') && es[a] > sumES(e.sum)) return;
        if (e.type === 'FS') v = es[b] - (ef[a] + e.lag); else if (e.type === 'SS') v = es[b] - (es[a] + e.lag); else if (e.type === 'FF') v = ef[b] - (ef[a] + e.lag); else v = ef[b] - (es[a] + e.lag);
        if (v < f) f = v;
      });
      ff[a] = Math.max(0, Math.min(f, tf[a]));
    });
    /* resources and cost */
    var rate = function (r) { return r ? (+r.rate || 0) : 0; };
    var cost = new Array(n).fill(0), work = new Array(n).fill(0), unknownRes = {};
    leaf.forEach(function (k2) {
      var t = T[k2], c = +t.fixed || 0;
      (t.res || []).forEach(function (a) {
        var r = R[a.name.toLowerCase()];
        if (!r) { unknownRes[a.name] = 1; return; }
        c += rate(r) * (+a.u || 0) * dur[k2] + (+r.perUse || 0);
        work[k2] += (+a.u || 0) * dur[k2];
      });
      cost[k2] = c;
    });
    /* resource load per unit of time and overallocation */
    var load = {}, over = new Array(n).fill(false), overRes = {};
    (p.resources || []).forEach(function (r) { load[r.name.toLowerCase()] = new Array(Math.max(1, finish)).fill(0); });
    leaf.forEach(function (k2) {
      (T[k2].res || []).forEach(function (a) { var L = load[a.name.toLowerCase()]; if (!L) return; for (var t2 = es[k2]; t2 < ef[k2]; t2++) L[t2] += (+a.u || 0); });
    });
    leaf.forEach(function (k2) {
      (T[k2].res || []).forEach(function (a) {
        var key = a.name.toLowerCase(), L = load[key], r = R[key]; if (!L) return; var mx = r.max == null || r.max === '' ? 1 : +r.max;
        for (var t2 = es[k2]; t2 < ef[k2]; t2++) if (L[t2] > mx + 1e-9) { over[k2] = true; overRes[r.name] = 1; break; }
      });
    });
    /* summaries roll up */
    var pc = T.map(function (t, k2) { return AF[k2] != null ? 100 : Math.max(0, Math.min(100, +t.pc || 0)); });
    for (i = n - 1; i >= 0; i--) {
      if (!st.isSum[i]) continue;
      var L2 = st.leaves(i), mn = Infinity, mx2 = -Infinity, c2 = 0, w = 0, wd = 0, cr = false, ov = false, minTf = Infinity;
      L2.forEach(function (a) { if (es[a] < mn) mn = es[a]; if (ef[a] > mx2) mx2 = ef[a]; c2 += cost[a]; w += pc[a] * Math.max(dur[a], 0.0001); wd += Math.max(dur[a], 0.0001); if (tf[a] <= 0) cr = true; if (over[a]) ov = true; if (tf[a] < minTf && AF[a] == null) minTf = tf[a]; });
      tf[i] = minTf === Infinity ? Infinity : minTf; es[i] = mn === Infinity ? 0 : mn; ef[i] = mx2 === -Infinity ? 0 : mx2; var fx = +T[i].fixed || 0; for (var d2 = i + 1; d2 < n && T[d2].lvl > T[i].lvl; d2++) if (st.isSum[d2]) fx += +T[d2].fixed || 0; cost[i] = c2 + fx; pc[i] = wd ? w / wd : 0; over[i] = ov;
      dur[i] = durBetween(cal, es[i], ef[i]);
    }
    /* status: planned % at the status date */
    var sd = p.status ? cal.index(parseYmd(p.status)) : null;
    var planned = T.map(function (t, k2) {
      if (sd == null) return null;
      if (st.isSum[k2]) return null;
      if (dur[k2] === 0) return sd >= es[k2] ? 100 : 0;
      return Math.max(0, Math.min(100, (sd - es[k2]) / dur[k2] * 100));
    });
    for (i = n - 1; i >= 0; i--) if (st.isSum[i] && sd != null) {
      var ww = 0, dd = 0; st.leaves(i).forEach(function (a) { ww += planned[a] * Math.max(dur[a], 0.0001); dd += Math.max(dur[a], 0.0001); }); planned[i] = dd ? ww / dd : 0;
    }
    /* baseline variance */
    var base = p.baseline || null;
    var rows = T.map(function (t, k2) {
      var b = base && base.tasks && base.tasks[t.id];
      return {
        i: k2, id: t.id, wbs: st.wbs[k2], sum: st.isSum[k2], lvl: t.lvl, es: es[k2], ef: ef[k2], dur: dur[k2],
        ls: st.isSum[k2] ? null : ls[k2], lf: st.isSum[k2] ? null : lf[k2], tf: tf[k2] === Infinity ? null : tf[k2], ff: st.isSum[k2] ? null : ff[k2],
        crit: st.isSum[k2] ? (tf[k2] !== Infinity && tf[k2] <= 0) : (tf[k2] <= 0 && AF[k2] == null), done: AF[k2] != null, started: AS[k2] != null, ct: t.ct && t.ct !== 'SNET' && t.cd ? t.ct : (t.snet ? 'SNET' : null), milestone: !st.isSum[k2] && dur[k2] === 0,
        cost: cost[k2], work: work[k2], over: over[k2], pc: pc[k2], planned: planned[k2], warn: warn[k2],
        base: b || null, varF: b ? ef[k2] - b.ef : null, varC: b ? cost[k2] - b.c : null, constrained: !!t.snet, leveled: !!lvl[k2]
      };
    });
    var totalCost = 0; leaf.forEach(function (k2) { totalCost += cost[k2]; });
    T.forEach(function (t, k2) { if (st.isSum[k2]) totalCost += +t.fixed || 0; });
    var pcAll = 0, dAll = 0; leaf.forEach(function (a) { pcAll += pc[a] * Math.max(dur[a], 0.0001); dAll += Math.max(dur[a], 0.0001); });
    return { cal: cal, rows: rows, edges: edges, finish: finish, cost: totalCost, pc: dAll ? pcAll / dAll : 0, load: load, overRes: Object.keys(overRes), unknownRes: Object.keys(unknownRes), loops: cyc.length > 0, statusIdx: sd, st: st,
      baseFinish: base ? base.finish : null };
  }
  function durBetween(cal, a, b) { return Math.max(0, b - a); }

  /* ---------- resource leveling: delay tasks (in order of start, then float, then row) until loads fit ---------- */
  function level(p) {
    p.tasks.forEach(function (t) { t.lvlDelay = 0; });
    var R = {}; (p.resources || []).forEach(function (r) { R[r.name.toLowerCase()] = r; });
    var limited = p.tasks.some(function (t) { return (t.res || []).some(function (a) { return R[a.name.toLowerCase()]; }); });
    if (!limited) return { moved: 0 };
    var moved = 0, guard = 0, f0 = schedule(p).finish;
    for (;;) {
      if (++guard > 5 * p.tasks.length + 20) break;
      var S = schedule(p), rows = S.rows, use = {}, changed = false;
      if (S.finish > 4 * f0 + 200) break; /* delays are chasing each other: stop */
      Object.keys(R).forEach(function (k) { use[k] = []; });
      var fixedT = function (t) { return t.as || ((t.ct === 'MSO' || t.ct === 'MFO') && t.cd); };
      rows.forEach(function (r) { var t = p.tasks[r.i]; if (r.sum || !fixedT(t)) return; (t.res || []).forEach(function (a) { var U = use[a.name.toLowerCase()]; if (U) for (var x = r.es; x < r.ef; x++) U[x] = (U[x] || 0) + (+a.u); }); });
      var cand = rows.filter(function (r) { return !r.sum && r.dur > 0 && !fixedT(p.tasks[r.i]); }).sort(function (a, b) { return a.es - b.es || a.tf - b.tf || a.i - b.i; });
      for (var c = 0; c < cand.length; c++) {
        var r = cand[c], t = p.tasks[r.i], start = r.es, res = (t.res || []).filter(function (a) { return R[a.name.toLowerCase()]; });
        var fits = function (s0) {
          for (var x = 0; x < res.length; x++) {
            var key = res[x].name.toLowerCase(), mx = R[key].max == null || R[key].max === '' ? 1 : +R[key].max, U = use[key];
            if (+res[x].u > mx + 1e-9) continue; /* can never fit: leave it, it shows as overallocated */
            for (var k = s0; k < s0 + r.dur; k++) if ((U[k] || 0) + (+res[x].u) > mx + 1e-9) return false;
          }
          return true;
        };
        var s1 = start; while (!fits(s1) && s1 < start + 100000) s1++;
        res.forEach(function (a) { var U = use[a.name.toLowerCase()]; for (var k = s1; k < s1 + r.dur; k++) U[k] = (U[k] || 0) + (+a.u); });
        if (s1 > start) { t.lvlDelay = s1; moved++; changed = true; }
      }
      if (!changed) break;
    }
    return { moved: p.tasks.filter(function (t) { return t.lvlDelay; }).length };
  }

  function setBaseline(p) {
    var nw = new Date(), S = schedule(p), b = { at: nw.getFullYear() + '-' + pad(nw.getMonth() + 1) + '-' + pad(nw.getDate()), finish: S.finish, cost: S.cost, tasks: {} };
    S.rows.forEach(function (r) { b.tasks[r.id] = { es: r.es, ef: r.ef, c: r.cost }; });
    p.baseline = b; return b;
  }

  var api = { CTYPES: CTYPES, Calendar: Calendar, schedule: schedule, level: level, setBaseline: setBaseline, parseDur: parseDur, fmtDur: fmtDur, parsePred: parsePred, fmtPred: fmtPred, parseRes: parseRes, structure: structure, parseYmd: parseYmd, ymd: ymd, fmtDate: fmtDate, fmtHour: fmtHour, MON: MON, DOW: DOW };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlannerCore = api;
})(this);
