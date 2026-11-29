/* PharmaChemE: batch logic sequence builder and tester.
   A template gives the process variables, the outputs (valves, motors), the steps of the sequence with their
   transition conditions, the start permissives and the interlocks. A small plant model reacts to the outputs, so the
   sequence can be run, faults injected and each interlock proven, as in a factory acceptance test.
   The control narrative and the cause-and-effect matrix are written from the same data. Units: %, °C, bar g, minutes. */
(function () {
  'use strict';

  // ---------------- templates ----------------
  const TEMPLATES = {
    reactor: {
      name: 'Reactor: inert, charge, heat, dose, hold, cool, transfer',
      vars: [
        { id: 'L', name: 'Reactor level', unit: '%', min: 0, max: 100 },
        { id: 'T', name: 'Reactor temperature', unit: '°C', min: 0, max: 140 },
        { id: 'P', name: 'Reactor pressure', unit: 'bar g', min: -0.2, max: 3 },
        { id: 'LS', name: 'High-high level switch (independent)', unit: '', d: true },
        { id: 'O2', name: 'Oxygen in headspace', unit: '%', min: 0, max: 21 },
        { id: 'AG', name: 'Agitator running', unit: '', d: true },
        { id: 'CW', name: 'Cooling water available', unit: '', d: true },
        { id: 'N2S', name: 'Nitrogen supply pressure normal', unit: '', d: true },
        { id: 'ES', name: 'Emergency stop pressed', unit: '', d: true }
      ],
      outs: [
        { id: 'N2', name: 'Nitrogen valve' }, { id: 'VENT', name: 'Vent valve to scrubber' }, { id: 'SOLV', name: 'Solvent charge valve' },
        { id: 'AGIT', name: 'Agitator motor', motor: true }, { id: 'HEAT', name: 'Jacket hot water valve' }, { id: 'COOL', name: 'Jacket cooling valve' },
        { id: 'DOSE', name: 'Reagent dosing valve' }, { id: 'BOT', name: 'Bottom valve and transfer pump' }
      ],
      perm: [{ v: 'ES', op: '=', x: 0 }, { v: 'CW', op: '=', x: 1 }, { v: 'L', op: '<=', x: 5 }, { v: 'P', op: '<=', x: 0.2 }],
      steps: [
        { name: 'Inert the vessel', on: ['N2', 'VENT'], until: [{ v: 'O2', op: '<=', x: 5 }], max: 20 },
        { name: 'Charge solvent', on: ['N2', 'VENT', 'SOLV'], until: [{ v: 'L', op: '>=', x: 40 }], max: 20 },
        { name: 'Start agitator', on: ['N2', 'AGIT'], until: [{ v: 'AG', op: '=', x: 1 }], time: 1, max: 3 },
        { name: 'Heat to reaction temperature', on: ['N2', 'AGIT', 'HEAT'], until: [{ v: 'T', op: '>=', x: 58 }], max: 40 },
        { name: 'Dose reagent', on: ['N2', 'AGIT', 'DOSE'], tc: 60, until: [{ v: 'L', op: '>=', x: 70 }], max: 80 },
        { name: 'Hold', on: ['N2', 'AGIT'], tc: 60, time: 30, until: [] },
        { name: 'Cool', on: ['N2', 'AGIT', 'COOL'], until: [{ v: 'T', op: '<=', x: 30 }], max: 90 },
        { name: 'Transfer out', on: ['N2', 'AGIT', 'BOT'], until: [{ v: 'L', op: '<=', x: 2 }], max: 30 }
      ],
      ils: [
        { id: 'IL1', name: 'High-high temperature', when: [{ v: 'T', op: '>=', x: 75 }], off: ['DOSE', 'HEAT'], on: ['COOL'], latch: true, why: 'Stops the heat input and gives full cooling before the reaction can run away.' },
        { id: 'IL2', name: 'No dosing without agitation', when: [{ v: 'AG', op: '=', x: 0 }], off: ['DOSE'], latch: true, step: 'Dose reagent', why: 'Without mixing, reagent pools unreacted and can react all at once when the agitator restarts.' },
        { id: 'IL3', name: 'High-high level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['SOLV', 'DOSE'], latch: true, why: 'Prevents overfilling into the vent line and the condenser. It reads a separate level switch, so a stuck level transmitter cannot defeat it.' },
        { id: 'IL4', name: 'Oxygen above the safe limit', when: [{ v: 'O2', op: '>', x: 8 }], off: ['SOLV', 'DOSE', 'HEAT'], on: ['N2'], onIf: [{ o: 'VENT', c: { v: 'N2S', op: '=', x: 1 } }], latch: true, after: 'Inert the vessel', why: 'Keeps a flammable atmosphere from forming above the solvent: feeds and heating stop, and the vessel is purged with nitrogen through the vent, but only while the nitrogen supply pressure is normal, so a lost supply cannot draw air in through the vent.' },
        { id: 'IL5', name: 'High-high pressure', when: [{ v: 'P', op: '>=', x: 1.5 }], off: ['HEAT', 'DOSE', 'SOLV'], offLive: ['N2'], on: ['COOL'], latch: true, why: 'Cuts the heat input and the liquid feeds and gives full cooling before the relief valve has to lift. Nitrogen is closed until the pressure is well down, then the blanket comes back; if it stayed closed, the cooling would pull a vacuum and draw in air.' },
        { id: 'IL6', name: 'Low-low level: agitator off', when: [{ v: 'L', op: '<=', x: 10 }], off: ['AGIT'], latch: false, noHold: true, after: 'Charge solvent', why: 'Stops the agitator running in a near-empty vessel, which damages the seal and the impeller.' },
        { id: 'IL7', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['SOLV', 'AGIT', 'HEAT', 'DOSE', 'BOT'], on: ['COOL'], latch: true, why: 'Puts the feeds, motors and heating in their loss-of-power or loss-of-air state: feeds closed, motors stopped, heating off, cooling open. The nitrogen blanket stays on its regulator.' },
        { id: 'IL8', name: 'Cooling water lost while dosing', when: [{ v: 'CW', op: '=', x: 0 }], off: ['DOSE'], latch: true, step: 'Dose reagent', why: 'Without cooling, the reaction heat of every further kilogram dosed has nowhere to go. Dosing stops as soon as the cooling is lost, so only the reagent already in the vessel can still heat the batch.' }
      ],
      faults: [
        { id: 'agit', name: 'Agitator trips' }, { id: 'cw', name: 'Cooling water fails' }, { id: 'heat', name: 'Hot water valve passing' },
        { id: 'n2', name: 'Nitrogen supply lost' }, { id: 'reg', name: 'Nitrogen regulator fails open' }, { id: 'lt', name: 'Level transmitter stuck' }, { id: 'es', name: 'Press emergency stop' }
      ],
      holdOff: ['SOLV', 'DOSE', 'HEAT', 'BOT'],
      safe: 'Every output goes to its safe state on loss of power or air: feed valves close, heating closes, cooling opens, the nitrogen blanket stays on its regulator.',
      init: () => ({ L: 0, T: 30, P: 0, LS: 0, O2: 20.9, AG: 0, CW: 1, N2S: 1, ES: 0, acc: 0, Ltrue: 0 }),
      step(s, o, f) {                                   // one minute of plant behaviour
        s.Ltrue = Math.max(0, Math.min(100, s.Ltrue + (o.SOLV ? 3 : 0) + (o.DOSE ? 0.6 : 0) - (o.BOT ? 4 : 0)));
        if (!f.lt) s.L = s.Ltrue;
        s.LS = s.Ltrue >= 85 ? 1 : 0;
        s.AG = o.AGIT && !f.agit ? 1 : 0;
        s.CW = f.cw ? 0 : 1;
        s.N2S = f.n2 ? 0 : 1;
        const heat = (o.HEAT || f.heat) && s.Ltrue > 5 ? 1.6 : 0, cool = o.COOL && s.CW ? (s.T - 12) * 0.045 * (s.AG ? 1 : 0.35) : 0;
        if (o.DOSE) s.acc += 1;
        const react = s.acc * (s.AG ? 0.3 : 0.015); s.acc -= react;
        s.T += heat - cool + react * 1.1 - (s.T - 30) * 0.004;
        s.T = Math.min(s.T, 110);                                          // solvent refluxes at about 110 °C
        // nitrogen through a blanketing regulator set at 0.15 bar g; above about 80 °C the solvent's own vapour pressure takes over.
        // With no nitrogen the closed vessel breathes in through its vacuum breaker as it cools or drains, and air gets in.
        const vap = Math.max(0, (s.T - 80) * 0.07), n2ok = o.N2 && !f.n2;
        if (o.VENT) s.P -= s.P * 0.4;
        else if (n2ok && f.reg) s.P = Math.min(3, Math.max(s.P, vap) + 0.2);    // unregulated nitrogen keeps pushing
        else s.P += (Math.max(vap, n2ok ? 0.15 : (o.COOL || o.BOT ? -0.05 : Math.min(s.P, 0.15))) - s.P) * 0.3;
        s.P = Math.max(-0.2, Math.min(3, s.P));
        if (n2ok && o.VENT) s.O2 = Math.max(0.5, s.O2 * 0.86);
        else if (o.VENT || (!n2ok && s.P < 0.05 && (o.COOL || o.BOT))) s.O2 = Math.min(20.9, s.O2 + (o.BOT ? 0.7 : 0.5));
        if (f.es) s.ES = 1;
      }
    },
    tanker: {
      name: 'Solvent tanker unloading into a storage tank',
      vars: [
        { id: 'L', name: 'Storage tank level', unit: '%', min: 0, max: 100 },
        { id: 'P', name: 'Tank pressure', unit: 'mbar g', min: -5, max: 30 },
        { id: 'EARTH', name: 'Tanker earthing confirmed', unit: '', d: true },
        { id: 'HOSE', name: 'Hose pressure-tested', unit: '', d: true },
        { id: 'LS', name: 'High-high level switch (independent)', unit: '', d: true },
        { id: 'FLOW', name: 'Transfer flow', unit: 'm³/h', min: 0, max: 40 },
        { id: 'ES', name: 'Emergency stop pressed', unit: '', d: true }
      ],
      outs: [
        { id: 'N2', name: 'Tank nitrogen blanket valve' }, { id: 'VIN', name: 'Tank inlet valve' }, { id: 'PUMP', name: 'Unloading pump', motor: true }, { id: 'VRET', name: 'Vapour return valve to tanker' }
      ],
      perm: [{ v: 'ES', op: '=', x: 0 }, { v: 'EARTH', op: '=', x: 1 }, { v: 'HOSE', op: '=', x: 1 }, { v: 'L', op: '<=', x: 60 }],
      steps: [
        { name: 'Line up and blanket', on: ['N2', 'VRET'], time: 2, until: [] },
        { name: 'Open tank inlet', on: ['N2', 'VRET', 'VIN'], time: 1, until: [] },
        { name: 'Start pump at low flow', on: ['N2', 'VRET', 'VIN', 'PUMP'], time: 3, until: [], slow: true },
        { name: 'Unload at full flow (to 85 % tank level)', on: ['N2', 'VRET', 'VIN', 'PUMP'], until: [{ v: 'L', op: '>=', x: 85 }], max: 45 },
        { name: 'Stop and close', on: ['N2'], time: 1, until: [] }
      ],
      ils: [
        { id: 'IL1', name: 'Earthing lost', when: [{ v: 'EARTH', op: '=', x: 0 }], off: ['PUMP', 'VIN'], latch: true, why: 'Flowing solvent charges the tanker; without earthing a spark can ignite the vapour.' },
        { id: 'IL2', name: 'High-high tank level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['PUMP', 'VIN'], latch: true, why: 'Prevents overfilling the tank, a common cause of tank farm fires. It uses a separate level switch, not the level transmitter that the sequence uses.' },
        { id: 'IL3', name: 'High tank pressure', when: [{ v: 'P', op: '>=', x: 10 }], off: ['PUMP'], offLive: ['N2'], latch: true, why: 'Set below the breather valve set pressure. Stops filling before the breather valve lifts and releases solvent vapour, and well before the tank roof is at risk: atmospheric tanks are designed for only a few tens of millibar.' },
        { id: 'IL4', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['VIN', 'PUMP', 'VRET'], latch: true, why: 'Stops the pump and closes the tank inlet and the vapour return, as on loss of power or air. The nitrogen blanket stays on its regulator.' }
      ],
      faults: [{ id: 'earth', name: 'Earthing clamp comes off' }, { id: 'lt', name: 'Level transmitter stuck' }, { id: 'vret', name: 'Vapour return blocked' }, { id: 'es', name: 'Press emergency stop' }],
      holdOff: ['PUMP', 'VIN'],
      safe: 'On loss of power or air the pump stops and the tank inlet valve closes; the nitrogen blanket stays on its regulator.',
      init: () => ({ L: 25, Ltrue: 25, LS: 0, P: 3, EARTH: 1, HOSE: 1, FLOW: 0, ES: 0 }),
      step(s, o, f, st) {
        s.FLOW = o.PUMP && o.VIN ? (st && st.slow ? 8 : 30) : 0;
        s.Ltrue = Math.min(100, s.Ltrue + s.FLOW * 0.06);
        if (!f.lt) s.L = s.Ltrue;
        s.LS = s.Ltrue >= 92 ? 1 : 0;
        const vent = o.VRET && !f.vret;
        s.P += s.FLOW * (vent ? 0.02 : 0.4) + (o.N2 ? 0.2 : 0) - (vent ? s.P * 0.3 : 0.4);
        s.P = Math.max(-5, Math.min(30, s.P));
        if (f.earth) s.EARTH = 0;
        if (f.es) s.ES = 1;
      }
    }
  };

  // ---------------- engine ----------------
  const ok = (s, c) => { const v = s[c.v]; return c.op === '>=' ? v >= c.x : c.op === '<=' ? v <= c.x : c.op === '>' ? v > c.x : c.op === '<' ? v < c.x : Math.round(v) === c.x; };
  const all = (s, cs) => cs.every(c => ok(s, c));

  function newRun(tpl) {
    return { tpl, s: tpl.init(), stepIx: -1, tStep: 0, t: 0, state: 'idle', faults: {}, latched: {}, proven: {}, outs: {}, forced: {}, log: [], done: false };
  }
  function permOk(run) { return run.tpl.perm.map(c => ({ c, ok: ok(run.s, c) })); }
  function stepIndex(tpl, name) { return tpl.steps.findIndex(x => x.name === name); }

  function evalInterlocks(run, cfg, logf) {
    const tpl = run.tpl, active = [];
    for (const il of tpl.ils) {
      if (cfg.disabled[il.id]) continue;
      if (il.step && (run.stepIx < 0 || tpl.steps[run.stepIx].name !== il.step)) { if (!run.latched[il.id]) continue; }
      if (il.after && run.stepIx <= stepIndex(tpl, il.after)) { if (!run.latched[il.id]) continue; }
      const cond = all(run.s, il.when);
      if (cond && !run.latched[il.id] && !(run.liveOn || {})[il.id]) { if (il.noHold) logf('info', il.id + ' acted: ' + il.name); else logf('bad', il.id + ' ' + il.name + ' tripped'); run.proven[il.id] = true; if (il.latch) run.latched[il.id] = true; }
      run.liveOn = run.liveOn || {}; run.liveOn[il.id] = cond;
      if (cond || run.latched[il.id]) active.push(il);
    }
    return active;
  }

  function tick(run, cfg, logf) {
    const tpl = run.tpl;
    let want = {};
    if ((run.state === 'running' || run.state === 'held' || run.state === 'aborted') && run.stepIx >= 0) {
      const st = tpl.steps[run.stepIx];
      st.on.forEach(o => { want[o] = true; });
      if (st.tc != null) { if (run.s.T > st.tc + 0.5) want.COOL = true; else if (run.s.T < st.tc - 1.5) want.HEAT = true; }
      // on hold: feeds and heating stop; mixing, blanketing and temperature control carry on
      if (run.state !== 'running') { (tpl.holdOff || []).forEach(o => { delete want[o]; }); if (st.tc != null && run.s.T > st.tc + 0.5) want.COOL = true; }
    }
    const active = evalInterlocks(run, cfg, logf), forced = {};
    for (const il of active) { (il.on || []).forEach(o => { forced[o] = 'on'; }); (il.onIf || []).forEach(x => { forced[x.o] = ok(run.s, x.c) ? 'on' : 'off'; }); }
    // offLive outputs: closed while the trip condition is present, and kept closed until the value is back below 60 % of the trip setting
    run.offHold = run.offHold || {};
    for (const il of tpl.ils) {
      if (!il.offLive) continue;
      if (cfg.disabled[il.id]) { delete run.offHold[il.id]; continue; }
      const c = il.when[0];
      if ((run.liveOn || {})[il.id]) run.offHold[il.id] = true;
      else if (run.offHold[il.id] && run.s[c.v] < c.x * 0.6) delete run.offHold[il.id];
    }
    for (const il of active) { (il.off || []).forEach(o => { forced[o] = 'off'; }); }
    for (const id in run.offHold) { const il = tpl.ils.find(x => x.id === id); (il.offLive || []).forEach(o => { forced[o] = 'off'; }); }
    const outs = {};
    tpl.outs.forEach(o => { outs[o.id] = forced[o.id] === 'off' ? false : forced[o.id] === 'on' ? true : !!want[o.id]; });
    const holders = active.filter(i => !i.noHold);
    if (holders.length && run.state === 'running') { run.state = 'held'; run.holds = (run.holds || 0) + 1; logf('warn', 'Sequence held at step ' + (run.stepIx + 1) + ' by ' + holders.map(i => i.id).join(', ') + '. Clear the cause, reset the interlock, then resume.'); }
    run.outs = outs; run.forced = forced;
    tpl.step(run.s, outs, run.faults, run.stepIx >= 0 ? tpl.steps[run.stepIx] : null);
    run.t += 1;
    if (run.state === 'running') {
      run.tStep += 1;
      const st = tpl.steps[run.stepIx];
      if (st.max && run.tStep > st.max && !all(run.s, st.until)) {
        run.state = 'held'; run.holds = (run.holds || 0) + 1; logf('warn', 'Step ' + (run.stepIx + 1) + ' ' + st.name + ' has run past its ' + st.max + ' min limit. Sequence held: check the instruments and the valves.');
      } else if (all(run.s, st.until) && run.tStep >= (st.time || 0)) {
        logf('ok', 'Step ' + (run.stepIx + 1) + ' ' + st.name + ' complete after ' + run.tStep + ' min');
        run.stepIx += 1; run.tStep = 0;
        if (run.stepIx >= tpl.steps.length) { run.state = 'done'; run.stepIx = tpl.steps.length - 1; run.outs = {}; run.forced = {}; logf('ok', 'Sequence complete in ' + run.t + ' min'); }
        else logf('info', 'Step ' + (run.stepIx + 1) + ' ' + tpl.steps[run.stepIx].name + ' started');
      }
    }
  }

  // ---------------- text ----------------
  function varOf(tpl, id) { return tpl.vars.find(v => v.id === id) || { name: id, unit: '' }; }
  function cText(tpl, c) {
    const v = varOf(tpl, c.v);
    const op = { '>=': '≥', '<=': '≤', '>': '>', '<': '<', '=': '=' }[c.op];
    return v.name + ' ' + op + ' ' + c.x + (v.unit ? ' ' + v.unit : '');
  }
  function dText(tpl, c) { const v = varOf(tpl, c.v); return v.name + ': ' + (c.x ? 'yes' : 'no'); }
  function condText(tpl, c) { return varOf(tpl, c.v).d ? dText(tpl, c) : cText(tpl, c); }
  function outName(tpl, id) { const o = tpl.outs.find(x => x.id === id); return o ? o.name : id; }

  function narrative(tpl, cfg) {
    const L = [];
    L.push('CONTROL NARRATIVE: ' + tpl.name);
    L.push('');
    L.push('1. Start permissives (all must be true before the sequence can start):');
    tpl.perm.forEach(c => L.push('   - ' + condText(tpl, c)));
    L.push('');
    L.push('2. Sequence steps:');
    tpl.steps.forEach((s, i) => {
      L.push('   Step ' + (i + 1) + ': ' + s.name);
      L.push('     Outputs on: ' + (s.on.length ? s.on.map(o => outName(tpl, o)).join(', ') : 'none') + (s.tc != null ? '; jacket on temperature control at ' + s.tc + ' °C' : ''));
      const ends = s.until.map(c => condText(tpl, c));
      if (s.time) ends.push('at least ' + s.time + ' min in this step');
      L.push('     Moves on when: ' + (ends.length ? ends.join(' AND ') : 'immediately'));
      if (s.max) L.push('     Step overrun: hold the sequence and alarm if not complete in ' + s.max + ' min');
    });
    L.push('');
    L.push('3. Interlocks (act in every step unless stated; latched interlocks need an operator reset):');
    tpl.ils.forEach(il => {
      if (cfg.disabled[il.id]) return;
      const acts = [];
      const mot = id => (tpl.outs.find(x => x.id === id) || {}).motor;
      const offs = il.off || [], ons = il.on || [];
      if (offs.filter(o => !mot(o)).length) acts.push('close ' + offs.filter(o => !mot(o)).map(o => outName(tpl, o)).join(', '));
      if (offs.filter(mot).length) acts.push('stop ' + offs.filter(mot).map(o => outName(tpl, o)).join(', '));
      if ((il.offLive || []).length) acts.push('close ' + il.offLive.map(o => outName(tpl, o)).join(', ') + ' until ' + varOf(tpl, il.when[0].v).name.toLowerCase() + ' is back below ' + +(il.when[0].x * 0.6).toFixed(2) + ' ' + varOf(tpl, il.when[0].v).unit + ' (this part is not latched)');
      if (ons.length) acts.push('open ' + ons.map(o => outName(tpl, o)).join(', '));
      (il.onIf || []).forEach(x => acts.push('open ' + outName(tpl, x.o) + ' while ' + condText(tpl, x.c) + ', otherwise close it'));
      L.push('   ' + il.id + ' ' + il.name + ': when ' + il.when.map(c => condText(tpl, c)).join(' AND ') + ', ' + acts.join('; ') + (il.latch ? ' (latched)' : '') + '.' + (il.step ? ' Active in step "' + il.step + '" only.' : '') + (il.after ? ' Active after step "' + il.after + '".' : ''));
      if (il.noHold) L.push('     This is a protective action only; it does not hold the sequence. When it clears, the motor runs again only when a step asks for it.');
      L.push('     Reason: ' + il.why);
    });
    if (tpl.ils.some(il => il.offLive) && tpl.ils.some(il => il.on && il.on.length)) L.push('   Where two interlocks act on the same output in opposite ways, close or stop wins (for example, IL5 closing the nitrogen overrides IL4 opening it).');
    L.push('');
    L.push('4. On any interlock that holds the sequence (all except protective actions), or on a step overrun, the sequence holds in its current step. On hold, ' + (tpl.holdOff || []).map(o => outName(tpl, o)).join(', ') + ' are closed or stopped; the other outputs of the step stay as they are. After the cause is cleared and the interlock reset, the operator resumes the sequence. Resuming restarts the step timer.');
    L.push('5. ' + tpl.safe);
    L.push('6. Abort: the operator can abort a running or held batch. All outputs go to their hold state and the sequence ends; the vessel is then dealt with by hand under a procedure.');
    return L.join('\n');
  }

  // ---------------- operator actions ----------------
  function start(run, logf, cfg) {
    const lat = run.tpl.ils.filter(il => run.latched[il.id] || (!(cfg && cfg.disabled[il.id]) && !il.step && !il.after && all(run.s, il.when)));
    if (lat.length) { logf('bad', 'Start refused: ' + lat.map(i => i.id).join(', ') + ' tripped. Clear the cause and reset first.'); return false; }
    const bad = permOk(run).filter(p => !p.ok);
    if (bad.length) { logf('bad', 'Start refused. Permissive not met: ' + bad.map(p => condText(run.tpl, p.c)).join('; ')); return false; }
    run.state = 'running'; run.stepIx = 0; run.tStep = 0;
    logf('info', 'Permissives met. Step 1 ' + run.tpl.steps[0].name + ' started');
    return true;
  }
  function resetIL(run, cfg, logf) {
    let n = 0, stuck = [];
    for (const il of run.tpl.ils) {
      if (!run.latched[il.id]) continue;
      if (!cfg.disabled[il.id] && all(run.s, il.when)) { stuck.push(il.id); continue; }
      delete run.latched[il.id]; n++;
    }
    if (n) logf('info', n + ' interlock' + (n > 1 ? 's' : '') + ' reset');
    if (stuck.length) logf('warn', 'Cannot reset ' + stuck.join(', ') + ': the trip condition is still present');
    if (!n && !stuck.length) logf('info', 'Nothing to reset');
  }
  function resume(run, cfg, logf) {
    if (run.state !== 'held') return;
    const act = run.tpl.ils.filter(il => !il.noHold && !cfg.disabled[il.id] && (run.latched[il.id] || (all(run.s, il.when) && (!il.step || run.tpl.steps[run.stepIx].name === il.step) && !(il.after && run.stepIx <= stepIndex(run.tpl, il.after)))));
    if (act.length) { logf('warn', 'Resume refused: ' + act.map(i => i.id).join(', ') + ' still active'); return; }
    run.state = 'running'; run.tStep = 0; run.resumed = (run.resumed || 0) + 1;
    logf('info', 'Sequence resumed at step ' + (run.stepIx + 1) + ' ' + run.tpl.steps[run.stepIx].name);
  }
  function abort(run, logf) {
    if (run.state !== 'held' && run.state !== 'running') return;
    run.state = 'aborted';
    logf('bad', 'Batch aborted at step ' + (run.stepIx + 1) + '. Outputs left in their hold state. Deal with the vessel by hand, then start a new batch.');
  }
  function injectFault(run, id, logf) {
    if (run.faults[id]) return;
    run.faults[id] = 1;
    const s = run.s;                                           // switch-type effects show at once, so Start sees them
    if (id === 'es') s.ES = 1; if (id === 'cw') s.CW = 0; if (id === 'earth') s.EARTH = 0; if (id === 'agit' && 'AG' in s) s.AG = 0; if (id === 'n2' && 'N2S' in s) s.N2S = 0;
    const f = run.tpl.faults.find(x => x.id === id); logf('warn', 'Fault injected: ' + (f ? f.name : id));
  }
  function clearFaults(run, logf) {
    if (!Object.keys(run.faults).length) return;
    run.faults = {};
    if ('ES' in run.s) run.s.ES = 0;
    if ('EARTH' in run.s) run.s.EARTH = 1;
    if ('CW' in run.s) run.s.CW = 1;
    if ('N2S' in run.s) run.s.N2S = 1;
    logf('info', 'Faults cleared: plant back to normal. Reset the interlocks, then resume.');
  }
  // editable copy of a template (functions shared, data cloned)
  function copyTpl(t) { return Object.assign({}, t, { perm: JSON.parse(JSON.stringify(t.perm)), steps: JSON.parse(JSON.stringify(t.steps)), ils: JSON.parse(JSON.stringify(t.ils)) }); }

  window.PCE_LOGIC = { TEMPLATES, newRun, tick, permOk, narrative, condText, outName, all, ok, start, resetIL, resume, abort, injectFault, clearFaults, copyTpl };
})();

/* ---------------- page ---------------- */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const root = document.getElementById('logic');
  if (!root || !window.PCE_LOGIC) return;
  const L = window.PCE_LOGIC;
  const $ = s => root.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hm = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const COLS = ['#7FB8E8', '#F2A65A', '#7FD1AE', '#C9A0F0', '#E8C468', '#FF8A8E'];
  const OPS = { '>=': '≥', '<=': '≤', '>': '>', '<': '<' };
  let key = 'reactor', tpl, run, cfg, events, hist, timer = null, speed = 150, tab = 'nar', lastState = '', lastStep = -2;
  const provenBy = {};

  // ---- challenges: checked after every minute; progress kept in this browser ----
  const CH = {
    reactor: [
      { id: 'clean', t: 'Run a batch from start to finish without a single hold', ok: r => r.state === 'done' && !r.holds },
      { id: 'il2', t: 'Trip the agitator while dosing and watch IL2 stop the feed', ok: r => r.proven.IL2 },
      { id: 'il3', t: 'Stick the level transmitter during dosing: the independent switch (IL3) must catch the overfill', ok: r => r.proven.IL3 },
      { id: 'il4', t: 'Lose the nitrogen after inerting and let IL4 stop the batch', ok: r => r.proven.IL4 },
      { id: 'rec', t: 'Recover a held batch: clear the fault, reset, resume and finish', ok: r => r.state === 'done' && r.resumed },
      { id: 'all', t: 'Prove all eight interlocks (bypass the ones in the way, or lower a trip setting, if you have to)', ok: r => tplOf(r).ils.every(i => r.proven[i.id]) }
    ],
    tanker: [
      { id: 'clean', t: 'Unload a tanker from start to finish without a hold', ok: r => r.state === 'done' && !r.holds },
      { id: 'il1', t: 'Pull the earthing clamp mid-transfer and watch IL1 stop the pump', ok: r => r.proven.IL1 },
      { id: 'il2', t: 'Stick the level transmitter: the independent high-high switch (IL2) must stop the overfill', ok: r => r.proven.IL2 },
      { id: 'il3', t: 'Block the vapour return and let IL3 stop the pump before the breather lifts', ok: r => r.proven.IL3 },
      { id: 'rec', t: 'Recover a held transfer and finish it', ok: r => r.state === 'done' && r.resumed },
      { id: 'all', t: 'Prove all four interlocks', ok: r => tplOf(r).ils.every(i => r.proven[i.id]) }
    ]
  };
  const tplOf = r => r.tpl;
  let done = {};
  try { done = JSON.parse(localStorage.getItem('pcme-logic-ch') || '{}') || {}; } catch (e) { done = {}; }
  function saveDone() { try { localStorage.setItem('pcme-logic-ch', JSON.stringify(done)); } catch (e) { /* storage off */ } }

  root.innerHTML =
    '<div class="ls-bar">' +
      '<label>Sequence<select id="ls-tpl"><option value="reactor">Reactor batch (8 steps)</option><option value="tanker">Tanker unloading (5 steps)</option></select></label>' +
      '<button type="button" class="btn btn-primary" id="ls-start">Start sequence</button>' +
      '<button type="button" class="btn btn-outline" id="ls-pause">Pause</button>' +
      '<button type="button" class="btn btn-outline" id="ls-step">+1 min</button>' +
      '<label>Speed<select id="ls-speed"><option value="400">Slow</option><option value="150" selected>Normal</option><option value="40">Fast</option></select></label>' +
      '<button type="button" class="btn btn-outline" id="ls-reset">Reset interlocks</button>' +
      '<button type="button" class="btn btn-outline" id="ls-resume">Resume</button>' +
      '<button type="button" class="btn btn-outline" id="ls-abort">Abort batch</button>' +
      '<button type="button" class="btn btn-outline" id="ls-new">New batch</button>' +
    '</div>' +
    '<p class="ls-state" id="ls-state"></p><p class="ls-sr" id="ls-live" role="status" aria-live="polite"></p>' +
    '<div class="ls-top">' +
      '<section class="ls-box"><h2>Sequence</h2><ol class="ls-sfc" id="ls-sfc"></ol></section>' +
      '<div class="ls-right">' +
        '<figure class="ls-box ls-mimic"><figcaption>Plant</figcaption><svg id="ls-mim" viewBox="0 0 380 300" role="img" aria-label="Plant mimic showing valves, motors and level"></svg></figure>' +
        '<section class="ls-box"><h2>Start permissives</h2><ul class="ls-perm" id="ls-perm"></ul></section>' +
        '<section class="ls-box"><h2>Process values</h2><div class="ls-vars" id="ls-vars"></div></section>' +
        '<section class="ls-box"><h2>Outputs <small>F = forced by an interlock</small></h2><div class="ls-outs" id="ls-outs"></div></section>' +
      '</div>' +
    '</div>' +
    '<section class="ls-box ls-faults"><h2>Inject a fault</h2><p class="ls-hint">Most faults end in an interlock trip or a step overrun hold. Some, such as an agitator trip while cooling, only show up in the values: the cooling slows down. That is worth noticing too. Switch an interlock off below and try again to see what it was protecting against.</p><div id="ls-faults" class="ls-chips"></div><button type="button" class="btn btn-outline" id="ls-clear">Clear faults</button></section>' +
    '<section class="ls-box ls-ch"><h2>Challenges <span id="ls-chn"></span></h2><ol id="ls-chl"></ol></section>' +
    '<section class="ls-box"><h2>Interlock test record <span id="ls-proven"></span></h2><div class="ls-scroll"><table class="ls-tab" id="ls-ils"></table></div></section>' +
    '<figure class="ls-box ls-fig"><figcaption>Trend (each line as % of its range)</figcaption><svg class="ls-svg" id="ls-chart" role="img" aria-label="Trend of process values"></svg><div class="ls-leg" id="ls-leg"></div></figure>' +
    '<div class="ls-low">' +
      '<section class="ls-box"><h2>Step settings</h2><div class="ls-scroll"><table class="ls-tab" id="ls-steps"></table></div></section>' +
      '<section class="ls-box"><h2>Event log</h2><ul class="ls-log" id="ls-log"></ul></section>' +
    '</div>' +
    '<section class="ls-box ls-docs"><div class="ls-tabs" role="tablist" aria-label="Documents">' +
      '<button type="button" role="tab" id="ls-tb-nar" data-t="nar" aria-selected="true" aria-controls="ls-doc">Control narrative</button>' +
      '<button type="button" role="tab" id="ls-tb-ce" data-t="ce" aria-selected="false" aria-controls="ls-doc" tabindex="-1">Cause and effect matrix</button>' +
      '<button type="button" role="tab" id="ls-tb-sfc" data-t="sfc" aria-selected="false" aria-controls="ls-doc" tabindex="-1">Sequence chart (SFC)</button>' +
    '</div><div id="ls-doc" role="tabpanel" aria-labelledby="ls-tb-nar"></div><div class="ls-dl"><button type="button" class="btn btn-outline btn-sm" id="ls-copy">Copy narrative</button><button type="button" class="btn btn-outline btn-sm" id="ls-dlt">Download narrative (.txt)</button><button type="button" class="btn btn-outline btn-sm" id="ls-dlc">Download C&amp;E matrix (.csv)</button></div></section>';

  function logf(level, msg) { events.push([run.t, level, msg]); }
  function newBatch(keepEdits) {
    stop();
    if (!keepEdits || !tpl) { tpl = L.copyTpl(L.TEMPLATES[key]); cfg = { disabled: {} }; }
    run = L.newRun(tpl);
    run.proven = provenBy[key] = provenBy[key] || {};          // the test record carries over from batch to batch
    events = []; hist = []; lastState = ''; lastStep = -2;
    $('#ls-faults').innerHTML = tpl.faults.map(f => '<button type="button" class="ls-chip" data-f="' + f.id + '" aria-pressed="false">' + esc(f.name) + '</button>').join('');
    draw(true);
  }
  function stop() { if (timer) clearInterval(timer); timer = null; $('#ls-pause').textContent = 'Run'; }
  function go() { if (timer || (run.state !== 'running' && run.state !== 'held')) return; timer = setInterval(step1, speed); $('#ls-pause').textContent = 'Pause'; }
  function step1() {
    L.tick(run, cfg, logf);
    hist.push(Object.assign({ t: run.t }, run.s)); if (hist.length > 400) hist.shift();
    if (run.t >= 900 && (run.state === 'running' || run.state === 'held')) { run.state = 'aborted'; logf('bad', 'Batch stopped: 15 h time limit of this simulator reached.'); }
    if (run.state !== 'running' && run.state !== 'held') stop();
    draw();
  }

  // ---- drawing ----
  function fmt(v, d) { return d ? (Math.round(v) ? 'Yes' : 'No') : Math.abs(v) < 0.1 && v !== 0 ? v.toFixed(3) : Math.abs(v) < 10 ? v.toFixed(2) : v.toFixed(1); }
  function draw(full) {
    const st = run.state, cur = tpl.steps[Math.max(0, run.stepIx)];
    const msg = { idle: 'Ready. Check the permissives and press Start sequence.', running: 'Running step ' + (run.stepIx + 1) + ': ' + cur.name + ' (' + run.tStep + ' min in step)', held: 'Held at step ' + (run.stepIx + 1) + '. Read the log, clear the cause, reset the interlocks, then resume, or abort the batch.', done: 'Sequence complete in ' + run.t + ' min.', aborted: 'Batch aborted at step ' + (run.stepIx + 1) + '. Press New batch to start again.' }[st];
    $('#ls-state').className = 'ls-state ' + st; $('#ls-state').textContent = 'Time ' + hm(run.t) + '  |  ' + msg;
    if (st !== lastState || run.stepIx !== lastStep) {                 // announce only real changes, not every minute
      $('#ls-live').textContent = st === 'running' ? 'Step ' + (run.stepIx + 1) + ': ' + cur.name : msg;
      if (tab === 'sfc') doc();
    }
    lastState = st; lastStep = run.stepIx;
    $('#ls-sfc').innerHTML = '<li class="ls-s0' + (st === 'idle' ? ' on' : '') + '"><b>0</b> Idle: wait for start permissives</li>' + tpl.steps.map((s, i) => {
      const cls = st === 'idle' ? '' : i < run.stepIx || st === 'done' ? 'done' : i === run.stepIx ? (st === 'held' || st === 'aborted' ? 'held' : 'on') : '';
      const tr = s.until.map(c => L.condText(tpl, c)); if (s.time) tr.push('at least ' + s.time + ' min');
      return '<li class="' + cls + '"><b>' + (i + 1) + '</b> ' + esc(s.name) + '<span class="ls-tr">' + esc(tr.join(' and ') || 'immediately') + '</span></li>';
    }).join('');
    $('#ls-perm').innerHTML = L.permOk(run).map(p => '<li class="' + (p.ok ? 'ok' : 'bad') + '">' + (p.ok ? '✔ ' : '✖ ') + esc(L.condText(tpl, p.c)) + '</li>').join('');
    $('#ls-vars').innerHTML = tpl.vars.map(v => {
      const x = run.s[v.id];
      if (v.d) return '<div class="ls-v"><span>' + esc(v.name) + '</span><b class="' + (Math.round(x) ? 'y' : 'n') + '">' + fmt(x, true) + '</b></div>';
      const pc = Math.max(0, Math.min(100, (x - v.min) / (v.max - v.min) * 100));
      const stuck = v.id === 'L' && run.faults.lt ? '<small class="ls-real">Transmitter stuck. Actual level ' + run.s.Ltrue.toFixed(1) + ' %</small>' : '';
      return '<div class="ls-v"><span>' + esc(v.name) + '</span><b>' + fmt(x) + ' <small>' + esc(v.unit) + '</small></b><i><em style="width:' + pc.toFixed(1) + '%"></em></i>' + stuck + '</div>';
    }).join('');
    $('#ls-outs').innerHTML = tpl.outs.map(o => '<span class="ls-o ' + (run.outs[o.id] ? 'on' : '') + '">' + (run.forced[o.id] ? '<sup>F</sup>' : '') + esc(o.name) + '</span>').join('');
    root.querySelectorAll('[data-f]').forEach(b => { const on = !!run.faults[b.dataset.f]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const n = tpl.ils.length, pv = tpl.ils.filter(i => run.proven[i.id]).length;
    $('#ls-proven').innerHTML = '<span class="ls-pill' + (pv === n ? ' full' : '') + '">' + pv + ' of ' + n + ' proven</span>';
    if (full) { ilTable(); stepTable(); } else ilStatus();
    challenges();
    $('#ls-log').innerHTML = events.slice().reverse().map(e => '<li class="' + e[1] + '"><time>' + hm(e[0]) + '</time> ' + esc(e[2]) + '</li>').join('') || '<li>Nothing yet. Press Start sequence.</li>';
    mimic(); chart();
    if (full) doc();
    $('#ls-start').disabled = st !== 'idle';
    $('#ls-resume').disabled = st !== 'held';
    $('#ls-abort').disabled = st !== 'held' && st !== 'running';
    $('#ls-pause').disabled = $('#ls-step').disabled = st !== 'running' && st !== 'held';
  }
  function challenges() {
    const list = CH[key], got = done[key] = done[key] || {};
    let fresh = false;
    list.forEach(c => { if (!got[c.id] && c.ok(run)) { got[c.id] = 1; fresh = true; logf('ok', 'Challenge complete: ' + c.t); } });
    if (fresh) { saveDone(); $('#ls-live').textContent = 'Challenge complete'; }
    const k = list.filter(c => got[c.id]).length;
    $('#ls-chn').innerHTML = '<span class="ls-pill' + (k === list.length ? ' full' : '') + '">' + k + ' of ' + list.length + '</span>';
    $('#ls-chl').innerHTML = list.map(c => '<li class="' + (got[c.id] ? 'ok' : '') + '">' + esc(c.t) + '</li>').join('');
  }
  // plant mimic: the valves and motors light up with the outputs, flow lines animate, the level follows the true level
  const VALVE = (x, y, on, v) => '<g class="ls-vl' + (on ? ' on' : '') + '"' + (v ? ' transform="rotate(90 ' + x + ' ' + y + ')"' : '') + '><polygon points="' + (x - 8) + ',' + (y - 6) + ' ' + (x + 8) + ',' + (y + 6) + ' ' + (x + 8) + ',' + (y - 6) + ' ' + (x - 8) + ',' + (y + 6) + '"/></g>';
  function line(d, on) { return '<path d="' + d + '" class="ls-pipe' + (on ? ' on' : '') + '"/>'; }
  function lab(x, y, t, a) { return '<text x="' + x + '" y="' + y + '" class="ls-ml"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + esc(t) + '</text>'; }
  function mimic() {
    const o = run.outs, s = run.s, f = run.faults;
    const lv = Math.max(0, Math.min(100, s.Ltrue)), vy0 = 80, vy1 = 250, ly = vy1 - (vy1 - vy0) * lv / 100;
    let g = '<rect x="130" y="' + vy0 + '" width="120" height="' + (vy1 - vy0) + '" rx="18" class="ls-ves"/>' +
      '<clipPath id="ls-clip"><rect x="131" y="' + vy0 + '" width="118" height="' + (vy1 - vy0) + '" rx="17"/></clipPath>' +
      '<rect x="130" y="' + ly.toFixed(1) + '" width="120" height="' + (vy1 - ly).toFixed(1) + '" class="ls-liq' + (key === 'reactor' && s.T > 70 ? ' hot' : '') + '" clip-path="url(#ls-clip)"/>';
    if (key === 'reactor') {
      g += '<rect x="122" y="120" width="8" height="120" class="ls-jkt' + (o.HEAT || f.heat ? ' heat' : o.COOL && s.CW ? ' cool' : '') + '"/><rect x="250" y="120" width="8" height="120" class="ls-jkt' + (o.HEAT || f.heat ? ' heat' : o.COOL && s.CW ? ' cool' : '') + '"/>';
      [['N2', 140, 'N₂'], ['VENT', 162, 'Vent'], ['SOLV', 218, 'Solvent'], ['DOSE', 240, 'Reagent']].forEach(([id, x, t], k) => {
        const on = !!o[id];
        g += line('M' + x + ' 34 V' + vy0, on) + VALVE(x, 56, on, true) + lab(x, k % 2 ? 16 : 28, t, 'middle');
      });
      g += '<rect x="178" y="58" width="24" height="16" rx="3" class="ls-mot' + (s.AG ? ' on' : '') + '"/><line x1="190" y1="74" x2="190" y2="222" class="ls-shaft"/>' +
        '<g class="ls-imp' + (s.AG ? ' spin' : '') + '"><rect x="168" y="218" width="44" height="6" rx="2"/></g>' + '<text x="190" y="70" text-anchor="middle" class="ls-mtxt">M</text>' + (f.agit ? '<text x="266" y="200" class="ls-ml ls-mbad">Agitator tripped</text>' : '');
      g += line('M40 150 H122', o.HEAT || f.heat) + VALVE(80, 150, o.HEAT || f.heat) + lab(6, 141, 'Hot water', 'start') + (f.heat ? '<text x="6" y="166" class="ls-ml ls-mbad">passing</text>' : '');
      g += line('M40 200 H122', o.COOL && s.CW) + VALVE(80, 200, o.COOL) + lab(6, 191, 'Cooling water', 'start') + (s.CW ? '' : '<text x="6" y="216" class="ls-ml ls-mbad">lost</text>');
      g += line('M190 250 V285 H330', o.BOT) + VALVE(190, 268, o.BOT, true) + lab(300, 279, 'Transfer', 'middle');
      g += lab(270, 110, 'T ' + s.T.toFixed(1) + ' °C', 'start') + lab(270, 130, 'P ' + s.P.toFixed(2) + ' bar g', 'start') + lab(270, 150, 'O₂ ' + s.O2.toFixed(1) + ' %', 'start') + lab(270, 170, 'Level ' + lv.toFixed(0) + ' %', 'start');
    } else {
      g += '<rect x="10" y="210" width="95" height="38" rx="8" class="ls-truck"/><circle cx="30" cy="254" r="8" class="ls-wheel"/><circle cx="85" cy="254" r="8" class="ls-wheel"/>' + lab(57, 234, 'Tanker', 'middle');
      g += (s.EARTH ? '<path d="M20 210 V196" class="ls-earth"/>' : '<path d="M20 210 V203" class="ls-earth off"/>') + lab(10, 190, s.EARTH ? 'Earthed' : 'Earth lost', 'start');
      g += line('M105 228 H120 V44 H145 V' + vy0, o.PUMP && o.VIN) + '<circle cx="120" cy="150" r="11" class="ls-pump' + (o.PUMP ? ' on' : '') + '"/>' + lab(104, 176, 'Pump', 'middle') + VALVE(145, 62, o.VIN, true) + lab(153, 66, 'Inlet', 'start');
      g += line('M205 ' + vy0 + ' V14 H60 V210', o.VRET && !f.vret) + VALVE(205, 50, o.VRET && !f.vret, true) + lab(66, 30, 'Vapour return' + (f.vret ? ' (blocked)' : ''), 'start');
      g += line('M232 26 V' + vy0, o.N2) + VALVE(232, 56, o.N2, true) + lab(240, 30, 'N₂', 'start');
      g += lab(262, 120, 'Level ' + lv.toFixed(0) + ' %', 'start') + lab(262, 140, 'P ' + s.P.toFixed(1) + ' mbar g', 'start') + lab(262, 160, 'Flow ' + s.FLOW.toFixed(0) + ' m³/h', 'start');
    }
    if (run.state === 'held' || run.state === 'aborted') g += '<text x="190" y="170" text-anchor="middle" class="ls-mheld">' + (run.state === 'held' ? 'HELD' : 'ABORTED') + '</text>';
    $('#ls-mim').innerHTML = g;
  }
  function ilTable() {
    $('#ls-ils').innerHTML = '<thead><tr><th>On</th><th>Interlock</th><th>Status</th><th>Trips when</th><th>Action</th></tr></thead><tbody>' + tpl.ils.map((il, k) => {
      const c = il.when[0], v = tpl.vars.find(x => x.id === c.v);
      const cond = v.d ? esc(L.condText(tpl, c)) : esc(v.name) + ' ' + OPS[c.op] + ' <input type="number" step="any" inputmode="decimal" data-il="' + k + '" value="' + c.x + '" aria-label="Trip setting for ' + esc(il.name) + '"> ' + esc(v.unit);
      const act = [(il.off || []).length ? 'Off: ' + il.off.map(o => L.outName(tpl, o)).join(', ') : '', (il.offLive || []).length ? 'Off until well below the trip: ' + il.offLive.map(o => L.outName(tpl, o)).join(', ') : '', (il.on || []).length ? 'On: ' + il.on.map(o => L.outName(tpl, o)).join(', ') : '', (il.onIf || []).length ? 'On if nitrogen normal: ' + il.onIf.map(x => L.outName(tpl, x.o)).join(', ') : ''].filter(Boolean).join('. ');
      return '<tr><td><input type="checkbox" data-en="' + esc(il.id) + '"' + (cfg.disabled[il.id] ? '' : ' checked') + ' aria-label="Interlock ' + esc(il.id) + ' in service"></td><td><b>' + esc(il.id) + '</b> ' + esc(il.name) + (il.latch ? '' : ' <small>(not latched)</small>') + (il.step ? ' <small>(in step ' + esc(il.step) + ')</small>' : '') + '</td><td id="ls-st-' + esc(il.id) + '"></td><td>' + cond + '</td><td class="ls-act">' + esc(act) + '</td></tr>';
    }).join('') + '</tbody>';
    ilStatus();
  }
  function ilStatus() {
    tpl.ils.forEach(il => {
      const td = root.querySelector('#ls-st-' + il.id); if (!td) return;
      const s = cfg.disabled[il.id] ? ['off', 'Bypassed'] : run.latched[il.id] ? ['bad', 'Tripped, latched'] : (run.liveOn || {})[il.id] ? ['bad', 'Tripped'] : run.proven[il.id] ? ['ok', 'Healthy, proven'] : ['', 'Healthy'];
      td.className = 'ls-sts ' + s[0]; td.textContent = s[1];
    });
  }
  function stepTable() {
    $('#ls-steps').innerHTML = '<thead><tr><th>Step</th><th>Moves on when</th><th>Overrun (min)</th></tr></thead><tbody>' + tpl.steps.map((s, i) => {
      const tr = s.until.map((c, j) => { const v = tpl.vars.find(x => x.id === c.v); return v.d ? esc(L.condText(tpl, c)) : esc(v.name) + ' ' + OPS[c.op] + ' <input type="number" step="any" inputmode="decimal" data-st="' + i + '" data-j="' + j + '" value="' + c.x + '" aria-label="Transition value for step ' + (i + 1) + '"> ' + esc(v.unit); });
      if (s.time) tr.push('<input type="number" min="0" step="1" data-tm="' + i + '" value="' + s.time + '" aria-label="Minimum time for step ' + (i + 1) + '"> min');
      return '<tr><td>' + (i + 1) + '. ' + esc(s.name) + '</td><td>' + tr.join(' and ') + '</td><td>' + (s.max ? '<input type="number" min="1" step="1" data-mx="' + i + '" value="' + s.max + '" aria-label="Overrun time for step ' + (i + 1) + '">' : '–') + '</td></tr>';
    }).join('') + '</tbody>';
  }
  function chart() {
    const svg = $('#ls-chart'), W = Math.max(320, Math.round(svg.getBoundingClientRect().width) || 720), H = 220, l = 34, r = 10, t = 10, b = 26;
    const vs = tpl.vars.filter(v => !v.d), rows = hist;
    const tmax = Math.max(60, rows.length ? rows[rows.length - 1].t : 0), tmin = rows.length ? rows[0].t - 1 : 0;
    const X = x => l + (x - tmin) / (tmax - tmin) * (W - l - r), Y = p => t + (1 - p / 100) * (H - t - b);
    let g = '';
    for (let p = 0; p <= 100; p += 25) g += '<line class="ls-grid" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(p) + '" y2="' + Y(p) + '"/><text class="ls-tk" x="' + (l - 4) + '" y="' + (Y(p) + 4) + '" text-anchor="end">' + p + '</text>';
    const span = tmax - tmin, stepT = span > 240 ? (W < 500 ? 120 : 60) : (W < 500 ? 60 : 30);
    for (let x = Math.ceil(tmin / stepT) * stepT; x <= tmax; x += stepT) g += '<text class="ls-tk" x="' + X(x) + '" y="' + (H - 8) + '" text-anchor="middle">' + hm(x) + '</text>';
    vs.forEach((v, k) => {
      if (rows.length < 2) return;
      const pts = rows.map(row => X(row.t).toFixed(1) + ',' + Y(Math.max(0, Math.min(100, (row[v.id] - v.min) / (v.max - v.min) * 100))).toFixed(1)).join(' ');
      g += '<polyline fill="none" stroke="' + COLS[k] + '" stroke-width="2" points="' + pts + '"/>';
    });
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = g;
    $('#ls-leg').innerHTML = vs.map((v, k) => '<span><i style="background:' + COLS[k] + '"></i>' + esc(v.name) + ' (' + v.min + ' to ' + v.max + ' ' + esc(v.unit) + ')</span>').join('');
  }
  function ceRows() {
    return tpl.ils.filter(il => !cfg.disabled[il.id]).map(il => ({ il, cells: tpl.outs.map(o => (il.off || []).includes(o.id) || (il.offLive || []).includes(o.id) ? 'X' : (il.on || []).includes(o.id) || (il.onIf || []).some(x => x.o === o.id) ? 'O' : '') }));
  }
  function sfcSvg() {
    const n = tpl.steps.length, H = 84 + n * 74 + 40, W = 780;
    let g = '<rect x="20" y="10" width="240" height="40" rx="3" class="ls-sb"/><rect x="24" y="14" width="232" height="32" rx="2" class="ls-sb2"/><text x="140" y="35" text-anchor="middle" class="ls-st">0 Idle</text>';
    g += '<line x1="140" y1="50" x2="140" y2="84" class="ls-ln"/><line x1="125" y1="67" x2="155" y2="67" class="ls-tb"/><text x="165" y="71" class="ls-tt">Start pressed AND permissives met</text>';
    tpl.steps.forEach((s, i) => {
      const y = 84 + i * 74, on = run.state !== 'idle' && i === run.stepIx;
      g += '<rect x="20" y="' + y + '" width="240" height="36" rx="3" class="ls-sb' + (on ? ' act' : '') + '"/><text x="140" y="' + (y + 23) + '" text-anchor="middle" class="ls-st">' + (i + 1) + ' ' + esc(s.name.length > 30 ? s.name.slice(0, 29) + '…' : s.name) + '</text>';
      g += '<line x1="260" y1="' + (y + 18) + '" x2="290" y2="' + (y + 18) + '" class="ls-ln"/><rect x="290" y="' + (y + 2) + '" width="470" height="32" rx="2" class="ls-ab"/><text x="300" y="' + (y + 23) + '" class="ls-at">' + esc((s.on.join(', ') || 'no outputs') + (s.tc != null ? ', TC ' + s.tc + ' °C' : '')) + '</text>';
      const tr = s.until.map(c => L.condText(tpl, c)); if (s.time) tr.push('t ≥ ' + s.time + ' min');
      const ty = y + 36;
      g += '<line x1="140" y1="' + ty + '" x2="140" y2="' + (ty + 38) + '" class="ls-ln"/><line x1="125" y1="' + (ty + 19) + '" x2="155" y2="' + (ty + 19) + '" class="ls-tb"/><text x="165" y="' + (ty + 23) + '" class="ls-tt">' + esc(tr.join(' AND ') || 'immediately') + '</text>';
    });
    g += '<text x="140" y="' + (H - 6) + '" text-anchor="middle" class="ls-tt">back to 0 Idle</text>';
    return '<div class="ls-scroll"><svg viewBox="0 0 ' + W + ' ' + H + '" class="ls-sfcsvg" role="img" aria-label="Sequential function chart of the sequence">' + g + '</svg></div><p class="ls-hint">Output short names: ' + tpl.outs.map(o => '<b>' + esc(o.id) + '</b> ' + esc(o.name)).join('; ') + '.</p>';
  }
  function doc() {
    const d = $('#ls-doc');
    d.setAttribute('aria-labelledby', 'ls-tb-' + tab);
    if (tab === 'nar') d.innerHTML = '<pre class="ls-pre">' + esc(L.narrative(tpl, cfg)) + '</pre>';
    else if (tab === 'ce') d.innerHTML = '<div class="ls-scroll"><table class="ls-ce"><thead><tr><th>Cause</th>' + tpl.outs.map(o => '<th><span>' + esc(o.name) + '</span></th>').join('') + '<th>Latched</th></tr></thead><tbody>' + ceRows().map(r => '<tr><td><b>' + esc(r.il.id) + '</b> ' + esc(r.il.when.map(c => L.condText(tpl, c)).join(' and ')) + '</td>' + r.cells.map(c => '<td class="' + (c === 'X' ? 'x' : c === 'O' ? 'o' : '') + '">' + c + '</td>').join('') + '<td>' + (r.il.latch ? 'Yes' : 'No') + '</td></tr>').join('') + '</tbody></table></div><p class="ls-hint">X = close or stop, O = open or start. Bypassed interlocks are left out. Some actions are conditional (see the narrative): IL4 opens the vent only while the nitrogen supply is normal, and IL5 closes the nitrogen only until the pressure is well down.</p>';
    else d.innerHTML = sfcSvg();
  }
  function save(name, text, type) {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  function selTab(b) {
    tab = b.dataset.t;
    root.querySelectorAll('[data-t]').forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; });
    doc();
  }

  // ---- events ----
  $('#ls-tpl').addEventListener('change', e => { key = e.target.value; newBatch(false); });
  $('#ls-start').addEventListener('click', () => { if (L.start(run, logf, cfg)) go(); draw(); });
  $('#ls-pause').addEventListener('click', () => { if (timer) stop(); else go(); });
  $('#ls-step').addEventListener('click', () => { stop(); if (run.state === 'running' || run.state === 'held') step1(); });
  $('#ls-speed').addEventListener('change', e => { speed = +e.target.value; if (timer) { stop(); go(); } });
  $('#ls-reset').addEventListener('click', () => { L.resetIL(run, cfg, logf); draw(); });
  $('#ls-resume').addEventListener('click', () => { L.resume(run, cfg, logf); if (run.state === 'running') go(); draw(); });
  $('#ls-abort').addEventListener('click', () => { L.abort(run, logf); stop(); draw(); });
  $('#ls-new').addEventListener('click', () => newBatch(true));
  $('#ls-clear').addEventListener('click', () => { L.clearFaults(run, logf); draw(); });
  root.addEventListener('click', e => {
    const f = e.target.closest('[data-f]');
    if (f) { L.injectFault(run, f.dataset.f, logf); draw(); return; }
    const tb = e.target.closest('[data-t]');
    if (tb) selTab(tb);
  });
  root.querySelector('.ls-tabs').addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const bs = Array.from(root.querySelectorAll('[data-t]')), i = bs.indexOf(document.activeElement); if (i < 0) return;
    const nb = e.key === 'Home' ? bs[0] : e.key === 'End' ? bs[bs.length - 1] : bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; nb.focus(); selTab(nb); e.preventDefault();
  });
  root.addEventListener('change', e => {
    const el = e.target, v = parseFloat(el.value);
    if (el.dataset.en) { if (run.liveOn) delete run.liveOn[el.dataset.en]; if (el.checked) delete cfg.disabled[el.dataset.en]; else { cfg.disabled[el.dataset.en] = 1; delete run.latched[el.dataset.en]; } logf(el.checked ? 'info' : 'warn', el.dataset.en + (el.checked ? ' back in service' : ' bypassed. On a real plant a bypass needs a permit, a risk assessment and a time limit.')); }
    else if (el.dataset.il) { const c = tpl.ils[+el.dataset.il].when[0]; if (isFinite(v)) c.x = v; el.value = c.x; }
    else if (el.dataset.st) { const c = tpl.steps[+el.dataset.st].until[+el.dataset.j]; if (isFinite(v)) c.x = v; el.value = c.x; }
    else if (el.dataset.tm) { const st = tpl.steps[+el.dataset.tm]; if (isFinite(v)) st.time = Math.max(0, Math.round(v)); el.value = st.time; }
    else if (el.dataset.mx) { const st = tpl.steps[+el.dataset.mx]; if (isFinite(v)) st.max = Math.max(1, Math.round(v)); el.value = st.max; }
    else return;
    doc(); draw();
  });
  $('#ls-copy').addEventListener('click', () => {
    const t = L.narrative(tpl, cfg), b = $('#ls-copy');
    const done = m => { b.textContent = m; setTimeout(() => { b.textContent = 'Copy narrative'; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => done('Copied'), () => { save('control-narrative.txt', t, 'text/plain'); done('Copy blocked: downloaded instead'); });
    else { save('control-narrative.txt', t, 'text/plain'); done('Downloaded'); }
  });
  $('#ls-dlt').addEventListener('click', () => save('control-narrative.txt', L.narrative(tpl, cfg), 'text/plain'));
  $('#ls-dlc').addEventListener('click', () => {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    const csv = [['Interlock', 'Cause'].concat(tpl.outs.map(o => o.name), ['Latched']).map(q).join(',')].concat(ceRows().map(r => [r.il.id + ' ' + r.il.name, r.il.when.map(c => L.condText(tpl, c)).join(' and ')].concat(r.cells, [r.il.latch ? 'Yes' : 'No']).map(q).join(','))).join('\r\n');
    save('cause-and-effect-matrix.csv', '﻿' + csv, 'text/csv');
  });
  window.addEventListener('resize', () => chart());
  newBatch(false);
})();
