/* PharmaChemE: batch reactor digital twin.
   A simulated "plant" (semi-batch exothermic reaction A + B -> P in a jacketed reactor) produces noisy readings every
   minute. The twin sees only those readings, the way it would see a historian: it works out the reaction heat from the
   jacket heat balance, the unreacted reagent (accumulation) and the MTSR, tracks the jacket U value and the rate constant,
   compares the measured temperature with its own model, and predicts the end of the batch. Faults can be injected to see
   how the twin catches them. Units: kg, kmol, kcal, °C, h. */
(function () {
  'use strict';

  // ---------- reactor and recipe (nominal, what the twin believes) ----------
  const P = {
    nA0: 10, mass0: 4000,         // kmol A charged, kg initial batch
    nBtot: 11, massB: 1570,      // kmol B dosed, kg of feed
    tDose: 3,                     // h, planned dosing time
    Tset: 60, Tfeed: 30,          // °C
    dH: 30000,                    // kcal/kmol released
    cp: 0.45,                     // kcal/kg·°C, batch and feed
    rho: 1000,                    // kg/m3
    k60: 6, Ea: 16000,          // m3/(kmol·h) at 60 °C, kcal/kmol
    U0: 300,                      // kcal/h·m2·°C, clean jacket
    Abase: 6.5, Aper: 1.1,        // m2 wetted at the start, m2 added per m3 of extra volume
    Tin: 10, Fmax: 40,            // °C coolant inlet, m3/h coolant flow at full valve
    Thot: 80,                     // °C hot water for the hold after dosing (split-range control)
    MTT: 105, TD24: 140,          // °C boiling point of the batch, decomposition limit
    kW: 7.5                       // agitator power, kW
  };
  const R = 1.987;                // kcal/kmol·K
  const kAt = (T, k60) => k60 * Math.exp(-P.Ea / R * (1 / (T + 273.15) - 1 / 333.15));
  const area = m => P.Abase + P.Aper * Math.max(0, (m - P.mass0) / P.rho);

  const FAULTS = {
    none: { name: 'Normal batch', note: 'No fault. Watch how the twin tracks the batch and predicts its end.' },
    fouling: { name: 'Jacket fouling', note: 'Scale builds up on the jacket side and U falls over about an hour.' },
    overdose: { name: 'Dosing pump running fast', note: 'The pump delivers 2.5 times the set rate.' },
    coolant: { name: 'Warm coolant', note: 'Coolant inlet temperature rises from 10 to 28 °C.' },
    agitator: { name: 'Agitator trip', note: 'The agitator stops: mixing and heat transfer collapse while dosing carries on.' },
    drift: { name: 'Temperature sensor drifting low', note: 'The reactor temperature reading drifts down by about 3 °C an hour.' }
  };

  // ---------- the plant (the truth, hidden from the twin) ----------
  function newPlant(fault, faultAt) {
    return { t: 0, nA: P.nA0, nB: 0, dosed: 0, m: P.mass0, T: P.Tset, valve: 0, integ: 0, Uf: 1, Tout: P.Tset, F: 0, dosing: true, fault, faultAt, drift: 0, Tin: P.Tin, agit: true, seed: 12345 };
  }
  function rnd(p) { p.seed = (p.seed * 16807) % 2147483647; return p.seed / 2147483647; }
  function noise(p, s) { return (rnd(p) + rnd(p) + rnd(p) - 1.5) * s; }

  function plantStep(p, dt) {
    const on = p.fault !== 'none' && p.t >= p.faultAt;
    if (on && p.fault === 'fouling') p.Uf = Math.max(0.5, p.Uf - 0.5 * dt);
    if (on && p.fault === 'coolant') p.Tin = Math.min(28, p.Tin + 30 * dt);
    if (on && p.fault === 'agitator') p.agit = false;
    if (on && p.fault === 'drift') p.drift -= 3 * dt;
    const rateSet = P.nBtot / P.tDose, rate = (p.dosing && p.dosed < P.nBtot) ? Math.min(P.nBtot - p.dosed, rateSet * (on && p.fault === 'overdose' ? 2.5 : 1) * dt) : 0;
    const massIn = rate * P.massB / P.nBtot;
    p.dosed += rate; p.nB += rate; p.m += massIn;
    const V = p.m / P.rho, mix = p.agit ? 1 : 0.08;
    const r = Math.min(p.nA, p.nB, kAt(p.T, P.k60) * mix * p.nA * p.nB / V * dt);
    p.nA -= r; p.nB -= r;
    // split range: positive valve = coolant, negative = hot water
    const U = P.U0 * p.Uf * (p.agit ? 1 : 0.35), A = area(p.m), F = P.Fmax * Math.abs(p.valve), Tj = p.valve >= 0 ? p.Tin : P.Thot;
    const NTU = U * A / (F * 1000 + 1e-9), Tout = p.T - (p.T - Tj) * Math.exp(-NTU), Qj = F * 1000 * (Tout - Tj);
    p.TjIn = Tj;
    const Qr = r * P.dH, Qfeed = massIn * P.cp * (p.T - P.Tfeed);
    p.T += (Qr - Qj * dt - Qfeed) / (p.m * P.cp);
    // temperature controller acts on the MEASURED temperature (so a drifting sensor fools it)
    const err = (p.T + p.drift) - P.Tset;
    p.integ = Math.min(1, Math.max(-1, p.integ + 0.9 * err * dt));
    p.valve = Math.min(1, Math.max(-1, p.integ + 0.12 * err));
    p.Tout = Tout; p.F = F; p.t += dt;
  }

  function reading(p) {
    return {
      t: p.t, Tr: p.T + p.drift + noise(p, 0.15), Tin: (p.TjIn === undefined ? p.Tin : p.TjIn) + noise(p, 0.08), cooling: !(p.valve < 0), Tout: p.Tout + noise(p, 0.08),
      F: p.F * (1 + noise(p, 0.01)), dosedKg: p.dosed * P.massB / P.nBtot + noise(p, 2), kW: p.agit ? P.kW * (1 + noise(p, 0.03)) : 0.2 + noise(p, 0.05),
      dosing: p.dosing && p.dosed < P.nBtot - 1e-6
    };
  }

  // ---------- the twin (sees only readings) ----------
  function newTwin() { return { last: null, Tf: P.Tset, reacted: 0, Uclean: null, Ucal: [], Uratio: 1, kRatio: 1, Qkin: 0, alarms: {}, hist: [], pred: null, cnt: 0 }; }

  function twinStep(w, x, log) {
    const prev = w.last; w.last = x; if (x.cooling) w.TinCool = x.Tin;
    if (!prev) { w.hist.push(snap(w, x, 0, 0, 0, 0)); return; }
    const dt = x.t - prev.t, m = P.mass0 + Math.max(0, x.dosedKg), massIn = Math.max(0, x.dosedKg - prev.dosedKg);
    const Tf0 = w.Tf; w.Tf = w.Tf + 0.35 * (x.Tr - w.Tf);                     // filtered temperature
    const Qj = x.F * 1000 * (x.Tout - x.Tin);                                 // kcal/h removed by the jacket
    const Qacc = m * P.cp * (w.Tf - Tf0) / dt, Qfeed = massIn / dt * P.cp * (w.Tf - P.Tfeed);
    const Qr = Math.max(0, Qj + Qacc + Qfeed);                                // reaction heat, kcal/h
    w.reacted += Qr * dt / P.dH;
    const dosedKmol = Math.max(0, x.dosedKg) * P.nBtot / P.massB;
    w.reacted = Math.min(w.reacted, dosedKmol, P.nA0);
    // unreacted B that still has A to react with (the excess B beyond A can release no heat)
    const acc = Math.max(0, Math.min(dosedKmol - w.reacted, P.nA0 - w.reacted)), accPct = 100 * acc / P.nA0;
    const MTSR = w.Tf + acc * P.dH / (m * P.cp);
    // jacket U from the log-mean temperature difference
    const d1 = w.Tf - x.Tin, d2 = w.Tf - x.Tout, lm = (d1 > 0.2 && d2 > 0.2 && Math.abs(d1 - d2) > 0.05) ? (d1 - d2) / Math.log(d1 / d2) : Math.max(0.2, (d1 + d2) / 2);
    const Uest = (x.cooling && lm > 3 && x.F > 2) ? Qj / (area(m) * lm) : (w.Uclean || P.U0) * w.Uratio;
    if (w.Uclean === null && x.t > 0.25 && x.t < 0.75 && Uest > 0) w.Ucal.push(Uest);
    if (w.Uclean === null && x.t >= 0.75 && w.Ucal.length) { w.Uclean = w.Ucal.reduce((a, b) => a + b, 0) / w.Ucal.length; log(x.t, 'info', 'Twin calibrated: clean jacket U = ' + Math.round(w.Uclean) + ' kcal/h·m²·°C'); }
    if (w.Uclean) w.Uratio = Math.min(2.5, w.Uratio + 0.15 * (Uest / w.Uclean - w.Uratio));
    // rate constant seen by the twin against the lab value
    const nA = Math.max(0.01, P.nA0 - w.reacted), V = m / P.rho;
    if (acc > 0.15 && x.dosing && w.reacted < 0.85 * P.nA0) { const kObs = (Qr / P.dH) / (nA * acc / V) / kAt(w.Tf, P.k60); w.kRatio = w.kRatio + 0.2 * (Math.min(3, Math.max(0, kObs)) - w.kRatio); }
    // the rate the lab kinetics expect at the measured temperature, as heat (kcal/h), to compare with the measured reaction heat
    w.Qkin = kAt(w.Tf, P.k60) * nA * acc / V * P.dH;
    const conv = 100 * w.reacted / P.nA0;
    w.hist.push(snap(w, x, Qr, Qj, accPct, MTSR, conv, Uest));
    w.cnt++;
    if (w.cnt % 5 === 0) w.pred = predict(w, x, nA, acc, m);
    checks(w, x, accPct, MTSR, log);
  }

  function snap(w, x, Qr, Qj, accPct, MTSR, conv, Uest) {
    return { t: x.t, Tr: x.Tr, Qkin: w.Qkin, Tin: x.Tin, Tout: x.Tout, F: x.F, dosedKg: x.dosedKg, kW: x.kW, Qr, Qj, acc: accPct, MTSR: MTSR || x.Tr, conv: conv || 0, U: w.Uratio * 100, k: w.kRatio * 100, Uest: Uest || 0 };
  }

  // forward run of the twin's model from the present state with today's U and coolant: end time and highest MTSR
  function predict(w, x, nA, nB, m) {
    let t = x.t, T = w.Tf, dosed = Math.max(0, x.dosedKg) * P.nBtot / P.massB, mm = m, mtsr = 0, end = null;
    const U = (w.Uclean || P.U0) * w.Uratio, kk = P.k60 * Math.max(0.05, w.kRatio), Tin = x.cooling ? x.Tin : (w.TinCool || P.Tin), dt = 1 / 120;
    const rateSet = x.dosing ? P.nBtot / P.tDose : 0;
    for (let i = 0; i < 12 * 120 && nA > 1e-4; i++) {
      const add = Math.min(Math.max(0, P.nBtot - dosed), rateSet * dt), mIn = add * P.massB / P.nBtot;
      dosed += add; nB += add; mm += mIn;
      const r = Math.min(nA, nB, kAt(T, kk) * nA * nB / (mm / P.rho) * dt); nA -= r; nB -= r;
      const eff = 1 - Math.exp(-U * area(mm) / (P.Fmax * 1000)), Qmax = P.Fmax * 1000 * (T - Tin) * eff, Qheat = P.Fmax * 1000 * (P.Thot - T) * eff;
      const need = r * P.dH / dt - mIn / dt * P.cp * (T - P.Tfeed);
      const Qj = Math.min(Qmax, Math.max(-Qheat, need + mm * P.cp * (T - P.Tset) * 2));
      T += (r * P.dH - Qj * dt - mIn * P.cp * (T - P.Tfeed)) / (mm * P.cp);
      mtsr = Math.max(mtsr, T + nB * P.dH / (mm * P.cp));
      t += dt;
      if (end === null && dosed >= P.nBtot - 1e-6 && (P.nA0 - nA) / P.nA0 > 0.98) end = t;
    }
    return { end, mtsr, Tpeak: T };
  }

  function checks(w, x, accPct, MTSR, log) {
    const A = w.alarms, raise = (id, on, level, msg, clear) => { if (on && !A[id]) { A[id] = true; log(x.t, level, msg); } else if (!on && A[id]) { A[id] = false; if (clear) log(x.t, 'ok', clear); } };
    raise('mtsr', MTSR > P.MTT - (A.mtsr ? 12 : 10), 'bad', 'MTSR ' + MTSR.toFixed(0) + ' °C is within 10 °C of the boiling point (' + P.MTT + ' °C). If cooling failed now, the batch would boil. Stop dosing until the accumulation falls.', 'MTSR back below ' + (P.MTT - 10) + ' °C.');
    raise('acc', accPct > (A.acc ? 22 : 25), 'warn', 'Accumulation ' + accPct.toFixed(0) + ' % of the batch: reagent is building up faster than it reacts.', 'Accumulation below 25 % again.');
    raise('Tr', x.Tr > P.Tset + (A.Tr ? 4 : 5), 'warn', 'Reactor temperature ' + x.Tr.toFixed(1) + ' °C, more than 5 °C above set point.', 'Reactor temperature back near set point.');
    if (w.Uclean) {
      raise('Ulow', w.Uratio < 0.8, 'warn', 'Jacket U down to ' + (w.Uratio * 100).toFixed(0) + ' % of clean: fouling, or poor mixing near the wall. Plan a jacket clean; check the agitator.', 'Jacket U recovered.');
      raise('Uhigh', w.Uratio > (A.Uhigh ? 1.08 : 1.12), 'warn', 'Jacket U reads ' + (w.Uratio * 100).toFixed(0) + ' % of clean, which is not physical. Suspect the reactor temperature sensor or the coolant flow meter.', 'Jacket U back to normal.');
    }
    raise('agit', x.kW < 1, 'bad', 'Agitator power ' + x.kW.toFixed(1) + ' kW: agitator has stopped. Stop dosing at once; do not restart the agitator until the accumulation has been assessed.', 'Agitator running again.');
    if (x.dosing && x.t > 0.5) raise('k', w.kRatio < 0.5, 'warn', 'Reaction running at ' + (w.kRatio * 100).toFixed(0) + ' % of the lab rate: check mixing, catalyst and temperature.', 'Reaction rate back towards the lab value.');
    if (x.cooling) raise('Tin', x.Tin > P.Tin + 8, 'warn', 'Coolant inlet ' + x.Tin.toFixed(1) + ' °C, ' + (x.Tin - P.Tin).toFixed(0) + ' °C above design. Cooling capacity is reduced.', 'Coolant inlet temperature back to normal.');
    if (x.cooling && x.F > 2) raise('sensor', x.Tout > x.Tr + (A.sensor ? 0.3 : 1), 'bad', 'Jacket outlet (' + x.Tout.toFixed(1) + ' °C) reads hotter than the reactor (' + x.Tr.toFixed(1) + ' °C) while cooling, which cannot happen. The reactor temperature reading is low: the batch is hotter than it shows.', 'Reactor and jacket temperatures consistent again.');
  }

  window.PCE_TWIN = { P, FAULTS, newPlant, plantStep, reading, newTwin, twinStep, predict };

  // ---------- page ----------
  const root = document.getElementById('twin'); if (!root) return;
  const $ = s => root.querySelector(s), esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = h => { if (h == null || !isFinite(h)) return '–'; const m = Math.round(h * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  const f0 = v => isFinite(v) ? Math.round(v).toLocaleString('en-IN') : '–', f1 = v => isFinite(v) ? v.toFixed(1) : '–';
  let plant, twin, truth, events, timer = null, finished = false;

  root.innerHTML =
    '<div class="tw-mode" role="tablist" aria-label="Mode"><button type="button" role="tab" aria-selected="true" data-mode="guided">Guided scenarios</button><button type="button" role="tab" aria-selected="false" data-mode="mystery">Mystery fault challenge</button></div>' +
    '<div class="tw-bar">' +
      '<label class="tw-g">Scenario <select id="tw-sc">' + Object.entries(FAULTS).map(([k, v]) => '<option value="' + k + '">' + esc(v.name) + '</option>').join('') + '</select></label>' +
      '<label class="tw-g">Fault starts at <select id="tw-at"><option value="0.75">0:45</option><option value="1" selected>1:00</option><option value="1.5">1:30</option><option value="2">2:00</option></select></label>' +
      '<label>Speed <select id="tw-sp"><option value="2">2 min per second</option><option value="5" selected>5 min per second</option><option value="12">12 min per second</option></select></label>' +
      '<button type="button" class="btn btn-primary" id="tw-go">Start batch</button>' +
      '<button type="button" class="btn btn-outline" id="tw-dose" disabled>Stop dosing</button>' +
      '<button type="button" class="btn btn-outline" id="tw-reset">Reset</button>' +
    '</div>' +
    '<p class="tw-note" id="tw-note"></p>' +
    '<div class="tw-quiz" id="tw-quiz" hidden></div>' +
    '<div class="tw-top"><figure class="tw-plant"><svg id="tw-pic" viewBox="0 0 360 300" role="img" aria-label="Reactor drawing with live readings"></svg></figure><div class="tw-kpis" id="tw-kpis"></div></div>' +
    '<div class="tw-charts">' +
      '<figure class="tw-fig"><figcaption>Temperatures, °C</figcaption><svg id="tw-c1" class="tw-svg" role="img" aria-label="Reactor temperature, MTSR and jacket temperatures against time"></svg><div class="tw-leg" id="tw-l1"></div></figure>' +
      '<figure class="tw-fig"><figcaption>Heat, thousand kcal/h</figcaption><svg id="tw-c2" class="tw-svg" role="img" aria-label="Reaction heat measured and expected, and jacket duty against time"></svg><div class="tw-leg" id="tw-l2"></div></figure>' +
      '<figure class="tw-fig"><figcaption>Twin estimates, %</figcaption><svg id="tw-c3" class="tw-svg" role="img" aria-label="Accumulation, jacket U and reaction rate against time"></svg><div class="tw-leg" id="tw-l3"></div></figure>' +
    '</div>' +
    '<div class="tw-low"><section><h3>Twin messages</h3><ol class="tw-log" id="tw-log" aria-live="polite"></ol></section>' +
    '<section><h3>Latest historian readings</h3><div class="tw-scroll"><table class="tw-tab"><thead><tr><th>Time</th><th>Reactor °C</th><th>Jacket in °C</th><th>Jacket out °C</th><th>Flow m³/h</th><th>Dosed kg</th><th>Agitator kW</th></tr></thead><tbody id="tw-hist"></tbody></table></div>' +
    '<label class="tw-truth"><input type="checkbox" id="tw-true"> Show the true reactor temperature (the twin cannot see it)</label>' +
    '<button type="button" class="btn btn-outline btn-sm" id="tw-csv">Download the readings (CSV)</button></section></div>';

  const SER = {
    c1: [['Tr', 'Reactor, measured', '#E8EEF4'], ['true', 'Reactor, true', '#7FD1AE', 'opt'], ['MTSR', 'MTSR (if cooling failed now)', '#F2994A'], ['Tin', 'Jacket in', '#5DA9E9'], ['Tout', 'Jacket out', '#9DC6F0']],
    c2: [['Qr', 'Reaction heat from the heat balance', '#F2994A'], ['Qkin', 'Reaction heat the lab kinetics expect', '#E8C468', 'dash'], ['Qj', 'Removed by the jacket', '#5DA9E9']],
    c3: [['acc', 'Accumulation', '#F2994A'], ['U', 'Jacket U, % of clean', '#5DA9E9'], ['k', 'Reaction rate, % of lab', '#E8C468'], ['conv', 'Conversion', '#7FD1AE']]
  };
  function legend(id, list) { $('#tw-l' + id.slice(1)).innerHTML = list.filter(x => x[3] !== 'opt' || $('#tw-true').checked).map(x => '<span><i style="background:' + x[2] + '"></i>' + esc(x[1]) + '</span>').join('') + (id === 'c1' ? '<span><i style="background:#E5484D"></i>Boiling point ' + P.MTT + ' °C</span>' : ''); }

  function chart(id, rows, list, ymin, ymax, extra) {
    const svg = $('#tw-' + id), W = svg.clientWidth || 600, H = svg.clientHeight || 220, L = 44, Rm = 10, T = 10, B = 26;
    const raw = (ymax - ymin) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= raw);
    ymin = Math.floor(ymin / step) * step; ymax = Math.ceil(ymax / step) * step;
    const tmax = Math.max(4, Math.ceil((rows.length ? rows[rows.length - 1].t : 0) + 0.5));
    const X = t => L + (W - L - Rm) * t / tmax, Y = v => T + (H - T - B) * (1 - (v - ymin) / (ymax - ymin));
    let g = '';
    for (let v = ymin; v <= ymax + step / 2; v += step) { const y = Y(v); g += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y + '" y2="' + y + '" class="tw-grid"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="tw-tk">' + Math.round(v) + '</text>'; }
    for (let h = 0; h <= tmax; h++) g += '<text x="' + X(h) + '" y="' + (H - 8) + '" text-anchor="middle" class="tw-tk">' + h + ' h</text>';
    if (extra) g += extra(X, Y, W, L, Rm);
    for (const [k, , col, opt] of list) {
      if (opt === 'opt' && !$('#tw-true').checked) continue;
      const pts = rows.filter(r => isFinite(r[k])).map(r => X(r.t).toFixed(1) + ',' + Y(Math.max(ymin, Math.min(ymax, r[k]))).toFixed(1));
      if (pts.length > 1) g += '<polyline fill="none" stroke="' + col + '" stroke-width="2"' + (opt === 'dash' ? ' stroke-dasharray="5 4"' : '') + ' points="' + pts.join(' ') + '"/>';
    }
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = g;
  }

  function draw() {
    const h = twin.hist.map((r, i) => Object.assign({}, r, { true: truth[i], Qr: r.Qr / 1000, Qkin: r.Qkin / 1000, Qj: r.Qj / 1000 }));
    const tmax = Math.max(P.MTT + 10, ...h.map(r => Math.max(r.MTSR, r.true || 0)));
    chart('c1', h, SER.c1, 0, Math.ceil(tmax / 20) * 20, (X, Y, W, L, Rm) => '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + Y(P.MTT) + '" y2="' + Y(P.MTT) + '" stroke="#E5484D" stroke-dasharray="6 4"/>');
    const qmax = Math.max(150, ...h.map(r => Math.max(r.Qr, r.Qj, r.Qkin)));
    chart('c2', h, SER.c2, Math.min(0, ...h.map(r => r.Qj)), Math.ceil(qmax / 50) * 50);
    chart('c3', h, SER.c3, 0, 150);
    legend('c1', SER.c1); legend('c2', SER.c2); legend('c3', SER.c3);
    const r = twin.hist[twin.hist.length - 1] || {}, pr = twin.pred || {}, A = twin.alarms;
    const tile = (label, val, unit, state, sub) => '<div class="tw-kpi ' + (state || '') + '"><span>' + esc(label) + '</span><b>' + esc(val) + '<small> ' + esc(unit) + '</small></b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>';
    $('#tw-kpis').innerHTML =
      tile('Batch time', hm(r.t || 0), 'h', '', plant.dosing && plant.dosed < P.nBtot - 1e-6 ? 'dosing' : (plant.dosed >= P.nBtot - 1e-6 ? 'dosing finished' : 'dosing stopped')) +
      tile('Reactor temperature', f1(r.Tr), '°C', A.Tr || A.sensor ? 'bad' : '', 'set point ' + P.Tset + ' °C') +
      tile('Accumulation', f0(r.acc), '%', A.acc ? 'warn' : '', 'unreacted reagent') +
      tile('MTSR', f0(r.MTSR), '°C', A.mtsr ? 'bad' : '', 'boiling point ' + P.MTT + ' °C') +
      tile('Jacket U', f0(r.U), '% of clean', A.Ulow || A.Uhigh ? 'warn' : '', twin.Uclean ? Math.round(twin.Uclean * (r.U || 100) / 100) + ' kcal/h·m²·°C' : 'calibrating') +
      tile('Conversion', f0(r.conv), '%', '', 'from the heat balance') +
      tile('Predicted end', pr.end ? hm(pr.end) : '–', 'h', '', pr.mtsr ? 'highest MTSR ahead ' + f0(pr.mtsr) + ' °C' : 'after 5 minutes of data');
    $('#tw-log').innerHTML = events.slice().reverse().map(e => '<li class="' + e[1] + '"><time>' + hm(e[0]) + '</time> ' + esc(e[2]) + '</li>').join('') || '<li class="info">Start the batch. The twin needs about 45 minutes of data to learn the clean jacket U.</li>';
    $('#tw-hist').innerHTML = twin.hist.slice(-6).reverse().map(x => '<tr><td>' + hm(x.t) + '</td><td>' + f1(x.Tr) + '</td><td>' + f1(x.Tin) + '</td><td>' + f1(x.Tout) + '</td><td>' + f1(x.F) + '</td><td>' + f0(x.dosedKg) + '</td><td>' + f1(x.kW) + '</td></tr>').join('');
    picture(twin.last);
    if (mode === 'mystery') $('#tw-true').disabled = !(quiz && quiz.answered);
    const d = $('#tw-dose'); d.disabled = !timer && !twin.hist.length || plant.dosed >= P.nBtot - 1e-6; d.textContent = plant.dosing ? 'Stop dosing' : 'Resume dosing';
  }

  // ---------- animated reactor drawing ----------
  $('#tw-pic').innerHTML =
    '<defs><clipPath id="tw-vclip"><path d="M110 70 h140 v150 a70 32 0 0 1 -140 0 z"/></clipPath></defs>' +
    '<path d="M98 82 h164 v138 a82 40 0 0 1 -164 0 z" fill="none" stroke-width="10" id="tw-jk"/>' +
    '<path d="M110 70 h140 v150 a70 32 0 0 1 -140 0 z" fill="#0B1622" stroke="#9FB2C4" stroke-width="2"/>' +
    '<rect id="tw-liq" x="100" y="200" width="160" height="80" clip-path="url(#tw-vclip)"/>' +
    '<path d="M100 62 h160" stroke="#9FB2C4" stroke-width="4"/>' +
    '<line x1="180" y1="20" x2="180" y2="225" stroke="#C9D4DE" stroke-width="4"/><rect x="166" y="8" width="28" height="16" rx="3" fill="#2C4C6C" stroke="#9FB2C4"/>' +
    '<g id="tw-imp"><rect x="150" y="214" width="60" height="7" rx="3" fill="#C9D4DE"/><rect x="176" y="204" width="8" height="26" rx="3" fill="#C9D4DE"/></g>' +
    '<path d="M20 40 H130 V64" fill="none" stroke="#5C6F82" stroke-width="7"/><path id="tw-feed" d="M20 40 H130 V64" fill="none" stroke="#E8C468" stroke-width="3" stroke-dasharray="6 8"/>' +
    '<path d="M262 228 H330" stroke="#5C6F82" stroke-width="6"/><path d="M262 108 H330" stroke="#5C6F82" stroke-width="6"/>' +
    '<text x="22" y="30" class="tw-pt">Reagent feed</text><text x="22" y="58" class="tw-pv" id="tw-pf">0 kg</text>' +
    '<text x="276" y="250" class="tw-pt">Jacket in</text><text x="276" y="266" class="tw-pv" id="tw-pji">–</text>' +
    '<text x="276" y="94" class="tw-pt">Jacket out</text><text x="276" y="128" class="tw-pv" id="tw-pjo">–</text>' +
    '<text x="200" y="20" class="tw-pt">Agitator</text><text x="200" y="36" class="tw-pv" id="tw-pk">–</text>' +
    '<rect x="128" y="132" width="104" height="44" rx="6" fill="rgba(11,22,34,.82)" stroke="#2C4C6C"/><text x="180" y="150" text-anchor="middle" class="tw-pt">Reactor</text><text x="180" y="170" text-anchor="middle" class="tw-pbig" id="tw-pt">–</text>' +
    '<text x="12" y="292" class="tw-pt" id="tw-pflow">Coolant –</text>';
  const tcol = T => { const f = Math.max(0, Math.min(1, (T - 20) / 80)); const a = [93, 169, 233], b = [242, 153, 74], c = [229, 72, 77]; const m = f < 0.5 ? a.map((v, i) => v + (b[i] - v) * f * 2) : b.map((v, i) => v + (c[i] - v) * (f - 0.5) * 2); return 'rgb(' + m.map(Math.round).join(',') + ')'; };
  function picture(x) {
    if (!x) return;
    const lvl = Math.min(1, (P.mass0 + Math.max(0, x.dosedKg)) / (P.mass0 + P.massB)), top = 205 - 120 * lvl;
    const liq = $('#tw-liq'); liq.setAttribute('y', top.toFixed(1)); liq.setAttribute('height', (300 - top).toFixed(1)); liq.setAttribute('fill', tcol(x.Tr)); liq.setAttribute('opacity', '0.8');
    $('#tw-jk').setAttribute('stroke', x.cooling ? (x.F > 1 ? '#3D7CC4' : '#2C4C6C') : '#C4583D');
    $('#tw-pt').textContent = x.Tr.toFixed(1) + ' °C';
    $('#tw-pf').textContent = Math.max(0, x.dosedKg).toFixed(0) + ' kg dosed';
    $('#tw-pji').textContent = x.Tin.toFixed(1) + ' °C'; $('#tw-pjo').textContent = x.Tout.toFixed(1) + ' °C';
    $('#tw-pk').textContent = x.kW.toFixed(1) + ' kW';
    $('#tw-pflow').textContent = (x.cooling ? 'Coolant ' : 'Hot water ') + x.F.toFixed(1) + ' m³/h';
    root.classList.toggle('tw-spin', !!timer && x.kW > 1);
    root.classList.toggle('tw-feeding', !!timer && x.dosing);
  }

  // ---------- mystery fault challenge ----------
  let mode = 'guided', quiz = null;
  const CHOICES = ['fouling', 'overdose', 'coolant', 'agitator', 'drift'];
  const bestKey = 'pcme-twin-best';
  const best = () => { try { return JSON.parse(localStorage.getItem(bestKey) || 'null'); } catch (e) { return null; } };
  function quizPanel() {
    const q = $('#tw-quiz');
    if (mode !== 'mystery') { q.hidden = true; return; }
    q.hidden = false;
    const b = best();
    if (!quiz.answered) {
      q.innerHTML = '<p><b>Something will go wrong during this batch.</b> Read the twin, decide what it is, and click your diagnosis. Stopping dosing at the right moment earns extra points.' + (b ? ' Your best score: ' + b + ' points.' : '') + '</p><div class="tw-choices">' +
        CHOICES.map(k => '<button type="button" class="btn btn-outline" data-guess="' + k + '">' + esc(FAULTS[k].name) + '</button>').join('') + '</div>';
      q.querySelectorAll('[data-guess]').forEach(btn => btn.onclick = () => guess(btn.dataset.guess));
    }
  }
  function guess(k) {
    if (quiz.answered) return;
    const t = plant.t, early = t < quiz.at, right = k === quiz.fault && !early;
    let pts = 0, why = '';
    if (right) {
      const mins = Math.round((t - quiz.at) * 60);
      pts = Math.max(20, 100 - mins);
      if (quiz.stoppedOk) pts += 30;
      why = 'Correct: ' + FAULTS[quiz.fault].name + ', diagnosed ' + mins + ' minutes after it started.' + (quiz.stoppedOk ? ' Plus 30 for stopping the dosing when it mattered.' : '');
    } else why = early ? 'Too early: nothing had gone wrong yet. It was ' + FAULTS[quiz.fault].name.toLowerCase() + ', starting at ' + hm(quiz.at) + ' h.' : 'Not this time. It was ' + FAULTS[quiz.fault].name.toLowerCase() + ', starting at ' + hm(quiz.at) + ' h. ' + FAULTS[quiz.fault].note;
    quiz.answered = true;
    let b = best(); if (pts > (b || 0)) { b = pts; try { localStorage.setItem(bestKey, JSON.stringify(pts)); } catch (e) { /* private mode */ } }
    if (k === '__none') why = 'The batch ended without a diagnosis. It was ' + FAULTS[quiz.fault].name.toLowerCase() + ', starting at ' + hm(quiz.at) + ' h.';
    log(t, right ? 'ok' : 'warn', (k === '__none' ? '' : 'Diagnosis: ' + FAULTS[k].name + '. ') + why);
    $('#tw-quiz').innerHTML = '<p class="tw-score ' + (right ? 'ok' : 'bad') + '"><b>' + pts + ' points.</b> ' + esc(why) + (b ? ' Best: ' + b + '.' : '') + '</p><div class="tw-choices"><button type="button" class="btn btn-primary" id="tw-again">Another mystery batch</button></div>';
    $('#tw-again').onclick = () => { reset(); $('#tw-go').click(); };
    draw();
  }
  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
    mode = b.dataset.mode;
    root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    root.classList.toggle('tw-myst', mode === 'mystery'); reset();
  });

  function reset() {
    if (timer) { clearInterval(timer); timer = null; }
    let sc = $('#tw-sc').value, at = +$('#tw-at').value;
    quiz = null;
    if (mode === 'mystery') { sc = CHOICES[Math.floor(Math.random() * CHOICES.length)]; at = 0.75 + Math.round(Math.random() * 75) / 60; quiz = { fault: sc, at, answered: false, stoppedOk: false }; }
    plant = newPlant(sc, at); twin = newTwin(); truth = []; events = []; finished = false;
    $('#tw-note').textContent = mode === 'mystery' ? 'Mystery batch: a fault is hidden somewhere between 0:45 and 2:00 h. Speed is set to 5 min per second; slow it down if you like.' : FAULTS[sc].note + (sc === 'none' ? '' : ' The fault starts at ' + hm(at) + ' h. Watch which twin estimate moves first.');
    if (mode === 'mystery') $('#tw-sp').value = '5';
    $('#tw-true').checked = false; $('#tw-true').disabled = mode === 'mystery' && !(quiz && quiz.answered);
    quizPanel();
    $('#tw-go').textContent = 'Start batch';
    const x = reading(plant); twinStep(twin, x, log); truth.push(plant.T); draw();
  }
  function log(t, level, msg) { events.push([t, level, msg]); }
  function tick() {
    const n = +$('#tw-sp').value;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 6; j++) plantStep(plant, 1 / 360);
      twinStep(twin, reading(plant), log); truth.push(plant.T);
      const done = plant.dosed >= P.nBtot - 1e-6 && (P.nA0 - plant.nA) / P.nA0 > 0.98;
      if (done || plant.t >= 8) { finished = true; clearInterval(timer); timer = null; log(plant.t, 'ok', done ? 'Batch complete: 98 % conversion reached at ' + hm(plant.t) + ' h.' : 'Stopped at 8 h without reaching 98 % conversion.'); $('#tw-go').textContent = 'Run again'; if (quiz && !quiz.answered && mode === 'mystery') guess('__none'); break; }
    }
    draw();
  }
  $('#tw-go').onclick = () => {
    if (finished) reset();
    if (timer) { clearInterval(timer); timer = null; $('#tw-go').textContent = 'Continue'; }
    else { timer = setInterval(tick, 1000); $('#tw-go').textContent = 'Pause'; }
    draw();
  };
  $('#tw-reset').onclick = reset; $('#tw-sc').onchange = reset; $('#tw-at').onchange = reset;
  $('#tw-dose').onclick = () => { if (quiz && !quiz.answered && plant.dosing && (twin.alarms.mtsr || twin.alarms.agit || twin.alarms.acc)) quiz.stoppedOk = true; plant.dosing = !plant.dosing; log(plant.t, 'info', plant.dosing ? 'Operator resumed dosing.' : 'Operator stopped dosing.'); draw(); };
  $('#tw-true').onchange = draw;
  $('#tw-csv').onclick = () => {
    const head = 'time_h,reactor_C,jacket_in_C,jacket_out_C,flow_m3h,dosed_kg,agitator_kW,reaction_heat_kcalh,jacket_heat_kcalh,accumulation_pct,MTSR_C,U_pct_clean,conversion_pct\n';
    const body = twin.hist.map(r => [r.t.toFixed(3), r.Tr.toFixed(2), r.Tin.toFixed(2), r.Tout.toFixed(2), r.F.toFixed(2), r.dosedKg.toFixed(1), r.kW.toFixed(2), Math.round(r.Qr), Math.round(r.Qj), r.acc.toFixed(1), r.MTSR.toFixed(1), r.U.toFixed(0), r.conv.toFixed(1)].join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([head + body], { type: 'text/csv' })); a.download = 'reactor-twin-' + $('#tw-sc').value + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  };
  try { new ResizeObserver(() => { if (twin) draw(); }).observe(root); } catch (e) { /* old browser */ }
  reset();
})();
