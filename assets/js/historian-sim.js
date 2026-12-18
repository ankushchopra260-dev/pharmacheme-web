/* PharmaChemE historian simulator: plant data with hidden faults, made in the browser.
   Three units (steam boiler, continuous distillation column, jacketed batch reactor), each with simple but
   physically consistent models: flows add up, fuel follows steam and efficiency, batch temperatures follow the
   jacket heat balance. Faults are hidden at random times; the answer key says what, when, how big and where to look.
   window.PCE_HISTSIM = { UNITS, generate(opts), csv(res), fmt } . Also loads in Node for tests. */
(function (root) {
  'use strict';

  /* ---------- seeded random numbers ---------- */
  function rng(seed) { let a = (seed >>> 0) || 1; const u = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    let spare = null; const g = () => { if (spare != null) { const s = spare; spare = null; return s; } let x, y, r; do { x = 2 * u() - 1; y = 2 * u() - 1; r = x * x + y * y; } while (!r || r >= 1); const f = Math.sqrt(-2 * Math.log(r) / r); spare = y * f; return x * f; };
    return { u, g, pick: arr => arr[Math.floor(u() * arr.length)] }; }
  /* slow random wander (first-order filtered noise), standard deviation sd, time constant tau minutes */
  function wander(R, n, dtMin, tau, sd) { const out = new Float64Array(n), a = Math.exp(-dtMin / tau), b = Math.sqrt(1 - a * a) * sd; let x = R.g() * sd; for (let i = 0; i < n; i++) { x = a * x + b * R.g(); out[i] = x; } return out; }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /* fault shapes: ramp from start to start+len, then holds; step from start; window only between start and end */
  const ramp = (t, s, len) => t < s ? 0 : Math.min(1, (t - s) / Math.max(1, len));
  const step = (t, s) => t < s ? 0 : 1;

  const FUELS = { png: { n: 'Natural gas (PNG)', u: 'Sm³/h', gcv: 8900, eta: 84 }, fo: { n: 'Furnace oil', u: 'kg/h', gcv: 10200, eta: 84 }, briq: { n: 'Biomass briquette', u: 'kg/h', gcv: 3800, eta: 74 } };

  /* ---------- units: tags and fault types ---------- */
  const UNITS = {
    boiler: { n: 'Steam boiler (10 TPH, 10.5 barg)', short: 'Steam boiler',
      tags: [['FT-101', 'Steam flow', 't/h', 'out'], ['FT-102', 'Feed water flow', 't/h', 'in'], ['FT-103', 'Blowdown flow', 't/h', 'out'], ['FT-104', 'Fuel flow', 'fuel', 'watch'],
        ['PT-101', 'Drum pressure', 'barg', 'watch'], ['LT-101', 'Drum level', '%', 'watch'], ['TT-101', 'Flue gas temperature at stack', '°C', 'watch'], ['AT-101', 'Oxygen in flue gas', '% v/v dry', 'watch'], ['TT-102', 'Feed water temperature', '°C', 'watch']],
      faults: { foul: 'Fire-side or economiser fouling', air: 'Excess air creeping up', smeter: 'Steam flow meter drifting low', fwmeter: 'Feed water meter reading high', leak: 'Water lost from the boiler (tube leak)', frozen: 'Drum level transmitter frozen' } },
    column: { n: 'Continuous distillation column (methanol from water)', short: 'Distillation column',
      tags: [['FT-201', 'Feed flow', 'kg/h', 'in'], ['FT-202', 'Distillate (methanol) flow', 'kg/h', 'out'], ['FT-203', 'Bottoms (water) flow', 'kg/h', 'out'], ['FT-204', 'Reflux flow', 'kg/h', 'watch'],
        ['FT-205', 'Reboiler steam flow', 'kg/h', 'watch'], ['TT-201', 'Top temperature', '°C', 'watch'], ['TT-202', 'Bottom temperature', '°C', 'watch'], ['PDT-201', 'Column differential pressure', 'mbar', 'watch'], ['TT-203', 'Condenser cooling water outlet', '°C', 'watch'], ['LT-201', 'Reflux drum level', '%', 'watch']],
      faults: { feedmeter: 'Feed flow meter reading high', reboiler: 'Steam trap on the reboiler passing (live steam blowing through)', flood: 'Column flooding at high feed', cw: 'Cooling water flow to the condenser falling', loss: 'Product lost (leak or vent loss)', stuck: 'Top temperature transmitter stuck' } },
    reactor: { n: 'Jacketed batch reactor (6 KL, steam and brine)', short: 'Batch reactor',
      tags: [['LT-301', 'Reactor level', '%', 'watch'], ['TT-301', 'Batch temperature', '°C', 'watch'], ['TT-302', 'Jacket inlet temperature', '°C', 'watch'], ['TT-303', 'Jacket outlet temperature', '°C', 'watch'],
        ['TV-301', 'Steam valve opening', '%', 'watch'], ['TV-302', 'Brine valve opening', '%', 'watch'], ['IT-301', 'Agitator motor current', 'A', 'watch'], ['FT-301', 'Charge flow', 'kg/h', 'in'], ['PT-301', 'Reactor pressure', 'barg', 'watch']],
      faults: { foul: 'Jacket fouling (slower heating and cooling)', valve: 'Steam valve sticking', agit: 'Agitator problem (low current, poor mixing)', brine: 'Brine supply warm (chiller trouble)', ttdrift: 'Batch temperature transmitter drifting high' } }
  };

  /* ---------- generate ---------- */
  function generate(o) {
    o = Object.assign({ unit: 'boiler', days: 30, interval: 5, faults: 2, seed: 1, fuel: 'png', start: null }, o || {});
    const U = UNITS[o.unit]; if (!U) throw new Error('Unknown unit'); if (!FUELS[o.fuel]) o.fuel = 'png';
    const days = clamp(Math.round(o.days), 1, 90), dt = clamp(+o.interval || 5, 1, 60), n = Math.floor(days * 1440 / dt);
    if (n > 60000) throw new Error('Too many rows: use a longer interval for this many days.');
    const R = rng(o.seed), start = o.start != null ? o.start : midnightDaysAgo(days);
    const t = new Float64Array(n); for (let i = 0; i < n; i++) t[i] = start + i * dt * 60000;
    /* faults: distinct types, in separate slots between 12 % and 85 % of the period */
    const types = Object.keys(U.faults), k = clamp(Math.round(o.faults), 0, Math.min(3, types.length)), chosen = [];
    while (chosen.length < k) { const f = R.pick(types); if (!chosen.includes(f)) chosen.push(f); }
    const span = days * 1440, slot = span * .73 / Math.max(1, k);
    const F = chosen.map((type, j) => ({ type, name: U.faults[type], s: Math.round(span * .12 + slot * j + R.u() * slot * .55) }));
    const fault = type => F.find(f => f.type === type);
    const out = (U.unit = o.unit, o.unit === 'boiler' ? boiler : o.unit === 'column' ? column : reactor)(R, n, dt, F, fault, o);
    /* answer key times in clock time */
    out.faults.forEach(f => { f.startT = start + f.s * 60000; f.endT = f.e != null ? start + f.e * 60000 : null;
      /* a gradual fault that starts late may not reach its full size before the data ends */
      const RL = { boiler: { foul: 12, air: 8, smeter: 10 }, column: { feedmeter: 4, reboiler: 10, cw: 9 }, reactor: { foul: 15, brine: 6, ttdrift: 8 } }[o.unit][f.type];
      if (RL) { const ran = (span - f.s) / 1440; if (ran < RL * .95) { f.part = Math.max(0, ran / RL); f.hint += ' In this data set it has run only ' + ran.toFixed(1) + ' of its ' + RL + ' days, so it shows about ' + Math.round(f.part * 100) + ' % of the change described.'; } } });
    const tags = U.tags.map(([tag, desc, unit, role]) => ({ tag, desc, unit: unit === 'fuel' ? FUELS[o.fuel].u : unit, role }));
    return { unit: o.unit, name: U.n, opts: o, t, tags, data: out.data, faults: out.faults, note: out.note || '' }; }
  function midnightDaysAgo(d) { const now = new Date(); const m = new Date(now.getFullYear(), now.getMonth(), now.getDate()); return m.getTime() - d * 86400000; }
  /* measured value: true value, meter error (fraction), noise */
  const meas = (R, v, err, sd) => v * (1 + (err || 0)) + R.g() * sd;

  function boiler(R, n, dt, F, fault, o) {
    const FU = FUELS[o.fuel] || FUELS.png, mean = 6.5, d = {};
    ['FT-101', 'FT-102', 'FT-103', 'FT-104', 'PT-101', 'LT-101', 'TT-101', 'AT-101', 'TT-102'].forEach(k => d[k] = new Float64Array(n));
    const wl = wander(R, n, dt, 40, .035), wo = wander(R, n, dt, 90, .22), wtf = wander(R, n, dt, 240, 1.2), wlev = wander(R, n, dt, 8, 1.6), wp = wander(R, n, dt, 6, .06);
    let frozenAt = null; const faults = [];
    const fFoul = fault('foul'), fAir = fault('air'), fSm = fault('smeter'), fFw = fault('fwmeter'), fLeak = fault('leak'), fFr = fault('frozen');
    const len = d0 => Math.round(d0 * 1440);
    const wd0 = new Date(o.start != null ? o.start : midnightDaysAgo(o.days)).getDay();
    for (let i = 0; i < n; i++) { const m = i * dt, hr = (m / 60) % 24, day = (wd0 + Math.floor(m / 1440)) % 7;
      let S = mean * (1 + .16 * Math.sin(2 * Math.PI * (hr - 9) / 24) - (day === 0 ? .12 : 0)) * (1 + wl[i]); S = clamp(S, 2.5, 9.8);
      const BD = .04 * S, leak = fLeak ? .32 * step(m, fLeak.s) : 0, FW = S + BD + leak;
      const O2 = 3.5 + wo[i] + (fAir ? 2.6 * ramp(m, fAir.s, len(8)) : 0);
      const Ts = 178 + 26 * (S / mean - 1) + (fFoul ? 32 * ramp(m, fFoul.s, len(12)) : 0) + (fAir ? 6 * ramp(m, fAir.s, len(8)) : 0) + (leak ? 4 : 0) + R.g() * 1.2;
      const TF = 90 + wtf[i];
      const eta = (FU.eta - (Ts - 178) / 20 - (O2 - 3.5) * .65 - (leak ? .8 : 0)) / 100;
      const fuel = ((S + leak) * (664 - TF) + BD * (186 - TF)) * 1000 / (eta * FU.gcv); /* leaked water boils off in the furnace; blowdown leaves as saturated water */
      d['FT-101'][i] = meas(R, S, fSm ? -.065 * ramp(m, fSm.s, len(10)) : 0, .05);
      d['FT-102'][i] = meas(R, FW, fFw ? .045 * step(m, fFw.s) : 0, .04);
      d['FT-103'][i] = meas(R, BD, 0, .006);
      d['FT-104'][i] = meas(R, fuel, 0, fuel * .006);
      d['PT-101'][i] = 10.5 + wp[i] - .25 * wl[i];
      let lev = 50 + wlev[i]; if (fFr && m >= fFr.s) { if (frozenAt == null) frozenAt = Math.round(lev * 10) / 10; lev = frozenAt; } d['LT-101'][i] = lev;
      d['TT-101'][i] = Ts; d['AT-101'][i] = O2 + R.g() * .08; d['TT-102'][i] = TF + R.g() * .3; }
    const Fu = FU.u;
    const K = { foul: ['TT-101', 'FT-104'], air: ['AT-101', 'TT-101', 'FT-104'], smeter: ['FT-101'], fwmeter: ['FT-102'], leak: ['FT-102', 'FT-104', 'TT-101'], frozen: ['LT-101'] };
    const H = { foul: 'Stack temperature climbs by about 32 °C over 12 days at the same load, and fuel per tonne of steam rises with it (about 1.5 % efficiency lost). Clean the fire side or the economiser.',
      air: 'Flue gas O₂ drifts from about 3.5 % to about 6 % over 8 days, the stack runs a little hotter and fuel per tonne of steam rises. Check the burner air damper, linkages and O₂ trim.',
      smeter: 'The steam meter reads up to 6.5 % low (a gradual drift over 10 days). Feed water minus blowdown no longer matches it, while fuel per tonne of feed water stays the same: the meter, not the boiler, changed.',
      fwmeter: 'From the start of the fault the feed water meter reads about 4.5 % high in one step. Steam and fuel do not change, so the extra "water" exists only on the meter.',
      leak: 'About 0.32 t/h of water goes in but does not come out as steam or blowdown. Feed water rises in a step, fuel per tonne of steam rises about 6 % (the leaked water still has to be boiled off in the furnace) and the stack runs a few degrees hotter.',
      frozen: 'The drum level reading goes flat and never moves again, while steam flow and pressure keep swinging. A real level always wanders a little.' };
    F.forEach(f => { f.tags = K[f.type]; f.hint = H[f.type]; if (['foul', 'air', 'smeter'].includes(f.type)) f.shape = 'gradual'; else f.shape = 'step'; });
    return { data: d, faults: F, note: 'Fuel: ' + FU.n + ' (GCV ' + FU.gcv.toLocaleString('en-IN') + ' kcal/' + (Fu === 'Sm³/h' ? 'Sm³' : 'kg') + '). Steam saturated at 10.5 barg; feed water about 90 °C; continuous blowdown about 4 % of steam.' }; }

  function column(R, n, dt, F, fault) {
    const d = {}; ['FT-201', 'FT-202', 'FT-203', 'FT-204', 'FT-205', 'TT-201', 'TT-202', 'PDT-201', 'TT-203', 'LT-201'].forEach(k => d[k] = new Float64Array(n));
    const wf = wander(R, n, dt, 120, .06), wx = wander(R, n, dt, 300, .006), wl = wander(R, n, dt, 10, 2.2), wc = wander(R, n, dt, 600, .8);
    const fFm = fault('feedmeter'), fRb = fault('reboiler'), fFl = fault('flood'), fCw = fault('cw'), fLo = fault('loss'), fSt = fault('stuck'), len = d0 => Math.round(d0 * 1440);
    let stuckAt = null; if (fFl) fFl.e = fFl.s + len(2.5);
    for (let i = 0; i < n; i++) { const m = i * dt, hr = (m / 60) % 24;
      const Fd = 2500 * (1 + .08 * Math.sin(2 * Math.PI * (hr - 14) / 24) + wf[i]), xF = .40 + wx[i];
      const Dt = Fd * xF * .985 / .995, D = Dt - (fLo ? .03 * Fd * step(m, fLo.s) : 0);
      const Breal = Fd - Dt; /* loss leaves as vapour or leak of distillate: products total less than feed */
      const RR = 1.8, Rf = RR * Dt, V = Rf + Dt, V0 = 1.8 * 1000 + 1000;
      const flood = fFl && m >= fFl.s && m <= fFl.e && Fd > 2500 * 1.02 ? clamp((Fd / 2500 - 1.02) * 12, 0, 1) : 0;
      const steam = V * 263 / (510 * .95) * (1 + (fRb ? .16 * ramp(m, fRb.s, len(10)) : 0));
      const dP = 45 * Math.pow(V / V0, 2) * (1 + 1.3 * flood);
      let Ttop = 64.9 + .15 * R.g() + 3.2 * flood; if (fSt && m >= fSt.s) { if (stuckAt == null) stuckAt = Math.round(Ttop * 10) / 10; Ttop = stuckAt; }
      d['FT-201'][i] = meas(R, Fd, fFm ? .05 * ramp(m, fFm.s, len(4)) : 0, 12);
      d['FT-202'][i] = meas(R, D, 0, 6); d['FT-203'][i] = meas(R, Breal, 0, 9); d['FT-204'][i] = meas(R, Rf, 0, 10); d['FT-205'][i] = meas(R, steam, 0, 8);
      d['TT-201'][i] = Ttop; d['TT-202'][i] = 100.6 + .25 * R.g() - 1.5 * flood;
      d['PDT-201'][i] = dP + R.g() * 1.2; d['TT-203'][i] = 32 + wc[i] * .5 + V * 263 / 120000 * (1 + (fCw ? .45 * ramp(m, fCw.s, len(9)) : 0)) + (fCw ? 3.5 * ramp(m, fCw.s, len(9)) : 0) + R.g() * .2;
      d['LT-201'][i] = 50 + wl[i] + 6 * flood; }
    const K = { feedmeter: ['FT-201'], reboiler: ['FT-205'], flood: ['PDT-201', 'TT-201', 'FT-201'], cw: ['TT-203'], loss: ['FT-202', 'FT-201', 'FT-203'], stuck: ['TT-201'] };
    const H = { feedmeter: 'The feed meter drifts up to 5 % high over 4 days. Distillate plus bottoms stop adding up to the feed, steam and reflux do not change: the meter changed, not the column.',
      reboiler: 'Steam per kg of boil-up rises up to 16 % over 10 days while reflux, distillate and column ΔP stay as before. The extra steam does no work: a steam trap passing live steam to the condensate line. (Fouling would not do this: it raises the steam valve opening and shell pressure, not the steam used.)',
      flood: 'For about 2.5 days, whenever feed runs above about 2,550 kg/h, column ΔP more than doubles, the top temperature rises 2 to 3 °C and the reflux drum level jumps. Flooding at high throughput.',
      cw: 'Cooling water outlet temperature from the condenser creeps up about 5 to 6 °C over 9 days at the same boil-up. The duty has not changed, so less cooling water is flowing: a choked strainer, blocked tubes or pump trouble.',
      loss: 'From one moment on, distillate falls by about 3 % of the feed while feed and bottoms stay normal. The balance opens in a step: methanol is leaving by a leak or a vent, not through the meters.',
      stuck: 'The top temperature goes flat and stops moving, while everything around it keeps changing.' };
    F.forEach(f => { f.tags = K[f.type]; f.hint = H[f.type]; f.shape = ['reboiler', 'cw', 'feedmeter'].includes(f.type) ? 'gradual' : f.type === 'flood' ? 'episode' : 'step'; });
    return { data: d, faults: F, note: 'Feed about 2,500 kg/h with 40 % methanol; distillate 99.5 % methanol; reflux ratio 1.8; steam at 3 barg (latent heat about 510 kcal/kg).' }; }

  function reactor(R, n, dt, F, fault) {
    const d = {}; ['LT-301', 'TT-301', 'TT-302', 'TT-303', 'TV-301', 'TV-302', 'IT-301', 'FT-301', 'PT-301'].forEach(k => d[k] = new Float64Array(n));
    const fFo = fault('foul'), fV = fault('valve'), fA = fault('agit'), fB = fault('brine'), fT = fault('ttdrift'), len = d0 => Math.round(d0 * 1440);
    /* simulate minute by minute, record every dt */
    const total = n * dt; let T = 30, L = 0, phase = 'idle', pt = 0, idle = 40 + R.u() * 40, u = 0, uS = 0, batches = 0, heatStart = 0, heatTimes = [];
    const mcp = 3000, Tst = 133, SP = 80;
    for (let m = 0, i = 0; m < total; m++) {
      const foul = fFo ? .38 * ramp(m, fFo.s, len(15)) : 0, agit = fA && m >= fA.s ? 1 : 0, Tb = -5 + (fB ? 10 * ramp(m, fB.s, len(6)) : 0);
      const UAh = 3000 * (1 - foul) * (1 - .15 * agit), UAc = 2000 * (1 - foul) * (1 - .15 * agit);
      let steamV = 0, brineV = 0, Tjin = 30 + (T - 30) * .1, Tjout = Tjin, charge = 0; pt++;
      if (phase === 'idle') { if (pt > idle) { phase = 'charge'; pt = 0; } }
      else if (phase === 'charge') { charge = 6000 / 60 * 60; L = Math.min(70, L + 70 / 60); T += (28 - T) * .02; if (pt >= 60) { phase = 'heat'; pt = 0; heatStart = m; } }
      else if (phase === 'heat' || phase === 'hold') {
        const Tmeas = T + (fT ? 3 * ramp(m, fT.s, len(8)) : 0); let want = clamp((SP - Tmeas) / 6 + .12, 0, 1);
        if (fV && m >= fV.s) { if (Math.abs(want - uS) > .12) uS = want; want = uS; } /* stiction: moves only after a big error */
        u = want; steamV = u; const Tj = T + u * (Tst - T); T += UAh * (Tj - T) / mcp / 60 + (phase === 'hold' ? -.004 * (T - 30) : 0) + .015;
        Tjin = u > .02 ? Tst : T; Tjout = u > .02 ? Tst - 2 : T;
        if (phase === 'heat' && T >= SP - .5) { phase = 'hold'; pt = 0; heatTimes.push(m - heatStart); }
        if (phase === 'hold' && pt >= 180) { phase = 'cool'; pt = 0; } }
      else if (phase === 'cool') { brineV = clamp((T - 30) / 10 + .3, .2, 1); const Q = UAc * brineV * (T - Tb); T -= Q / mcp / 60; Tjin = Tb; Tjout = Tb + Q / (12000 * .85); if (T <= 30.5) { phase = 'drain'; pt = 0; } }
      else if (phase === 'drain') { L = Math.max(0, L - 70 / 45); if (L <= 0) { phase = 'idle'; pt = 0; idle = 30 + R.u() * 60; batches++; } }
      if (m % dt === 0 && i < n) { const tm = T + (fT ? 3 * ramp(m, fT.s, len(8)) : 0);
        d['LT-301'][i] = L + (L > 1 ? R.g() * .4 : 0); d['TT-301'][i] = tm + R.g() * .15; d['TT-302'][i] = Tjin + R.g() * .3; d['TT-303'][i] = Tjout + R.g() * .3;
        d['TV-301'][i] = steamV * 100; d['TV-302'][i] = brineV * 100; d['IT-301'][i] = (L > 5 ? 9 + 5.2 * L / 70 : 6.5) * (1 - .3 * agit) + R.g() * .15;
        d['FT-301'][i] = charge ? meas(R, charge, 0, 40) : 0; d['PT-301'][i] = .02 + (T > 60 ? (T - 60) * .004 : 0) + R.g() * .004; i++; } }
    const K = { foul: ['TT-301', 'TV-301', 'TV-302'], valve: ['TV-301', 'TT-301'], agit: ['IT-301'], brine: ['TT-302', 'TT-301'], ttdrift: ['TT-301', 'TV-301'] };
    const H = { foul: 'Heat-up from 30 to 80 °C and cool-down both take longer batch after batch (up to about 60 % longer by the end), with the steam valve wide open for longer. Jacket fouling: clean or descale the jacket.',
      valve: 'During the 80 °C hold the steam valve moves in jumps instead of small steps and the batch temperature saw-tooths by about ±1 °C. Valve stiction: check the packing and the positioner.',
      agit: 'Agitator current drops by about 30 % at the same level and stays low. Heating and cooling get a little slower. Impeller damage, a slipping belt or coupling, or a failed gearbox.',
      brine: 'Brine supply to the jacket warms from about −5 °C to +5 °C over 6 days, so cooling from 80 to 30 °C takes longer. The problem is at the chiller, not the reactor.',
      ttdrift: 'The batch temperature reading drifts about 3 °C high over 8 days. The controller trusts it and holds the batch cooler than it shows, so the steam valve during the hold sits lower than before. Compare with a second sensor or a calibrated probe.' };
    F.forEach(f => { f.tags = K[f.type]; f.hint = H[f.type]; f.shape = ['foul', 'brine', 'ttdrift'].includes(f.type) ? 'gradual' : 'step'; });
    return { data: d, faults: F, note: 'Batch of 6,000 kg (charged in 60 min), heated with steam at 2 barg to 80 °C, held 3 h, cooled with brine to 30 °C and drained. ' + batches + ' batches in the period.' }; }

  /* ---------- CSV ---------- */
  const pad = x => String(x).padStart(2, '0');
  const fmt = ms => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  function csv(res) { const dec = { '%': 1, '°C': 1, barg: 3, 't/h': 3, 'kg/h': 1, mbar: 1, A: 2, 'Sm³/h': 1, '% v/v dry': 2 };
    const head = ['Timestamp'].concat(res.tags.map(x => x.tag + ' (' + x.unit + ')')), rows = [head.join(',')];
    for (let i = 0; i < res.t.length; i++) rows.push([fmt(res.t[i])].concat(res.tags.map(x => res.data[x.tag][i].toFixed(dec[x.unit] != null ? dec[x.unit] : 2))).join(','));
    return rows.join('\r\n') + '\r\n'; }

  /* ---------- stacked trend strips on a canvas, like a historian trend screen ----------
     spec: { t: [ms], series: [{ name, unit, data, band: [lo, hi] (optional), ref: 0 (optional line) }], shade: [{ t0, t1, names: [..] }], mark: ms }
     returns { x2t(px), strip: h } so callers can show a readout under the pointer */
  function strips(cv, spec) {
    const dpr = (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1, W = cv.clientWidth || 800, SH = spec.h || 62, LBL = W < 560 ? 98 : 150, AX = 22, n = spec.series.length, H = n * SH + AX;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px';
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const t = spec.t, N = t.length; if (!N) return null; const t0 = t[0], t1 = t[N - 1] || t0 + 1, PW = W - LBL - 10, x = tm => LBL + (tm - t0) / (t1 - t0) * PW;
    const css = k => (typeof getComputedStyle !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(k).trim() : '') ;
    const ink = css('--paper') || '#ECE7D8', mute = css('--muted') || '#8aa3bb', grid = '#1D3752', brass = '#C9A227';
    /* day grid */
    const days = (t1 - t0) / 86400000, every = [1, 2, 3, 7, 14, 28].find(e => PW / days * e >= 46) || 28, d0 = new Date(t0); d0.setHours(0, 0, 0, 0);
    c.font = '11px system-ui, sans-serif'; c.textAlign = 'center';
    for (let d = d0.getTime(); d <= t1; d += 86400000) { if (d < t0) continue; const k = Math.round((d - d0.getTime()) / 86400000); const X = x(d); c.strokeStyle = grid; c.lineWidth = 1; c.beginPath(); c.moveTo(X + .5, 0); c.lineTo(X + .5, n * SH); c.stroke();
      if (k % every === 0 && X > LBL + 14 && X < W - 18) { const dd = new Date(d); c.fillStyle = mute; c.fillText(dd.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][dd.getMonth()], X, n * SH + 15); } }
    c.textAlign = 'left';
    spec.series.forEach((s, j) => { const top = j * SH, y0 = top + 6, y1 = top + SH - 8, a = s.data;
      let lo = Infinity, hi = -Infinity; for (let i = 0; i < N; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (s.band) { lo = Math.min(lo, s.band[0]); hi = Math.max(hi, s.band[1]); } if (s.ref != null) { lo = Math.min(lo, s.ref); hi = Math.max(hi, s.ref); }
      if (!(hi > lo)) { hi = lo + 1; lo -= 1; } const pad = (hi - lo) * .08; lo -= pad; hi += pad; const y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
      (spec.shade || []).forEach(f => { if (f.names && !f.names.includes(s.name)) return; const X0 = x(Math.max(t0, f.t0)), X1 = x(Math.min(t1, f.t1 || t1)); c.fillStyle = 'rgba(232,100,44,.16)'; c.fillRect(X0, top + 2, Math.max(2, X1 - X0), SH - 4); c.fillStyle = '#e8642c'; c.fillRect(X0, top + 2, 2, SH - 4); });
      if (s.band) { c.fillStyle = 'rgba(92,158,110,.16)'; c.fillRect(LBL, y(s.band[1]), PW, y(s.band[0]) - y(s.band[1])); }
      if (s.ref != null) { c.strokeStyle = '#5c9e6e'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(LBL, y(s.ref) + .5); c.lineTo(LBL + PW, y(s.ref) + .5); c.stroke(); c.setLineDash([]); }
      c.strokeStyle = grid; c.beginPath(); c.moveTo(LBL, top + SH - .5); c.lineTo(LBL + PW, top + SH - .5); c.stroke();
      /* min and max per pixel column, so a 90-day trend still shows short spikes */
      c.strokeStyle = s.color || '#4f9bd4'; c.lineWidth = 1; c.beginPath(); let px = -1, mn = 0, mx = 0, started = false;
      const flush = () => { if (px < 0) return; if (!started) { c.moveTo(px + .5, y(mn)); started = true; } c.lineTo(px + .5, y(mn)); c.lineTo(px + .5, y(mx)); };
      for (let i = 0; i < N; i++) { const p = Math.round(x(t[i])), v = a[i]; if (!isFinite(v)) continue; if (p !== px) { flush(); px = p; mn = mx = v; } else { if (v < mn) mn = v; if (v > mx) mx = v; } } flush(); c.stroke();
      c.fillStyle = ink; c.font = '600 12px ui-monospace, monospace'; c.fillText(s.name, 8, top + 20); c.fillStyle = mute; c.font = '11px system-ui, sans-serif';
      const mxc = LBL < 120 ? 13 : 22, lab = (s.desc || '').length > mxc ? s.desc.slice(0, mxc - 1) + '…' : (s.desc || ''); if (lab) c.fillText(lab, 8, top + 34); c.fillText(LBL < 120 ? (s.unit || '') : (s.unit ? s.unit + '  ' : '') + num(lo + pad) + ' to ' + num(hi - pad), 8, top + 48); });
    (spec.marks || (spec.mark ? [spec.mark] : [])).forEach(mk => { const X = x(mk); c.strokeStyle = brass; c.lineWidth = 2; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(X, 0); c.lineTo(X, n * SH); c.stroke(); c.setLineDash([]); });
    return { x2t: px => t0 + (px - LBL) / PW * (t1 - t0), LBL, PW, SH, W }; }
  const num = v => { const a = Math.abs(v); return a >= 1000 ? Math.round(v).toLocaleString('en-IN') : a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2); };
  function nearest(t, tm) { let lo = 0, hi = t.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid] < tm) lo = mid; else hi = mid; } return Math.abs(t[lo] - tm) < Math.abs(t[hi] - tm) ? lo : hi; }

  const api = { UNITS, FUELS, generate, csv, fmt, rng, strips, nearest, num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; root.PCE_HISTSIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
