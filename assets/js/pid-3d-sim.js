/* PharmaChemE: P&ID to live model. Builds a simple dynamic model from a drawing made in the P&ID tool
   (items, lines with their routed points, inline valves and pumps, instruments) and steps it in time.
   Every number is tagged: 'doc' = read from the drawing, 'calc' = worked out by the model, 'assumed' = a default.
   This is a screening and training model built from mass and energy balances, not CFD. */
(function () {
  'use strict';

  const VESSEL = ['tank', 'vessel', 'hvessel', 'sump', 'reactor', 'autoclave', 'jvessel', 'cryst', 'anfd', 'fbd', 'decanter', 'clarifier', 'aeration', 'tray', 'rcvd', 'column', 'packed', 'scrubber', 'extractor', 'evap', 'atfe', 'mee', 'spray', 'centrifuge', 'fpress', 'cfilter', 'adsorb', 'blender', 'mill', 'sifter', 'pfr', 'user'];
  const JACKETED = ['reactor', 'autoclave', 'jvessel', 'cryst', 'anfd', 'rcvd', 'evap', 'atfe'];
  const EXCH = ['hx', 'vhx', 'phe', 'kettle'];
  const UTIL_SUPPLY = ['ct', 'boiler', 'chiller', 'psa', 'dm', 'header', 'compressor', 'tfh'];
  const SINKS = ['lrvp', 'dryvac', 'ejector'];
  const MANUAL = ['gate', 'globe', 'ball', 'butterfly', 'plug', 'diaphragm', 'needle', 'solenoid', 'onoff'];
  const PASSIVE = ['check', 'strainer', 'fe', 'fm', 'sg', 'filter', 'rotameter', 'flamearr', 'breather', 'hx'];
  const PUMPS = ['pump', 'aodd', 'gear', 'blower'];
  const DEF_V = { tank: 10, reactor: 6.3, autoclave: 2, jvessel: 3, cryst: 6.3, vessel: 2, hvessel: 5, sump: 20, decanter: 3, clarifier: 30, aeration: 50, column: 1, packed: 1, anfd: 3, fbd: 1, rcvd: 3 };
  const NAMES = { pump: 'Pump', aodd: 'Diaphragm pump', gear: 'Gear pump', blower: 'Blower', cv: 'Control valve', prv: 'Pressure reducing valve', trap: 'Steam trap', ball: 'Ball valve', gate: 'Gate valve', globe: 'Globe valve', butterfly: 'Butterfly valve', plug: 'Plug valve', diaphragm: 'Diaphragm valve', needle: 'Needle valve', solenoid: 'Solenoid valve', onoff: 'On/off valve', check: 'Check valve', strainer: 'Strainer', fe: 'Flow element', fm: 'Flowmeter', sg: 'Sight glass', filter: 'Filter', rotameter: 'Rotameter', flamearr: 'Flame arrester', breather: 'Breather valve', hx: 'Heat exchanger' };
  const TB0 = 80;                     // assumed atmospheric boiling point of the process liquid, °C
  const LATENT = 510;                 // steam latent heat at 3 bar g, kcal/kg
  const TSTEAM = 143.6;               // saturation temperature of 3 bar g steam, °C: a steam jacket cannot heat above this
  const UA_J = 1.2;                   // assumed jacket heat transfer, kcal/s per K (about 5 kW/K)
  const CP = 0.55;                    // assumed process liquid specific heat, kcal/kg K
  const DH_R = 4920;                  // assumed heat of vaporisation over R, K: about 25 °C per bar near 1 atm
  const TUTIL = { cw: 30, chw: 7, brine: -10 }; // assumed utility supply temperatures, °C
  const THOT = { HWS: 80, TF: 180 };            // assumed hot utility supply temperatures, °C
  const tbAt = P => 1 / (1 / (TB0 + 273.15) - Math.log(Math.max(0.05, P + 1.01325) / 1.01325) / DH_R) - 273.15;   // boiling point at P bar g (Clausius-Clapeyron)
  const VAP_H = 250;                  // assumed process liquid latent heat, kcal/kg
  const RHO = 900;                    // assumed process liquid density, kg/m³
  const PSV_SET = 3.5, PRV_SET = 0.3; // assumed, bar g

  const fnum = (x, d) => { const v = parseFloat(x); return isFinite(v) ? v : d; };
  function parseVol(cap) {
    const m = String(cap || '').replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(',', '.').match(/(-?\d*\.?\d+(?:e[+-]?\d+)?)\s*(kl|m3|m³|l\b|litre|liter)/i);
    if (!m) return null;
    const v = parseFloat(m[1]); if (!isFinite(v) || v <= 0 || v > 1e5) return null;
    return /^l/i.test(m[2]) ? v / 1000 : v;
  }

  function build(doc, LNS) {
    const E = LNS ? LNS.EQUIP : {}, SV = LNS ? LNS.SERVICES : {};
    const m = { name: doc.name || 'P&ID', t: 0, eq: {}, lines: [], comps: [], inst: [], loops: [], alarms: {}, events: [], notes: [], faults: {} };
    (doc.items || []).forEach(it => {
      const def = E[it.sym] || { d: it.sym, w: 50, h: 50, n: it.sym };
      const d = def.d;
      const e = { id: it.id, sym: it.sym, d, x: fnum(it.x, 0), y: fnum(it.y, 0), w: def.w || 50, h: def.h || 50, tag: it.tag || '', name: it.name || def.n || it.sym, cap: it.cap || '', typeName: def.n || it.sym, ins: [], outs: [], src: {} };
      if (d === 'junction' || d === 'nozzle') e.kind = 'junction';
      else if (d === 'opc') e.kind = 'opc';
      else if (UTIL_SUPPLY.includes(d)) e.kind = 'supply';
      else if (SINKS.includes(d)) e.kind = 'sink';
      else if (EXCH.includes(d)) e.kind = 'exch';
      else if (VESSEL.includes(d)) e.kind = 'vessel';
      else e.kind = 'other';
      if (e.kind === 'vessel') {
        const v = parseVol(it.cap);
        e.V = v || DEF_V[d] || 2; e.src.V = v ? 'doc' : 'assumed';
        e.lvl = d === 'tank' || d === 'sump' ? 0.7 : JACKETED.includes(d) ? 0.35 : 0.2; e.src.lvl = 'assumed';
        e.T = 25; e.P = d === 'tank' || d === 'sump' || d === 'clarifier' || d === 'aeration' ? 0 : 0.05; e.src.T = e.src.P = 'assumed';
        e.open = ['tank', 'sump', 'clarifier', 'aeration'].includes(d);          // atmospheric: no pressure build-up
        e.jacket = JACKETED.includes(d) ? { flood: 0 } : null;
        e.vap = 0;
      }
      if (e.kind === 'exch') { e.duty = 0; e.flood = 0; e.Tout = 30; e.cond = 0; e.cwIn = 0; }
      m.eq[e.id] = e;
    });
    (doc.lines || []).forEach(l => {
      const a = m.eq[l.a], b = m.eq[l.b]; if (!a || !b) return;
      const sv = SV[l.svc] || { n: l.svc || 'Process', u: 'liq', col: '#E6C35C' };
      const u = sv.u || 'liq';
      const ln = { id: l.id, a: l.a, b: l.b, pa: l.pa || {}, pb: l.pb || {}, svc: l.svc || 'PRC', svcName: sv.n, u, col: sv.col || '#E6C35C', no: l.no || '', pts: Array.isArray(l.pts) && l.pts.length > 1 ? l.pts : [[a.x, a.y], [b.x, b.y]], comps: [], Q: 0, src: {} };
      ln.phase = u === 'steam' ? 'steam' : u === 'cond' ? 'cond' : ['gas', 'n2', 'air'].includes(u) ? 'gas' : 'liq';
      ln.util = ['cw', 'chw', 'brine'].includes(u) ? 'cool' : (u === 'pw' && /^HW/.test(l.svc)) || l.svc === 'TF' ? 'hot' : null;
      ln.Qnom = ln.phase === 'steam' ? 500 : ln.phase === 'gas' ? 20 : ln.util === 'cool' ? 30 : 8; ln.src.Qnom = 'assumed';
      ln.vapour = ln.phase === 'gas' && (ln.svc === 'PV' || /vapour|vapor/i.test(ln.svcName));
      if (ln.vapour) ln.Qnom = 0;
      ln.unit = ln.phase === 'steam' || ln.phase === 'cond' || ln.vapour ? 'kg/h' : ln.phase === 'gas' ? 'Nm³/h' : 'm³/h';
      ln.T = 25;
      (l.valves || []).forEach(v => {
        const c = { id: v.id, k: v.k, t: fnum(v.t, 0.5), tag: v.tag || '', line: ln.id, kindName: NAMES[v.k] || v.k };
        if (PUMPS.includes(v.k)) { c.type = 'pump'; c.run = true; }
        else if (v.k === 'cv') { c.type = 'cv'; c.pos = 50; c.src = 'assumed'; }
        else if (v.k === 'prv') { c.type = 'prv'; c.open = true; }
        else if (v.k === 'trap') { c.type = 'trap'; c.open = true; }
        else if (MANUAL.includes(v.k)) { c.type = 'valve'; c.open = true; }
        else c.type = 'passive';
        ln.comps.push(c); m.comps.push(c);
      });
      ln.comps.sort((p, q) => p.t - q.t);
      m.lines.push(ln); a.outs.push(ln); b.ins.push(ln);
    });
    // an off-page connector with only outgoing lines is a supply; with only incoming lines, a sink
    Object.values(m.eq).forEach(e => {
      if (e.kind !== 'opc') return;
      e.kind = e.outs.length && !e.ins.length ? 'supply' : e.ins.length && !e.outs.length ? 'sink' : /from|supply|header/i.test(e.name) ? 'supply' : 'sink';
    });
    Object.values(m.eq).forEach(e => { if (e.kind === 'supply') { e.lost = false; } });
    // pumps start running only where the line is fed from storage or a supply; other pumps wait for the operator or a controller
    m.lines.forEach(ln => {
      const a = m.eq[ln.a];
      const fed = a.kind === 'supply' || a.kind === 'junction' || ['tank', 'sump', 'clarifier'].includes(a.d);
      ln.comps.forEach(c => { if (c.type === 'pump') { c.run = fed; c.src = 'assumed'; } });
    });
    (doc.inst || []).forEach(q => {
      const k = String(q.k || '').toUpperCase();
      const onLine = m.lines.find(l => l.id === q.on), onEq = m.eq[q.on];
      if (!onLine && !onEq) return;
      const iq = { id: q.id, k, tag: q.tag || k, on: q.on, line: onLine ? onLine.id : null, eq: onEq ? onEq.id : null, t: fnum(q.t, 0.5), dx: fnum(q.dx, 0), dy: fnum(q.dy, -40), frozen: null };
      iq.v = k[0]; iq.fn = k.slice(1);
      m.inst.push(iq);
    });
    const ctl = m.inst.filter(q => /IC$/.test(q.k));
    ctl.filter(q => q.line).concat(ctl.filter(q => !q.line)).forEach(q => m.loops.push(makeLoop(m, q)));
    m.loops.sort((a, b) => m.inst.findIndex(q => q.id === a.id) - m.inst.findIndex(q => q.id === b.id));
    return m;
  }

  // ---- controllers: find what each one measures and which valve it moves ----
  function makeLoop(m, q) {
    const v = q.k[0];
    const L = { id: q.id, tag: q.tag, k: q.k, var: v, mode: 'auto', out: 50, I: 0, note: '', src: { tune: 'assumed', sp: 'assumed', fe: 'calc' } };
    const host = q.eq ? m.eq[q.eq] : null, line = q.line ? m.lines.find(l => l.id === q.line) : null;
    const span = { T: 150, L: 100, P: 5, F: 0, A: 14 }[v] || 100;
    L.span = span;
    if (v === 'T') { L.boil = !!(host && host.outs.some(l => l.vapour)); L.sp = L.boil ? Math.round(tbAt(PRV_SET)) + 5 : 70; L.kc = 4; L.ti = 6; L.unit = '°C'; }
    else if (v === 'L') { L.sp = 50; L.kc = 2; L.ti = 10; L.unit = '%'; }
    else if (v === 'P') { L.sp = +(PRV_SET + 0.2).toFixed(2); L.kc = 2; L.ti = 1; L.unit = 'bar g'; }
    else if (v === 'F') { L.kc = 0.6; L.ti = 0.2; }
    else { L.sp = 7; L.kc = 1; L.ti = 5; L.unit = ''; }
    const free = c => !c.loop || c.loop === L.id;                                          // never share a valve with another controller
    const cvOn = ln => ln && ln.comps.find(c => c.type === 'cv' && free(c));
    const onoffOn = ln => ln && (ln.comps.find(c => (c.k === 'onoff' || c.k === 'solenoid') && free(c)) || ln.comps.find(c => c.type === 'pump' && free(c)));
    let fe = null, dir = 1, viaLine = null;
    const pick = (lines, sign) => { for (const ln of lines) { const c = cvOn(ln); if (c) { fe = c; dir = sign; viaLine = ln; return true; } } return false; };
    const pickOnOff = (lines, sign) => { for (const ln of lines) { const c = onoffOn(ln); if (c) { fe = c; dir = sign; viaLine = ln; return true; } } return false; };
    if (line) {
      L.pv = { line: line.id, what: v === 'F' ? 'Q' : v === 'T' ? 'T' : v === 'P' ? 'P' : 'Q' };
      if (v === 'F') { L.sp = +(line.Qnom * 0.5).toFixed(1); L.span = line.Qnom * 2; L.unit = line.unit; }
      pick([line], v === 'F' ? 1 : -1) || pickOnOff([line], 1);
    } else if (host) {
      L.pv = { eq: host.id, what: v === 'T' ? 'T' : v === 'L' ? 'lvl' : v === 'P' && !/^PD/.test(q.k) ? 'P' : null };
      if (!L.pv.what) { L.pv = null; L.note = 'This controller type has no measurement in the model when it sits on equipment. Place an FIC on the line it measures.'; L.sp = L.sp != null ? L.sp : 0; L.unit = L.unit || ''; L.fe = null; L.dir = 1; L.onoff = false; return L; }
      // also look one step past a junction (a valve just upstream or downstream of a tee)
      const hop = (lines, side) => lines.concat(...lines.map(l => { const j = m.eq[side === 'in' ? l.a : l.b]; return j && j.kind === 'junction' ? (side === 'in' ? j.ins : j.outs) : []; }));
      const ins = hop(host.ins, 'in'), outs = hop(host.outs, 'out');
      const heatL = l => l.phase === 'steam' || l.util === 'hot', coolL = l => l.util === 'cool', procL = l => l.phase === 'liq' && !l.util;
      if (v === 'T') {
        pick(ins.filter(heatL), 1) || pick(ins.filter(coolL), -1) || pick(outs.filter(coolL), -1) || pick(outs.filter(l => l.phase === 'cond'), 1) ||
        pickOnOff(ins.filter(heatL), 1) || pickOnOff(ins.filter(coolL), -1);
      } else if (v === 'L') {
        pick(outs.filter(procL), -1) || pick(ins.filter(procL), 1) ||
        pickOnOff(outs.filter(procL), -1) || pickOnOff(ins.filter(procL), 1);
      } else if (v === 'P') {
        pick(outs.filter(l => l.phase === 'gas'), -1) || pick(ins.filter(l => l.phase === 'gas'), 1);
      }
    }
    if (v === 'A') { L.note = 'Analysers are shown but not simulated: the model has no composition.'; fe = null; L.pv = null; }
    L.fe = fe ? fe.id : null; L.dir = dir; L.via = viaLine ? viaLine.id : null;
    L.onoff = !!(fe && fe.type !== 'cv');
    if (fe) fe.loop = L.id;
    if (viaLine) viaLine.comps.forEach(c => { if (c.type === 'pump') c.run = true; });
    if (v === 'L' && host && host.kind === 'vessel' && fe) host.lvl = L.sp / 100;           // start the vessel at its level set point
    if (L.boil && fe) L.note = 'The set point is above the boiling point, so the valve stays wide open while the batch boils: the steam supply sets the boil-up rate.';
    if (!fe && v !== 'A' && L.pv) L.note = 'No control valve found on a connected line, so this controller only displays its measurement. Add a control valve to the line it should move.';
    return L;
  }

  // ---- one time step ----
  function opening(m, ln) {
    let o = 1;
    for (const c of ln.comps) {
      const f = m.faults[c.id];
      if (c.type === 'valve' || c.type === 'prv') o *= f === 'closed' ? 0 : f === 'open' ? 1 : c.open ? 1 : 0;
      else if (c.type === 'cv') o *= f === 'closed' ? 0 : f === 'stuck' ? c.stuckAt / 100 : Math.max(0, Math.min(100, c.pos)) / 100;
      else if (c.type === 'trap') o *= f === 'closed' ? 0 : 1;
      else if (c.type === 'passive' && f === 'blocked') o *= 0;
    }
    return o;
  }
  // opening of only the valves between two positions on a line (t from 0 at the start to 1 at the end)
  function openingPart(m, ln, t0, t1) { return opening(m, { comps: ln.comps.filter(c => c.t > t0 && c.t < t1) }); }
  const pumpsOf = ln => ln.comps.filter(c => c.type === 'pump');
  const pumpOn = (m, c) => c.run && m.faults[c.id] !== 'trip';
  function nozzleLevel(side, f) { return side === 'b' ? 0.02 : side === 't' ? 0.97 : Math.max(0.05, Math.min(0.9, 0.5 - (f || 0))); }

  function step(m, dt) {
    m.t += dt;
    const al = {};
    const raise = (id, lvl, txt) => { al[id] = { lvl, txt }; };
    const eqs = Object.values(m.eq);
    // 1. controllers act on their valves
    m.loops.forEach(L => {
      const qi = m.inst.find(x => x.id === L.id), pv = qi && qi.frozen != null ? qi.frozen : loopPV(m, L); L.pvNow = pv;
      const fe = L.fe && m.comps.find(c => c.id === L.fe); if (!fe) return;
      if (pv == null) { if (L.mode === 'man') applyOut(fe, L.out); return; }
      const e = (L.sp - pv) / (L.span || 1) * 100 * L.dir;
      if (!L.started) { L.started = true; L.I = L.out - L.kc * e; }                          // start bumplessly from the initial output
      if (L.mode === 'man') { applyOut(fe, L.out); L.I = L.onoff ? L.out : L.out - L.kc * e; return; }   // integral tracks, so the switch to auto is bumpless
      if (L.onoff) { const band = 2; if (e > band) L.out = 100; else if (e < -band) L.out = 0; applyOut(fe, L.out); return; }
      const u = L.I + L.kc * e;
      if (!((u >= 100 && e > 0) || (u <= 0 && e < 0))) L.I += L.kc * e * dt / (L.ti * 60);       // conditional integration: no wind-up
      L.out = Math.max(0, Math.min(100, L.I + L.kc * e));
      applyOut(fe, L.out);
    });
    // 2. line flows; junctions pass on what reaches them (a few passes so chains settle)
    const reach = {}; eqs.forEach(e => { if (e.kind === 'junction') reach[e.id] = 0; });
    const nJ = Object.keys(reach).length, maxPass = nJ + 2;
    for (let pass = 0; pass < maxPass; pass++) {
      const inflow = {}; eqs.forEach(e => { if (e.kind === 'junction') inflow[e.id] = 0; });
      m.lines.forEach(ln => {
        const a = m.eq[ln.a], b = m.eq[ln.b];
        const o = opening(m, ln), pumps = pumpsOf(ln), anyPump = pumps.length > 0, pumping = anyPump && pumps.every(c => pumpOn(m, c));
        let drive = 0;
        if (ln.vapour) { return; }
        if (a.kind === 'supply') drive = a.lost || m.faults[a.id] === 'lost' ? 0 : 1;
        else if (a.kind === 'junction') drive = reach[a.id] > 1e-6 ? 1 : 0;
        else if (a.kind === 'vessel') {
          if (ln.phase === 'gas') drive = 0;                                        // vapour is handled in the energy balance
          else { const nz = nozzleLevel(ln.pa.side, ln.pa.f); drive = a.lvl > nz ? 1 : 0; ln.dry = anyPump && a.lvl <= nz; }
        } else if (a.kind === 'exch') drive = ln.util ? ((a.cwIn || 0) > 0 ? 1 : 0) : (a.cond > 0 ? 1 : 0);
        else drive = 0;
        let Q = 0;
        if (ln.phase === 'liq' && a.kind === 'vessel') {
          const down = ln.pts[ln.pts.length - 1][1] >= ln.pts[0][1] - 1;                // drains downhill on the sheet without a pump
          Q = drive && (anyPump ? pumping : down) ? ln.Qnom * (anyPump ? 1 : 0.5) * o : 0;
        } else if (ln.phase === 'liq' && a.kind === 'exch' && !ln.util) Q = a.cond * o;      // condensate leaving a condenser
        else if (ln.phase === 'cond' && a.kind !== 'junction') Q = ln.Q || 0;                   // set from the steam side
        else if (a.kind === 'junction') { const opn = a.outs.filter(l => opening(m, l) > 0).length || 1; Q = Math.min(ln.Qnom * o * (anyPump ? (pumping ? 1.5 : 0.15) : 1), reach[a.id] / opn * (anyPump && pumping ? 1.5 : 1) * (o > 0 ? 1 : 0)); }
        else if (ln.util && a.kind === 'exch') Q = (a.cwIn || 0) * o;                         // cooling water passes through
        else Q = drive ? ln.Qnom * o * (anyPump ? (pumping ? 1 : 0.15) : 1) : 0;
        if (b.kind === 'vessel' && ln.phase === 'liq' && b.lvl >= 1) b.over = true;
        if (b.kind === 'vessel' && ln.phase === 'gas' && b.P >= (ln.prvSet || PRV_SET) && ln.comps.some(c => c.type === 'prv')) Q = 0;
        ln.Q = Q; ln.open = o;
        if (b.kind === 'junction') inflow[b.id] += Q;
      });
      let same = true; Object.keys(inflow).forEach(k => { if (Math.abs(inflow[k] - reach[k]) > 1e-6) same = false; reach[k] = inflow[k]; });
      if (same && pass > 0) break;
    }
    // pump alarms, once per step
    m.lines.forEach(ln => {
      const a = m.eq[ln.a];
      pumpsOf(ln).forEach(c => {
        if (!pumpOn(m, c)) { c.dh = 0; return; }
        const up = openingPart(m, ln, -1, c.t), downC = ln.comps.filter(x => x.t > c.t);
        const down = openingPart(m, ln, c.t, 2);
        // a control valve held shut by its controller in auto is normal operation, not a fault
        const ctlShut = downC.some(x => x.type === 'cv' && x.loop && (m.loops.find(L => L.id === x.loop) || {}).mode === 'auto') && downC.filter(x => x.type !== 'cv').every(x => opening(m, { comps: [x] }) > 0);
        if (ln.dry) raise('dry' + c.id, 'bad', (c.tag || 'Pump') + ' is running dry: ' + (a.tag || a.name) + ' is empty.');
        else if (up === 0) raise('st' + c.id, 'bad', (c.tag || 'Pump') + ' is starved: a valve on its suction side is shut, so it will cavitate.');
        else if (down === 0 && !ctlShut) { c.dh = (c.dh || 0) + dt; if (c.dh > 60) raise('dh' + c.id, 'warn', (c.tag || 'Pump') + ' has been running against a closed valve (dead-headed) for over a minute.'); }
        if (down > 0 || ctlShut) c.dh = 0;
      });
    });
    // 3. utilities into exchangers and jackets
    eqs.forEach(e => { if (e.kind === 'exch') { const o = e.outs.filter(l => l.util === 'cool'); e.cwIn = e.ins.filter(l => l.util === 'cool').reduce((s, l) => s + l.Q, 0) * (o.length ? Math.max(...o.map(l => opening(m, l))) : 1); } });
    // 4. vessels: steam heating with jacket flooding, cooling, feeds, boiling, pressure
    eqs.forEach(e => {
      if (e.kind !== 'vessel') return;
      const mass = Math.max(50, e.lvl * e.V * RHO);
      let heat = 0;                                                                        // kcal/s
      const steamIn = e.ins.filter(l => l.phase === 'steam'), condOut = e.outs.filter(l => l.phase === 'cond' || /CND/.test(l.svc));
      if (steamIn.length && e.jacket) {
        const S = steamIn.reduce((s, l) => s + l.Q, 0);                                    // kg/h offered
        const drain = condOut.length ? Math.max(...condOut.map(l => opening(m, l))) : 0;
        const j = e.jacket;
        // condensate that cannot drain backs up in the jacket and covers heat transfer area
        j.flood = Math.max(0, Math.min(1, j.flood + dt * ((S / 500) * 0.01 * (1 - drain) - drain * 0.02)));
        const passing = condOut.some(l => l.comps.some(c => c.type === 'trap' && m.faults[c.id] === 'open'));
        const wet = e.lvl > 0.05 ? 1 : 0.1;
        const qMax = UA_J * Math.max(0, TSTEAM - e.T) * (1 - j.flood) * wet;                 // kcal/s the jacket can pass at this temperature
        const used = Math.min(S * (1 - j.flood) * wet, qMax * 3600 / LATENT);               // kg/h actually condensing
        const blow = passing ? 0.3 * S : 0;                                                 // live steam blowing through a failed-open trap
        heat += used / 3600 * LATENT;
        steamIn.forEach(l => { l.Q = S > 0 ? l.Q * Math.min(S, used + blow) / S : 0; });
        condOut.forEach(l => { l.Q = used * drain + blow; });
        if (j.flood > 0.6) raise('fl' + e.id, 'warn', (e.tag || e.name) + ' jacket is waterlogged: condensate is not draining, so heat transfer has dropped.');
        if (j.flood > 0.5 && S > 50) raise('wh' + e.id, 'bad', 'Water hammer risk at ' + (e.tag || e.name) + ': the jacket is full of condensate. Drain it before steam is let in again.');
        if (passing) raise('tp' + e.id, 'warn', 'Steam flow to ' + (e.tag || e.name) + ' is higher than the condensate it should make: live steam is blowing through to the condensate line.');
      }
      e.ins.filter(l => l.util === 'cool').forEach(l => { heat -= UA_J * Math.min(1, l.Q / l.Qnom) * Math.max(0, e.T - (TUTIL[l.u] != null ? TUTIL[l.u] : 30)); });   // jacket cooling
      e.ins.filter(l => l.util === 'hot').forEach(l => { heat += UA_J * Math.min(1, l.Q / l.Qnom) * Math.max(0, (THOT[l.svc] || 80) - e.T); });                     // hot water or thermic fluid
      ['cool', 'hot'].forEach(u => { const q = e.ins.filter(l => l.util === u).reduce((s2, l) => s2 + l.Q, 0); e.outs.filter(l => l.util === u).forEach(l => { l.Q = q * opening(m, l); l.T = e.T; }); });   // utility returns carry what came in
      heat -= (e.T - 25) * 0.05;                                                           // losses
      // feeds and outflows
      let qin = 0, qout = 0, hin = 0;
      e.ins.filter(l => l.phase === 'liq' && !l.util).forEach(l => { qin += l.Q; hin += l.Q * (m.eq[l.a].T != null ? m.eq[l.a].T : 25); });
      e.ins.filter(l => l.phase === 'cond').forEach(l => { const q = l.Q / 1000; qin += q; hin += q * 95; });   // returned condensate, kg/h to m³/h
      e.outs.filter(l => l.phase === 'liq' && !l.util).forEach(l => { qout += l.Q; });
      // boiling
      const Tb = tbAt(e.P); e.Tb = Tb;
      e.vap = 0;
      let T = e.T + heat * dt / (mass * CP);
      if (T > Tb && e.lvl > 0.02) { const ex = (T - Tb) * mass * CP; e.vap = ex / VAP_H / dt * 3600; T = Tb; }    // kg/h of vapour
      // mixing with feed
      const dv = (qin - qout) * dt / 3600;
      const mIn = qin * dt / 3600 * RHO;
      if (mIn > 0) T = (T * mass + (hin / Math.max(qin, 1e-9)) * mIn) / (mass + mIn);
      e.T = T;
      e.lvl = Math.max(0, Math.min(1.02, e.lvl + dv / e.V - e.vap * dt / 3600 / RHO / e.V));
      if (e.lvl > 1) { e.lvl = 1; raise('ov' + e.id, 'bad', (e.tag || e.name) + ' is overflowing.'); }
      // vapour goes to a condenser on a vapour line; what is not condensed raises the pressure
      const pv = e.outs.filter(l => l.phase === 'gas');
      let condensed = 0;
      pv.forEach(l => {
        const dst = m.eq[l.b];
        if (l.vapour) {
          l.Qkg = l.Q = e.vap * opening(m, l);                                            // kg/h
          if (dst && dst.kind === 'exch') { const cap = dst.cwIn / 30 * 900; dst.cond = Math.min(l.Qkg, cap) / RHO; dst.duty = Math.min(l.Qkg, cap) * VAP_H / 860; condensed += Math.min(l.Qkg, cap); }
          else if (dst && (dst.kind === 'sink' || dst.kind === 'supply')) condensed += l.Qkg;
        }
      });
      const vent = e.outs.filter(l => l.phase === 'gas' && !l.vapour && opening(m, l) > 0 && m.eq[l.b].kind !== 'vessel').length > 0;
      const n2 = e.ins.filter(l => l.phase === 'gas' && l.Q > 0);
      if (!e.open) {
        let dP = (e.vap - condensed) / 3600 * 0.02 * dt;                                    // uncondensed vapour builds pressure
        if (n2.length && e.P < PRV_SET) dP += Math.min(0.01 * dt, PRV_SET - e.P);
        const ventOpen = Math.max(0, ...e.outs.filter(l => l.phase === 'gas' && !l.vapour && l.svc !== 'VAC' && m.eq[l.b].kind !== 'vessel').map(l => opening(m, l)));
        if (ventOpen > 0) dP -= Math.max(0, e.P) * 0.05 * ventOpen * dt;
        const vac = e.outs.some(l => l.svc === 'VAC' && opening(m, l) > 0 && m.eq[l.b].kind !== 'vessel' && m.faults[l.b] !== 'lost');
        if (vac && !n2.length) dP += (-0.85 - e.P) * 0.02 * dt;                               // vacuum system pulls towards about -0.85 bar g
        const anyGas = e.ins.concat(e.outs).some(l => l.phase === 'gas');
        if (!anyGas && !e.vap && e.T < 40 && qout > qin) dP -= 0.002 * dt;                   // draining a vessel with no vent or nitrogen pulls a vacuum
        e.P = Math.max(-0.9, Math.min(6, e.P + dP));
        const psv = m.inst.find(q => q.eq === e.id && (q.k === 'PSV' || q.k === 'RD'));
        if (e.P >= PSV_SET) {
          if (psv) { e.P = PSV_SET - 0.05; raise('ps' + e.id, 'bad', (psv.tag || 'Relief valve') + ' on ' + (e.tag || e.name) + ' has lifted at ' + PSV_SET + ' bar g.'); e.relieved = true; }
          else raise('np' + e.id, 'bad', (e.tag || e.name) + ' is over pressure and the drawing shows no relief device.');
        }
      } else e.P = 0;
      if (e.relieved && e.P < PSV_SET - 0.5) e.relieved = false;                          // the relief valve reseats
      if (e.relieved) { const psv2 = m.inst.find(q => q.eq === e.id && (q.k === 'PSV' || q.k === 'RD')); raise('ps' + e.id, 'bad', ((psv2 && psv2.tag) || 'Relief valve') + ' on ' + (e.tag || e.name) + ' has lifted at ' + PSV_SET + ' bar g and is relieving.'); }
      const onVac = e.outs.some(l => l.svc === 'VAC');
      if (e.P < -0.05 && !n2.length && !onVac) raise('vac' + e.id, 'warn', (e.tag || e.name) + ' is under vacuum with no nitrogen or vent: air can be drawn in through any leak.');
      e.over = false;
    });
    eqs.forEach(e => {
      if (e.kind !== 'exch') return;
      if (!(e.ins.some(l => l.phase === 'gas' && l.Qkg > 0))) { e.cond = 0; e.duty = 0; }
      const cw = e.cwIn || 0;
      e.Tout = cw > 0 ? 30 + Math.min(25, (e.duty || 0) * 860 / (cw * 1000) ) : 30;
      e.outs.filter(l => l.util === 'cool').forEach(l => { l.T = e.Tout; });
      if (e.ins.some(l => l.phase === 'gas' && l.Qkg > 0) && cw <= 0) raise('nc' + e.id, 'bad', (e.tag || e.name) + ' has vapour coming in and no cooling water: vapour is not being condensed.');
    });
    // 5. switches and transmitters
    m.inst.forEach(q => {
      const r = reading(m, q);
      if (q.frozen != null) q.val = q.frozen; else q.val = r;
      if (q.fn === 'SH' || q.fn === 'SL') {
        const fl = q.line ? m.lines.find(x => x.id === q.line) : null;
        const lim = { L: q.fn === 'SH' ? 85 : 15, T: q.fn === 'SH' ? 95 : 10, P: q.fn === 'SH' ? 2.5 : -0.5, F: fl ? (q.fn === 'SH' ? 1.2 : 0.1) * fl.Qnom : null }[q.v];
        const hit = lim != null && r != null && (q.fn === 'SH' ? r >= lim : r <= lim);
        q.state = hit; if (hit) raise('sw' + q.id, 'warn', q.tag + ': ' + (q.fn === 'SH' ? 'high' : 'low') + ' ' + ({ L: 'level', T: 'temperature', P: 'pressure', F: 'flow' }[q.v] || '') + ' switch has operated.');
      }
    });
    m.alarms = al;
    return m;
  }
  function applyOut(fe, out) {
    if (fe.type === 'cv') fe.pos = out;
    else if (fe.type === 'pump') fe.run = out > 50;
    else fe.open = out > 50;
  }
  function loopPV(m, L) {
    if (!L.pv) return null;
    if (L.pv.eq) {
      const e = m.eq[L.pv.eq]; if (!e) return null;
      if (e.kind === 'exch') return L.pv.what === 'T' ? e.Tout : null;
      if (e.kind !== 'vessel') return null;
      return L.pv.what === 'lvl' ? e.lvl * 100 : L.pv.what === 'P' ? e.P : e.T;
    }
    const l = m.lines.find(x => x.id === L.pv.line); if (!l) return null;
    if (L.pv.what === 'Q') return l.Qkg != null && l.phase === 'gas' ? l.Qkg : l.Q;
    const q = m.inst.find(x => x.id === L.id);
    return q ? lineReading(m, l, L.pv.what) : null;
  }
  function reading(m, q) {
    const loop = m.loops.find(L => L.id === q.id);
    if (loop) { const fr = q.frozen; return fr != null ? fr : loop.pvNow; }
    if (q.eq) {
      const e = m.eq[q.eq]; if (!e || e.kind !== 'vessel') { if (e && e.kind === 'exch') return q.v === 'T' ? e.Tout : null; return null; }
      if (q.v === 'A' || /^PD/.test(q.k)) return null;
      return { L: e.lvl * 100, T: e.T, P: e.P }[q.v];
    }
    const l = m.lines.find(x => x.id === q.line); if (!l) return null;
    if (q.v === 'A' || /^PD/.test(q.k)) return null;
    return lineReading(m, l, q.v);
  }
  function lineReading(m, l, v) {
    if (v === 'F' || v === 'Q') return l.phase === 'gas' && l.Qkg != null ? l.Qkg : l.Q;
    if (v === 'T') return l.util ? l.T : (m.eq[l.a].T != null ? m.eq[l.a].T : l.T);
    if (v === 'P') { const a = m.eq[l.a]; return l.phase === 'steam' ? (m.faults[l.a] === 'lost' ? 0 : 3 * (l.open != null ? l.open : 1)) : a.kind === 'vessel' ? a.P + (pumpsOf(l).some(c => pumpOn(m, c)) ? 2.5 : 0) : (l.Q > 0 ? 2 : 0); }
    return null;
  }

  // ---- faults that can be injected on this drawing ----
  function faultList(m) {
    const F = [];
    m.comps.forEach(c => {
      const nm = (c.tag ? c.tag + ' ' : '') + c.kindName.toLowerCase() + ' on ' + lineName(m, c.line);
      if (c.type === 'pump') F.push({ id: c.id, f: 'trip', txt: nm + ' trips' });
      if (c.type === 'cv') { F.push({ id: c.id, f: 'stuck', txt: nm + ' sticks where it is' }); F.push({ id: c.id, f: 'closed', txt: nm + ' fails closed' }); }
      if (c.type === 'valve') F.push({ id: c.id, f: 'closed', txt: nm + ' is shut by mistake' });
      if (c.type === 'trap') { F.push({ id: c.id, f: 'closed', txt: nm + ' fails closed' }); F.push({ id: c.id, f: 'open', txt: nm + ' fails open (passing steam)' }); }
      if (c.k === 'strainer' || c.k === 'filter') F.push({ id: c.id, f: 'blocked', txt: nm + ' blocks' });
    });
    Object.values(m.eq).forEach(e => { if (e.kind === 'supply' && e.outs.length) F.push({ id: e.id, f: 'lost', txt: (e.name || 'Supply') + ' is lost' }); });
    m.inst.forEach(q => { if (/T$|IC$/.test(q.k) || ['TI', 'PI', 'LI', 'FI'].includes(q.k)) F.push({ id: q.id, f: 'frozen', txt: q.tag + ' reading freezes' }); });
    return F;
  }
  function lineName(m, id) { const l = m.lines.find(x => x.id === id); return l ? (l.no || l.svcName) : 'line'; }
  function setFault(m, id, f) {
    const c = m.comps.find(x => x.id === id);
    if (c && c.type === 'cv' && f === 'stuck') c.stuckAt = c.pos;
    const q = m.inst.find(x => x.id === id);
    if (q) { q.frozen = f === 'frozen' ? (q.val != null ? q.val : 0) : null; }
    if (f) m.faults[id] = f; else delete m.faults[id];
  }

  window.PCE_P3D = { build, step, faultList, setFault, opening, parseVol, reading, tbAt, NAMES, constants: { TB0, LATENT, VAP_H, RHO, PSV_SET, PRV_SET, CP, TSTEAM, UA_J } };
})();
