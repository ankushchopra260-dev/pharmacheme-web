/* Two-phase horizontal separator (gas-liquid) sizing.
   Gas capacity: Souders-Brown velocity on the gas area above the high-high liquid level, K for horizontal drums
   (1.25 x the GPSA vertical K, or GPSA horizontal K with the (L/10 ft)^0.56 length correction, or user K).
   Liquid: hold-up, surge and alarm-to-trip times set the LLLL, LLL, NLL, HLL and HHLL heights.
   The diameter and length are stepped (D in 50 mm, L in 100 mm) and the smallest diameter that works, at its shortest length, is reported.
   Nozzles: inlet by momentum (rho v^2) limit for the inlet device, liquid outlet by velocity, vortex check by ANSI/HI 9.8 submergence.
   Needs pce-kit.js. */
(function () {
  'use strict';
  var K = PCEKit, F = K.F, G = K.G, Rg = 8.314462618, g = 9.80665, FT = 0.3048;
  /* GPSA Engineering Data Book, vertical drums with a horizontal mesh pad: K (m/s) by gauge pressure (bar) */
  var KTAB = [[0, 0.107], [7, 0.107], [21, 0.101], [42, 0.092], [63, 0.083], [105, 0.065]];
  function kVert(pg) { if (pg + 1.01325 < 0.9) return 0.061; pg = Math.max(0, Math.min(105, pg)); var i = 0; while (i < KTAB.length - 2 && pg > KTAB[i + 1][0]) i++; var a = KTAB[i], b = KTAB[i + 1]; return a[1] + (b[1] - a[1]) * (pg - a[0]) / (b[0] - a[0]); }
  /* GPSA horizontal drum, 10 ft long: K = 0.40 to 0.50 ft/s; other lengths x (L/10 ft)^0.56. The lower end is used, derated with pressure (and under vacuum) in the same ratio as the vertical K. */
  var KH10 = 0.40 * FT;
  var LIM = { none: 1400, hop: 2100, vane: 6000 };
  /* Schedule 40 inside diameters, mm, for nominal sizes (inch) */
  var NPS = [['1', 26.6], ['1½', 40.9], ['2', 52.5], ['3', 77.9], ['4', 102.3], ['6', 154.1], ['8', 202.7], ['10', 254.5], ['12', 303.2], ['14', 333.4], ['16', 381.0], ['18', 428.7], ['20', 477.8], ['24', 574.6]];
  function nps(dmm) { for (var i = 0; i < NPS.length; i++) if (NPS[i][1] >= dmm) return NPS[i]; return null; }

  /* area of the liquid segment of a horizontal cylinder of radius R filled to height h */
  function seg(h, R) { if (h <= 0) return 0; if (h >= 2 * R) return Math.PI * R * R; return R * R * Math.acos((R - h) / R) - (R - h) * Math.sqrt(2 * R * h - h * h); }
  function hOf(A, R) { var a = 0, b = 2 * R; if (A >= Math.PI * R * R) return 2 * R; for (var i = 0; i < 60; i++) { var m = (a + b) / 2; if (seg(m, R) < A) a = m; else b = m; } return (a + b) / 2; }

  function levels(D, L, v, Ql) {
    var R = D / 2, gap = v.gap / 1000, out = [], h = v.h0 / 1000, vol = seg(h, R) * L;
    out.push(['LLLL', h, vol]);
    [['LLL', v.ta], ['NLL', v.th], ['HLL', v.ts], ['HHLL', v.ta]].forEach(function (s) {
      vol += Ql * s[1] * 60; var hn = Math.max(hOf(vol / L, R), h + gap); vol = Math.max(vol, seg(hn, R) * L); h = hn; out.push([s[0], h, vol]);
    });
    return out;
  }

  function tryDrum(D, L, c, v) {
    var lv = levels(D, L, v, c.Ql), hh = lv[4][1], Hg = D - hh, Hmin = Math.max(0.2 * D, c.dem ? 0.6 : 0.3);
    if (Hg < Hmin - 1e-9) return null;
    var Ag = Math.PI * D * D / 4 - seg(hh, D / 2), vg = c.Qg / Ag;
    var Kh = c.kb === 'gpsa' ? KH10 * (c.kv / 0.107) * Math.pow(L / (10 * FT), 0.56) * c.mf * v.kf : c.kb === 'user' ? v.ku : 1.25 * c.kv * c.mf * v.kf;
    var va = Kh * c.sq;
    if (vg > va) return null;
    var vt = 0.75 * (c.kb === 'user' ? v.ku / 1.25 : c.kv * c.mf * v.kf) * c.sq, Lset = vg * Hg / vt;
    if (L < Lset) return null;
    return { D: D, L: L, lv: lv, Hg: Hg, Hmin: Hmin, Ag: Ag, vg: vg, Kh: Kh, va: va, vt: vt, Lset: Lset };
  }

  function solve(c, v) {
    var best = null, alt = [];
    for (var D = 0.3; D <= 6.0001 && alt.length < 4; D = Math.round((D + 0.05) * 1000) / 1000) {
      var L0 = Math.ceil(v.ldmin * D * 10 - 1e-9) / 10, L1 = v.ldmax * D, r = null;
      for (var L = L0; L <= L1 + 1e-9; L = Math.round((L + 0.1) * 10) / 10) { r = tryDrum(D, L, c, v); if (r) break; }
      if (r) { if (!best) best = r; alt.push(r); }
    }
    return { best: best, alt: alt };
  }

  function svg(r) {
    var W = 560, H = 190, x0 = 100, x1 = 440, yT = 30, yB = 160, D = r.D, sc = (yB - yT) / D, hr = (yB - yT) / 2 * 0.5;
    var Y = function (h) { return yB - h * sc; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sketch of the horizontal drum with liquid levels">';
    s += '<path d="M' + x0 + ' ' + yT + ' H' + x1 + ' A' + hr + ' ' + (yB - yT) / 2 + ' 0 0 1 ' + x1 + ' ' + yB + ' H' + x0 + ' A' + hr + ' ' + (yB - yT) / 2 + ' 0 0 1 ' + x0 + ' ' + yT + ' Z" class="pk-frame" style="stroke:var(--paper);stroke-width:1.5"/>';
    s += '<rect x="' + x0 + '" y="' + Y(r.lv[2][1]) + '" width="' + (x1 - x0) + '" height="' + (yB - Y(r.lv[2][1])) + '" style="fill:#5B9BFF;fill-opacity:.18"/>';
    var cls = ['pk-l3', 'pk-l1', 'pk-l0', 'pk-l1', 'pk-l3'];
    r.lv.forEach(function (l, i) { var y = Y(l[1]); s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + y + '" y2="' + y + '" class="pk-l ' + cls[i] + (i === 2 ? '' : ' pk-dash') + '" style="stroke-width:1.2"/><text x="' + (i % 2 ? x0 - hr - 6 : x1 + hr + 6) + '" y="' + (y + 4) + '"' + (i % 2 ? ' text-anchor="end"' : '') + ' class="pk-ax">' + l[0] + ' ' + F(l[1] * 1000, 0) + '</text>'; });
    s += '<text x="' + ((x0 + x1) / 2) + '" y="' + (yT - 10) + '" text-anchor="middle" class="pk-ax">T/T ' + F(r.L * 1000, 0) + ' mm, ID ' + F(D * 1000, 0) + ' mm (levels in mm from the bottom)</text>';
    s += '<text x="' + (x0 + 6) + '" y="' + (yT + 16) + '" class="pk-ax">gas</text><text x="' + (x0 + 6) + '" y="' + (yB - 6) + '" class="pk-ax">liquid</text>';
    return s + '</svg>';
  }

  K.add('hsep', {
    title: 'Two-phase horizontal separator',
    sub: 'Diameter and tangent-to-tangent length from the Souders–Brown gas velocity and the liquid hold-up, surge and alarm times; level settings, inlet and liquid outlet nozzles, vortex check',
    inputs: [
      { type: 'head', label: 'Gas' },
      { k: 'W', label: 'Gas flow', unit: 'kg/h', v: 2500 }, { k: 'M', label: 'Molecular weight of the gas', unit: 'kg/kmol', v: 28 },
      { k: 'p', neg: true, label: 'Operating pressure', v: 3 }, { k: 'u', label: 'Pressure unit', type: 'sel', v: 'barg', opts: K.pOpts(['barg', 'bara', 'kscg', 'kpaa']) },
      { k: 't', label: 'Temperature', unit: '°C', v: 40 }, { k: 'Z', label: 'Compressibility Z', v: 1 },
      { type: 'head', label: 'Liquid' },
      { k: 'wl', label: 'Liquid flow', unit: 'kg/h', v: 12000 }, { k: 'rl', label: 'Liquid density', unit: 'kg/m³', v: 850 },
      { type: 'head', label: 'Gas capacity (K)' },
      { k: 'kb', label: 'K basis', type: 'sel', v: 'svr', opts: [['svr', '1.25 × GPSA vertical K (Svrcek and Monnery)'], ['gpsa', 'GPSA horizontal: 0.122 m/s × (L / 3.05 m)^0.56, derated with pressure'], ['user', 'My own K']] },
      { k: 'ku', label: 'K for horizontal gas flow', unit: 'm/s', v: 0.13, show: function (v) { return v.kb === 'user'; }, help: 'From the mist eliminator maker, for the pad or vane pack you will fit. A mist eliminator is assumed for the gas space' },
      { k: 'mesh', label: 'Mist eliminator', type: 'sel', v: 'y', opts: [['y', 'Wire-mesh pad'], ['n', 'None (half the K)']], show: function (v) { return v.kb !== 'user'; } },
      { k: 'kf', label: 'Service factor on K', v: 1, show: function (v) { return v.kb !== 'user'; }, help: 'GPSA: 0.6 to 0.8 for glycol and amine solutions, 0.7 to 0.8 for compressor suction scrubbers, 1 otherwise' },
      { type: 'head', label: 'Liquid levels' },
      { k: 'th', label: 'Hold-up time, NLL to LLL', unit: 'min', v: 5, help: 'Time for the operator to act before the low level alarm. 5 min is common for column feed and reflux drums' },
      { k: 'ts', label: 'Surge time, NLL to HLL', unit: 'min', v: 3, help: 'Room for upstream slugs and level swings' },
      { k: 'ta', label: 'Alarm to trip time (LLL to LLLL and HLL to HHLL)', unit: 'min', v: 1 },
      { k: 'h0', label: 'LLLL height above the bottom of the shell', unit: 'mm', v: 200, help: 'Keeps the liquid outlet covered. Check it against the vortex submergence in the results' },
      { k: 'gap', label: 'Minimum gap between two levels', unit: 'mm', v: 100, help: 'So the level transmitter can tell the alarms and trips apart. Use your company practice' },
      { k: 'ldmin', label: 'Smallest L/D to try', v: 2.5 }, { k: 'ldmax', label: 'Largest L/D to try', v: 5 },
      { type: 'head', label: 'Nozzles' },
      { k: 'dev', label: 'Inlet device', type: 'sel', v: 'hop', opts: [['none', 'None (plain nozzle), ρv² ≤ 1,400 Pa'], ['hop', 'Half-open pipe, ρv² ≤ 2,100 Pa'], ['vane', 'Vane-type inlet, ρv² ≤ 6,000 Pa (low end of 6,000 to 8,000)']] },
      { k: 'vlo', label: 'Liquid outlet velocity limit', unit: 'm/s', v: 1 }
    ],
    example: { v: { W: 2500, M: 28, p: 3, u: 'barg', t: 40, Z: 1, wl: 12000, rl: 850, kb: 'svr', mesh: 'y', kf: 1, th: 5, ts: 3, ta: 1, h0: 200, gap: 100, ldmin: 2.5, ldmax: 5, dev: 'hop', vlo: 1 } },
    run: function (v) {
      var Pa = K.toBarA(v.p, v.u) * 1e5, pg = Pa / 1e5 - 1.01325, rg = Pa * v.M / (v.Z * Rg * 1000 * (v.t + 273.15));
      if (!(v.rl > rg)) return { rows: [], notes: [['Liquid density must be above the gas density.', 'bad']] };
      if (!(v.ldmax >= v.ldmin) || !(v.ldmin > 0)) return { rows: [], notes: [['Enter a smallest L/D above zero and a largest L/D at least as big.', 'bad']] };
      if (v.kb === 'user' && !(v.ku > 0)) return { rows: [], notes: [['Enter a K value above zero.', 'bad']] };
      if (!(v.W > 0)) return { rows: [], notes: [['Enter a gas flow above zero.', 'bad']] };
      var c = { Qg: v.W / 3600 / rg, Ql: v.wl / 3600 / v.rl, kb: v.kb, kv: kVert(pg), mf: v.mesh === 'n' ? 0.5 : 1, dem: v.kb === 'user' || v.mesh !== 'n', sq: Math.sqrt((v.rl - rg) / rg) };
      var s = solve(c, v), r = s.best;
      if (!r) return { rows: [], notes: [['No drum up to 6 m diameter meets these conditions within the L/D range. Widen the L/D range, shorten the times, or split the duty between two drums.', 'bad']] };
      var lv = r.lv, nll = lv[2], Vnll = nll[2], tres = c.Ql > 0 ? Vnll / c.Ql / 60 : NaN;
      /* inlet nozzle */
      var Qm = c.Qg + c.Ql, rm = (v.W + v.wl) / 3600 / Qm, lim = LIM[v.dev], vin = Math.sqrt(lim / rm), din = Math.sqrt(4 * Qm / (Math.PI * vin)) * 1000, nIn = nps(din);
      var vinA = nIn ? Qm / (Math.PI * Math.pow(nIn[1] / 1000, 2) / 4) : NaN, mvA = rm * vinA * vinA;
      /* liquid outlet and vortex submergence, ANSI/HI 9.8: S = d (1 + 2.3 Fr), Fr = v / sqrt(g d) */
      var rows = [['Inside diameter', F(r.D * 1000, 0), 'mm'], ['Length, tangent to tangent', F(r.L * 1000, 0), 'mm'], ['L/D', F(r.L / r.D, 2), ''],
        ['Gas velocity above HHLL', F(r.vg, 3), 'm/s'], ['Allowable gas velocity', F(r.va, 3), 'm/s (' + F(r.vg / r.va * 100, 0) + ' % used)'], ['K used (horizontal)', F(r.Kh, 3), 'm/s'],
        ['Gas density', G(rg, 4), 'kg/m³'], ['Actual gas flow', G(c.Qg * 3600, 4), 'm³/h'], ['Liquid flow', G(c.Ql * 3600, 4), 'm³/h'],
        ['Liquid residence time at NLL', c.Ql > 0 ? F(tres, 1) : '–', 'min'], ['Gas space above HHLL', F(r.Hg * 1000, 0), 'mm (minimum ' + F(r.Hmin * 1000, 0) + ')'],
        ['Inlet nozzle, minimum ID', F(din, 0), 'mm (ρv² ≤ ' + F(lim, 0) + ' Pa)'], ['Inlet nozzle, next size', nIn ? nIn[0] + '"' : 'over 24"', nIn ? 'Sch 40 ID ' + F(nIn[1], 1) + ' mm, ρv² ' + F(mvA, 0) + ' Pa' : '']];
      var notes = [], vort = null;
      if (c.Ql > 0) {
        var dlo = Math.sqrt(4 * c.Ql / (Math.PI * v.vlo)) * 1000, nLo = nps(dlo), dA = nLo ? nLo[1] / 1000 : dlo / 1000, vA = c.Ql / (Math.PI * dA * dA / 4), Fr = vA / Math.sqrt(g * dA), S = dA * (1 + 2.3 * Fr);
        rows.push(['Liquid outlet, minimum ID', F(dlo, 0), 'mm (' + v.vlo + ' m/s)'], ['Liquid outlet, next size', nLo ? nLo[0] + '"' : 'over 24"', nLo ? 'velocity ' + F(vA, 2) + ' m/s' : ''], ['Submergence to avoid a vortex (HI 9.8)', F(S * 1000, 0), 'mm above the outlet; LLLL gives ' + F(lv[0][1] * 1000, 0)]);
        vort = S > lv[0][1] ? ['Vortex: the liquid above the outlet at LLLL (' + F(lv[0][1] * 1000, 0) + ' mm) is less than the ' + F(S * 1000, 0) + ' mm needed by the ANSI/HI 9.8 rule. Fit a vortex breaker, or raise LLLL.', 'warn']
          : ['Vortex: LLLL gives more submergence than the ANSI/HI 9.8 rule asks for. Most design guides still fit a vortex breaker on every separator liquid outlet; it costs little.', 'good'];
      }
      notes.push(['v<sub>allow</sub> = K &radic;((&rho;<sub>L</sub> − &rho;<sub>G</sub>)/&rho;<sub>G</sub>) on the gas area above HHLL. The diameter is stepped in 50 mm and the length in 100 mm; the result is the smallest diameter that works, at its shortest length. The dished heads are not counted: they are a small extra margin.', 'lead']);
      if (r.vg / r.va > 0.98 && r.Hg - r.Hmin < 0.06) notes.push(['Gas velocity and gas space are both close to their limits. Rounding the diameter up by 100 mm gives useful margin.']);
      notes.push(['Droplet settling check (Svrcek and Monnery): a droplet falling at 0.75 × the vertical Souders–Brown velocity (' + F(r.vt, 3) + ' m/s) from the top of the shell to HHLL needs ' + F(r.Lset * 1000, 0) + ' mm of length; the drum gives ' + F(r.L * 1000, 0) + ' mm, less the nozzle zones. With the gas velocity inside the K limit and L/D of 2.5 or more this check rarely governs.']);
      if (vort) notes.push(vort);
      if (rm * vinA * vinA > lim * 1.001) notes.push(['The inlet nozzle is at the largest size listed and still above the momentum limit. Use a better inlet device or two inlets.', 'warn']);
      notes.push(['Mist eliminator: a mesh pad in a horizontal drum is laid flat in the gas space or fitted as a vertical pad before the gas outlet. A vane pack takes more liquid and dirt and usually a higher K; use the maker’s K for either and enter it with “My own K”.']);
      if (pg + 1.01325 < 0.9) notes.push(['Under vacuum the GPSA K for vapours (0.061 m/s vertical) is used as the base' + (v.kb === 'gpsa' ? ', and the horizontal K is cut in the same ratio' : '') + '.', 'warn']);
      if (v.kb === 'gpsa' && r.L < 10 * FT) notes.push(['The drum is shorter than 10 ft (3.05 m), so the GPSA length factor (' + F(Math.pow(r.L / (10 * FT), 0.56), 2) + ') lowers K.']);
      var tLev = { title: 'Level settings (height from the bottom of the shell)', head: ['Level', 'Height, mm', '% of ID', 'Liquid volume, m³', 'Minutes from NLL (− below)'],
        rows: lv.map(function (l) { return [l[0], F(l[1] * 1000, 0), F(l[1] / r.D * 100, 0), F(l[2], 3), c.Ql > 0 ? F((l[2] - Vnll) / c.Ql / 60, 1) : '–']; }) };
      var tAlt = { title: 'Other drums that also work (shortest length at each diameter)', head: ['ID, mm', 'T/T, mm', 'L/D', 'Gas velocity / allowable', 'Shell volume, m³'],
        rows: s.alt.map(function (a) { return [F(a.D * 1000, 0), F(a.L * 1000, 0), F(a.L / a.D, 2), F(a.vg / a.va * 100, 0) + ' %', F(Math.PI * a.D * a.D / 4 * a.L, 2)]; }) };
      var steps = { title: 'Worked steps', head: ['Step', 'Working'], rows: [
        ['1. Gas density', 'ρG = P M / (Z R T) = ' + F(Pa / 1000, 1) + ' kPa × ' + v.M + ' / (' + v.Z + ' × 8.314 × ' + F(v.t + 273.15, 2) + ') = ' + G(rg, 4) + ' kg/m³'],
        ['2. Volumetric flows', 'Qg = ' + v.W + ' / ' + G(rg, 4) + ' = ' + G(c.Qg * 3600, 4) + ' m³/h; QL = ' + v.wl + ' / ' + v.rl + ' = ' + G(c.Ql * 3600, 4) + ' m³/h'],
        ['3. Allowable gas velocity', 'K = ' + F(r.Kh, 3) + ' m/s; v = ' + F(r.Kh, 3) + ' × √((' + v.rl + ' − ' + G(rg, 4) + ') / ' + G(rg, 4) + ') = ' + F(r.va, 3) + ' m/s'],
        ['4. Liquid volumes', 'Hold-up ' + G(c.Ql * v.th * 60, 3) + ' m³, surge ' + G(c.Ql * v.ts * 60, 3) + ' m³, each alarm band ' + G(c.Ql * v.ta * 60, 3) + ' m³'],
        ['5. Levels in a ' + F(r.D * 1000, 0) + ' × ' + F(r.L * 1000, 0) + ' mm drum', 'HHLL at ' + F(lv[4][1] * 1000, 0) + ' mm leaves ' + F(r.Hg * 1000, 0) + ' mm of gas space (needs ≥ max(0.2 D, ' + (c.dem ? '600' : '300') + ' mm) = ' + F(r.Hmin * 1000, 0) + ' mm)'],
        ['6. Gas velocity check', 'Gas area above HHLL ' + F(r.Ag, 4) + ' m²; v = ' + G(c.Qg, 4) + ' / ' + F(r.Ag, 4) + ' = ' + F(r.vg, 3) + ' m/s ≤ ' + F(r.va, 3) + ' m/s'],
        ['7. Inlet nozzle', 'ρm = ' + G(rm, 4) + ' kg/m³; v ≤ √(' + lim + ' / ρm) = ' + F(vin, 2) + ' m/s; d = √(4 × ' + G(Qm, 4) + ' / (π × ' + F(vin, 2) + ')) = ' + F(din, 0) + ' mm']] };
      return { rows: rows, svg: svg(r), tables: [steps, tLev, tAlt], notes: notes };
    },
    refs: ['Gas Processors Suppliers Association, <i>Engineering Data Book</i>, Section 7, Separation Equipment: Souders–Brown K for vertical drums with mesh pads (0.107 m/s up to 7 barg, falling with pressure), horizontal drums (0.40 to 0.50 ft/s at 10 ft length, scaled by (L/10)<sup>0.56</sup> for other lengths), half K without a mesh pad, service factors.',
      'Svrcek W.Y., Monnery W.D., “Design two-phase separators within the right limits”, <i>Chem. Eng. Progress</i>, Oct. 1993: K for horizontal drums about 1.25 × the vertical K; gas space above the highest level the larger of 20 % of the diameter or 2 ft (600 mm) with a mist eliminator, 1 ft (300 mm) without; droplet settling at 0.75 × the terminal velocity.',
      'Inlet momentum limits ρv² for no inlet device (1,400 Pa), half-open pipe (2,100 Pa) and vane-type inlets (6,000 to 8,000 Pa; 6,000 used here) as commonly published in operator design practices; see also the SPE PetroWiki pages on separator inlets.',
      'ANSI/HI 9.8, Rotodynamic Pumps for Pump Intake Design: minimum submergence S = d (1 + 2.3 Fr) to avoid air-entraining vortices.',
      'Branan C.R., <i>Rules of Thumb for Chemical Engineers</i>: liquid residence times for drums (reflux drums and column bottoms 5 min, fired-heater feed drums 10 min or more).']
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { seg: seg, hOf: hOf, kVert: kVert };
})();
