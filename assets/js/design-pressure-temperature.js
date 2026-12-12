/* Design pressure and design temperature for a vessel or line, with relief set pressure, accumulation, hydrotest pressure and a DP-DT diagram.
   Needs pce-kit.js. Margins are typical company / project practice, not code rules; the code values used are:
   ASME VIII-1 UG-99(b) hydrotest 1.3 x MAWP x LSR; overpressure 10 % or 20 kPa, 16 % or 30 kPa (multiple devices), 21 % (fire)
   (UG-125(c), now Section XIII with UG-150 to UG-156 from the 2021 edition); ASME B31.3 345.4.2 hydrotest 1.5 x P x ST/S (ST/S <= 6.5).
   Steam saturation temperature from the IAPWS-IF97 region 4 backward equation. */
(function () {
  'use strict';
  var K = window.PCEKit; if (!K) return;
  var F = K.F, esc = K.esc, g = 9.80665, ATM = 1.01325;

  /* IAPWS-IF97 saturation temperature (°C) from pressure (bar abs) */
  var N = [0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7, 0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3];
  function tsat(pBarA) {
    var b = Math.pow(pBarA / 10, 0.25), E = b * b + N[2] * b + N[5], Fv = N[0] * b * b + N[3] * b + N[6], G = N[1] * b * b + N[4] * b + N[7];
    var D = 2 * G / (-Fv - Math.sqrt(Fv * Fv - 4 * E * G));
    return (N[9] + D - Math.sqrt((N[9] + D) * (N[9] + D) - 4 * (N[8] + N[9] * D))) / 2 - 273.15;
  }
  var up = function (x, s) { return Math.ceil(x / s - 1e-9) * s; };
  var dn = function (x, s) { return Math.floor(x / s + 1e-9) * s; };
  var b2 = function (x) { return F(x, 2); }, b1 = function (x) { return F(x, 1); };

  var RULES = {
    r10a: { t: '10 % or 1.0 bar, greater', f: function (p) { var m = Math.max(0.1 * p, 1.0); return { dp: p + m, w: b2(p) + ' + max(10 % = ' + b2(0.1 * p) + ', 1.0) = ' + b2(p) + ' + ' + b2(m) }; } },
    r10b: { t: '10 % or 1.7 bar, greater', f: function (p) { var m = Math.max(0.1 * p, 1.7); return { dp: p + m, w: b2(p) + ' + max(10 % = ' + b2(0.1 * p) + ', 1.7) = ' + b2(p) + ' + ' + b2(m) }; } },
    tier: { t: 'Tiered by pressure', f: function (p) {
      if (p < 10) { var a = Math.max(p + 1, 3.5); return { dp: a, w: 'Below 10 barg: ' + b2(p) + ' + 1.0 = ' + b2(p + 1) + ', minimum 3.5 barg' }; }
      if (p < 35) return { dp: p * 1.1, w: '10 to 35 barg: ' + b2(p) + ' × 1.10' };
      if (p < 70) return { dp: p + 3.5, w: '35 to 70 barg: ' + b2(p) + ' + 3.5' };
      return { dp: p * 1.05, w: 'Above 70 barg: ' + b2(p) + ' × 1.05' }; } },
    cust: { t: 'Custom % and minimum', f: null }
  };

  function diagram(o) {
    var W = 640, H = 340, L = 58, R = 16, T = 22, B = 46;
    var ts = [o.box.t0, o.box.t1], ps = [o.box.p0, o.box.p1, -ATM, 0];
    o.pts.forEach(function (p) { ts.push(p.t); ps.push(p.p); });
    var nice = function (a, b, n) { var span = b - a || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag, st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag; return { a: Math.floor(a / st) * st, b: Math.ceil(b / st) * st, st: st }; };
    var tmin = Math.min.apply(null, ts), tmax = Math.max.apply(null, ts), pmin = Math.min.apply(null, ps), pmax = Math.max.apply(null, ps);
    var nx = nice(tmin - 0.08 * (tmax - tmin + 10), tmax + 0.12 * (tmax - tmin + 10), 6), ny = nice(pmin - 0.25, pmax + 0.12 * (pmax - pmin) + 0.2, 6);
    var x0 = nx.a, x1 = nx.b, y0 = ny.a, y1 = ny.b;
    var X = function (x) { return L + (W - L - R) * (x - x0) / (x1 - x0); }, Y = function (y) { return T + (H - T - B) * (1 - (y - y0) / (y1 - y0)); };
    var fmt = function (v, st) { var d = Math.max(0, -Math.floor(Math.log10(st) + 1e-9)); return Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-labelledby="dpt-svg-t dpt-svg-d"><title id="dpt-svg-t">DP-DT diagram</title><desc id="dpt-svg-d">Pressure against temperature. The shaded box is the design envelope from ' + F(o.box.t0, 0) + ' to ' + F(o.box.t1, 0) + ' °C and ' + (o.box.p0 < 0 ? 'full vacuum' : '0 barg') + ' to ' + b1(o.box.p1) + ' barg. ' + o.pts.map(function (p) { return p.n + ' at ' + F(p.t, 0) + ' °C and ' + b2(p.p) + ' barg' + (p.out ? ' (outside the envelope)' : ''); }).join('; ') + '.</desc>';
    s += '<rect x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '" class="pk-frame"/>';
    for (var yv = y0; yv <= y1 + ny.st / 2; yv += ny.st) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(yv) + '" y2="' + Y(yv) + '" class="pk-grid"/><text x="' + (L - 6) + '" y="' + (Y(yv) + 4) + '" text-anchor="end" class="pk-ax">' + fmt(yv, ny.st) + '</text>';
    for (var xv = x0; xv <= x1 + nx.st / 2; xv += nx.st) s += '<line y1="' + T + '" y2="' + (H - B) + '" x1="' + X(xv) + '" x2="' + X(xv) + '" class="pk-grid"/><text x="' + X(xv) + '" y="' + (H - B + 16) + '" text-anchor="middle" class="pk-ax">' + fmt(xv, nx.st) + '</text>';
    s += '<text x="' + ((L + W - R) / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="pk-ax">Temperature, °C</text>';
    s += '<text transform="translate(14 ' + ((T + H - B) / 2) + ') rotate(-90)" text-anchor="middle" class="pk-ax">Pressure, barg</text>';
    /* design box */
    var bx = X(o.box.t0), by = Y(o.box.p1), bw = X(o.box.t1) - bx, bh = Y(o.box.p0) - by;
    s += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" class="dpt-box"/>';
    s += '<text x="' + (bx + 6).toFixed(1) + '" y="' + (by + 15).toFixed(1) + '" class="dpt-boxlab">Design envelope</text>';
    /* atmospheric and full vacuum lines */
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" class="dpt-atm"/>';
    if (-ATM >= y0) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(-ATM) + '" y2="' + Y(-ATM) + '" class="dpt-vac"/><text x="' + (W - R - 4) + '" y="' + (Y(-ATM) - 5) + '" text-anchor="end" class="dpt-vlab">Full vacuum (0 bara)</text>';
    if (o.bottom > o.box.p1 + 1e-6) s += '<line x1="' + bx.toFixed(1) + '" x2="' + (bx + bw).toFixed(1) + '" y1="' + Y(o.bottom) + '" y2="' + Y(o.bottom) + '" class="dpt-bot"/><text x="' + (bx + 4).toFixed(1) + '" y="' + (Y(o.bottom) - 4) + '" class="dpt-vlab">Bottom, with static head</text>';
    /* points with simple label collision avoidance */
    var used = [];
    o.pts.slice().sort(function (a, b) { return b.p - a.p; }).forEach(function (p) {
      var cx = X(p.t), cy = Y(p.p), lab = p.n, wv = lab.length * 6.4 + 4, right = cx + 8 + wv < W - R;
      var lx = right ? cx + 8 : cx - 8 - wv, ly = cy - 7, tries = 0;
      var hit = function () { return used.some(function (u) { return lx < u[0] + u[2] && lx + wv > u[0] && ly - 11 < u[1] && ly + 3 > u[1] - 14; }); };
      while (hit() && tries < 6) { ly += 14; tries++; }
      used.push([lx, ly, wv]);
      s += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="5" class="dpt-pt' + (p.c ? ' ' + p.c : '') + (p.out ? ' out' : '') + '"/>';
      s += '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" class="dpt-plab' + (p.out ? ' out' : '') + '">' + esc(lab) + '</text>';
    });
    return s + '</svg>';
  }

  K.add('dpt', {
    title: 'Design pressure and design temperature',
    sub: 'For a vessel or a line: design pressure from the margin rule and upstream sources, static head, vacuum, design temperature, MDMT, relief set pressure and hydrotest',
    inputs: [
      { type: 'head', label: 'Operating envelope' },
      { k: 'pn', neg: true, label: 'Normal operating pressure', unit: 'barg', v: 0.5 },
      { k: 'pmax', neg: true, label: 'Maximum operating pressure', unit: 'barg', v: 2.0, help: 'Highest pressure in normal running, including start-up and nitrogen transfer' },
      { k: 'pmin', neg: true, label: 'Minimum operating pressure', unit: 'barg', v: 0, help: 'Negative for vacuum operation, e.g. −0.95 barg for vacuum distillation' },
      { k: 'tn', neg: true, label: 'Normal operating temperature', unit: '°C', v: 60 },
      { k: 'tmax', neg: true, label: 'Maximum operating temperature', unit: '°C', v: 80 },
      { k: 'tmin', neg: true, label: 'Minimum operating temperature', unit: '°C', v: 10 },
      { type: 'head', label: 'Vacuum and steam-out' },
      { k: 'vac', label: 'Can it see vacuum?', type: 'sel', v: 'n', opts: [['n', 'No'], ['y', 'Yes']], help: 'Pump-out, cooling or condensing vapour, vacuum service' },
      { k: 'steam', label: 'Steam-out or steaming', type: 'sel', v: 'n', opts: [['n', 'No'], ['y', 'Yes']] },
      { k: 'ps', label: 'Steam pressure used for steam-out', unit: 'barg', v: 3.0, show: function (v) { return v.steam === 'y'; } },
      { type: 'head', label: 'Upstream pressure source' },
      { k: 'src', label: 'Source that can push pressure in', type: 'sel', v: 'none', opts: [['none', 'None'], ['pump', 'Centrifugal pump shut-off'], ['cv', 'Control valve failing open'], ['hp', 'Other source (N₂, utility)']] },
      { k: 'psuc', neg: true, label: 'Pump maximum suction pressure', unit: 'barg', v: 0.5, show: function (v) { return v.src === 'pump'; }, help: 'Highest pressure at suction: source vessel at its relief set pressure plus maximum liquid head. Some practices take the source at its relieving pressure (set + accumulation)' },
      { k: 'dpso', label: 'Pump shut-off differential pressure', unit: 'bar', v: 3.0, show: function (v) { return v.src === 'pump'; }, help: 'From the pump curve at zero flow, at the largest impeller and highest density. Head H m gives ρ g H / 10⁵ bar' },
      { k: 'pup', neg: true, label: 'Maximum pressure upstream of the valve', unit: 'barg', v: 6.0, show: function (v) { return v.src === 'cv'; } },
      { k: 'phs', neg: true, label: 'Maximum pressure of the source', unit: 'barg', v: 7.0, show: function (v) { return v.src === 'hp'; }, help: 'Normally the source relief valve set pressure or the regulator failure pressure' },
      { k: 'treat', label: 'How is this case handled?', type: 'sel', v: 'design', opts: [['design', 'Rate equipment for it'], ['relief', 'Relief valve covers it']], show: function (v) { return v.src !== 'none'; } },
      { type: 'head', label: 'Static head (liquid-full bottom)' },
      { k: 'h', label: 'Liquid height above the bottom', unit: 'm', v: 0, help: 'Maximum liquid level above the lowest point, or vertical drop for a line' },
      { k: 'rho', label: 'Liquid density', unit: 'kg/m³', v: 1000 },
      { type: 'head', label: 'Margins (company practice)' },
      { k: 'rule', label: 'Design pressure margin rule', type: 'sel', v: 'r10b', help: 'Margin above max operating pressure. Tiered: +1 bar below 10 barg (3.5 barg min), +10 % to 35 barg, +3.5 bar to 70 barg, +5 % above. Above 35 barg these margins put operating at 91 to 95 % of set; they assume pilot-operated valves.', opts: Object.keys(RULES).map(function (k) { return [k, RULES[k].t]; }) },
      { k: 'cpct', label: 'Custom margin', unit: '%', v: 10, show: function (v) { return v.rule === 'cust'; } },
      { k: 'cbar', label: 'Custom minimum margin', unit: 'bar', v: 1.0, show: function (v) { return v.rule === 'cust'; } },
      { k: 'dpmin', label: 'Company minimum design pressure', unit: 'barg', v: 0, help: 'Leave 0 if your practice has none' },
      { k: 'dtm', label: 'Design temperature margin', type: 'sel', v: '25', opts: [['15', '+15 °C'], ['20', '+20 °C'], ['25', '+25 °C'], ['30', '+30 °C']] },
      { type: 'head', label: 'Low temperature (MDMT)' },
      { k: 'tamb', neg: true, label: 'Lowest site ambient temperature', unit: '°C', v: 2 },
      { k: 'ar', label: 'Autorefrigeration or flashing on depressuring?', type: 'sel', v: 'n', opts: [['n', 'No'], ['y', 'Yes']] },
      { k: 'tar', neg: true, label: 'Temperature reached on depressuring', unit: '°C', v: -33, show: function (v) { return v.ar === 'y'; }, help: 'At least the normal boiling point: ammonia −33 °C, chlorine −34 °C, propane −42 °C' },
      { k: 'mdm', label: 'Margin below the lowest temperature', unit: '°C', v: 0, help: 'Extra margin if your practice asks for one; 0 uses the lowest temperature as it is' },
      { type: 'head', label: 'Relief valve and hydrotest' },
      { k: 'psv', label: 'Relief valve type', type: 'sel', v: 'spring', opts: [['spring', 'Spring-loaded (90 % of set)'], ['pilot', 'Pilot-operated (95 % of set)']], help: 'Highest operating pressure as a share of set. For pilot valves use the maker’s figure'  },
      { k: 'lsr', label: 'Vessel stress ratio S(test) / S(design)', v: 1, help: 'Lowest ratio of all pressure parts, from ASME Section II Part D. 1.0 where design temperature is in the flat part of the stress table' },
      { k: 'sts', label: 'Piping stress ratio ST / S', v: 1, help: 'ASME B31.3: allowable stress at test temperature over that at design temperature, capped at 6.5' }
    ],
    example: { label: 'Reactor example', v: { pn: 0.5, pmax: 2.0, pmin: -0.95, tn: 65, tmax: 80, tmin: -10, vac: 'y', steam: 'y', ps: 3.0, src: 'pump', psuc: 0.5, dpso: 3.5, treat: 'design', h: 2.0, rho: 1100, rule: 'r10b', dpmin: 0, dtm: '25', tamb: 2, ar: 'n', mdm: 0, psv: 'spring', lsr: 1, sts: 1 } },
    run: function (v) {
      var bad = [];
      if (v.pmin > v.pmax) bad.push('Minimum operating pressure is above the maximum.');
      if (v.tmin > v.tmax) bad.push('Minimum operating temperature is above the maximum.');
      if (v.pmax < -ATM || v.pmin < -ATM) bad.push('A gauge pressure below −1.013 barg is below absolute zero.');
      if (v.steam === 'y' && !(v.ps > -0.5)) bad.push('Enter the steam pressure in barg.');
      if (bad.length) return { rows: [], notes: bad.map(function (b) { return [esc(b), 'bad']; }) };

      var steps = [], notes = [], base = Math.max(v.pmax, 0);
      /* 1. margin rule */
      var r;
      if (v.rule === 'cust') { var m = Math.max(v.cpct / 100 * base, v.cbar); r = { dp: base + m, w: b2(base) + ' + max(' + F(v.cpct, 1) + ' % = ' + b2(v.cpct / 100 * base) + ', ' + b2(v.cbar) + ') = ' + b2(base) + ' + ' + b2(m) }; }
      else r = RULES[v.rule].f(base);
      steps.push(['Margin rule', (v.pmax < 0 ? 'Max operating is vacuum, so the rule starts from 0 barg; many practices use full vacuum plus a minimum positive design pressure (e.g. 3.5 barg in the tiered table). ' : '') + r.w, b2(r.dp) + ' barg']);
      var cands = [['margin rule', r.dp]];
      if (v.dpmin > 0) { cands.push(['company minimum', v.dpmin]); steps.push(['Company minimum', 'Practice value', b2(v.dpmin) + ' barg']); }
      /* upstream source */
      var src = null;
      if (v.src === 'pump') src = { n: 'pump shut-off', p: v.psuc + v.dpso, w: 'Max suction ' + b2(v.psuc) + ' + shut-off differential ' + b2(v.dpso) };
      if (v.src === 'cv') src = { n: 'control valve upstream pressure', p: v.pup, w: 'Valve fails open: full upstream pressure' };
      if (v.src === 'hp') src = { n: 'higher-pressure source', p: v.phs, w: 'Source maximum pressure' };
      if (src) {
        steps.push(['Upstream source', src.w + (v.treat === 'design' ? ' (equipment rated for it)' : ' (covered by relief)'), b2(src.p) + ' barg']);
        if (v.treat === 'design') cands.push([src.n, src.p]);
      }
      var top = cands.reduce(function (a, c) { return c[1] > a[1] ? c : a; }, cands[0]);
      var govs = cands.filter(function (c) { return Math.abs(c[1] - top[1]) < 1e-9; }).map(function (c) { return c[0]; });
      var DP = up(top[1], 0.1);
      steps.push(['Design pressure (top)', 'Largest of: ' + cands.map(function (c) { return c[0] + ' ' + b2(c[1]); }).join(', ') + '; rounded up to 0.1 bar', b1(DP) + ' barg']);
      /* static head */
      var dh = v.rho * g * v.h / 1e5, DPb = up(DP + dh, 0.1);
      if (v.h > 0) steps.push(['Static head', F(v.rho, 0) + ' × 9.807 × ' + b2(v.h) + ' / 10⁵ = ' + F(dh, 3) + ' bar', b1(DPb) + ' barg at bottom']);
      /* vacuum */
      var vr = [];
      if (v.vac === 'y') vr.push('vacuum marked credible');
      if (v.pmin < 0) vr.push('minimum operating pressure is below atmospheric');
      if (v.steam === 'y') vr.push('steam-out (steam left in a closed vessel condenses and pulls vacuum)');
      var FV = vr.length > 0;
      steps.push(['External pressure', FV ? 'Vacuum is credible: ' + vr.join('; ') : 'No credible vacuum case entered', FV ? 'Full vacuum' : 'None']);
      /* design temperature */
      var dtm = +v.dtm, tA = v.tmax + dtm, tS = v.steam === 'y' ? tsat(v.ps + ATM) : -Infinity, DTraw = Math.max(tA, tS), DT = up(DTraw, 5);
      var tGov = tS > tA ? 'steam-out temperature' : 'max operating + margin';
      steps.push(['Design temperature', b1(v.tmax) + ' + ' + dtm + ' = ' + b1(tA) + ' °C' + (v.steam === 'y' ? '; steam-out at ' + b2(v.ps) + ' barg is ' + b1(tS) + ' °C (saturation)' : '') + '; rounded up to 5 °C', F(DT, 0) + ' °C']);
      /* MDMT */
      var lows = [['min operating', v.tmin], ['site ambient', v.tamb]];
      if (v.ar === 'y') lows.push(['autorefrigeration', v.tar]);
      var low = lows.reduce(function (a, c) { return c[1] < a[1] ? c : a; }, lows[0]), MDMT = dn(low[1] - v.mdm, 1);
      steps.push(['MDMT', 'Lowest of: ' + lows.map(function (l) { return l[0] + ' ' + F(l[1], 0); }).join(', ') + (v.mdm ? ' minus ' + F(v.mdm, 0) : ''), F(MDMT, 0) + ' °C']);
      /* relief valve */
      var set = DP, lim = v.psv === 'pilot' ? 0.95 : 0.90, ratio = v.pmax > 0 ? v.pmax / set : 0;
      steps.push(['Relief valve set pressure', 'Set at the design pressure (taken as MAWP)', b1(set) + ' barg']);
      steps.push(['Operating margin', v.pmax > 0 ? b2(v.pmax) + ' / ' + b1(set) + ' = ' + F(ratio * 100, 0) + ' % of set (limit ' + F(lim * 100, 0) + ' %)' : 'Max operating at or below 0 barg', v.pmax > 0 ? (ratio <= lim ? 'OK' : ratio <= lim + 0.02 ? 'Marginal' : 'Too close') : 'OK']);
      var acc = function (pc, kpa) { return set + Math.max(pc * set, kpa / 100); };
      var a1 = acc(0.10, 20), a2 = acc(0.16, 30), a3 = set * 1.21;
      /* hydrotest */
      var lsr = v.lsr > 0 ? v.lsr : 1, sts = Math.min(v.sts > 0 ? v.sts : 1, 6.5), hv = 1.3 * DP * lsr, hp = 1.5 * DP * sts;
      steps.push(['Vessel hydrotest (UG-99(b))', '1.3 × ' + b1(DP) + ' × ' + F(lsr, 3), b2(hv) + ' barg at top']);
      steps.push(['Piping hydrotest (B31.3 345.4.2)', '1.5 × ' + b1(DP) + ' × ' + F(sts, 3) + (v.sts > 6.5 ? ' (ratio capped at 6.5)' : ''), b2(hp) + ' barg']);

      /* notes */
      notes.push(['Design pressure <b>' + b1(DP) + ' barg</b> at the top' + (v.h > 0 ? ', <b>' + b1(DPb) + ' barg</b> at the bottom' : '') + (FV ? ' and <b>full vacuum</b>' : '') + '; design temperature <b>' + F(DT, 0) + ' °C</b>; MDMT <b>' + F(MDMT, 0) + ' °C</b>. Pressure governed by the ' + govs.join(' and ') + '; temperature by the ' + tGov + '.', 'lead']);
      notes.push(['The margins here are company or project practice, not code. ASME and API set the limits on set pressure, accumulation and test pressure; the margin above operating pressure is your choice. Use your own standard if you have one.']);
      if (src && v.treat === 'design') notes.push([(src.p >= r.dp ? 'The ' + src.n + ' (' + b2(src.p) + ' barg) is above the margin-rule value, so it sets the design pressure. ' : 'The ' + src.n + ' (' + b2(src.p) + ' barg) is below the margin-rule value, so the design pressure already covers it and it is not a relief case.') + (src.p >= r.dp ? 'Rating for it removes this case from the relief valve.' : ''), src.p >= r.dp ? 'warn' : 'good']);
      if (src && v.treat === 'relief') notes.push(['The ' + src.n + ' (' + b2(src.p) + ' barg) is not included in the design pressure. ' + (src.p > set ? 'It is above the set pressure, so the relief valve on this equipment must be sized for it' + (v.src === 'pump' ? ' (pump flow at the relieving pressure, read from the pump curve).' : ' (full flow through the failed valve or regulator).') : 'It is below the set pressure, so it cannot lift the valve.'), src.p > set ? 'warn' : 'good']);
      if (v.steam === 'y' && v.ps > DP) notes.push(['The steam supply (' + b2(v.ps) + ' barg) is above the design pressure. If the vent can be closed during steam-out, either rate for the steam pressure or treat steam as an overpressure case for the relief valve.', 'bad']);
      if (FV) notes.push(['Specify full vacuum (external pressure 1.013 bar) on the data sheet. It usually adds stiffening rings or thickness; a partial vacuum rating is possible only if the lowest absolute pressure is guaranteed.', 'warn']);
      if (v.pmax > 0 && ratio > lim && ratio <= lim + 0.02) notes.push(['Maximum operating pressure is ' + F(ratio * 100, 0) + ' % of the set pressure, just above the ' + F(lim * 100, 0) + ' % guideline (a plain 10 % margin gives 91 %). Acceptable for steady pressure; if the pressure swings, add margin.', 'warn']);
      if (v.pmax > 0 && ratio > lim + 0.02) notes.push(['Maximum operating pressure is ' + F(ratio * 100, 0) + ' % of the set pressure. Spring-loaded valves start to leak at about 92 to 95 % of set; raise the design pressure or reduce the operating pressure, or use a pilot-operated valve (select it above).', 'bad']);
      if (v.pmax > 0 && set - v.pmax < 0.7 && ratio <= lim) notes.push(['Only ' + b2(set - v.pmax) + ' bar between operating and set pressure. Check that normal pressure swings (control overshoot, nitrogen regulator drift) stay below it.', 'warn']);
      if (MDMT < -29) notes.push(['MDMT below −29 °C is outside the UG-20(f) exemption. Carbon steel will probably need impact testing or another material, unless the UCS-66(b) reduction for low coincident stress applies (common for autorefrigeration at low pressure).', 'bad']);
      else if (MDMT < 50) notes.push(['For carbon steel, check material and thickness against the UCS-66 exemption curves. Thick Curve A plate can need impact testing even above 0 °C.']);
      if (v.ar === 'y' && v.tar < v.tmin) notes.push(['Autorefrigeration sets the MDMT. A liquefied gas that loses pressure cools to its boiling point at the new pressure, and the shell cools with it.', 'warn']);
      notes.push(['Hydrotest values use the design pressure as MAWP. If the vessel maker calculates a higher MAWP from the actual thicknesses, the test pressure rises with it. Test water adds its own head at the bottom.']);

      /* diagram points */
      var box = { t0: MDMT, t1: DT, p0: FV ? -ATM : 0, p1: DP };
      var inside = function (t, p) { return t >= box.t0 - 1e-6 && t <= box.t1 + 1e-6 && p >= box.p0 - 1e-6 && p <= box.p1 + 1e-6; };
      var pts = [{ n: 'Normal', t: v.tn, p: v.pn }, { n: 'Max operating', t: v.tmax, p: v.pmax, c: 'mx' }, { n: 'Min temperature', t: v.tmin, p: v.pn, c: 'mn' }];
      if (v.pmin < v.pn - 1e-6) pts.push({ n: 'Min pressure', t: v.tn, p: v.pmin, c: 'mn' });
      if (v.steam === 'y') pts.push({ n: 'Steam-out', t: tS, p: v.ps, c: 'up' });
      if (src) pts.push({ n: v.src === 'pump' ? 'Pump shut-off' : 'Source pressure', t: v.tmax, p: src.p, c: 'up' });
      if (v.ar === 'y') pts.push({ n: 'Autorefrigeration', t: v.tar, p: 0, c: 'mn' });
      pts.forEach(function (p) { p.out = !inside(p.t, p.p); });
      var outs = pts.filter(function (p) { return p.out; });
      if (outs.length) notes.push(['Outside the design envelope: ' + outs.map(function (p) { return esc(p.n); }).join(', ') + '. Each point outside the box needs either a higher rating, a second design condition on the data sheet, or a protective layer (relief valve, interlock).', src && v.treat === 'relief' && outs.length === 1 && /Pump|Source/.test(outs[0].n) ? 'warn' : 'bad']);
      else notes.push(['Every operating and upset point lies inside the design envelope.', 'good']);

      var rows = [
        ['Design pressure (top)', b1(DP), 'barg'],
        ['Design pressure (bottom, with static head)', b1(DPb), 'barg'],
        ['External design pressure', FV ? 'Full vacuum' : 'Not required', ''],
        ['Design temperature', F(DT, 0), '°C'],
        ['Minimum design metal temperature (MDMT)', F(MDMT, 0), '°C'],
        ['Relief valve set pressure', b1(set), 'barg'],
        ['Max operating as % of set', v.pmax > 0 ? F(ratio * 100, 0) : '–', '%'],
        ['Vessel hydrotest, ASME VIII-1', b2(hv), 'barg'],
        ['Piping hydrotest, ASME B31.3', b2(hp), 'barg']
      ];
      return {
        rows: rows, notes: notes,
        svg: diagram({ box: box, pts: pts, bottom: v.h > 0 ? DPb : DP }) + '<p class="dpt-key"><span class="k-box"></span>Design envelope <span class="k-vac"></span>Full vacuum line <span class="k-pt"></span>Operating point <span class="k-out"></span>Outside the envelope</p>',
        tables: [
          { title: 'Working steps', head: ['Step', 'Working', 'Result'], rows: steps },
          { title: 'Maximum pressure during relief (MAWP = design pressure)', head: ['Case', 'Allowed overpressure', 'Maximum pressure, barg'], rows: [
            ['Single relief device', '10 % or 0.2 bar, whichever is greater', b2(a1)],
            ['Multiple relief devices', '16 % or 0.3 bar, whichever is greater', b2(a2)],
            ['External fire', '21 %', b2(a3)]] }
        ]
      };
    },
    refs: [
      'ASME Boiler and Pressure Vessel Code, Section VIII Division 1: UG-20 (design temperature, impact test exemption), UG-99(b) (hydrostatic test 1.3 × MAWP × LSR), UCS-66 (MDMT for carbon steel), UG-125(c) and UG-134 (overpressure and set pressure; from the 2021 edition in UG-150 to UG-156 with device rules in Section XIII).',
      'ASME B31.3 Process Piping, para. 345.4.2: hydrostatic test pressure 1.5 × design pressure × S<sub>T</sub>/S, with S<sub>T</sub>/S not more than 6.5.',
      'API Standard 521, Pressure-relieving and Depressuring Systems, and API 520 Part I: overpressure scenarios (blocked outlet, control valve failure) and operating margin below set pressure.',
      'Crowl D.A., Tipler S.A., “Sizing Pressure-Relief Devices”, Chemical Engineering Progress, October 2013: spring-loaded valves begin to leak at 92 to 95 % of set pressure.',
      'Baron H. et al., “Static Equipment: A Look Inside the How and Why of Specification”, JPT, December 2018: one published table of design pressure margins and the 15 to 20 °C design temperature margin.',
      'Towler G., Sinnott R., Chemical Engineering Design (Butterworth-Heinemann): design pressure, design temperature and full vacuum design.',
      'IAPWS-IF97 region 4 equation for the saturation temperature of steam.'
    ]
  });
})();
