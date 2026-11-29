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
        { id: 'LS', name: 'High high level switch (independent)', unit: '', d: true },
        { id: 'O2', name: 'Oxygen in headspace', unit: '%', min: 0, max: 21 },
        { id: 'AG', name: 'Agitator running', unit: '', d: true },
        { id: 'CW', name: 'Cooling water available', unit: '', d: true },
        { id: 'ES', name: 'Emergency stop pressed', unit: '', d: true }
      ],
      outs: [
        { id: 'N2', name: 'Nitrogen valve' }, { id: 'VENT', name: 'Vent valve to scrubber' }, { id: 'SOLV', name: 'Solvent charge valve' },
        { id: 'AGIT', name: 'Agitator motor' }, { id: 'HEAT', name: 'Jacket hot water valve' }, { id: 'COOL', name: 'Jacket cooling valve' },
        { id: 'DOSE', name: 'Reagent dosing valve' }, { id: 'BOT', name: 'Bottom valve and transfer pump' }
      ],
      perm: [{ v: 'ES', op: '=', x: 0 }, { v: 'CW', op: '=', x: 1 }, { v: 'L', op: '<=', x: 5 }, { v: 'P', op: '<=', x: 0.2 }],
      steps: [
        { name: 'Inert the vessel', on: ['N2', 'VENT'], until: [{ v: 'O2', op: '<=', x: 8 }], max: 20 },
        { name: 'Charge solvent', on: ['N2', 'VENT', 'SOLV'], until: [{ v: 'L', op: '>=', x: 40 }], max: 20 },
        { name: 'Start agitator', on: ['N2', 'AGIT'], until: [{ v: 'AG', op: '=', x: 1 }], time: 1, max: 3 },
        { name: 'Heat to reaction temperature', on: ['N2', 'AGIT', 'HEAT'], until: [{ v: 'T', op: '>=', x: 58 }], max: 40 },
        { name: 'Dose reagent', on: ['N2', 'AGIT', 'DOSE'], tc: 60, until: [{ v: 'L', op: '>=', x: 70 }], max: 80 },
        { name: 'Hold', on: ['N2', 'AGIT'], tc: 60, time: 30, until: [] },
        { name: 'Cool', on: ['N2', 'AGIT', 'COOL'], until: [{ v: 'T', op: '<=', x: 30 }], max: 90 },
        { name: 'Transfer out', on: ['N2', 'AGIT', 'BOT'], until: [{ v: 'L', op: '<=', x: 2 }], max: 30 }
      ],
      ils: [
        { id: 'IL1', name: 'High high temperature', when: [{ v: 'T', op: '>=', x: 75 }], off: ['DOSE', 'HEAT'], on: ['COOL'], latch: true, why: 'Stops the heat input and gives full cooling before the reaction can run away.' },
        { id: 'IL2', name: 'No dosing without agitation', when: [{ v: 'AG', op: '=', x: 0 }], off: ['DOSE'], latch: true, step: 'Dose reagent', why: 'Without mixing, reagent pools unreacted and can react all at once when the agitator restarts.' },
        { id: 'IL3', name: 'High high level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['SOLV', 'DOSE'], latch: true, why: 'Prevents overfilling into the vent line and the condenser. It reads a separate level switch, so a stuck level transmitter cannot defeat it.' },
        { id: 'IL4', name: 'Oxygen above the safe limit', when: [{ v: 'O2', op: '>', x: 8 }], off: ['SOLV', 'DOSE', 'HEAT'], latch: true, after: 'Inert the vessel', why: 'Keeps a flammable atmosphere from forming above the solvent.' },
        { id: 'IL5', name: 'High high pressure', when: [{ v: 'P', op: '>=', x: 1.5 }], off: ['HEAT', 'DOSE', 'SOLV', 'N2'], on: ['COOL'], latch: true, why: 'Cuts every source of pressure before the relief valve has to lift.' },
        { id: 'IL6', name: 'Low low level: agitator off', when: [{ v: 'L', op: '<=', x: 10 }], off: ['AGIT'], latch: false, noHold: true, after: 'Charge solvent', why: 'Stops the agitator running in a near-empty vessel, which damages the seal and the impeller.' },
        { id: 'IL7', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['N2', 'VENT', 'SOLV', 'AGIT', 'HEAT', 'DOSE', 'BOT'], on: ['COOL'], latch: true, why: 'Puts every valve and motor in its safe state: feeds closed, heating off, cooling open.' }
      ],
      faults: [
        { id: 'agit', name: 'Agitator trips' }, { id: 'cw', name: 'Cooling water fails' }, { id: 'heat', name: 'Hot water valve passing' },
        { id: 'n2', name: 'Nitrogen supply lost' }, { id: 'lt', name: 'Level transmitter stuck' }, { id: 'es', name: 'Press emergency stop' }
      ],
      holdOff: ['SOLV', 'DOSE', 'HEAT', 'BOT'],
      init: () => ({ L: 0, T: 30, P: 0, LS: 0, O2: 20.9, AG: 0, CW: 1, ES: 0, acc: 0, Ltrue: 0 }),
      step(s, o, f) {                                   // one minute of plant behaviour
        s.Ltrue = Math.max(0, Math.min(100, s.Ltrue + (o.SOLV ? 3 : 0) + (o.DOSE ? 0.6 : 0) - (o.BOT ? 4 : 0)));
        if (!f.lt) s.L = s.Ltrue;
        s.LS = s.Ltrue >= 85 ? 1 : 0;
        s.AG = o.AGIT && !f.agit ? 1 : 0;
        s.CW = f.cw ? 0 : 1;
        const heat = (o.HEAT || f.heat) && s.Ltrue > 5 ? 1.6 : 0, cool = o.COOL && s.CW ? (s.T - 12) * 0.045 : 0;
        if (o.DOSE) s.acc += 1;
        const react = s.acc * (s.AG ? 0.3 : 0.015); s.acc -= react;
        s.T += heat - cool + react * 1.1 - (s.T - 30) * 0.004;
        // nitrogen through a blanketing regulator set at 0.15 bar g; above about 80 °C the solvent's own vapour pressure takes over
        const vap = Math.max(0, (s.T - 80) * 0.07);
        if (o.VENT) s.P -= s.P * 0.4;
        else if (o.N2 && !f.n2 && s.P < 0.15) s.P += Math.min(0.05, 0.15 - s.P);
        if (!o.VENT && o.BOT && (f.n2 || !o.N2)) s.P -= 0.03;              // draining with no nitrogen pulls a vacuum
        if (!o.VENT && vap > s.P) s.P += (vap - s.P) * 0.5;
        s.P = Math.max(-0.2, Math.min(3, s.P));
        if (o.N2 && !f.n2 && o.VENT) s.O2 = Math.max(0.5, s.O2 * 0.86);
        else if (o.VENT || (o.BOT && (f.n2 || !o.N2))) s.O2 = Math.min(20.9, s.O2 + 0.4);
        else if (f.n2 && s.P < 0.05) s.O2 = Math.min(20.9, s.O2 + 0.25);
        if (f.es) s.ES = 1;
      }
    },
    tanker: {
      name: 'Solvent tanker unloading into a storage tank',
      vars: [
        { id: 'L', name: 'Storage tank level', unit: '%', min: 0, max: 100 },
        { id: 'P', name: 'Tank pressure', unit: 'bar g', min: -0.1, max: 0.5 },
        { id: 'EARTH', name: 'Tanker earthing confirmed', unit: '', d: true },
        { id: 'HOSE', name: 'Hose pressure-tested', unit: '', d: true },
        { id: 'LS', name: 'High high level switch (independent)', unit: '', d: true },
        { id: 'FLOW', name: 'Transfer flow', unit: 'm³/h', min: 0, max: 40 },
        { id: 'ES', name: 'Emergency stop pressed', unit: '', d: true }
      ],
      outs: [
        { id: 'N2', name: 'Tank nitrogen blanket valve' }, { id: 'VIN', name: 'Tank inlet valve' }, { id: 'PUMP', name: 'Unloading pump' }, { id: 'VRET', name: 'Vapour return valve to tanker' }
      ],
      perm: [{ v: 'ES', op: '=', x: 0 }, { v: 'EARTH', op: '=', x: 1 }, { v: 'HOSE', op: '=', x: 1 }, { v: 'L', op: '<=', x: 60 }],
      steps: [
        { name: 'Line up and blanket', on: ['N2', 'VRET'], time: 2, until: [] },
        { name: 'Open tank inlet', on: ['N2', 'VRET', 'VIN'], time: 1, until: [] },
        { name: 'Start pump at low flow', on: ['N2', 'VRET', 'VIN', 'PUMP'], time: 3, until: [], slow: true },
        { name: 'Unload at full flow', on: ['N2', 'VRET', 'VIN', 'PUMP'], until: [{ v: 'L', op: '>=', x: 85 }], max: 45 },
        { name: 'Stop and close', on: ['N2'], time: 1, until: [] }
      ],
      ils: [
        { id: 'IL1', name: 'Earthing lost', when: [{ v: 'EARTH', op: '=', x: 0 }], off: ['PUMP', 'VIN'], latch: true, why: 'Flowing solvent charges the tanker; without earthing a spark can ignite the vapour.' },
        { id: 'IL2', name: 'High high tank level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['PUMP', 'VIN'], latch: true, why: 'Prevents overfilling the tank, a common cause of tank farm fires. It uses a separate level switch, not the level transmitter that the sequence uses.' },
        { id: 'IL3', name: 'High tank pressure', when: [{ v: 'P', op: '>=', x: 0.2 }], off: ['PUMP', 'N2'], latch: true, why: 'Stops filling before the breather valve or the tank roof is overloaded.' },
        { id: 'IL4', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['N2', 'VIN', 'PUMP', 'VRET'], latch: true, why: 'Stops the pump and closes every valve.' }
      ],
      faults: [{ id: 'earth', name: 'Earthing clamp comes off' }, { id: 'lt', name: 'Level transmitter stuck' }, { id: 'vret', name: 'Vapour return blocked' }, { id: 'es', name: 'Press emergency stop' }],
      holdOff: ['PUMP', 'VIN'],
      init: () => ({ L: 25, Ltrue: 25, LS: 0, P: 0.02, EARTH: 1, HOSE: 1, FLOW: 0, ES: 0 }),
      step(s, o, f, st) {
        s.FLOW = o.PUMP && o.VIN ? (st && st.slow ? 8 : 30) : 0;
        s.Ltrue = Math.min(100, s.Ltrue + s.FLOW * 0.06);
        if (!f.lt) s.L = s.Ltrue;
        s.LS = s.Ltrue >= 92 ? 1 : 0;
        const vent = o.VRET && !f.vret;
        s.P += s.FLOW * (vent ? 0.0002 : 0.004) + (o.N2 ? 0.002 : 0) - (vent ? s.P * 0.3 : 0.004);
        s.P = Math.max(-0.05, Math.min(0.5, s.P));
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
      if (cond && !run.latched[il.id] && !(run.liveOn || {})[il.id]) { logf('bad', il.id + ' ' + il.name + ' tripped'); run.proven[il.id] = true; if (il.latch) run.latched[il.id] = true; }
      run.liveOn = run.liveOn || {}; run.liveOn[il.id] = cond;
      if (cond || run.latched[il.id]) active.push(il);
    }
    return active;
  }

  function tick(run, cfg, logf) {
    const tpl = run.tpl;
    let want = {};
    if ((run.state === 'running' || run.state === 'held') && run.stepIx >= 0) {
      const st = tpl.steps[run.stepIx];
      st.on.forEach(o => { want[o] = true; });
      if (st.tc != null) { if (run.s.T > st.tc + 0.5) want.COOL = true; else if (run.s.T < st.tc - 1.5) want.HEAT = true; }
      // on hold: feeds and heating stop; mixing, blanketing and temperature control carry on
      if (run.state === 'held') { (tpl.holdOff || []).forEach(o => { delete want[o]; }); if (st.tc != null && run.s.T > st.tc + 0.5) want.COOL = true; }
    }
    const active = evalInterlocks(run, cfg, logf), forced = {};
    for (const il of active) { (il.off || []).forEach(o => { forced[o] = 'off'; }); (il.on || []).forEach(o => { forced[o] = 'on'; }); }
    const outs = {};
    tpl.outs.forEach(o => { outs[o.id] = forced[o.id] === 'off' ? false : forced[o.id] === 'on' ? true : !!want[o.id]; });
    const holders = active.filter(i => !i.noHold);
    if (holders.length && run.state === 'running') { run.state = 'held'; logf('warn', 'Sequence held at step ' + (run.stepIx + 1) + ' by ' + holders.map(i => i.id).join(', ') + '. Clear the cause, reset the interlock, then resume.'); }
    run.outs = outs; run.forced = forced;
    tpl.step(run.s, outs, run.faults, run.stepIx >= 0 ? tpl.steps[run.stepIx] : null);
    run.t += 1;
    if (run.state === 'running') {
      run.tStep += 1;
      const st = tpl.steps[run.stepIx];
      if (st.max && run.tStep > st.max && !all(run.s, st.until)) {
        run.state = 'held'; logf('warn', 'Step ' + (run.stepIx + 1) + ' ' + st.name + ' has run past its ' + st.max + ' min limit. Sequence held: check the instruments and the valves.');
      } else if (all(run.s, st.until) && run.tStep >= (st.time || 0)) {
        logf('ok', 'Step ' + (run.stepIx + 1) + ' ' + st.name + ' complete after ' + run.tStep + ' min');
        run.stepIx += 1; run.tStep = 0;
        if (run.stepIx >= tpl.steps.length) { run.state = 'done'; run.stepIx = tpl.steps.length - 1; logf('ok', 'Sequence complete in ' + run.t + ' min'); }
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
  function dText(tpl, c) { const v = varOf(tpl, c.v); return v.name.toLowerCase() + (c.x ? ' = yes' : ' = no'); }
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
      if (il.off && il.off.length) acts.push('close or stop ' + il.off.map(o => outName(tpl, o)).join(', '));
      if (il.on && il.on.length) acts.push('open ' + il.on.map(o => outName(tpl, o)).join(', '));
      L.push('   ' + il.id + ' ' + il.name + ': when ' + il.when.map(c => condText(tpl, c)).join(' AND ') + ', ' + acts.join(' and ') + (il.latch ? ' (latched)' : '') + '.' + (il.step ? ' Active in step "' + il.step + '" only.' : '') + (il.after ? ' Active after step "' + il.after + '".' : ''));
      if (il.noHold) L.push('     This is a protective action only; it does not hold the sequence.');
      L.push('     Reason: ' + il.why);
    });
    L.push('');
    L.push('4. On any interlock or step overrun the sequence holds in its current step. On hold, ' + (tpl.holdOff || []).map(o => outName(tpl, o)).join(', ') + ' are closed or stopped; the other outputs of the step stay as they are. After the cause is cleared and the interlock reset, the operator resumes the sequence.');
    L.push('5. Every output goes to its safe state on loss of power or air: feed valves close, heating closes, cooling opens.');
    return L.join('\n');
  }

  // ---------------- operator actions ----------------
  function start(run, logf) {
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
    const act = run.tpl.ils.filter(il => !il.noHold && !cfg.disabled[il.id] && (run.latched[il.id] || (run.liveOn || {})[il.id]));
    if (act.length) { logf('warn', 'Resume refused: ' + act.map(i => i.id).join(', ') + ' still active'); return; }
    run.state = 'running'; run.tStep = 0;
    logf('info', 'Sequence resumed at step ' + (run.stepIx + 1) + ' ' + run.tpl.steps[run.stepIx].name);
  }
  function clearFaults(run, logf) {
    if (!Object.keys(run.faults).length) return;
    run.faults = {};
    if ('ES' in run.s) run.s.ES = 0;
    if ('EARTH' in run.s) run.s.EARTH = 1;
    logf('info', 'Faults cleared: plant back to normal. Reset the interlocks, then resume.');
  }
  // editable copy of a template (functions shared, data cloned)
  function copyTpl(t) { return Object.assign({}, t, { perm: JSON.parse(JSON.stringify(t.perm)), steps: JSON.parse(JSON.stringify(t.steps)), ils: JSON.parse(JSON.stringify(t.ils)) }); }

  window.PCE_LOGIC = { TEMPLATES, newRun, tick, permOk, narrative, condText, outName, all, ok, start, resetIL, resume, clearFaults, copyTpl };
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
  let key = 'reactor', tpl, run, cfg, events, hist, timer = null, speed = 250, tab = 'nar';

  root.innerHTML =
    '<div class="ls-bar">' +
      '<label>Sequence<select id="ls-tpl"><option value="reactor">Reactor batch (8 steps)</option><option value="tanker">Tanker unloading (5 steps)</option></select></label>' +
      '<button type="button" class="btn btn-primary" id="ls-start">Start sequence</button>' +
      '<button type="button" class="btn btn-outline" id="ls-pause">Pause</button>' +
      '<button type="button" class="btn btn-outline" id="ls-step">+1 min</button>' +
      '<label>Speed<select id="ls-speed"><option value="400">Slow</option><option value="150" selected>Normal</option><option value="40">Fast</option></select></label>' +
      '<button type="button" class="btn btn-outline" id="ls-reset">Reset interlocks</button>' +
      '<button type="button" class="btn btn-outline" id="ls-resume">Resume</button>' +
      '<button type="button" class="btn btn-outline" id="ls-new">New batch</button>' +
    '</div>' +
    '<p class="ls-state" id="ls-state" role="status" aria-live="polite"></p>' +
    '<div class="ls-top">' +
      '<section class="ls-box"><h3>Sequence</h3><ol class="ls-sfc" id="ls-sfc"></ol></section>' +
      '<div class="ls-right">' +
        '<section class="ls-box"><h3>Start permissives</h3><ul class="ls-perm" id="ls-perm"></ul></section>' +
        '<section class="ls-box"><h3>Process values</h3><div class="ls-vars" id="ls-vars"></div></section>' +
        '<section class="ls-box"><h3>Outputs <small>F = forced by an interlock</small></h3><div class="ls-outs" id="ls-outs"></div></section>' +
      '</div>' +
    '</div>' +
    '<section class="ls-box ls-faults"><h3>Inject a fault</h3><p class="ls-hint">Each fault should end in an interlock trip or a step overrun hold. Switch an interlock off below and try again to see what it was protecting against.</p><div id="ls-faults" class="ls-chips"></div><button type="button" class="btn btn-outline btn-sm" id="ls-clear">Clear faults</button></section>' +
    '<section class="ls-box"><h3>Interlock test record <span id="ls-proven"></span></h3><div class="ls-scroll"><table class="ls-tab" id="ls-ils"></table></div></section>' +
    '<figure class="ls-box ls-fig"><figcaption>Trend (each line as % of its range)</figcaption><svg class="ls-svg" id="ls-chart" role="img" aria-label="Trend of process values"></svg><div class="ls-leg" id="ls-leg"></div></figure>' +
    '<div class="ls-low">' +
      '<section class="ls-box"><h3>Step settings</h3><div class="ls-scroll"><table class="ls-tab" id="ls-steps"></table></div></section>' +
      '<section class="ls-box"><h3>Event log</h3><ul class="ls-log" id="ls-log"></ul></section>' +
    '</div>' +
    '<section class="ls-box ls-docs"><div class="ls-tabs" role="tablist">' +
      '<button type="button" role="tab" data-t="nar" aria-selected="true">Control narrative</button>' +
      '<button type="button" role="tab" data-t="ce" aria-selected="false">Cause and effect matrix</button>' +
      '<button type="button" role="tab" data-t="sfc" aria-selected="false">Sequence chart (SFC)</button>' +
    '</div><div id="ls-doc"></div><div class="ls-dl"><button type="button" class="btn btn-outline btn-sm" id="ls-copy">Copy narrative</button><button type="button" class="btn btn-outline btn-sm" id="ls-dlt">Download narrative (.txt)</button><button type="button" class="btn btn-outline btn-sm" id="ls-dlc">Download C&amp;E matrix (.csv)</button></div></section>';

  function logf(level, msg) { events.push([run.t, level, msg]); }
  function newBatch(keepEdits) {
    stop();
    if (!keepEdits || !tpl) { tpl = L.copyTpl(L.TEMPLATES[key]); cfg = { disabled: {} }; }
    run = L.newRun(tpl); events = []; hist = [];
    draw(true);
  }
  function stop() { if (timer) clearInterval(timer); timer = null; $('#ls-pause').textContent = 'Run'; }
  function go() { if (timer) return; timer = setInterval(step1, speed); $('#ls-pause').textContent = 'Pause'; }
  function step1() {
    L.tick(run, cfg, logf);
    hist.push(Object.assign({ t: run.t }, run.s)); if (hist.length > 400) hist.shift();
    if (run.state === 'done' || run.t > 900) stop();
    draw();
  }

  // ---- drawing ----
  function fmt(v, d) { return d ? (Math.round(v) ? 'Yes' : 'No') : (Math.abs(v) < 10 ? v.toFixed(2) : v.toFixed(1)); }
  function draw(full) {
    const st = run.state;
    const msg = { idle: 'Ready. Check the permissives and press Start sequence.', running: 'Running step ' + (run.stepIx + 1) + ': ' + tpl.steps[run.stepIx < 0 ? 0 : run.stepIx].name + ' (' + run.tStep + ' min in step)', held: 'HELD at step ' + (run.stepIx + 1) + '. Read the log, clear the cause, reset the interlocks, then resume.', done: 'Sequence complete in ' + run.t + ' min.' }[st];
    $('#ls-state').className = 'ls-state ' + st; $('#ls-state').textContent = 'Time ' + hm(run.t) + '  |  ' + msg;
    $('#ls-sfc').innerHTML = '<li class="ls-s0' + (st === 'idle' ? ' on' : '') + '"><b>0</b> Idle: wait for start permissives</li>' + tpl.steps.map((s, i) => {
      const cls = st === 'idle' ? '' : i < run.stepIx || st === 'done' ? 'done' : i === run.stepIx ? (st === 'held' ? 'held' : 'on') : '';
      const tr = s.until.map(c => L.condText(tpl, c)); if (s.time) tr.push(s.time + ' min');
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
    $('#ls-faults').innerHTML = tpl.faults.map(f => '<button type="button" class="ls-chip' + (run.faults[f.id] ? ' on' : '') + '" data-f="' + f.id + '" aria-pressed="' + !!run.faults[f.id] + '">' + esc(f.name) + '</button>').join('');
    const n = tpl.ils.length, pv = tpl.ils.filter(i => run.proven[i.id]).length;
    $('#ls-proven').innerHTML = '<span class="ls-pill' + (pv === n ? ' full' : '') + '">' + pv + ' of ' + n + ' proven</span>';
    if (full) ilTable(); else ilStatus();
    if (full) stepTable();
    $('#ls-log').innerHTML = events.slice().reverse().map(e => '<li class="' + e[1] + '"><time>' + hm(e[0]) + '</time> ' + esc(e[2]) + '</li>').join('') || '<li>Nothing yet. Press Start sequence.</li>';
    chart();
    if (full) doc();
    $('#ls-start').disabled = st !== 'idle';
    $('#ls-resume').disabled = st !== 'held';
  }
  function ilTable() {
    $('#ls-ils').innerHTML = '<thead><tr><th>On</th><th>Interlock</th><th>Trips when</th><th>Action</th><th>Status</th></tr></thead><tbody>' + tpl.ils.map((il, k) => {
      const c = il.when[0], v = tpl.vars.find(x => x.id === c.v);
      const cond = v.d ? esc(L.condText(tpl, c)) : esc(v.name) + ' ' + ({ '>=': '≥', '<=': '≤', '>': '>', '<': '<' }[c.op]) + ' <input type="number" step="any" inputmode="decimal" data-il="' + k + '" value="' + c.x + '" aria-label="Trip setting for ' + esc(il.name) + '"> ' + esc(v.unit);
      const act = [(il.off || []).length ? 'Off: ' + il.off.map(o => L.outName(tpl, o)).join(', ') : '', (il.on || []).length ? 'On: ' + il.on.map(o => L.outName(tpl, o)).join(', ') : ''].filter(Boolean).join('. ');
      return '<tr><td><input type="checkbox" data-en="' + il.id + '"' + (cfg.disabled[il.id] ? '' : ' checked') + ' aria-label="Enable ' + il.id + '"></td><td><b>' + il.id + '</b> ' + esc(il.name) + (il.latch ? '' : ' <small>(not latched)</small>') + '</td><td>' + cond + '</td><td class="ls-act">' + esc(act) + '</td><td id="ls-st-' + il.id + '"></td></tr>';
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
      const tr = s.until.map((c, j) => { const v = tpl.vars.find(x => x.id === c.v); return v.d ? esc(L.condText(tpl, c)) : esc(v.name) + ' ' + ({ '>=': '≥', '<=': '≤', '>': '>', '<': '<' }[c.op]) + ' <input type="number" step="any" inputmode="decimal" data-st="' + i + '" data-j="' + j + '" value="' + c.x + '" aria-label="Transition value for step ' + (i + 1) + '"> ' + esc(v.unit); });
      if (s.time) tr.push('<input type="number" min="0" step="1" data-tm="' + i + '" value="' + s.time + '" aria-label="Minimum time for step ' + (i + 1) + '"> min');
      return '<tr><td>' + (i + 1) + '. ' + esc(s.name) + '</td><td>' + tr.join(' and ') + '</td><td>' + (s.max ? '<input type="number" min="1" step="1" data-mx="' + i + '" value="' + s.max + '" aria-label="Overrun time for step ' + (i + 1) + '">' : '–') + '</td></tr>';
    }).join('') + '</tbody>';
  }
  function chart() {
    const svg = $('#ls-chart'), W = 720, H = 220, l = 34, r = 10, t = 10, b = 26;
    const vs = tpl.vars.filter(v => !v.d), rows = hist;
    const tmax = Math.max(60, rows.length ? rows[rows.length - 1].t : 0), tmin = rows.length ? rows[0].t - 1 : 0;
    const X = x => l + (x - tmin) / (tmax - tmin) * (W - l - r), Y = p => t + (1 - p / 100) * (H - t - b);
    let g = '';
    for (let p = 0; p <= 100; p += 25) g += '<line class="ls-grid" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(p) + '" y2="' + Y(p) + '"/><text class="ls-tk" x="' + (l - 4) + '" y="' + (Y(p) + 4) + '" text-anchor="end">' + p + '</text>';
    const stepT = tmax - tmin > 240 ? 60 : 30;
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
    return tpl.ils.filter(il => !cfg.disabled[il.id]).map(il => ({ il, cells: tpl.outs.map(o => (il.off || []).includes(o.id) ? 'X' : (il.on || []).includes(o.id) ? 'O' : '') }));
  }
  function sfcSvg() {
    const n = tpl.steps.length, H = 84 + n * 74 + 40, W = 780;
    let g = '<rect x="20" y="10" width="240" height="40" rx="3" class="ls-sb"/><rect x="24" y="14" width="232" height="32" rx="2" class="ls-sb2"/><text x="140" y="35" text-anchor="middle" class="ls-st">0 Idle</text>';
    g += '<line x1="140" y1="50" x2="140" y2="84" class="ls-ln"/><line x1="125" y1="67" x2="155" y2="67" class="ls-tb"/><text x="165" y="71" class="ls-tt">' + esc('Start pressed AND permissives met') + '</text>';
    tpl.steps.forEach((s, i) => {
      const y = 84 + i * 74, on = run.state !== 'idle' && i === run.stepIx;
      g += '<rect x="20" y="' + y + '" width="240" height="36" rx="3" class="ls-sb' + (on ? ' act' : '') + '"/><text x="140" y="' + (y + 23) + '" text-anchor="middle" class="ls-st">' + (i + 1) + ' ' + esc(s.name.length > 30 ? s.name.slice(0, 29) + '…' : s.name) + '</text>';
      g += '<line x1="260" y1="' + (y + 18) + '" x2="290" y2="' + (y + 18) + '" class="ls-ln"/><rect x="290" y="' + (y + 2) + '" width="470" height="32" rx="2" class="ls-ab"/><text x="300" y="' + (y + 23) + '" class="ls-at">' + esc((s.on.map(o => o).join(', ') || 'no outputs') + (s.tc != null ? ', TC ' + s.tc + ' °C' : '')) + '</text>';
      const tr = s.until.map(c => L.condText(tpl, c)); if (s.time) tr.push('t ≥ ' + s.time + ' min');
      const ty = y + 36;
      g += '<line x1="140" y1="' + ty + '" x2="140" y2="' + (ty + 38) + '" class="ls-ln"/><line x1="125" y1="' + (ty + 19) + '" x2="155" y2="' + (ty + 19) + '" class="ls-tb"/><text x="165" y="' + (ty + 23) + '" class="ls-tt">' + esc(tr.join(' AND ') || 'immediately') + '</text>';
    });
    g += '<text x="140" y="' + (H - 6) + '" text-anchor="middle" class="ls-tt">back to 0 Idle</text>';
    return '<div class="ls-scroll"><svg viewBox="0 0 ' + W + ' ' + H + '" class="ls-sfcsvg" role="img" aria-label="Sequential function chart of the sequence">' + g + '</svg></div><p class="ls-hint">Output short names: ' + tpl.outs.map(o => '<b>' + o.id + '</b> ' + esc(o.name)).join('; ') + '.</p>';
  }
  function doc() {
    const d = $('#ls-doc');
    if (tab === 'nar') d.innerHTML = '<pre class="ls-pre">' + esc(L.narrative(tpl, cfg)) + '</pre>';
    else if (tab === 'ce') d.innerHTML = '<div class="ls-scroll"><table class="ls-ce"><thead><tr><th>Cause</th>' + tpl.outs.map(o => '<th><span>' + esc(o.name) + '</span></th>').join('') + '<th>Latched</th></tr></thead><tbody>' + ceRows().map(r => '<tr><td><b>' + r.il.id + '</b> ' + esc(r.il.when.map(c => L.condText(tpl, c)).join(' and ')) + '</td>' + r.cells.map(c => '<td class="' + (c === 'X' ? 'x' : c === 'O' ? 'o' : '') + '">' + c + '</td>').join('') + '<td>' + (r.il.latch ? 'Yes' : 'No') + '</td></tr>').join('') + '</tbody></table></div><p class="ls-hint">X = close or stop, O = open or start. Bypassed interlocks are left out.</p>';
    else d.innerHTML = sfcSvg();
  }
  function save(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  // ---- events ----
  $('#ls-tpl').addEventListener('change', e => { key = e.target.value; newBatch(false); });
  $('#ls-start').addEventListener('click', () => { if (L.start(run, logf)) go(); draw(); });
  $('#ls-pause').addEventListener('click', () => { if (timer) stop(); else if (run.state !== 'done') go(); });
  $('#ls-step').addEventListener('click', () => { stop(); if (run.state !== 'done') step1(); });
  $('#ls-speed').addEventListener('change', e => { speed = +e.target.value; if (timer) { stop(); go(); } });
  $('#ls-reset').addEventListener('click', () => { L.resetIL(run, cfg, logf); draw(); });
  $('#ls-resume').addEventListener('click', () => { L.resume(run, cfg, logf); if (run.state === 'running') go(); draw(); });
  $('#ls-new').addEventListener('click', () => newBatch(true));
  $('#ls-clear').addEventListener('click', () => { L.clearFaults(run, logf); draw(); });
  root.addEventListener('click', e => {
    const f = e.target.closest('[data-f]');
    if (f) { const id = f.dataset.f; if (run.faults[id]) return; run.faults[id] = 1; logf('warn', 'Fault injected: ' + tpl.faults.find(x => x.id === id).name); draw(); return; }
    const tb = e.target.closest('[data-t]');
    if (tb) { tab = tb.dataset.t; root.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b === tb)); doc(); }
  });
  root.addEventListener('change', e => {
    const el = e.target, v = parseFloat(el.value);
    if (el.dataset.en) { if (el.checked) delete cfg.disabled[el.dataset.en]; else { cfg.disabled[el.dataset.en] = 1; delete run.latched[el.dataset.en]; } logf(el.checked ? 'info' : 'warn', el.dataset.en + (el.checked ? ' back in service' : ' bypassed. Never do this on a live plant without a permit and a risk assessment.')); }
    else if (!isFinite(v)) return;
    else if (el.dataset.il) tpl.ils[+el.dataset.il].when[0].x = v;
    else if (el.dataset.st) tpl.steps[+el.dataset.st].until[+el.dataset.j].x = v;
    else if (el.dataset.tm) tpl.steps[+el.dataset.tm].time = Math.max(0, Math.round(v));
    else if (el.dataset.mx) tpl.steps[+el.dataset.mx].max = Math.max(1, Math.round(v));
    else return;
    ilStatus(); doc(); draw();
  });
  $('#ls-copy').addEventListener('click', () => { const t = L.narrative(tpl, cfg); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { $('#ls-copy').textContent = 'Copied'; setTimeout(() => { $('#ls-copy').textContent = 'Copy narrative'; }, 1500); }).catch(() => save('control-narrative.txt', t, 'text/plain')); });
  $('#ls-dlt').addEventListener('click', () => save('control-narrative.txt', L.narrative(tpl, cfg), 'text/plain'));
  $('#ls-dlc').addEventListener('click', () => {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    const csv = [['Interlock', 'Cause'].concat(tpl.outs.map(o => o.name), ['Latched']).map(q).join(',')].concat(ceRows().map(r => [r.il.id + ' ' + r.il.name, r.il.when.map(c => L.condText(tpl, c)).join(' and ')].concat(r.cells, [r.il.latch ? 'Yes' : 'No']).map(q).join(','))).join('\r\n');
    save('cause-and-effect-matrix.csv', '﻿' + csv, 'text/csv');
  });
  newBatch(false);
})();
