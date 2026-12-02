/* PharmaChemE storage tank design (API 650, one-foot method). Engine: window.PCE_TANK.design(input). */
(function () {
  'use strict';
  const RHO = 7850, g = 9.81;
  // Table 5-2a (SI), MPa: product design stress Sd, hydrostatic test stress St, yield Fy
  const MAT = {
    'A283-C': { name: 'A 283 Grade C', Sd: 137, St: 154, Fy: 205 },
    'A285-C': { name: 'A 285 Grade C', Sd: 137, St: 154, Fy: 205 },
    'A36': { name: 'A 36', Sd: 160, St: 171, Fy: 250 },
    'A516-55': { name: 'A 516 Grade 55 (380)', Sd: 137, St: 154, Fy: 205 },
    'A516-60': { name: 'A 516 Grade 60 (415)', Sd: 147, St: 165, Fy: 220 },
    'A516-65': { name: 'A 516 Grade 65 (450)', Sd: 160, St: 180, Fy: 240 },
    'A516-70': { name: 'A 516 Grade 70 (485)', Sd: 173, St: 195, Fy: 260 },
    'A537-1': { name: 'A 537 Class 1', Sd: 194, St: 208, Fy: 345 }
  };
  const PLATES = [5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 32, 35, 38, 40, 45];
  const up = t => { for (const p of PLATES) if (p >= t - 1e-9) return p; return null; };
  const shellMin = D => D < 15 ? 5 : D < 36 ? 6 : D <= 60 ? 8 : 10;               // 5.6.1.1
  const topAngle = D => D <= 11 ? { s: '50 × 50 × 5', m: 3.77 } : D <= 18 ? { s: '50 × 50 × 6', m: 4.47 } : { s: '75 × 75 × 10', m: 11.1 }; // 5.1.5.9(e)
  // Table 5-1a (SI): annular plate thickness, mm, by first-course thickness and stress in the first course
  const ANN_T = [19, 25, 32, 40, 45], ANN_S = [190, 210, 220, 250];
  const ANN = [[6, 6, 7, 9], [6, 7, 10, 11], [6, 9, 12, 14], [8, 11, 14, 17], [9, 13, 16, 19]];
  function annular(t1, stress) {
    let r = ANN_T.findIndex(x => t1 <= x + 1e-9); if (r < 0) return null;
    let c = ANN_S.findIndex(x => stress <= x + 1e-9); if (c < 0) return null;
    return ANN[r][c];
  }

  function design(I) {
    const D = +I.D, H = +I.H, HL = Math.min(+I.HL, H), G = +I.G, M = MAT[I.mat] || MAT['A516-70'];
    const CAs = +I.CAs || 0, CAb = +I.CAb || 0, CAr = +I.CAr || 0, w = +I.course || 2.5, V = +I.V || 190;
    const Pi = +I.Pi || 0, Pe = +I.Pe || 0, Lr = Math.max(1.0, +I.Lr || 1.0), Sn = +I.snow || 0;
    const warn = [], notes = [];
    if (!(D > 0 && H > 0 && HL > 0 && G > 0)) return { error: 'Enter a diameter, shell height, design liquid level and specific gravity above zero.' };
    if (D > 60) warn.push('The one-foot method is only allowed up to 60 m diameter. Use the variable-design-point method (API 650 5.6.4) for this tank.');
    if (Pi > 18) warn.push('Design internal pressure above 18 kPa is outside API 650 (Annex F limit). Use API 620.');
    if (Pi > 0) notes.push('Internal pressure is added to the liquid head for the design condition (Annex F): H + P/(9.8 G).');
    if (Pe > 0.25) warn.push('Design external pressure above 0.25 kPa needs Annex V checks, which this tool does not do.');
    // ---- shell, course by course from the bottom
    const n = Math.ceil(H / w - 1e-9), tmin = shellMin(D), courses = [];
    let z = 0;
    for (let i = 0; i < n; i++) {
      const h = Math.min(w, H - z), Hc = HL - z;                      // liquid height above the bottom of this course
      const Hd = Math.max(0, Hc + Pi / (9.8 * G));
      const td = Hd > 0.3 ? 4.9 * D * (Hd - 0.3) * G / M.Sd + CAs : CAs;
      const tt = Hc > 0.3 ? 4.9 * D * (Hc - 0.3) / M.St : 0;
      const req = Math.max(td, tt, tmin);
      const t = up(req);
      courses.push({ i: i + 1, z, h, Hc, td, tt, tmin, req, t, gov: req === tmin ? 'minimum' : td >= tt ? 'design' : 'test' });
      if (t == null) warn.push('Course ' + (i + 1) + ' needs more than 45 mm: outside the plate limit of API 650 (4.2.1.4). Use a stronger plate or a smaller diameter.');
      z += h;
    }
    const t1 = courses[0].t || 45;
    // ---- bottom and annular (5.4, 5.5)
    const Hd1 = HL + Pi / (9.8 * G);
    const sProd = Hd1 > 0.3 ? 4.9 * D * (Hd1 - 0.3) * G / Math.max(1, t1 - CAs) : 0;
    const sTest = HL > 0.3 ? 4.9 * D * (HL - 0.3) / t1 : 0;
    const needAnn = sProd > 160 || sTest > 171 || !!I.forceAnnular;
    const bottomT = up(6 + CAb);
    let ann = null;
    if (needAnn) {
      const s = Math.max(sTest, sProd), tb = annular(Math.max(1, t1 - CAs), s);
      if (tb == null) warn.push('The stress in the first course is above the range of Table 5-1a; annular plate thickness must be set by special design.');
      const tbN = tb == null ? null : up(tb + CAb);
      const L = tb == null ? 600 : Math.max(600, 215 * tb / Math.sqrt(HL * G));
      ann = { tb, t: tbN, width: L, stress: s, sProd, sTest, reason: I.forceAnnular && !(sProd > 160 || sTest > 171) ? 'chosen' : 'required' };
    }
    // ---- roof (5.10)
    const roof = { type: I.roof || 'cone-supported' };
    const dl = t => t * 1e-3 * RHO * g / 1000;                       // kPa per plate thickness, mm
    const T = t => { const DL = dl(t), L = Math.max(Lr, Sn); return Math.max(DL + L + 0.4 * Pe, DL + Pe + 0.4 * L); };
    if (roof.type === 'cone-supported') {
      roof.slope = +I.slope || 1 / 16; roof.theta = Math.atan(roof.slope);
      if (roof.slope < 1 / 16 - 1e-9) warn.push('Supported cone roofs need a slope of at least 1:16 (5.10.4.1).');
      roof.treq = 5 + CAr; roof.t = up(roof.treq);
      notes.push('Supported cone roof: rafters, girders and columns are not designed here. API 650 limits the roof plate span between rafters (5.10.4.4).');
    } else if (roof.type === 'cone-self') {
      roof.theta = (+I.angle || 15) * Math.PI / 180;
      const deg = roof.theta * 180 / Math.PI;
      if (deg < 9.5 || deg > 37) warn.push('Self-supporting cone roofs need a cone angle between 9.5° and 37° (5.10.5.1).');
      let t = 5; for (let k = 0; k < 6; k++) t = Math.max(5, D / (4.8 * Math.sin(roof.theta)) * Math.sqrt(T(t + CAr) / 2.2));
      roof.tcalc = t; roof.treq = t + CAr; roof.t = up(roof.treq);
      if (t > 13) warn.push('The self-supporting cone roof needs more than 13 mm (corroded): too large for a self-supporting roof. Use a supported roof, a steeper cone or a dome.');
    } else if (roof.type === 'dome') {
      roof.rr = (+I.rr || 1.0) * D;
      if (roof.rr < 0.8 * D - 1e-9 || roof.rr > 1.2 * D + 1e-9) warn.push('Dome radius must be between 0.8 D and 1.2 D (5.10.6.1).');
      let t = 5; for (let k = 0; k < 6; k++) t = Math.max(5, roof.rr / 2.4 * Math.sqrt(T(t + CAr) / 2.2));
      roof.tcalc = t; roof.treq = t + CAr; roof.t = up(roof.treq);
      if (t > 13) warn.push('The dome roof needs more than 13 mm (corroded); reduce the dome radius or support the roof.');
    } else { roof.type = 'open'; roof.t = 0; notes.push('Open top with a floating roof: the floating roof, its seals and supports are not designed here.'); }
    if (roof.t != null && roof.type !== 'open') roof.T = T(roof.t);
    if (roof.type !== 'open' && roof.t == null) roof.t = 13 + CAr;
    // roof geometry
    let roofArea = 0, roofH = 0;
    const R = D / 2;
    if (roof.type === 'cone-supported' || roof.type === 'cone-self') { roofH = R * Math.tan(roof.theta); roofArea = Math.PI * R * Math.hypot(R, roofH); }
    else if (roof.type === 'dome') { roofH = roof.rr - Math.sqrt(roof.rr * roof.rr - R * R); roofArea = 2 * Math.PI * roof.rr * roofH; }
    roof.h = roofH; roof.area = roofArea;
    // ---- wind girders (5.9)
    const wind = { V };
    const top = topAngle(D);
    if (roof.type === 'open') { wind.Ztop = D * D * H / 17 * Math.pow(V / 190, 2); notes.push('Open-top tank: the top wind girder is sized for section modulus Z; choose a section with at least this Z.'); }
    else wind.topAngle = top.s;
    const tTop = Math.min(...courses.map(c => c.t || 45));
    wind.tThin = tTop;
    wind.H1 = 9.47 * tTop * Math.sqrt(Math.pow(tTop / D, 3)) * Math.pow(190 / V, 2);
    wind.Wtr = courses.reduce((s, c) => s + c.h * Math.sqrt(Math.pow(tTop / (c.t || 45), 5)), 0);
    wind.nInt = wind.Wtr > wind.H1 ? Math.ceil(wind.Wtr / wind.H1 - 1e-9) - 1 : 0;
    if (wind.nInt) wind.Zint = D * D * wind.H1 / 17 * Math.pow(V / 190, 2);
    if (Pe > 0) notes.push('The intermediate wind girder check here uses wind only. A design vacuum reduces the allowed unstiffened height (5.9.7.1 note).');
    // ---- weights, kg
    const shellW = courses.reduce((s, c) => s + Math.PI * D * c.h * (c.t || 45) / 1000 * RHO, 0);   // D is the centreline diameter of the bottom course
    const shellWcor = courses.reduce((s, c) => s + Math.PI * D * c.h * Math.max(0, (c.t || 45) - CAs) / 1000 * RHO, 0);
    const proj = 0.05, Dout = D + 2 * t1 / 1000 + 2 * proj;
    let bottomW, annW = 0;
    if (ann && ann.t) {
      const ri = R - ann.width / 1000, ro = Dout / 2;
      annW = Math.PI * (ro * ro - ri * ri) * ann.t / 1000 * RHO;
      bottomW = Math.PI * ri * ri * bottomT / 1000 * RHO * 1.0;
    } else bottomW = Math.PI * Dout * Dout / 4 * bottomT / 1000 * RHO;
    const roofW = roof.type === 'open' ? 0 : roofArea * roof.t / 1000 * RHO;
    const angleW = roof.type === 'open' ? 0 : Math.PI * D * top.m;
    const total = shellW + bottomW + annW + roofW + angleW;
    // ---- capacities and loads
    const A = Math.PI * D * D / 4;
    const cap = { nominal: A * H, max: A * HL, working: A * Math.max(0, HL - (+I.LL || 0)), water: A * HL * 1000 };
    const foundation = { shellLine: (shellW + roofW + angleW) * g / (Math.PI * D) / 1000, bottomP: HL * G * 1000 * g / 1000, testP: HL * 1000 * g / 1000 };
    // ---- wind overturning, unanchored (5.11.2), fixed-roof tanks
    let stab = null;
    if (roof.type !== 'open') {
      const q = Math.pow(V / 190, 2), Fs = 0.86 * q * D * H, Fr = 1.44 * q * A;   // kN
      const Mw = Fs * H / 2 + Fr * D / 2;                                         // kN·m
      const Mpi = Pi * A * D / 2;
      const MDL = (shellW + angleW) * g / 1000 * D / 2, MDLR = roofW * g / 1000 * D / 2;   // nominal weights (5.11.2)
      const tbS = Math.max(0.1, (ann && ann.t ? ann.t : bottomT) - CAb), Fby = (I.bottomFy || M.Fy);
      const wL = Math.min(59 * tbS * Math.sqrt(Fby * HL), 140.8 * HL * D) / 1000;  // kN/m
      const MF = D / 2 * wL * Math.PI * D;
      const Fp = 0.4;
      const c1 = { lhs: 0.6 * Mw + Mpi, rhs: MDL / 1.5 + MDLR }, c2 = { lhs: Mw + Fp * Mpi, rhs: (MDL + MF) / 2 + MDLR };
      stab = { Fs, Fr, Mw, Mpi, MDL, MDLR, MF, wL, c1, c2, ok: c1.lhs < c1.rhs && c2.lhs < c2.rhs };
      if (!stab.ok) warn.push('Wind overturning: the unanchored tank fails 5.11.2. Anchor the tank (5.12) or check with the full method.');
    }
    // ---- plate list
    const L = +I.plateL || 10;
    const bom = courses.map(c => { const circ = Math.PI * (D + c.t / 1000); return { item: 'Shell course ' + c.i, t: c.t, size: c.h.toFixed(3) + ' × ' + L + ' m', qty: Math.ceil(circ / L - 1e-9), mass: Math.PI * D * c.h * (c.t || 45) / 1000 * RHO }; });
    const plateA = 2.5 * L;
    if (ann && ann.t) {
      const ri = R - ann.width / 1000, ro = Dout / 2;
      bom.push({ item: 'Annular plates', t: ann.t, size: ((ro - ri) * 1000).toFixed(0) + ' mm wide ring', qty: Math.ceil(Math.PI * 2 * ro / L), mass: annW });
      bom.push({ item: 'Bottom plates', t: bottomT, size: '2.5 × ' + L + ' m', qty: Math.ceil(Math.PI * ri * ri / plateA * 1.1), mass: bottomW });
    } else bom.push({ item: 'Bottom plates', t: bottomT, size: '2.5 × ' + L + ' m', qty: Math.ceil(A / plateA * 1.1), mass: bottomW });
    if (roof.type !== 'open') {
      bom.push({ item: roof.type === 'dome' ? 'Dome roof plates' : 'Cone roof plates', t: roof.t, size: '2.5 × ' + L + ' m', qty: Math.ceil(roofArea / plateA * 1.1), mass: roofW });
      bom.push({ item: 'Top angle ' + top.s, t: null, size: (Math.PI * D).toFixed(1) + ' m', qty: 1, mass: angleW });
    }
    return { input: { D, H, HL, G, mat: M, CAs, CAb, CAr, V, Pi, Pe, Lr, Sn }, courses, tmin, bottom: { t: bottomT }, ann, roof, wind, weights: { shell: shellW, shellCorroded: shellWcor, bottom: bottomW, annular: annW, roof: roofW, angle: angleW, total }, cap, foundation, stab, bom, warn, notes };
  }
  window.PCE_TANK = { design, MAT, PLATES, shellMin, annular, topAngle };
})();

