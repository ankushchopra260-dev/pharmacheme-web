/* Interactive Mollier (h-s) chart and T-s diagram for steam. Needs if97.js.
   All calculation in kJ, K and MPa (IF97 units); display in kcal or kJ and °C. */
(function () {
  'use strict';
  if (!window.IF97) return;
  var root = document.getElementById('sc');
  var I = window.IF97, KJ = 4.1868, ATM = 1.01325, NS = 'http://www.w3.org/2000/svg';
  var TT = 273.16, TMAXS = 623.15, PMIN = 0.000612, PMAX = 10, TOP = 873.15;
  var CP = { T: 647.096, s: 4.4070, h: 2087.5 };
  var svg, read, form;
  var view = 'hs', unit = 'k', W = 900, Hh = 600, M = { l: 62, r: 14, t: 16, b: 44 };
  var pts = [], prvLine = null, hover = null;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- property helpers ---------- */
  function satAt(T) { var P = I.psat(T); return { T: T, P: P, L: I.region1(T, P), V: I.region2(T, P) }; }
  function bis(f, a, b, n) { var fa = f(a); if (fa === 0) return a; for (var i = 0; i < (n || 46); i++) { var m = (a + b) / 2, fm = f(m); if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; }
  var S0 = satAt(TT), S350 = satAt(TMAXS);
  function TofSV(s) { return bis(function (T) { return satAt(T).V.s - s; }, TT, TMAXS); } /* sg falls with T */
  function TofSL(s) { return bis(function (T) { return satAt(T).L.s - s; }, TT, TMAXS); } /* sf rises with T */
  function wet(T, x) { var q = satAt(T), L = q.L, V = q.V; return { kind: 'wet', T: T, P: q.P, x: x, h: L.h + x * (V.h - L.h), s: L.s + x * (V.s - L.s), v: L.v + x * (V.v - L.v), Ts: T }; }
  function sup(T, P) { var r = I.region2(T, P), ts = P <= 16.529 && P >= 0.000611657 ? I.tsat(P) : null; return { kind: 'sup', T: T, P: P, h: r.h, s: r.s, v: r.v, Ts: ts }; }
  function TofPS(P, s) { /* superheated: T with s(T,P)=s, null if beyond 600 °C */
    var lo = P >= 0.000611657 ? I.tsat(P) + 1e-6 : TT; if (lo < TT) lo = TT;
    if (I.region2(TOP, P).s < s || I.region2(lo, P).s > s) return null;
    return bis(function (T) { return I.region2(T, P).s - s; }, lo, TOP, 40);
  }
  function TofPH(P, h) {
    var lo = P >= 0.000611657 ? I.tsat(P) + 1e-6 : TT; if (lo < TT) lo = TT;
    if (I.region2(TOP, P).h < h || I.region2(lo, P).h > h) return null;
    return bis(function (T) { return I.region2(T, P).h - h; }, lo, TOP);
  }
  function supHS(s, h) {
    var lp0 = Math.log(PMIN), lp1 = Math.log(PMAX), g = function (lp) { var P = Math.exp(lp), T = TofPS(P, s); return T == null ? NaN : I.region2(T, P).h - h; };
    /* the isentrope is superheated only between two pressures: below it is wet, above it passes 600 °C */
    var ok = null, k, m, x0, x1;
    for (k = 0; k <= 16; k++) { m = lp0 + (lp1 - lp0) * k / 16; if (!isNaN(g(m))) { ok = m; break; } }
    if (ok == null) return null;
    if (isNaN(g(lp0))) { x0 = lp0; x1 = ok; for (k = 0; k < 30; k++) { m = (x0 + x1) / 2; if (isNaN(g(m))) x0 = m; else x1 = m; } lp0 = x1; }
    if (isNaN(g(lp1))) { x0 = ok; x1 = lp1; for (k = 0; k < 30; k++) { m = (x0 + x1) / 2; if (isNaN(g(m))) x1 = m; else x0 = m; } lp1 = x0; }
    var a = g(lp0), b = g(lp1);
    if (a > 0 || b < 0) return null;
    var lp = bis(g, lp0, lp1, 45), P = Math.exp(lp), T = TofPS(P, s);
    return T == null ? null : sup(T, P);
  }
  function stateHS(s, h) {
    if (s < S0.L.s || h < 0) return null;
    var Tv = s <= S0.V.s && s >= S350.V.s ? TofSV(s) : (s > S0.V.s ? TT : TMAXS);
    var Tl = s >= S350.L.s ? TMAXS : TofSL(s), Tmax = Math.min(Tv, Tl);
    var hw = function (T) { var q = satAt(T), x = (s - q.L.s) / (q.V.s - q.L.s); return q.L.h + x * (q.V.h - q.L.h) - h; };
    if (s <= S0.V.s) {
      if (hw(TT) > 0) return null;
      if (hw(Tmax) >= 0) { var T = bis(hw, TT, Tmax), q = satAt(T); return wet(T, (s - q.L.s) / (q.V.s - q.L.s)); }
      if (Tmax < Tv - 1e-6 || s < S350.V.s) return { kind: 'out', why: 'near' };
    }
    return supHS(s, h) || { kind: 'out', why: 'range' };
  }
  function stateTS(s, T) {
    if (T < TT || T > TOP) return null;
    if (T <= TMAXS) {
      var q = satAt(T);
      if (s < q.L.s) return { kind: 'liq', T: T, P: q.P };
      if (s <= q.V.s) return wet(T, (s - q.L.s) / (q.V.s - q.L.s));
    }
    var pHi = T <= TMAXS ? I.psat(T) : PMAX; if (pHi > PMAX) pHi = PMAX;
    var f = function (lp) { return I.region2(T, Math.exp(lp)).s - s; };
    if (f(Math.log(PMIN)) < 0) return { kind: 'out', why: 'low' };
    if (f(Math.log(pHi)) > 0) return { kind: 'out', why: T > TMAXS ? (T < 700 ? 'near' : 'high') : 'range' };
    return sup(T, Math.exp(bis(f, Math.log(PMIN), Math.log(pHi))));
  }
  function stateP(P, mode, val) {
    if (!(P >= PMIN && P <= PMAX)) return { kind: 'out', why: 'p' };
    var Ts = I.tsat(P);
    if (mode === 'x') { if (!(val >= 0 && val <= 1)) return { kind: 'out', why: 'x' }; return wet(Ts, val); }
    if (!isFinite(val)) return { kind: 'out', why: 'v' };
    var T = val + 273.15;
    if (T < 273.16) return { kind: 'out', why: 'cold' };
    if (T > TOP) return { kind: 'out', why: 'hot' };
    if (T > Ts + 1e-9) return sup(T, P);
    if (Math.abs(T - Ts) < 1e-9) return wet(Ts, 1);
    var r = I.region1(T, P); return { kind: 'cw', T: T, P: P, h: r.h, s: r.s, v: r.v, Ts: Ts };
  }
  function afterValve(st, P2) {
    if (!(P2 >= PMIN && P2 < st.P)) return null;
    var q = I.sat(P2), h = st.h;
    if (q && h <= q.V.h) { if (h < q.L.h) return null; return wet(q.T, (h - q.L.h) / (q.V.h - q.L.h)); }
    var T = TofPH(P2, h); return T == null ? null : sup(T, P2);
  }

  window.__steamChart = { stateHS: stateHS, stateTS: stateTS, stateP: stateP, afterValve: afterValve };
  if (!root) return;
  svg = root.querySelector('.sc-svg'); read = root.querySelector('.sc-read'); form = root.querySelector('.sc-form');

  /* ---------- scales ---------- */
  var VIEW = {
    hs: { x: [5.0, 9.6], y: [1900, 3800], ylab: 'Enthalpy h', xlab: 'Entropy s' },
    ts: { x: [0, 10], y: [0, 620], ylab: 'Temperature T, °C', xlab: 'Entropy s' }
  };
  function X(s) { var v = VIEW[view].x; return M.l + (s - v[0]) / (v[1] - v[0]) * (W - M.l - M.r); }
  function Y(q) { var v = VIEW[view].y; return Hh - M.b - (q - v[0]) / (v[1] - v[0]) * (Hh - M.t - M.b); }
  function Xi(px) { var v = VIEW[view].x; return v[0] + (px - M.l) / (W - M.l - M.r) * (v[1] - v[0]); }
  function Yi(py) { var v = VIEW[view].y; return v[0] + (Hh - M.b - py) / (Hh - M.t - M.b) * (v[1] - v[0]); }
  function yv(st) { return view === 'hs' ? st.h : st.T - 273.15; }
  function nice(span, n) { var r = span / n, p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; }
  function el(tag, at, txt) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; }
  function path(points, cls) { var d = ''; points.forEach(function (p, i) { d += (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }); return el('path', { d: d, 'class': cls }); }

  /* ---------- curves (cached in kJ) ---------- */
  var C = null;
  function curves() {
    if (C) return C;
    C = { dome: { L: [], V: [] }, P: [], T: [], x: [] };
    for (var T = TT; T <= TMAXS + 1e-9; T += (T < 373 ? 2 : 1)) { var q = satAt(Math.min(T, TMAXS)); C.dome.L.push(q); C.dome.V.push(q); }
    [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10].forEach(function (P) { /* MPa = 0.01 to 100 bar abs */
      var Ts = I.tsat(P), q = { L: I.region1(Ts, P), V: I.region2(Ts, P) }, liq = [], sh = [];
      for (var T = TT; T < Ts; T += (Ts - TT) / 40) { var r = I.region1(T, P); liq.push({ s: r.s, h: r.h, T: T }); }
      liq.push({ s: q.L.s, h: q.L.h, T: Ts });
      for (var t = Ts; t <= TOP + 1e-9; t += (t < Ts + 60 ? 3 : 10)) { var r2 = I.region2(Math.max(t, Ts), P); sh.push({ s: r2.s, h: r2.h, T: t }); }
      C.P.push({ P: P, Ts: Ts, liq: liq, sh: sh, f: q.L, g: q.V });
    });
    for (var tc = 100; tc <= 600; tc += 50) {
      var T2 = tc + 273.15, pTop = tc <= 350 ? Math.min(I.psat(T2), PMAX) : PMAX, line = [];
      for (var lp = Math.log(pTop); lp >= Math.log(PMIN) - 1e-9; lp -= 0.08) { var r3 = I.region2(T2, Math.exp(lp)); line.push({ s: r3.s, h: r3.h }); }
      C.T.push({ T: tc, line: line });
    }
    [0.6, 0.7, 0.8, 0.9].forEach(function (x) { var l = []; C.dome.L.forEach(function (q) { l.push({ s: q.L.s + x * (q.V.s - q.L.s), h: q.L.h + x * (q.V.h - q.L.h), T: q.T }); }); C.x.push({ x: x, line: l }); });
    return C;
  }

  /* ---------- draw ---------- */
  function draw() {
    var box = svg.parentNode.clientWidth || 900;
    W = Math.max(300, Math.min(box, 1100)); Hh = Math.round(Math.max(360, Math.min(W * 0.66, 680)));
    var small = W < 560;
    M.l = small ? 50 : 62; M.b = small ? 40 : 44;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh); svg.setAttribute('width', W); svg.setAttribute('height', Hh);
    while (svg.lastChild && svg.lastChild.tagName !== 'title' && svg.lastChild.tagName !== 'desc') svg.removeChild(svg.lastChild);
    var c = curves(), v = VIEW[view], div = unit === 'k' ? KJ : 1;
    var g = el('g'); svg.appendChild(g);
    var clipId = 'scclip'; var defs = el('defs'); var cp = el('clipPath', { id: clipId }); cp.appendChild(el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: Hh - M.t - M.b })); defs.appendChild(cp); g.appendChild(defs);
    /* grid and ticks in display units */
    var xs = v.x.map(function (a) { return a / div; }), ys = view === 'hs' ? v.y.map(function (a) { return a / div; }) : v.y;
    var dx = nice(xs[1] - xs[0], small ? 5 : 9), dy = nice(ys[1] - ys[0], small ? 6 : 9);
    for (var a = Math.ceil(xs[0] / dx) * dx; a <= xs[1] + 1e-9; a += dx) { var px = X(a * div); g.appendChild(el('line', { x1: px, x2: px, y1: M.t, y2: Hh - M.b, 'class': 'gr' })); g.appendChild(el('text', { x: px, y: Hh - M.b + 15, 'text-anchor': 'middle', 'class': 'tk' }, +a.toFixed(4))); }
    for (var b = Math.ceil(ys[0] / dy) * dy; b <= ys[1] + 1e-9; b += dy) { var py = Y(view === 'hs' ? b * div : b); g.appendChild(el('line', { x1: M.l, x2: W - M.r, y1: py, y2: py, 'class': 'gr' })); g.appendChild(el('text', { x: M.l - 6, y: py + 4, 'text-anchor': 'end', 'class': 'tk' }, +b.toFixed(4))); }
    g.appendChild(el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: Hh - M.t - M.b, fill: 'none', 'class': 'ax' }));
    var eu = unit === 'k' ? 'kcal' : 'kJ';
    g.appendChild(el('text', { x: (M.l + W - M.r) / 2, y: Hh - 6, 'text-anchor': 'middle', 'class': 'ttl' }, v.xlab + ', ' + eu + '/kg·K'));
    g.appendChild(el('text', { x: 14, y: (M.t + Hh - M.b) / 2, 'text-anchor': 'middle', 'class': 'ttl', transform: 'rotate(-90 14 ' + (M.t + Hh - M.b) / 2 + ')' }, view === 'hs' ? v.ylab + ', ' + eu + '/kg' : v.ylab));
    var p = el('g', { 'clip-path': 'url(#' + clipId + ')' }); g.appendChild(p);
    var key = view === 'hs' ? 'h' : 'T', sel = function (o) { return [o.s, view === 'hs' ? o.h : o.T - 273.15]; };
    /* wet region */
    var poly = c.dome.L.map(function (q) { return sel({ s: q.L.s, h: q.L.h, T: q.T }); }).concat([sel(CP)]).concat(c.dome.V.slice().reverse().map(function (q) { return sel({ s: q.V.s, h: q.V.h, T: q.T }); }));
    var wp = path(poly, 'wet'); wp.setAttribute('d', wp.getAttribute('d') + 'Z'); p.appendChild(wp);
    /* dryness lines */
    c.x.forEach(function (o) { p.appendChild(path(o.line.map(sel), 'iso-x')); });
    /* isotherms (h-s only) */
    if (view === 'hs') c.T.forEach(function (o) { p.appendChild(path(o.line.map(sel), 'iso-t')); });
    /* isobars */
    c.P.forEach(function (o) {
      var line = (view === 'ts' ? o.liq : [{ s: o.f.s, h: o.f.h, T: o.Ts }]).concat(o.sh);
      p.appendChild(path(line.map(sel), 'iso-p'));
    });
    /* dome */
    p.appendChild(path(c.dome.L.map(function (q) { return sel({ s: q.L.s, h: q.L.h, T: q.T }); }), 'dome'));
    p.appendChild(path(c.dome.V.map(function (q) { return sel({ s: q.V.s, h: q.V.h, T: q.T }); }), 'dome'));
    var l350 = c.dome.L[c.dome.L.length - 1], v350 = c.dome.V[c.dome.V.length - 1];
    p.appendChild(path([sel({ s: l350.L.s, h: l350.L.h, T: l350.T }), sel(CP), sel({ s: v350.V.s, h: v350.V.h, T: v350.T })], 'dome-x'));
    var cpp = sel(CP); if (X(cpp[0]) > M.l && Y(cpp[1]) > M.t) { p.appendChild(el('circle', { cx: X(cpp[0]), cy: Y(cpp[1]), r: 3.5, 'class': 'cp' })); }
    /* labels */
    var lab = el('g'); g.appendChild(lab);
    var inside = function (q) { var a = X(q[0]), b = Y(q[1]); return a > M.l + 4 && a < W - M.r - 4 && b > M.t + 10 && b < Hh - M.b - 4; };
    function endLabel(line, txt, cls, dxy, from) {
      var arr = line.map(sel), i, q = null;
      if (from === 'start') { for (i = 0; i < arr.length; i++) if (inside(arr[i])) { q = arr[i]; break; } } else { for (i = arr.length - 1; i >= 0; i--) if (inside(arr[i])) { q = arr[i]; break; } }
      if (!q) return;
      lab.appendChild(el('text', { x: X(q[0]) + dxy[0], y: Y(q[1]) + dxy[1], 'class': cls, 'text-anchor': dxy[2] || 'start' }, txt));
    }
    c.P.forEach(function (o, i) {
      if (small && (i % 2 || o.P < 0.005)) return;
      var t = (o.P * 10 >= 1 ? +(o.P * 10).toFixed(2) : +(o.P * 10).toFixed(3)) + ' bar';
      if (view === 'hs') {
        var arr = o.sh.map(sel), last = null;
        for (var k = arr.length - 1; k >= 0; k--) if (inside(arr[k])) { last = arr[k]; break; }
        if (last && Y(last[1]) < M.t + 24) { if (!(small && X(last[0]) > W - M.r - 60)) lab.appendChild(el('text', { x: X(last[0]) - 3, y: Y(last[1]) - 4, 'class': 'lbl-p', 'text-anchor': 'end' }, t));
        } else { var gq = [o.g.s, o.g.h]; if (inside(gq)) lab.appendChild(el('text', { x: X(gq[0]) + 5, y: Y(gq[1]) + 14, 'class': 'lbl-p' }, t)); }
      }
      else { var q = o.sh[0]; var mid = { s: (o.f.s + o.g.s) / 2, T: o.Ts }; if (inside(sel(mid))) lab.appendChild(el('text', { x: X(mid.s), y: Y(o.Ts - 273.15) - 3, 'class': 'lbl-p', 'text-anchor': 'middle' }, t)); void q; }
    });
    if (view === 'hs') c.T.forEach(function (o, i) { if (small && i % 2) return; endLabel(o.line, o.T + ' °C', 'lbl-t', [-2, -4, 'end']); });
    c.x.forEach(function (o) {
      if (view === 'hs') { endLabel(o.line, 'x = ' + o.x, 'lbl-x', [4, 4], 'start'); return; }
      var q = null; o.line.forEach(function (z) { if (!q || Math.abs(z.T - 373.15) < Math.abs(q.T - 373.15)) q = z; });
      if (q && !(small && o.x === 0.7)) lab.appendChild(el('text', { x: X(q.s) + 3, y: Y(q.T - 273.15) - 4, 'class': 'lbl-x' }, 'x = ' + o.x));
    });
    if (inside(cpp)) lab.appendChild(el('text', { x: X(cpp[0]) + 6, y: Y(cpp[1]) - 6, 'class': 'lbl-x' }, 'critical point'));
    /* overlay: valve line, points, crosshair */
    var ov = el('g', { 'class': 'ov', 'clip-path': 'url(#' + clipId + ')' }); svg.appendChild(ov);
    if (prvLine) ov.appendChild(path(prvLine.map(function (st) { return [st.s, yv(st)]; }), 'prv'));
    pts.forEach(function (st, i) { ov.appendChild(el('circle', { cx: X(st.s), cy: Y(yv(st)), r: 6, 'class': i ? 'pt2' : 'pt' })); });
    if (hover) {
      var hx = X(hover.s), hy = Y(yv(hover));
      ov.appendChild(el('line', { x1: hx, x2: hx, y1: M.t, y2: Hh - M.b, 'class': 'cross' })); ov.appendChild(el('line', { x1: M.l, x2: W - M.r, y1: hy, y2: hy, 'class': 'cross' }));
      ov.appendChild(el('circle', { cx: hx, cy: hy, r: 4, 'class': 'pt' }));
    }
  }

  /* ---------- readout ---------- */
  function f(x, d) { return x.toFixed(d); }
  function E(kj) { return f(unit === 'k' ? kj / KJ : kj, 1) + (unit === 'k' ? ' kcal/kg' : ' kJ/kg'); }
  function Sx(kj) { return f(unit === 'k' ? kj / KJ : kj, 4) + (unit === 'k' ? ' kcal/kg·K' : ' kJ/kg·K'); }
  function sigf(x, n) { var d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(x)))); return x.toFixed(d); }
  function pbar(P) { var b = P * 10; var gg = Math.abs(b - ATM) < 5e-4 ? 0 : b - ATM; return sigf(b, 4) + ' bar abs (' + f(gg, gg < 9.9995 ? 3 : 2) + ' barg)'; }
  var WHY = { near: 'This is near the critical point, which this chart does not calculate (IAPWS-IF97 region 3).', range: 'This point is outside the chart range (0.006 to 100 bar abs, up to 600 °C).', low: 'This point is below 0.006 bar abs, outside the chart range.', high: 'This point is above 100 bar abs, outside the chart range.', p: 'Enter a pressure from 0.006 to 100 bar abs.', x: 'Dryness must be between 0 and 1.', v: 'Enter a temperature or dryness.', cold: 'Enter a temperature of 0.01 °C or more.', hot: 'This point is above 600 °C, outside the chart range.', pe: 'Enter a pressure.' };
  function card(st, title) {
    if (!st) return '<p class="sc-hint">Outside the chart.</p>';
    if (st.kind === 'out') return '<p class="sc-hint">' + WHY[st.why] + '</p>';
    if (st.kind === 'liq') return '<p><span class="st">Liquid water</span> at ' + f(st.T - 273.15, 1) + ' °C. Left of the saturation line the water is liquid; its lines sit almost on the curve here. Use the <a href="../">steam calculator</a> for compressed water.</p>';
    var label = st.kind === 'wet' ? (st.x >= 0.9995 ? 'Dry saturated steam' : st.x <= 0.0005 ? 'Saturated water' : 'Wet steam, dryness x = ' + f(st.x, 3)) : st.kind === 'cw' ? 'Compressed (subcooled) water, ' + f(st.Ts - st.T, 1) + ' °C below boiling' : (st.Ts ? 'Superheated steam, ' + f(st.T - st.Ts, 1) + ' °C of superheat' : 'Superheated steam');
    var dl = [['Pressure', pbar(st.P)], ['Temperature', f(st.T - 273.15, 2) + ' °C'], ['Enthalpy h', E(st.h)], ['Entropy s', Sx(Math.abs(st.s) < 5e-5 ? 0 : st.s)], ['Specific volume', sigf(st.v, 4) + ' m³/kg'], ['Density', sigf(1 / st.v, 4) + ' kg/m³']];
    if (st.kind === 'sup' && st.Ts) dl.splice(2, 0, ['Saturation temp.', f(st.Ts - 273.15, 2) + ' °C']);
    return '<p>' + (title ? '<b>' + title + ':</b> ' : '') + '<span class="st">' + label + '</span></p><dl>' + dl.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>';
  }
  var cardMode = 'hint';
  function showRead() {
    if (hover) read.innerHTML = card(hover);
    else if (pts.length === 2) read.innerHTML = card(pts[0], 'Before the valve') + card(pts[1], 'After the valve') + '<p class="sc-hint">Same enthalpy, lower pressure: ' + (pts[1].kind === 'sup' && pts[0].kind !== 'sup' ? 'the steam has dried and become superheated.' : pts[1].kind === 'wet' && pts[1].x < 0.9995 ? 'the steam is still wet after the valve.' : 'the superheat changes as the pressure falls.') + '</p>';
    else if (pts.length === 1) read.innerHTML = card(pts[0]);
    else read.innerHTML = '<p class="sc-hint">Tap or drag on the chart to read a point, or use the form below.</p>';
    void cardMode;
  }

  /* ---------- pointer ---------- */
  var raf = 0, down = false;
  function at(ev) {
    var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width, py = (ev.clientY - r.top) * Hh / r.height;
    if (px < M.l || px > W - M.r || py < M.t || py > Hh - M.b) return undefined;
    var s = Xi(px), q = Yi(py);
    return view === 'hs' ? stateHS(s, q) : stateTS(s, q + 273.15);
  }
  function onMove(ev) {
    if (ev.pointerType !== 'mouse' && !down) return;
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0; var st = at(ev);
      if (st === undefined) return;
      hover = st && st.kind !== 'out' && st.kind !== 'liq' && st.s != null ? st : null;
      draw(); read.innerHTML = card(st);
    });
  }
  svg.addEventListener('pointerdown', function (ev) { down = true; try { svg.setPointerCapture(ev.pointerId); } catch (e) {} onMove(ev); });
  svg.addEventListener('pointermove', onMove);
  ['pointerup', 'pointercancel'].forEach(function (t) { svg.addEventListener(t, function () { down = false; }); });
  svg.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse' && !down) { hover = null; draw(); showRead(); } });

  /* ---------- controls ---------- */
  root.querySelectorAll('.st-tabs [role="tab"]').forEach(function (b, i, all) {
    b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1;
    b.addEventListener('click', function () { view = b.dataset.view; all.forEach(function (x) { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; }); svg.querySelector('title').textContent = view === 'hs' ? 'Mollier chart (enthalpy against entropy) for steam' : 'Temperature against entropy diagram for steam'; draw(); });
    b.addEventListener('keydown', function (e) { var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k) return; var n = all[(i + k + all.length) % all.length]; n.click(); n.focus(); e.preventDefault(); });
  });
  root.querySelectorAll('.st-units button').forEach(function (b, i, all) {
    b.addEventListener('click', function () { unit = b.dataset.u; all.forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); draw(); if (hover) read.innerHTML = card(hover); else showRead(); });
  });
  function formState() {
    if (form.p.value.trim() === '') return { kind: 'out', why: 'pe' };
    var P = (+form.p.value) + (form.pu.value === 'barg' ? ATM : 0);
    return stateP(P / 10, form.m.value, +form.v.value);
  }
  form.m.addEventListener('change', function () { form.v.value = form.m.value === 'x' ? '1' : '250'; });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); hover = null; prvLine = null;
    var st = formState(); pts = st && st.kind !== 'out' ? [st] : [];
    draw(); if (pts.length) showRead(); else read.innerHTML = card(st);
  });
  form.querySelector('.sc-prv').addEventListener('click', function () {
    hover = null; var st = formState();
    if (!st || st.kind === 'out') { read.innerHTML = card(st); return; }
    if (form.p2.value.trim() === '') { read.innerHTML = '<p class="sc-hint">Enter the pressure after the valve.</p>'; return; }
    var P2 = ((+form.p2.value) + ATM) / 10, st2 = st.kind === 'cw' ? null : afterValve(st, P2);
    if (!st2) { pts = [st]; prvLine = null; draw(); read.innerHTML = card(st) + '<p class="sc-hint">The downstream pressure must be lower than the upstream pressure and at least 0.006 bar abs, and the steam must not be liquid water.</p>'; return; }
    pts = [st, st2]; prvLine = [];
    for (var k = 0; k <= 24; k++) { var Pk = Math.exp(Math.log(st.P) + (Math.log(P2) - Math.log(st.P)) * k / 24), sk = afterValve(st, Pk) || (k === 0 ? st : null); if (sk) prvLine.push(sk); }
    draw(); showRead();
  });
  var rt = 0; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(draw, 120); });
  void reduce;
  draw(); showRead();
})();