/* ---------------- page ---------------- */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const root = document.getElementById('tank');
  if (!root || !window.PCE_TANK) return;
  const TK = window.PCE_TANK, $ = s => root.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('en-IN', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d });
  const PRESETS = {
    solvent: { label: 'Solvent tank, 12 m', D: 12, H: 12, HL: 11, LL: 0.6, G: 0.87, mat: 'A36', CAs: 1.5, CAb: 1.5, CAr: 1, course: 2.4, plateL: 9.6, V: 160, roof: 'cone-self', angle: 15, rr: 1, slope: 0.0625, Lr: 1.0, snow: 0, Pi: 0, Pe: 0.25 },
    water: { label: 'Fire water tank, 20 m', D: 20, H: 14.4, HL: 13.5, LL: 0.5, G: 1.0, mat: 'A516-70', CAs: 1.5, CAb: 1.5, CAr: 1, course: 2.4, plateL: 9.6, V: 160, roof: 'cone-supported', angle: 15, rr: 1, slope: 0.0625, Lr: 1.0, snow: 0, Pi: 0, Pe: 0 },
    crude: { label: 'Crude tank, 50 m, floating roof', D: 50, H: 20, HL: 18.5, LL: 1.2, G: 0.9, mat: 'A537-1', CAs: 3, CAb: 3, CAr: 0, course: 2.5, plateL: 10, V: 180, roof: 'open', angle: 15, rr: 1, slope: 0.0625, Lr: 1.0, snow: 0, Pi: 0, Pe: 0 }
  };
  let I = Object.assign({}, PRESETS.solvent), R = null, tab = 'shell', view3d = null;
  const FIELDS = [
    ['Size', [['D', 'Diameter (centreline of bottom course)', 'm', 1, 0.1], ['H', 'Shell height', 'm', 1, 0.1], ['HL', 'Design liquid level', 'm', 0.5, 0.1], ['LL', 'Low liquid level (for working capacity)', 'm', 0, 0.1], ['G', 'Design specific gravity', '', 0.3, 0.01]]],
    ['Material and corrosion', [['mat', 'Shell plate material', 'sel'], ['CAs', 'Corrosion allowance, shell', 'mm', 0, 0.5], ['CAb', 'Corrosion allowance, bottom', 'mm', 0, 0.5], ['CAr', 'Corrosion allowance, roof', 'mm', 0, 0.5]]],
    ['Plates', [['course', 'Course height (plate width)', 'm', 1.5, 0.1], ['plateL', 'Plate length', 'm', 5, 0.1]]],
    ['Roof and loads', [['roof', 'Roof', 'roof'], ['slope', 'Supported cone slope (rise / run)', '', 0.0625, 0.005, 'cone-supported'], ['angle', 'Cone angle to horizontal', '°', 9.5, 0.5, 'cone-self'], ['rr', 'Dome radius ÷ diameter', '', 0.8, 0.05, 'dome'], ['Lr', 'Roof live load', 'kPa', 1, 0.1], ['snow', 'Snow load', 'kPa', 0, 0.1], ['V', 'Design wind speed (3-second gust)', 'km/h', 50, 5], ['Pi', 'Design internal pressure', 'kPa', 0, 0.25], ['Pe', 'Design vacuum', 'kPa', 0, 0.05]]]
  ];
  const ROOFS = { 'cone-supported': 'Supported cone (rafters and columns)', 'cone-self': 'Self-supporting cone', dome: 'Self-supporting dome', open: 'Open top, floating roof' };

  root.innerHTML =
    '<div class="tk-pre"><span>Start from</span>' + Object.keys(PRESETS).map(k => '<button type="button" class="tk-chip" data-pre="' + k + '" aria-pressed="' + (k === 'solvent') + '">' + PRESETS[k].label + '</button>').join('') + '</div>' +
    '<div class="tk-grid"><form class="tk-in" id="tk-in" novalidate aria-label="Tank data"></form>' +
    '<div class="tk-out"><div class="tk-3d"><canvas id="tk-cv" aria-label="3D model of the tank: drag to turn, scroll or pinch to zoom" role="img"></canvas><div class="tk-leg" id="tk-leg"></div><p class="tk-3dh">Drag to turn. Scroll or pinch to zoom.</p></div>' +
    '<div class="tk-sum" id="tk-sum" aria-live="polite"></div>' +
    '<div class="tk-tabs" role="tablist" aria-label="Results">' + [['shell', 'Shell'], ['bottom', 'Bottom and roof'], ['wind', 'Wind'], ['bom', 'Weights and plates']].map(t => '<button type="button" role="tab" id="tk-tab-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="tk-panel" aria-selected="' + (t[0] === 'shell') + '"' + (t[0] === 'shell' ? '' : ' tabindex="-1"') + '>' + t[1] + '</button>').join('') + '</div>' +
    '<div class="tk-panel" id="tk-panel" role="tabpanel" aria-labelledby="tk-tab-shell"></div>' +
    '<div class="tk-act"><button type="button" class="btn btn-outline" id="tk-csv">Download plate list (.csv)</button><button type="button" class="btn btn-outline" id="tk-print">Print</button></div></div></div>';

  function form() {
    $('#tk-in').innerHTML = FIELDS.map(([grp, fs]) => '<fieldset><legend>' + grp + '</legend>' + fs.map(([k, lab, unit, min, step, only]) => {
      if (only && I.roof !== only) return '';
      if (unit === 'sel') return '<label class="tk-f"><span>' + lab + '</span><select data-k="' + k + '">' + Object.keys(TK.MAT).map(m => '<option value="' + m + '"' + (m === I.mat ? ' selected' : '') + '>' + TK.MAT[m].name + ' (Sd ' + TK.MAT[m].Sd + ', St ' + TK.MAT[m].St + ' MPa)</option>').join('') + '</select></label>';
      if (unit === 'roof') return '<label class="tk-f"><span>' + lab + '</span><select data-k="' + k + '">' + Object.keys(ROOFS).map(r => '<option value="' + r + '"' + (r === I.roof ? ' selected' : '') + '>' + ROOFS[r] + '</option>').join('') + '</select></label>';
      return '<label class="tk-f"><span>' + lab + (unit ? ' <small>' + unit + '</small>' : '') + '</span><input type="number" inputmode="decimal" data-k="' + k + '" value="' + I[k] + '" min="' + min + '" step="' + step + '"></label>';
    }).join('') + '</fieldset>').join('') + '<p class="tk-err" id="tk-err" role="alert" hidden></p>';
  }
  function run() {
    R = TK.design(I);
    if (R.error) { $('#tk-err').hidden = false; $('#tk-err').textContent = R.error; return; }
    $('#tk-err').hidden = true;
    summary(); panel(); draw();
  }
  function summary() {
    const w = R.weights, c = R.cap;
    $('#tk-sum').innerHTML = '<dl>' +
      '<div><dt>Nominal capacity</dt><dd>' + f(c.nominal, 0) + ' m³</dd></div>' +
      '<div><dt>Working capacity</dt><dd>' + f(c.working, 0) + ' m³</dd></div>' +
      '<div><dt>Shell courses</dt><dd>' + R.courses.map(x => x.t || '>45').join(' / ') + ' mm</dd></div>' +
      '<div><dt>Steel, empty</dt><dd>' + f(w.total / 1000, 1) + ' t</dd></div></dl>' +
      (R.warn.length ? '<ul class="tk-warn">' + R.warn.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p class="tk-ok">All checks done here pass.</p>');
  }
  function panel() {
    const p = $('#tk-panel'), r = R;
    if (tab === 'shell') {
      p.innerHTML = '<p class="tk-h">One-foot method (API 650, 5.6.3): t<sub>d</sub> = 4.9 D (H − 0.3) G / S<sub>d</sub> + CA and t<sub>t</sub> = 4.9 D (H − 0.3) / S<sub>t</sub>, with H the liquid height above the bottom of each course. The plate is the next standard thickness above the largest of t<sub>d</sub>, t<sub>t</sub> and the minimum for the diameter (' + r.tmin + ' mm).</p>' +
        '<div class="tk-scroll"><table class="tk-t"><thead><tr><th>Course</th><th>Height, m</th><th>Liquid above bottom, m</th><th>t<sub>d</sub>, mm</th><th>t<sub>t</sub>, mm</th><th>Governs</th><th>Plate, mm</th></tr></thead><tbody>' +
        r.courses.slice().reverse().map(c => '<tr><td>' + c.i + '</td><td>' + f(c.h, 2) + '</td><td>' + f(Math.max(0, c.Hc), 2) + '</td><td>' + f(c.td, 2) + '</td><td>' + f(c.tt, 2) + '</td><td>' + c.gov + '</td><td><b>' + (c.t || '>45') + '</b></td></tr>').join('') + '</tbody></table></div>' +
        '<p class="tk-h">Material ' + esc(r.input.mat.name) + ': S<sub>d</sub> ' + r.input.mat.Sd + ' MPa, S<sub>t</sub> ' + r.input.mat.St + ' MPa (Table 5-2a). Course 1 is at the bottom.</p>';
    } else if (tab === 'bottom') {
      const a = r.ann, rf = r.roof;
      let h = '<h3>Bottom</h3><p>Bottom plates ' + r.bottom.t + ' mm: at least 6 mm after corrosion (5.4.1).</p>';
      h += a ? '<p><b>Annular plates ' + (a.t || 'special design') + ' mm</b>, radial width ' + f(a.width, 0) + ' mm inside the shell (5.5). Stress in the first course: ' + f(a.sProd, 0) + ' MPa in product, ' + f(a.sTest, 0) + ' MPa in the hydrotest' + (a.reason === 'required' ? '; annular plates are required above 160 MPa product or 171 MPa test stress.' : '.') + ' Table 5-1a thickness before corrosion allowance: ' + (a.tb || '–') + ' mm.</p>'
        : '<p>No annular plates needed: the first course stress is below 160 MPa in product (' + f(r.input && 4.9 * r.input.D * (r.input.HL + r.input.Pi / (9.8 * r.input.G) - 0.3) * r.input.G / Math.max(1, r.courses[0].t - r.input.CAs), 0) + ') and 171 MPa in the hydrotest (' + f(4.9 * r.input.D * (r.input.HL - 0.3) / r.courses[0].t, 0) + ').</p>';
      h += '<h3>Roof</h3>';
      if (rf.type === 'open') h += '<p>Open top with a floating roof. The floating roof is not designed here.</p>';
      else {
        h += '<p><b>' + ROOFS[rf.type] + ', ' + rf.t + ' mm plate.</b> ' + (rf.type === 'cone-supported' ? 'API 650 sets 5 mm minimum plus corrosion allowance; the plate is carried on rafters.' : rf.type === 'cone-self' ? 't = D / (4.8 sin θ) × √(T / 2.2) + CA (5.10.5.1), with θ ' + f(rf.theta * 180 / Math.PI, 1) + '° and T ' + f(rf.T, 2) + ' kPa: ' + f(rf.tcalc, 2) + ' mm before corrosion allowance (limits 5 to 13 mm).' : 't = r<sub>r</sub> / 2.4 × √(T / 2.2) + CA (5.10.6.1), with r<sub>r</sub> ' + f(rf.rr, 2) + ' m and T ' + f(rf.T, 2) + ' kPa: ' + f(rf.tcalc, 2) + ' mm before corrosion allowance.') + '</p>';
        h += '<p>Roof height ' + f(rf.h, 2) + ' m, plate area ' + f(rf.area, 1) + ' m². T is the largest of dead load + live or snow + 0.4 × vacuum and dead load + vacuum + 0.4 × live or snow.</p>';
      }
      h += '<h3>Foundation</h3><p>Shell and roof load on the ring wall ' + f(r.foundation.shellLine, 1) + ' kN/m (empty). Bottom pressure ' + f(r.foundation.bottomP, 1) + ' kPa in service, ' + f(r.foundation.testP, 1) + ' kPa in the water test.</p>';
      p.innerHTML = h;
    } else if (tab === 'wind') {
      const w = r.wind, s = r.stab;
      let h = '<h3>Top stiffening</h3>' + (w.Ztop != null ? '<p>Open top: top wind girder with section modulus at least <b>' + f(w.Ztop, 0) + ' cm³</b>, from Z = D² H / 17 × (V / 190)² (5.9.6.1).</p>' : '<p>Top angle at least <b>' + esc(w.topAngle) + ' mm</b> for this diameter (5.1.5.9).</p>');
      h += '<h3>Intermediate wind girders</h3><p>Largest unstiffened height H<sub>1</sub> = 9.47 t √((t/D)³) × (190/V)² = <b>' + f(w.H1, 2) + ' m</b> with t = ' + w.tThin + ' mm, the thinnest course. Transformed shell height ' + f(w.Wtr, 2) + ' m (each course scaled by (t<sub>thin</sub>/t)<sup>2.5</sup>). ' + (w.nInt ? '<b>' + w.nInt + ' intermediate girder' + (w.nInt > 1 ? 's' : '') + ' needed</b>, each with Z at least ' + f(w.Zint, 0) + ' cm³.' : 'No intermediate girder needed.') + '</p>';
      if (s) h += '<h3>Overturning, unanchored tank (5.11.2)</h3><div class="tk-scroll"><table class="tk-t"><thead><tr><th>Check</th><th>Overturning, kN·m</th><th>Resisting, kN·m</th><th></th></tr></thead><tbody>' +
        '<tr><td>0.6 M<sub>w</sub> + M<sub>Pi</sub> &lt; M<sub>DL</sub>/1.5 + M<sub>DLR</sub></td><td>' + f(s.c1.lhs, 0) + '</td><td>' + f(s.c1.rhs, 0) + '</td><td>' + (s.c1.lhs < s.c1.rhs ? 'OK' : '<b class="tk-bad">Fails</b>') + '</td></tr>' +
        '<tr><td>M<sub>w</sub> + 0.4 M<sub>Pi</sub> &lt; (M<sub>DL</sub> + M<sub>F</sub>)/2 + M<sub>DLR</sub></td><td>' + f(s.c2.lhs, 0) + '</td><td>' + f(s.c2.rhs, 0) + '</td><td>' + (s.c2.lhs < s.c2.rhs ? 'OK' : '<b class="tk-bad">Fails</b>') + '</td></tr></tbody></table></div>' +
        '<p class="tk-h">Wind 0.86 kPa × (V/190)² on the shell and 1.44 kPa × (V/190)² uplift on the roof. Shell and roof weights are nominal; the top angle is counted with the shell. M<sub>F</sub> uses w<sub>L</sub> = 59 t<sub>b</sub> √(F<sub>by</sub> H) ≤ 140.8 H D N/m (' + f(s.wL, 1) + ' kN/m). Sliding and seismic loads (Annex E) are not checked.</p>';
      p.innerHTML = h;
    } else {
      const w = r.weights;
      p.innerHTML = '<div class="tk-scroll"><table class="tk-t"><thead><tr><th>Item</th><th>Thickness, mm</th><th>Size</th><th>Quantity</th><th>Mass, kg</th></tr></thead><tbody>' +
        r.bom.map(b => '<tr><td>' + esc(b.item) + '</td><td>' + (b.t || '–') + '</td><td>' + esc(b.size) + '</td><td>' + b.qty + '</td><td>' + f(b.mass, 0) + '</td></tr>').join('') +
        '<tr class="tk-tot"><td colspan="4">Total steel (plates and top angle)</td><td>' + f(w.total, 0) + '</td></tr></tbody></table></div>' +
        '<p class="tk-h">Plate counts include about 10 % for cutting on the bottom and roof. Nozzles, manholes, stairs, platforms, rafters, columns and wind girders are not included. Water for the hydrotest: ' + f(r.cap.water / 1000, 0) + ' t.</p>';
    }
  }
  // ---------------- 3D ----------------
  let three = null;
  function loadThree() { return window.THREE ? Promise.resolve() : (three = three || new Promise((res, rej) => { const s = document.createElement('script'); s.src = (root.dataset.three || '/assets/vendor/three-r128.min.js'); s.onload = res; s.onerror = rej; document.head.appendChild(s); })); }
  const colT = (t, lo, hi) => { const x = hi > lo ? (t - lo) / (hi - lo) : 0.5; const c = new THREE.Color(); c.setHSL(0.58 - 0.5 * x, 0.55, 0.52); return c; };
  function draw() {
    const cv = $('#tk-cv');
    loadThree().then(() => {
      if (!view3d) view3d = makeView(cv);
      view3d.build(R);
    }, () => { cv.replaceWith(Object.assign(document.createElement('p'), { className: 'tk-h', textContent: 'The 3D view could not load.' })); });
  }
  function makeView(cv) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { cv.parentNode.innerHTML = '<p class="tk-h">3D needs WebGL, which this browser has turned off.</p>'; return { build() {} }; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.1, 2000), grp = new THREE.Group(); scene.add(grp);
    scene.add(new THREE.HemisphereLight(0xdde8f0, 0x223040, 0.95)); const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(1, 2, 1.5); scene.add(sun);
    let az = 0.7, el = 0.42, dist = 60, tgt = new THREE.Vector3(), size = 20;
    const place = () => { cam.position.set(tgt.x + dist * Math.cos(el) * Math.sin(az), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el) * Math.cos(az)); cam.lookAt(tgt); };
    const resize = () => { const w = cv.clientWidth || 400, h = cv.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    let raf = 0; const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { resize(); place(); renderer.render(scene, cam); }); };
    let drag = null, pinch = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, az, el }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag || pinch) return; az = drag.az - (e.clientX - drag.x) * 0.008; el = Math.max(0.05, Math.min(1.45, drag.el + (e.clientY - drag.y) * 0.006)); render(); });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(size * 0.8, Math.min(size * 8, dist * (e.deltaY > 0 ? 1.1 : 0.9))); render(); }, { passive: false });
    cv.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), dist }; }, { passive: true });
    cv.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); dist = Math.max(size * 0.8, Math.min(size * 8, pinch.dist * pinch.d / d)); render(); } }, { passive: true });
    cv.addEventListener('touchend', () => { pinch = null; });
    window.addEventListener('resize', render);
    function clear() { while (grp.children.length) { const o = grp.children.pop(); o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); } }
    function build(r) {
      clear();
      const D = r.input.D, H = r.input.H, Rr = D / 2, ts = r.courses.map(c => c.t || 45), lo = Math.min(...ts), hi = Math.max(...ts);
      const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });
      r.courses.forEach(c => { const m = new THREE.Mesh(new THREE.CylinderGeometry(Rr, Rr, c.h * 0.995, 64, 1, true), mat(colT(c.t || 45, lo, hi))); m.position.y = c.z + c.h / 2; grp.add(m); });
      const bot = new THREE.Mesh(new THREE.CircleGeometry(Rr + 0.05 + (r.ann ? 0 : 0), 64), mat(0x56616d)); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.01; grp.add(bot);
      if (r.ann) { const ann = new THREE.Mesh(new THREE.RingGeometry(Rr - r.ann.width / 1000, Rr + 0.05, 64), mat(0x8a6f3a)); ann.rotation.x = -Math.PI / 2; ann.position.y = 0.02; grp.add(ann); }
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(Rr * 0.985, Rr * 0.985, r.input.HL, 48), new THREE.MeshStandardMaterial({ color: 0x3d8fd6, transparent: true, opacity: 0.18, depthWrite: false })); liq.position.y = r.input.HL / 2; grp.add(liq);
      const ring = (y, rad, col) => { const t = new THREE.Mesh(new THREE.TorusGeometry(Rr + rad, rad, 8, 96), mat(col)); t.rotation.x = Math.PI / 2; t.position.y = y; grp.add(t); };
      ring(H, Math.max(0.06, D * 0.004), 0xc9a227);
      if (r.wind.nInt) for (let k = 1; k <= r.wind.nInt; k++) ring(H - H * k / (r.wind.nInt + 1), Math.max(0.08, D * 0.005), 0xc9a227);
      if (r.roof.type === 'cone-supported' || r.roof.type === 'cone-self') { const c = new THREE.Mesh(new THREE.ConeGeometry(Rr, Math.max(0.05, r.roof.h), 64, 1, true), mat(0x9aa7b4)); c.position.y = H + r.roof.h / 2; grp.add(c); }
      else if (r.roof.type === 'dome') { const rr = r.roof.rr, th = Math.asin(Math.min(1, Rr / rr)); const s = new THREE.Mesh(new THREE.SphereGeometry(rr, 64, 16, 0, Math.PI * 2, 0, th), mat(0x9aa7b4)); s.position.y = H - (rr - r.roof.h); grp.add(s); }
      else { const fr = new THREE.Mesh(new THREE.CylinderGeometry(Rr * 0.97, Rr * 0.97, 0.6, 64), mat(0x9aa7b4)); fr.position.y = r.input.HL + 0.3; grp.add(fr); }
      // spiral stair (simple)
      const pts = []; for (let k = 0; k <= 60; k++) { const a = -0.2 + k / 60 * 1.6, y = H * k / 60; pts.push(new THREE.Vector3((Rr + 0.6) * Math.cos(a), y, (Rr + 0.6) * Math.sin(a))); }
      grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe8c468 })));
      const gr = new THREE.Mesh(new THREE.CircleGeometry(D * 1.2, 48), new THREE.MeshStandardMaterial({ color: 0x1a2733, roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.02; grp.add(gr);
      size = Math.max(D, H); tgt.set(0, H * 0.45, 0); dist = size * 2.6; render();
      $('#tk-leg').innerHTML = '<span>Shell plate</span>' + [...new Set(ts)].sort((a, b) => a - b).map(t => '<i style="background:#' + colT(t, lo, hi).getHexString() + '"></i>' + t + ' mm').join(' ') + (r.ann ? ' <i style="background:#8a6f3a"></i>annular' : '');
    }
    return { build };
  }
  // ---------------- events ----------------
  function go(t) { tab = t; root.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); $('#tk-panel').setAttribute('aria-labelledby', 'tk-tab-' + t); if (R && !R.error) panel(); }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pre) { I = Object.assign({}, PRESETS[b.dataset.pre]); root.querySelectorAll('[data-pre]').forEach(x => x.setAttribute('aria-pressed', x === b)); form(); run(); return; }
    if (b.dataset.tab) return go(b.dataset.tab);
    if (b.id === 'tk-print') return window.print();
    if (b.id === 'tk-csv' && R && !R.error) {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const rows = [['Item', 'Thickness (mm)', 'Size', 'Quantity', 'Mass (kg)']].concat(R.bom.map(x => [x.item, x.t || '', x.size, x.qty, Math.round(x.mass)]));
      rows.push([], ['Tank', 'D ' + R.input.D + ' m, H ' + R.input.H + ' m, design liquid level ' + R.input.HL + ' m, G ' + R.input.G], ['Material', R.input.mat.name], ['Shell courses (mm, bottom first)', R.courses.map(c => c.t).join(' / ')]);
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.href = u; a.download = 'tank-plate-list.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
  });
  root.addEventListener('change', e => {
    const k = e.target.dataset.k; if (!k) return;
    if (k === 'mat' || k === 'roof') { I[k] = e.target.value; if (k === 'roof') { const foc = document.activeElement === e.target; form(); if (foc) $('[data-k="roof"]').focus(); } run(); return; }
    const v = parseFloat(e.target.value);
    if (!isFinite(v)) { e.target.value = I[k]; return; }
    I[k] = v; root.querySelectorAll('[data-pre]').forEach(x => x.setAttribute('aria-pressed', 'false')); run();
  });
  root.querySelector('.tk-tabs').addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const bs = [...root.querySelectorAll('[data-tab]')], i = bs.indexOf(document.activeElement); if (i < 0) return;
    const nb = e.key === 'Home' ? bs[0] : e.key === 'End' ? bs[bs.length - 1] : bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
    nb.focus(); go(nb.dataset.tab); e.preventDefault();
  });
  form(); run();
})();
