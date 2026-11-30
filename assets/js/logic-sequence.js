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
        { id: 'N2', name: 'Nitrogen valve', role: 'n2' }, { id: 'VENT', name: 'Vent valve to scrubber', role: 'vent' }, { id: 'SOLV', name: 'Solvent charge valve', role: 'feed' },
        { id: 'AGIT', name: 'Agitator motor', motor: true, role: 'agit' }, { id: 'HEAT', name: 'Jacket hot water valve', role: 'heat' }, { id: 'COOL', name: 'Jacket cooling valve', role: 'cool' },
        { id: 'DOSE', name: 'Reagent dosing valve', role: 'reagent' }, { id: 'BOT', name: 'Bottom valve and transfer pump', role: 'drain' }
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
        { hint: 'Bypass IL8, then fail the cooling water during dosing.', id: 'IL1', name: 'High-high temperature', when: [{ v: 'T', op: '>=', x: 75 }], off: ['DOSE', 'HEAT'], on: ['COOL'], latch: true, why: 'Stops the heat input and gives full cooling before the reaction can run away.' },
        { hint: 'Trip the agitator during the dosing step.', id: 'IL2', name: 'No dosing without agitation', when: [{ v: 'AG', op: '=', x: 0 }], off: ['DOSE'], latch: true, step: 'Dose reagent', why: 'Without mixing, reagent pools unreacted and can react all at once when the agitator restarts.' },
        { hint: 'Stick the level transmitter during dosing.', id: 'IL3', name: 'High-high level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['SOLV', 'DOSE'], latch: true, why: 'Prevents overfilling into the vent line and the condenser. It reads a separate level switch, so a stuck level transmitter cannot defeat it.' },
        { hint: 'Lose the nitrogen during dosing and leave it lost.', id: 'IL4', name: 'Oxygen above the safe limit', when: [{ v: 'O2', op: '>', x: 8 }], off: ['SOLV', 'DOSE', 'HEAT'], on: ['N2'], onIf: [{ o: 'VENT', c: { v: 'N2S', op: '=', x: 1 } }], latch: true, after: 'Inert the vessel', why: 'Keeps a flammable atmosphere from forming above the solvent: feeds and heating stop, and the vessel is purged with nitrogen through the vent, but only while the nitrogen supply pressure is normal, so a lost supply cannot draw air in through the vent.' },
        { hint: 'Fail the nitrogen regulator open after inerting.', id: 'IL5', name: 'High-high pressure', when: [{ v: 'P', op: '>=', x: 1.5 }], off: ['HEAT', 'DOSE', 'SOLV'], offLive: ['N2'], on: ['COOL'], latch: true, why: 'Cuts the heat input and the liquid feeds and gives full cooling before the relief valve has to lift. Nitrogen is closed until the pressure is well down, then the blanket comes back; if it stayed closed, the cooling would pull a vacuum and draw in air.' },
        { hint: 'Run a batch to the end: it acts near the end of the transfer.', id: 'IL6', name: 'Low-low level: agitator off', when: [{ v: 'L', op: '<=', x: 10 }], off: ['AGIT'], latch: false, noHold: true, after: 'Charge solvent', why: 'Stops the agitator running in a near-empty vessel, which damages the seal and the impeller.' },
        { hint: 'Press the emergency stop.', id: 'IL7', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['SOLV', 'AGIT', 'HEAT', 'DOSE', 'BOT'], on: ['COOL'], latch: true, why: 'Puts the feeds, motors and heating in their loss-of-power or loss-of-air state: feeds closed, motors stopped, heating off, cooling open. The nitrogen blanket stays on its regulator.' },
        { hint: 'Fail the cooling water during dosing.', id: 'IL8', name: 'Cooling water lost while dosing', when: [{ v: 'CW', op: '=', x: 0 }], off: ['DOSE'], latch: true, step: 'Dose reagent', why: 'Without cooling, the reaction heat of every further kilogram dosed has nowhere to go. Dosing stops as soon as the cooling is lost, so only the reagent already in the vessel can still heat the batch.' }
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
        { id: 'N2', name: 'Tank nitrogen blanket valve', role: 'n2' }, { id: 'VIN', name: 'Tank inlet valve', role: 'feed' }, { id: 'PUMP', name: 'Unloading pump', motor: true, role: 'feed' }, { id: 'VRET', name: 'Vapour return valve to tanker', role: 'vent' }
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
        { hint: 'Pull the earthing clamp during unloading.', id: 'IL1', name: 'Earthing lost', when: [{ v: 'EARTH', op: '=', x: 0 }], off: ['PUMP', 'VIN'], latch: true, why: 'Flowing solvent charges the tanker; without earthing a spark can ignite the vapour.' },
        { hint: 'Stick the level transmitter during unloading.', id: 'IL2', name: 'High-high tank level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['PUMP', 'VIN'], latch: true, why: 'Prevents overfilling the tank, a common cause of tank farm fires. It uses a separate level switch, not the level transmitter that the sequence uses.' },
        { hint: 'Block the vapour return during unloading.', id: 'IL3', name: 'High tank pressure', when: [{ v: 'P', op: '>=', x: 10 }], off: ['PUMP'], offLive: ['N2'], latch: true, why: 'Set below the breather valve set pressure. Stops filling before the breather valve lifts and releases solvent vapour, and well before the tank roof is at risk: atmospheric tanks are designed for only a few tens of millibar.' },
        { hint: 'Press the emergency stop during unloading.', id: 'IL4', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['VIN', 'PUMP', 'VRET'], latch: true, why: 'Stops the pump and closes the tank inlet and the vapour return, as on loss of power or air. The nitrogen blanket stays on its regulator.' }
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

  // ---- cooling crystallisation: same jacketed vessel model as the reactor, different recipe ----
  TEMPLATES.cryst = Object.assign({}, TEMPLATES.reactor, {
    name: 'Cooling crystallisation: dissolve, seed, cool, transfer to filter',
    mimic: 'reactor',
    vars: TEMPLATES.reactor.vars.map(v => /^Reactor /.test(v.name) ? Object.assign({}, v, { name: v.name.replace('Reactor', 'Vessel') }) : v),
    outs: TEMPLATES.reactor.outs.filter(o => o.id !== 'DOSE').map(o => o.id === 'SOLV' ? Object.assign({}, o, { name: 'Solvent and crude charge valve' }) : o.id === 'BOT' ? Object.assign({}, o, { name: 'Bottom valve and slurry pump' }) : o),
    perm: [{ v: 'ES', op: '=', x: 0 }, { v: 'CW', op: '=', x: 1 }, { v: 'L', op: '<=', x: 5 }, { v: 'P', op: '<=', x: 0.2 }],
    steps: [
      { name: 'Inert the vessel', on: ['N2', 'VENT'], until: [{ v: 'O2', op: '<=', x: 5 }], max: 20 },
      { name: 'Charge solvent and crude', on: ['N2', 'VENT', 'SOLV'], until: [{ v: 'L', op: '>=', x: 50 }], max: 30 },
      { name: 'Start agitator', on: ['N2', 'AGIT'], until: [{ v: 'AG', op: '=', x: 1 }], time: 1, max: 3 },
      { name: 'Heat to dissolve', on: ['N2', 'AGIT', 'HEAT'], until: [{ v: 'T', op: '>=', x: 70 }], max: 50 },
      { name: 'Hold until dissolved', on: ['N2', 'AGIT'], tc: 72, time: 20, until: [] },
      { name: 'Cool to seeding temperature', on: ['N2', 'AGIT', 'COOL'], until: [{ v: 'T', op: '<=', x: 55 }], max: 40 },
      { name: 'Seed', on: ['N2', 'AGIT'], tc: 55, time: 2, until: [], ask: 'Charge the seed through the solids charging port, with the nitrogen purge on and the seed container earthed, then confirm.' },
      { name: 'Hold the seed bed', on: ['N2', 'AGIT'], tc: 55, time: 30, until: [] },
      { name: 'Cool to isolation temperature', on: ['N2', 'AGIT', 'COOL'], until: [{ v: 'T', op: '<=', x: 20 }], max: 120 },
      { name: 'Age the slurry', on: ['N2', 'AGIT'], tc: 20, time: 30, until: [] },
      { name: 'Line up the filter', on: ['N2', 'AGIT'], tc: 20, time: 1, until: [], ask: 'Check that the filter is closed, lined up and under nitrogen, then confirm.' },
      { name: 'Transfer slurry to filter', on: ['N2', 'AGIT', 'BOT'], until: [{ v: 'L', op: '<=', x: 2 }], max: 30 }
    ],
    ils: [
      { hint: 'Make the hot water valve pass, then fail the cooling water, during the dissolution hold.', id: 'IL1', name: 'High-high temperature', when: [{ v: 'T', op: '>=', x: 85 }], off: ['HEAT'], on: ['COOL'], latch: true, why: 'Keeps the batch below the temperature at which the product starts to degrade, and below the boiling point of the solvent.' },
      { hint: 'Stick the level transmitter at the start of the charge.', id: 'IL2', name: 'High-high level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['SOLV'], latch: true, why: 'Prevents overfilling into the vent line. It reads a separate level switch.' },
      { hint: 'Lose the nitrogen during cooling and leave it lost.', id: 'IL3', name: 'Oxygen above the safe limit', when: [{ v: 'O2', op: '>', x: 8 }], off: ['SOLV', 'HEAT'], on: ['N2'], onIf: [{ o: 'VENT', c: { v: 'N2S', op: '=', x: 1 } }], latch: true, after: 'Inert the vessel', why: 'Keeps a flammable atmosphere from forming above the solvent. The vent opens to purge only while the nitrogen supply is normal.' },
      { hint: 'Fail the nitrogen regulator open after inerting.', id: 'IL4', name: 'High-high pressure', when: [{ v: 'P', op: '>=', x: 1.5 }], off: ['HEAT', 'SOLV'], offLive: ['N2'], on: ['COOL'], latch: true, why: 'Cuts the heat input and the feed and gives full cooling before the relief valve has to lift. Nitrogen is closed until the pressure is well down, then the blanket comes back; if it stayed closed, the cooling would pull a vacuum and draw in air.' },
      { hint: 'Trip the agitator during the slurry transfer.', id: 'IL5', name: 'No slurry transfer without agitation', when: [{ v: 'AG', op: '=', x: 0 }, { v: 'L', op: '>', x: 8 }], off: ['BOT'], latch: true, step: 'Transfer slurry to filter', why: 'Without agitation the crystals settle: the slurry going to the filter thickens and blocks the bottom valve and the line. A line left full of standing slurry can block too, so flush it with mother liquor or clean solvent before restarting the transfer.' },
      { hint: 'Run a batch to the end: it acts near the end of the transfer.', id: 'IL6', name: 'Low-low level: agitator off', when: [{ v: 'L', op: '<=', x: 6 }], off: ['AGIT'], latch: false, noHold: true, after: 'Charge solvent and crude', why: 'Stops the agitator running in a near-empty vessel, which damages the seal and the impeller.' },
      { hint: 'Press the emergency stop.', id: 'IL7', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['SOLV', 'AGIT', 'HEAT', 'BOT'], on: ['COOL'], latch: true, why: 'Puts the feeds, motors and heating in their loss-of-power or loss-of-air state. The nitrogen blanket stays on its regulator.' }
    ],
    faults: TEMPLATES.reactor.faults.slice(),
    holdOff: ['SOLV', 'HEAT', 'BOT']
  });
  TEMPLATES.reactor.mimic = 'reactor'; TEMPLATES.tanker.mimic = 'tanker';

  // ---- batch solvent distillation: still, column, condenser and receiver ----
  TEMPLATES.distil = {
    name: 'Batch solvent distillation: charge, boil, total reflux, take-off, cool, drain',
    mimic: 'still',
    vars: [
      { id: 'L', name: 'Still level', unit: '%', min: 0, max: 100 },
      { id: 'T', name: 'Still temperature', unit: '°C', min: 0, max: 160 },
      { id: 'TH', name: 'Column head temperature', unit: '°C', min: 0, max: 120 },
      { id: 'LR', name: 'Receiver level', unit: '%', min: 0, max: 100 },
      { id: 'P', name: 'Still pressure', unit: 'bar g', min: -0.2, max: 1 },
      { id: 'CW', name: 'Cooling water available', unit: '', d: true },
      { id: 'FCW', name: 'Condenser water flow', unit: '', d: true },
      { id: 'LS', name: 'Still high-high level switch (independent)', unit: '', d: true },
      { id: 'LRS', name: 'Receiver high-high level switch (independent)', unit: '', d: true },
      { id: 'ES', name: 'Emergency stop pressed', unit: '', d: true }
    ],
    outs: [
      { id: 'FEED', name: 'Feed charge valve', role: 'feed' }, { id: 'CDW', name: 'Condenser water valve', role: 'cond' }, { id: 'HEAT', name: 'Jacket steam valve', role: 'heat' },
      { id: 'TAKE', name: 'Distillate take-off valve', role: 'take' }, { id: 'COOL', name: 'Jacket cooling valve', role: 'cool' }, { id: 'BOT', name: 'Residue drain valve', role: 'drain' }
    ],
    perm: [{ v: 'ES', op: '=', x: 0 }, { v: 'CW', op: '=', x: 1 }, { v: 'L', op: '<=', x: 5 }, { v: 'LR', op: '<=', x: 50 }],
    steps: [
      { name: 'Charge feed', on: ['FEED'], until: [{ v: 'L', op: '>=', x: 60 }], max: 30 },
      { name: 'Start condenser water', on: ['CDW'], until: [{ v: 'FCW', op: '=', x: 1 }], time: 1, max: 3 },
      { name: 'Heat to boiling', on: ['CDW', 'HEAT'], until: [{ v: 'TH', op: '>=', x: 60 }], max: 60 },
      { name: 'Total reflux', on: ['CDW', 'HEAT'], time: 15, until: [] },
      { name: 'Take off the light cut', on: ['CDW', 'HEAT', 'TAKE'], until: [{ v: 'TH', op: '>=', x: 80 }], max: 90 },
      { name: 'Cool the still', on: ['CDW', 'COOL'], until: [{ v: 'T', op: '<=', x: 40 }], max: 60 },
      { name: 'Drain the residue', on: ['BOT'], until: [{ v: 'L', op: '<=', x: 3 }], max: 30 }
    ],
    ils: [
      { hint: 'Fail the cooling water while the still is boiling.', id: 'IL1', name: 'Condenser water flow low while heating', when: [{ v: 'FCW', op: '=', x: 0 }], off: ['HEAT'], latch: true, after: 'Start condenser water', before: 'Cool the still', why: 'Without condenser water the vapour is not condensed: it pressurises the still and goes out of the vent. Steam is shut off at once, but the still keeps boiling for a few minutes on the heat stored in the jacket and the liquid, so the vent and relief path must take that. A flow switch after the condenser water valve also catches the valve failing shut, which a supply signal would not.' },
      { hint: 'Bypass IL1, then fail the cooling water while the still is boiling.', id: 'IL2', name: 'High still pressure', when: [{ v: 'P', op: '>=', x: 0.3 }], off: ['HEAT', 'FEED'], on: ['CDW'], latch: true, why: 'A second, independent protection for the same cause: rising pressure means vapour is not being condensed, whatever the reason (water lost, condenser valve shut, vent blocked). It cuts the steam and drives the condenser water valve open before the relief valve lifts. If the cooling water itself has failed, only cutting the steam helps.' },
      { hint: 'Stick the head temperature sensor during the take-off: the cut never ends and the still boils down.', id: 'IL3', name: 'Low-low still level while heating', when: [{ v: 'L', op: '<=', x: 12 }], off: ['HEAT'], latch: true, after: 'Charge feed', before: 'Cool the still', why: 'Keeps the heated surface covered. Boiling a still down onto a hot wall overheats the residue, which can decompose it; set it at the top of the lowest heated jacket zone. It reads the same level transmitter as the sequence, so IL4 on still temperature is the independent back-up if that transmitter sticks.' },
      { hint: 'Bypass IL3 and stick the head temperature sensor during the take-off: the still boils dry.', id: 'IL4', name: 'High-high still temperature', when: [{ v: 'T', op: '>=', x: 130 }], off: ['HEAT'], on: ['CDW'], latch: true, why: 'Keeps the residue well below the temperature at which it starts to decompose. The setting comes from thermal stability tests (DSC, ARC) with a margin, not from the DSC onset itself. While liquid is boiling the still stays at its boiling point; only as it boils dry can it climb towards the steam temperature, so a steam pressure whose saturation temperature is below the safe limit is the simplest protection of all.' },
      { hint: 'Fill the receiver part way during the take-off.', id: 'IL5', name: 'High-high receiver level', when: [{ v: 'LRS', op: '=', x: 1 }], off: ['TAKE'], latch: true, why: 'Closes the take-off so the column falls back to total reflux instead of overfilling the receiver into its vent. It uses a separate level switch. The steam stays on, so the batch can carry on once the receiver has been emptied.' },
      { hint: 'Stick the still level transmitter at the start of the charge.', id: 'IL6', name: 'High-high still level', when: [{ v: 'LS', op: '=', x: 1 }], off: ['FEED'], latch: true, why: 'Stops the feed before the still overfills into the column. It reads a separate level switch, not the transmitter the sequence uses.' },
      { hint: 'Press the emergency stop.', id: 'IL7', name: 'Emergency stop', when: [{ v: 'ES', op: '=', x: 1 }], off: ['FEED', 'HEAT', 'TAKE', 'BOT'], on: ['CDW'], latch: true, why: 'Steam off, feed, take-off and drain closed, condenser water open: the same state as on loss of power or air. The condenser keeps condensing what the hot still goes on boiling off. Jacket cooling is not opened automatically: cooling water let into a jacket full of steam and condensate causes water hammer, so the jacket is drained first.' }
    ],
    faults: [{ id: 'cw', name: 'Cooling water fails' }, { id: 'cdw', name: 'Condenser water valve fails closed' }, { id: 'heat', name: 'Steam valve passing' }, { id: 'lt', name: 'Still level transmitter stuck' }, { id: 'tstuck', name: 'Head temperature sensor stuck' }, { id: 'rfull', name: 'Receiver filled part way by another transfer' }, { id: 'es', name: 'Press emergency stop' }],
    holdOff: ['FEED', 'TAKE', 'BOT'],
    safe: 'Every output goes to its safe state on loss of power or air: steam, feed, take-off and drain close, and condenser water opens. Jacket cooling fails closed; the operator brings it in once the jacket has been drained of condensate.',
    init: () => ({ L: 0, Ltrue: 0, T: 25, TH: 25, THtrue: 25, LR: 10, P: 0.02, CW: 1, FCW: 0, LS: 0, LRS: 0, ES: 0, xl: 0.6 }),
    step(s, o, f) {
      const L0 = s.Ltrue;
      if (o.FEED) { s.Ltrue = Math.min(100, s.Ltrue + 3); s.xl = (s.xl * L0 + 0.6 * (s.Ltrue - L0)) / Math.max(1e-6, s.Ltrue); }
      if (o.BOT) s.Ltrue = Math.max(0, s.Ltrue - 4);
      if (s.Ltrue < 0.5) s.xl = 0.6;
      s.CW = f.cw ? 0 : 1;
      s.FCW = o.CDW && !f.cw && !f.cdw ? 1 : 0;
      if (f.rfull && !s.rdone) { s.LR = Math.min(100, s.LR + 60); s.rdone = 1; }
      const tb = 65 + 45 * (1 - s.xl);                                  // bubble point falls with the light fraction
      const heat = o.HEAT || f.heat ? (s.Ltrue > 3 ? 1.6 : 4) : 0;
      const cool = o.COOL && s.CW ? (s.T - 12) * 0.04 : 0;
      s.T += heat - cool - (s.T - 25) * 0.004;
      let V = 0;
      if (s.Ltrue > 1 && s.T > tb) { V = (s.T - tb) * 0.9; s.T = tb; }
      s.T = Math.min(s.T, 250);
      const cond = o.CDW && s.CW && !f.cdw;
      if (V > 0) {
        const y = Math.min(1, s.xl * 1.6);
        s.THtrue += (65 + 45 * (1 - y) - s.THtrue) * 0.5;
        if (cond) {
          s.P += (0.02 - s.P) * 0.5;
          if (o.TAKE) {
            const d = Math.min(V * 0.8, s.Ltrue);
            s.xl = Math.max(0, Math.min(1, (s.xl * s.Ltrue - d * y) / Math.max(1e-6, s.Ltrue - d)));
            s.Ltrue -= d; s.LR = Math.min(100, s.LR + d * 0.9);
          }
        } else { s.P = Math.min(1, s.P + V * 0.06); s.Ltrue = Math.max(0, s.Ltrue - V * 0.3); }
      } else { s.THtrue += (25 - s.THtrue) * 0.05; s.P += (0.02 - s.P) * 0.3; }
      if (!f.tstuck) s.TH = s.THtrue;
      if (!f.lt) s.L = s.Ltrue; s.LS = s.Ltrue >= 85 ? 1 : 0; s.LRS = s.LR >= 90 ? 1 : 0;
      if (f.es) s.ES = 1;
    }
  };

  // ---------------- engine ----------------
  const ok = (s, c) => { const v = s[c.v]; return c.op === '>=' ? v >= c.x : c.op === '<=' ? v <= c.x : c.op === '>' ? v > c.x : c.op === '<' ? v < c.x : Math.round(v) === c.x; };
  const all = (s, cs) => cs.every(c => ok(s, c));

  function newRun(tpl) {
    return { tpl, s: tpl.init(), stepIx: -1, tStep: 0, t: 0, state: 'idle', faults: Object.create(null), latched: Object.create(null), proven: Object.create(null), outs: {}, forced: {}, log: [], done: false };
  }
  function permOk(run) { return run.tpl.perm.map(c => ({ c, ok: ok(run.s, c) })); }
  function stepIndex(tpl, name) { return tpl.steps.findIndex(x => x.name === name); }

  function evalInterlocks(run, cfg, logf) {
    const tpl = run.tpl, active = [];
    for (const il of tpl.ils) {
      if (cfg.disabled[il.id]) continue;
      if (il.step && (run.stepIx < 0 || tpl.steps[run.stepIx].name !== il.step)) { if (!run.latched[il.id]) continue; }
      if (il.after && run.stepIx <= stepIndex(tpl, il.after)) { if (!run.latched[il.id]) continue; }
      if (il.before && stepIndex(tpl, il.before) >= 0 && run.stepIx >= stepIndex(tpl, il.before)) { if (!run.latched[il.id]) continue; }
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
    if (holders.length && run.state === 'running') { run.state = 'held'; run.heldBy = 'il'; run.holds = (run.holds || 0) + 1; logf('warn', 'Sequence held at step ' + (run.stepIx + 1) + ' by ' + holders.map(i => i.id).join(', ') + '. Clear the cause, reset the interlock, then resume.'); }
    run.outs = outs; run.forced = forced;
    tpl.step(run.s, outs, run.faults, run.stepIx >= 0 ? tpl.steps[run.stepIx] : null);
    run.t += 1;
    if (run.state === 'running') {
      run.tStep += 1;
      const st = tpl.steps[run.stepIx];
      if (st.max && run.tStep > st.max && !all(run.s, st.until)) {
        run.state = 'held'; run.heldBy = 'max'; run.holds = (run.holds || 0) + 1; logf('warn', 'Step ' + (run.stepIx + 1) + ' ' + st.name + ' has run past its ' + st.max + ' min limit. Sequence held: check the instruments and the valves.');
      } else if (all(run.s, st.until) && run.tStep >= (st.time || 0) && st.ask && !run.ack) {
        if (!run.waiting) { run.waiting = true; logf('warn', 'Step ' + (run.stepIx + 1) + ' waiting for the operator: ' + st.ask); }
      } else if (all(run.s, st.until) && run.tStep >= (st.time || 0)) {
        run.ack = false; run.waiting = false;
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
      if (s.ask) L.push('     Operator confirmation needed: ' + s.ask);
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
      L.push('   ' + il.id + ' ' + il.name + ': when ' + il.when.map(c => condText(tpl, c)).join(' AND ') + ', ' + acts.join('; ') + (il.latch ? ' (latched)' : '') + '.' + (il.step ? ' Active in step "' + il.step + '" only.' : '') + (il.after ? ' Active after step "' + il.after + '".' : '') + (il.before ? ' Not active from step "' + il.before + '" on.' : ''));
      if (il.noHold) L.push('     This is a protective action only; it does not hold the sequence. When it clears, the motor runs again only when a step asks for it.');
      L.push('     Reason: ' + il.why);
    });
    const offIL = tpl.ils.find(il => il.offLive && !cfg.disabled[il.id]), onIL = offIL && tpl.ils.find(il => il !== offIL && !cfg.disabled[il.id] && (il.on || []).some(o => offIL.offLive.includes(o)));
    if (offIL && onIL) L.push('   Where two interlocks act on the same output in opposite ways, close or stop wins (for example, ' + offIL.id + ' closing the ' + outName(tpl, offIL.offLive[0]).toLowerCase() + ' overrides ' + onIL.id + ' opening it).');
    L.push('');
    L.push('4. On any interlock that holds the sequence (all except protective actions), or on a step overrun, the sequence holds in its current step. On hold, ' + (tpl.holdOff || []).map(o => outName(tpl, o)).join(', ') + ' are closed or stopped; the other outputs of the step stay as they are. After the cause is cleared and the interlock reset, the operator resumes the sequence. Resuming restarts the step timer.');
    L.push('5. ' + tpl.safe);
    L.push('6. Abort: the operator can abort a running or held batch. All outputs go to their hold state and the sequence ends; the vessel is then dealt with by hand under a procedure.');
    return L.join('\n');
  }

  // ---------------- operator actions ----------------
  function start(run, logf, cfg) {
    if (!run.tpl.steps.length) { logf('bad', 'Start refused: the sequence has no steps.'); return false; }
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
    const act = run.tpl.ils.filter(il => !il.noHold && !cfg.disabled[il.id] && (run.latched[il.id] || (all(run.s, il.when) && (!il.step || run.tpl.steps[run.stepIx].name === il.step) && !(il.after && run.stepIx <= stepIndex(run.tpl, il.after)) && !(il.before && stepIndex(run.tpl, il.before) >= 0 && run.stepIx >= stepIndex(run.tpl, il.before)))));
    if (act.length) { logf('warn', 'Resume refused: ' + act.map(i => i.id).join(', ') + ' still active'); return; }
    run.state = 'running'; run.tStep = 0; run.resumed = (run.resumed || 0) + 1;
    logf('info', 'Sequence resumed at step ' + (run.stepIx + 1) + ' ' + run.tpl.steps[run.stepIx].name);
  }
  function confirm(run, logf) {
    if (run.state !== 'running' || !run.waiting) return false;
    run.ack = true; run.waiting = false; logf('ok', 'Operator confirmed: ' + run.tpl.steps[run.stepIx].ask);
    return true;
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
    run.faults = Object.create(null);
    if ('ES' in run.s) run.s.ES = 0;
    if ('EARTH' in run.s) run.s.EARTH = 1;
    if ('CW' in run.s) run.s.CW = 1;
    if ('N2S' in run.s) run.s.N2S = 1;
    logf('info', 'Faults cleared: plant back to normal. Reset the interlocks, then resume.');
  }
  // editable copy of a template (functions shared, data cloned)
  function copyTpl(t) { return Object.assign({}, t, { perm: JSON.parse(JSON.stringify(t.perm)), steps: JSON.parse(JSON.stringify(t.steps)), ils: JSON.parse(JSON.stringify(t.ils)) }); }

  // ---------------- logic review: what a reviewer would flag in this sequence ----------------
  function review(tpl, cfg) {
    const out = [], add = (lvl, txt) => out.push({ lvl, txt });
    const role = id => (tpl.outs.find(o => o.id === id) || {}).role;
    const live = tpl.ils.filter(il => !cfg.disabled[il.id]);
    const sname = (s, i) => 'Step ' + (i + 1) + ' "' + s.name + '"';
    const tVar = tpl.vars.find(v => v.id === 'T');
    if (!tpl.steps.length) { add('bad', 'The sequence has no steps. Add one.'); return out; }
    const seen = {}; tpl.steps.forEach(st => { if (seen[st.name]) add('warn', 'Two steps are called "' + st.name + '". Interlocks that refer to a step by name will act in both. Give each step its own name.'); seen[st.name] = 1; });
    if (!tpl.perm.length) add('warn', 'There are no start permissives. At least check that the emergency stop is reset and the vessel is in the state the first step expects.');
    if (!tpl.ils.some(il => il.when.some(c => c.v === 'ES'))) add('warn', 'No emergency stop interlock. Add one that puts every output in its loss-of-power state.');
    tpl.ils.forEach(il => { if (cfg.disabled[il.id]) add('warn', il.id + ' ' + il.name + ' is bypassed. On a plant, a bypass needs a permit, a time limit and an entry in the bypass register.'); });
    tpl.ils.forEach(il => { if (!(il.off || []).length && !(il.on || []).length && !(il.offLive || []).length && !(il.onIf || []).length) add('bad', il.id + ' ' + il.name + ' has no action: it trips but does nothing. Choose the outputs it closes or opens.'); });
    tpl.ils.forEach(il => { if (!il.latch && !il.noHold && il.when.some(c => ['T', 'TH', 'P', 'ES', 'O2', 'LS', 'LRS'].includes(c.v) || (tpl.vars.find(v => v.id === c.v) || {}).unit === '°C')) add('warn', il.id + ' ' + il.name + ' does not latch. Trips on temperature, pressure, oxygen, high-high level and the emergency stop should latch, so someone finds the cause before the batch carries on.'); });
    tpl.ils.forEach(il => ['step', 'after', 'before'].forEach(k => { if (il[k] && !tpl.steps.some(s => s.name === il[k])) add('bad', il.id + ' refers to step "' + il[k] + '", which no longer exists. ' + ({ step: 'It will never act.', after: 'It now acts from the first step.', before: 'It now acts to the end of the sequence.' })[k]); }));
    tpl.steps.forEach((s, i) => {
      const waits = s.until.length > 0;
      if (waits && !s.max) add('warn', sname(s, i) + ' waits for ' + s.until.map(c => condText(tpl, c)).join(' and ') + ' with no time limit. Add an overrun time, so a failed instrument holds the sequence instead of letting the step run for ever.');
      if (!waits && !s.time && !s.ask) add('info', sname(s, i) + ' moves on at once. That is fine for a line-up step; otherwise add a condition or a minimum time.');
      if (!s.on.length && s.tc == null && !s.ask) add('info', sname(s, i) + ' turns nothing on.');
      if (s.until.some(c => c.v === 'AG' || c.v === 'CW' || c.v === 'FCW') && !s.time) add('info', sname(s, i) + ' moves on as soon as the signal is seen. A minimum time of a minute or so lets it settle.');
      const outsOn = s.on.concat(s.tc != null && tpl.outs.some(x => x.id === 'HEAT') && !s.on.includes('HEAT') ? ['HEAT'] : []);
      if (s.on.some(o => role(o) === 'heat') && s.on.some(o => role(o) === 'cool')) add('bad', sname(s, i) + ' turns on heating and cooling together.');
      outsOn.forEach(o => {
        const r = role(o), stops = il => (il.off || []).includes(o) && (!il.step || il.step === s.name);
        if (r === 'heat' && tVar && !live.some(il => stops(il) && il.when.some(c => c.v === 'T' && (c.op === '>=' || c.op === '>'))))
          add('bad', sname(s, i) + ' heats with ' + outName(tpl, o) + ', but no interlock closes it on high temperature.');
        if ((r === 'feed' || r === 'reagent') && tpl.vars.some(v => v.id === 'LS') && !live.some(il => stops(il) && il.when.some(c => c.v === 'LS' || (c.v === 'L' && c.op.indexOf('>') === 0))))
          add('bad', sname(s, i) + ' feeds with ' + outName(tpl, o) + ', but no interlock closes it on high-high level.');
        if (r === 'reagent' && tpl.vars.some(v => v.id === 'AG') && !live.some(il => stops(il) && il.when.some(c => c.v === 'AG' && c.x === 0)))
          add('bad', sname(s, i) + ' doses reagent without an agitator interlock: if mixing stops, unreacted reagent builds up.');
        if (r === 'reagent' && tpl.vars.some(v => v.id === 'CW') && !live.some(il => stops(il) && il.when.some(c => c.v === 'CW' && c.x === 0)))
          add('warn', sname(s, i) + ' doses reagent with no interlock on loss of cooling water. Dosing should stop as soon as cooling is lost.');
        if (r === 'reagent' && tpl.vars.some(v => v.id === 'AG') && !tpl.steps.slice(0, i + 1).some(x => x.until.some(c => c.v === 'AG' && c.x === 1)))
          add('warn', sname(s, i) + ' doses before any step has checked the agitator run feedback.');
        if (r === 'take' && tpl.vars.some(v => v.id === 'LRS') && !live.some(il => stops(il) && il.when.some(c => c.v === 'LRS')))
          add('bad', sname(s, i) + ' sends distillate to the receiver, but nothing closes the take-off on a high-high receiver level.');
        if (r === 'heat' && tpl.outs.some(x => x.role === 'cond') && !s.on.some(x => role(x) === 'cond'))
          add('bad', sname(s, i) + ' heats the still without condenser water on.');
      });
    });
    // charge before inerting
    if (tpl.vars.some(v => v.id === 'O2')) {
      const inert = tpl.steps.findIndex(s => s.until.some(c => c.v === 'O2'));
      const feed = tpl.steps.findIndex(s => s.on.some(o => role(o) === 'feed' || role(o) === 'reagent'));
      if (feed >= 0 && (inert < 0 || feed < inert)) add('bad', sname(tpl.steps[feed], feed) + ' charges before the vessel has been inerted. Put an inerting step that waits for low oxygen first.');
      const inS = tpl.steps[inert];
      const o2il = live.find(il => il.when.some(c => c.v === 'O2'));
      if (inS && o2il) { const a = inS.until.find(c => c.v === 'O2').x, b = o2il.when.find(c => c.v === 'O2').x; if (a >= b) add('bad', 'Inerting stops at ' + a + ' % oxygen but ' + o2il.id + ' trips at ' + b + ' %. Inert to well below the trip setting.'); }
    }
    // trip settings inside the normal operating range (only in the steps where the interlock is active)
    const idx = n => tpl.steps.findIndex(x => x.name === n);
    const inWin = (il, i) => !(il.step && tpl.steps[i].name !== il.step) && !(il.after && i <= idx(il.after)) && !(il.before && idx(il.before) >= 0 && i >= idx(il.before));
    const said = {};
    live.filter(il => !il.noHold).forEach(il => il.when.forEach(c => {
      const v = tpl.vars.find(x => x.id === c.v); if (!v || v.d) return;
      let carried = null;                                   // the value an earlier step left behind, for single-condition trips
      tpl.steps.forEach((s, i) => {
        const own = s.until.filter(u => u.v === c.v).map(u => u.x).concat(c.v === 'T' && s.tc != null ? [s.tc] : []);
        const fromEarlier = !own.length;
        const tgt = own.length ? own : (carried != null && il.when.length === 1 ? [carried] : []);
        if (own.length) carried = own[own.length - 1];
        if (!inWin(il, i) || said[il.id + c.v] === 2) return;
        const hi = c.op === '>=' || c.op === '>';
        const where = x => fromEarlier ? sname(s, i) + ' starts at about ' + x + ' ' + v.unit + ', where an earlier step left it' : sname(s, i) + ' runs to ' + x + ' ' + v.unit;
        tgt.forEach(x => {
          if (said[il.id + c.v] === 2) return;
          if (hi ? x >= c.x : x <= c.x) { said[il.id + c.v] = 2; add('bad', il.id + ' trips at ' + condText(tpl, c) + ', but ' + where(x) + '. It will trip in every batch.'); }
          else if (!said[il.id + c.v] && Math.abs(x - c.x) < 0.03 * (v.max - v.min)) { said[il.id + c.v] = 1; add('warn', il.id + ' trips at ' + condText(tpl, c) + ', only ' + +Math.abs(x - c.x).toFixed(2) + ' ' + v.unit + ' away: ' + where(x) + '. Normal overshoot may trip it.'); }
        });
      });
    }));
    // same transmitter for the sequence and its high-high protection
    live.forEach(il => il.when.forEach(c => {
      if (c.v === 'L' && (c.op === '>=' || c.op === '>') && (il.off || []).some(o => ['feed', 'reagent'].includes(role(o))) && tpl.steps.some(s => s.until.some(u => u.v === 'L')))
        add('warn', il.id + ' uses the same level transmitter as the sequence. If it sticks, neither sees the level rise. Use an independent high-high level switch.');
    }));
    if (!out.length) add('ok', 'No problems found in the logic. Now prove each interlock by injecting faults.');
    const rank = { bad: 0, warn: 1, info: 2, ok: 3 };
    return out.sort((a, b) => rank[a.lvl] - rank[b.lvl]);
  }

  window.PCE_LOGIC = { TEMPLATES, newRun, tick, permOk, narrative, condText, outName, all, ok, start, resetIL, resume, abort, confirm, injectFault, clearFaults, copyTpl, review, stepIndex };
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
  let key = 'reactor', tpl, run, cfg, events, hist, timer = null, speed = 150, tab = 'nar', lastState = '', lastStep = -2, draftIL = { off: [], on: [] }, delArm = false, openSteps = {};
  const provenBy = Object.create(null);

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
  CH.cryst = [
    { id: 'clean', t: 'Run a crystallisation from start to finish without a single hold', ok: r => r.state === 'done' && !r.holds },
    { id: 'seed', t: 'Answer the operator prompt and seed the batch', ok: r => r.acks },
    { id: 'il5', t: 'Trip the agitator during the slurry transfer and watch IL5 stop the pump', ok: r => r.proven.IL5 },
    { id: 'rec', t: 'Recover a held batch: clear the fault, reset, resume and finish', ok: r => r.state === 'done' && r.resumed },
    { id: 'all', t: 'Prove all seven interlocks', ok: r => tplOf(r).ils.every(i => r.proven[i.id]) }
  ];
  CH.distil = [
    { id: 'clean', t: 'Distil a batch from start to finish without a single hold', ok: r => r.state === 'done' && !r.holds },
    { id: 'il1', t: 'Fail the cooling water while boiling and watch IL1 shut the steam', ok: r => r.proven.IL1 },
    { id: 'dry', t: 'Stick the head temperature sensor and find out which protection stops the still boiling down', ok: r => r.proven.IL3 || r.proven.IL4 },
    { id: 'rec', t: 'Recover a held batch and finish it', ok: r => r.state === 'done' && r.resumed },
    { id: 'all', t: 'Prove all seven interlocks', ok: r => tplOf(r).ils.every(i => r.proven[i.id]) }
  ];
  CH.mine = [
    { id: 'clean', t: 'Run your sequence from start to finish without a single hold', ok: r => r.state === 'done' && !r.holds },
    { id: 'review', t: 'Clear every problem in the logic review', ok: r => !L.review(r.tpl, cfg).some(x => x.lvl === 'bad') },
    { id: 'rec', t: 'Recover a held batch and finish it', ok: r => r.state === 'done' && r.resumed },
    { id: 'all', t: 'Prove every interlock in your sequence', ok: r => r.tpl.ils.length > 0 && r.tpl.ils.every(i => r.proven[i.id]) }
  ];
  const chKey = () => key.indexOf('my:') === 0 ? 'mine' : key;
  const tplOf = r => r.tpl;
  // ---- saved sequences (this browser only) ----
  let mine = Object.create(null);
  try { const raw = JSON.parse(localStorage.getItem('pcme-logic-my') || '{}') || {}; Object.keys(raw).forEach(k => { if (raw[k] && typeof raw[k] === 'object') mine[k] = raw[k]; }); } catch (e) { mine = Object.create(null); }
  function saveMine() { try { localStorage.setItem('pcme-logic-my', JSON.stringify(mine)); return true; } catch (e) { return false; } }
  const BASES = { reactor: 'Reactor batch', cryst: 'Cooling crystallisation', distil: 'Batch distillation', tanker: 'Tanker unloading' };
  function loadTpl(k) {
    if (k.indexOf('my:') === 0) {
      const m = mine[k.slice(3)]; if (!m || !L.TEMPLATES[m.base]) return L.copyTpl(L.TEMPLATES.reactor);
      return Object.assign(L.copyTpl(L.TEMPLATES[m.base]), { name: m.name, perm: JSON.parse(JSON.stringify(m.perm)), steps: JSON.parse(JSON.stringify(m.steps)), ils: JSON.parse(JSON.stringify(m.ils)), base: m.base });
    }
    return Object.assign(L.copyTpl(L.TEMPLATES[k]), { base: k });
  }
  function tplOptions() {
    return Object.keys(BASES).map(k => '<option value="' + k + '">' + BASES[k] + ' (' + L.TEMPLATES[k].steps.length + ' steps)</option>').join('') +
      (Object.keys(mine).length ? '<optgroup label="My sequences">' + Object.keys(mine).sort().map(n => '<option value="my:' + esc(n) + '">' + esc(n) + '</option>').join('') + '</optgroup>' : '');
  }
  let done = {};
  try { done = JSON.parse(localStorage.getItem('pcme-logic-ch') || '{}') || {}; } catch (e) { done = {}; }
  function saveDone() { try { localStorage.setItem('pcme-logic-ch', JSON.stringify(done)); } catch (e) { /* storage off */ } }

  root.innerHTML =
    '<div class="ls-bar">' +
      '<label>Sequence<select id="ls-tpl">' + tplOptions() + '</select></label>' +
      '<button type="button" class="btn btn-primary" id="ls-start">Start sequence</button>' +
      '<button type="button" class="btn btn-outline" id="ls-pause">Pause</button>' +
      '<button type="button" class="btn btn-outline" id="ls-step">+1 min</button>' +
      '<label>Speed<select id="ls-speed"><option value="400">Slow</option><option value="150" selected>Normal</option><option value="40">Fast</option></select></label>' +
      '<button type="button" class="btn btn-outline" id="ls-reset">Reset interlocks</button>' +
      '<button type="button" class="btn btn-outline" id="ls-resume">Resume</button>' +
      '<button type="button" class="btn btn-outline" id="ls-ack">Operator: confirm</button>' +
      '<button type="button" class="btn btn-outline" id="ls-abort">Abort batch</button>' +
      '<button type="button" class="btn btn-outline" id="ls-new">New batch</button>' +
    '</div>' +
    '<p class="ls-state" id="ls-state"></p><p class="ls-sr" id="ls-live" role="status" aria-live="polite"></p>' +
    '<section class="ls-box ls-coach"><h2>What to do next</h2><div id="ls-next"></div><details id="ls-revd"><summary id="ls-revs"></summary><ul class="ls-rev" id="ls-rev"></ul></details></section>' +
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
    '<section class="ls-box"><h2>Interlock test record <span id="ls-proven"></span></h2><div class="ls-scroll"><table class="ls-tab" id="ls-ils"></table></div></section>' +
    '<figure class="ls-box ls-fig"><figcaption>Trend (each line as % of its range)</figcaption><svg class="ls-svg" id="ls-chart" role="img" aria-label="Trend of process values"></svg><div class="ls-leg" id="ls-leg"></div></figure>' +
    '<div class="ls-low">' +
      '<section class="ls-box"><h2>Event log</h2><ul class="ls-log" id="ls-log"></ul></section>' +
      '<section class="ls-box ls-ch"><h2>Challenges <span id="ls-chn"></span></h2><ol id="ls-chl"></ol></section>' +
    '</div>' +
    '<section class="ls-box ls-ed" id="ls-ed"><h2>Build your own sequence</h2><p class="ls-hint">Start from the template closest to your process, then change it: rename, add, move or delete steps, choose what each step turns on and what it waits for, and add your own permissives and interlocks. The coach above reviews the logic as you go. Save it in this browser or export it as a file to share. Editing is locked while a batch is running.</p>' +
      '<p class="ls-hint ls-edmsg" id="ls-edmsg" role="status"></p>' +
      '<fieldset id="ls-edfs"><legend class="ls-sr">Sequence editor</legend>' +
      '<h3>Start permissives</h3><div id="ls-edperm"></div>' +
      '<h3>Steps</h3><div id="ls-edsteps"></div><button type="button" class="btn btn-outline" id="ls-sadd">Add a step</button>' +
      '<h3>Interlocks</h3><div id="ls-edils"></div>' +
      '</fieldset>' +
      '<h3>My sequences</h3><div class="ls-my"><label>Name<input type="text" id="ls-myname" maxlength="40" placeholder="e.g. Hydrogenation, vessel R-101"></label><button type="button" class="btn btn-outline" id="ls-mysave">Save in this browser</button><button type="button" class="btn btn-outline" id="ls-myexp">Export (.json)</button><label class="btn btn-outline ls-file">Import (.json)<input type="file" id="ls-myimp" accept=".json,application/json"></label><button type="button" class="btn btn-outline" id="ls-mydel">Delete this saved sequence</button></div><p class="ls-hint" id="ls-mymsg" role="status"></p>' +
    '</section>' +
    '<section class="ls-box ls-docs"><div class="ls-tabs" role="tablist" aria-label="Documents">' +
      '<button type="button" role="tab" id="ls-tb-nar" data-t="nar" aria-selected="true" aria-controls="ls-doc">Control narrative</button>' +
      '<button type="button" role="tab" id="ls-tb-ce" data-t="ce" aria-selected="false" aria-controls="ls-doc" tabindex="-1">Cause and effect matrix</button>' +
      '<button type="button" role="tab" id="ls-tb-sfc" data-t="sfc" aria-selected="false" aria-controls="ls-doc" tabindex="-1">Sequence chart (SFC)</button>' +
    '</div><div id="ls-doc" role="tabpanel" aria-labelledby="ls-tb-nar"></div><div class="ls-dl"><button type="button" class="btn btn-outline btn-sm" id="ls-copy">Copy narrative</button><button type="button" class="btn btn-outline btn-sm" id="ls-dlt">Download narrative (.txt)</button><button type="button" class="btn btn-outline btn-sm" id="ls-dlc">Download C&amp;E matrix (.csv)</button></div></section>';

  function logf(level, msg) { events.push([run.t, level, msg]); }
  function newBatch(keepEdits) {
    stop();
    if (!keepEdits || !tpl) { tpl = loadTpl(key); cfg = { disabled: Object.create(null) }; draftIL = { off: [], on: [] }; openSteps = {}; $('#ls-myname').value = key.indexOf('my:') === 0 ? key.slice(3) : ''; }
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
    const st = run.state, cur = tpl.steps[Math.max(0, run.stepIx)] || { name: '' };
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
    if (full) { ilTable(); editor(); } else ilStatus();
    coach();
    challenges();
    $('#ls-log').innerHTML = events.slice().reverse().map(e => '<li class="' + e[1] + '"><time>' + hm(e[0]) + '</time> ' + esc(e[2]) + '</li>').join('') || '<li>Nothing yet. Press Start sequence.</li>';
    mimic(); chart();
    if (full) doc();
    $('#ls-start').disabled = st !== 'idle' || !tpl.steps.length;
    $('#ls-resume').disabled = st !== 'held';
    $('#ls-abort').disabled = st !== 'held' && st !== 'running';
    $('#ls-pause').disabled = $('#ls-step').disabled = st !== 'running' && st !== 'held';
    $('#ls-ack').disabled = !(st === 'running' && run.waiting); $('#ls-ack').classList.toggle('ls-wait', st === 'running' && !!run.waiting);
    $('#ls-mydel').disabled = key.indexOf('my:') !== 0;
    if (!full) $('#ls-edfs').disabled = !editable();
  }
  const editable = () => run.state === 'idle' || run.state === 'done' || run.state === 'aborted';
  const vOf = id => tpl.vars.find(v => v.id === id) || { name: id, unit: '' };
  // ---- coach: what to do next, and the logic review ----
  function holders() { return tpl.ils.filter(il => !il.noHold && !cfg.disabled[il.id] && (run.latched[il.id] || ((run.liveOn || {})[il.id] && L.all(run.s, il.when)))); }
  function nextIL() { return tpl.ils.find(il => !cfg.disabled[il.id] && !run.proven[il.id]); }
  function allProvenText() {
    const byp = tpl.ils.filter(il => cfg.disabled[il.id] && !run.proven[il.id]);
    return byp.length ? 'Every interlock in service is proven. ' + byp.map(il => il.id).join(', ') + (byp.length > 1 ? ' are' : ' is') + ' bypassed and not proven: put ' + (byp.length > 1 ? 'them' : 'it') + ' back in service and prove ' + (byp.length > 1 ? 'them' : 'it') + ' before you call the test complete.' : 'Every interlock is proven.';
  }
  function ilTip(il) { return il.hint || ('Inject a fault that makes ' + il.when.map(c => L.condText(tpl, c)).join(' and ') + ' true, or move its setting so the batch reaches it.'); }
  function coach() {
    const st = run.state, rev = L.review(tpl, cfg), nb = rev.filter(x => x.lvl === 'bad').length, nw = rev.filter(x => x.lvl === 'warn').length;
    const faults = Object.keys(run.faults).map(id => (tpl.faults.find(f => f.id === id) || { name: id }).name);
    const nx = nextIL();
    let h = '';
    if (st === 'idle') {
      const bad = L.permOk(run).filter(p => !p.ok);
      const trip = tpl.ils.filter(il => run.latched[il.id] || (!cfg.disabled[il.id] && !il.step && !il.after && L.all(run.s, il.when)));
      if (trip.length && !bad.length) h = '<p><b>Start is blocked by ' + esc(trip.map(il => il.id + ' ' + il.name).join(', ')) + '.</b> Its trip condition is true before the batch has begun. Make it act in one step only, or change its setting.</p>';
      else if (bad.length) h = '<p><b>Start is blocked.</b> Not met: ' + esc(bad.map(p => L.condText(tpl, p.c)).join('; ')) + '. ' + (faults.length ? 'Clear the faults first.' : 'Change the permissive in the editor below if your process allows it.') + '</p>';
      else if (nb) h = '<p><b>The logic review found ' + nb + ' problem' + (nb > 1 ? 's' : '') + '.</b> Open the review below. You can still press Start to see what happens with the logic as it is.</p>';
      else h = '<p><b>Press Start sequence.</b> Watch the active step, the output lamps and the plant. ' + (nx ? 'When you are ready, prove ' + esc(nx.id) + ' ' + esc(nx.name) + ': ' + esc(ilTip(nx)) : '') + '</p>';
    } else if (st === 'running') {
      if (run.waiting) h = '<p><b>The sequence is waiting for you.</b> ' + esc(tpl.steps[run.stepIx].ask) + ' Press <b>Operator: confirm</b>.</p>';
      else if (faults.length) h = '<p><b>Fault in: ' + esc(faults.join(', ')) + '.</b> Watch which interlock acts, or whether the step runs past its time limit. If nothing acts, ask yourself whether it should.</p>';
      else if (nx) h = '<p><b>Next interlock to prove: ' + esc(nx.id) + ' ' + esc(nx.name) + '.</b> ' + esc(ilTip(nx)) + '</p>';
      else h = '<p><b>' + esc(allProvenText()) + '</b> Let this batch finish, then take the narrative and the cause and effect matrix, or edit the sequence to match your own process.</p>';
    } else if (st === 'held') {
      const hs = holders();
      if (!hs.length && run.heldBy === 'il') h = '<p><b>All interlocks are reset.</b> Press <b>Resume</b> to carry on from step ' + (run.stepIx + 1) + '.</p>';
      else if (!hs.length) h = '<p><b>Held on a step time limit.</b> Something did not happen: look at the process values for a stuck reading or a value that is not moving. Clear the fault, then press <b>Resume</b>. If the step cannot finish, <b>Abort batch</b>.</p>';
      else h = '<ul>' + hs.map(il => {
        const now = L.all(run.s, il.when);
        const rcv = il.when.some(c => c.v === 'LRS');
        if (now && rcv && !faults.length) return '<li><b>' + esc(il.id) + ' ' + esc(il.name) + '</b>: the receiver will not empty by itself. On a plant you would pump it out and resume; this simulator has no receiver pump, so <b>Abort batch</b>.</li>';
        const stuck = il.when.some(c => c.v === 'LS' || c.v === 'LRS' || (c.v === 'L' && (c.op === '<=' || c.op === '<')));
        if (now && faults.length) return '<li><b>' + esc(il.id) + ' ' + esc(il.name) + '</b>: its cause is still there. Press <b>Clear faults</b> first.' + (stuck ? ' The level will not change by itself, so you will then need to <b>Abort batch</b>.' : '') + '</li>';
        if (now) return '<li><b>' + esc(il.id) + ' ' + esc(il.name) + '</b>: ' + esc(il.when.map(c => L.condText(tpl, c)).join(' and ')) + ' is still true. ' + (stuck ? 'The level will not change by itself: <b>Abort batch</b> and deal with the vessel under a procedure.' : 'Wait for it to clear, then reset. If it cannot clear by itself, <b>Abort batch</b>.') + '</li>';
        return '<li><b>' + esc(il.id) + ' ' + esc(il.name) + '</b>: the cause has gone. Press <b>Reset interlocks</b>, then <b>Resume</b>.</li>';
      }).join('') + '</ul>';
    } else if (st === 'done') {
      h = '<p><b>' + (run.holds ? 'Batch finished after ' + run.holds + ' hold' + (run.holds > 1 ? 's' : '') : 'Clean batch') + ' in ' + run.t + ' min.</b> ' + (nx ? 'Press New batch, then prove ' + esc(nx.id) + ' ' + esc(nx.name) + ': ' + esc(ilTip(nx)) : esc(allProvenText()) + ' Download the narrative and the matrix, or build your own sequence below.') + '</p>';
    } else h = '<p><b>Batch aborted.</b> Press New batch to start again. On a plant, the vessel would now be made safe by hand under a written procedure.</p>';
    $('#ls-next').innerHTML = h;
    $('#ls-revs').innerHTML = 'Logic review: ' + (nb ? '<span class="bad">' + nb + ' problem' + (nb > 1 ? 's' : '') + '</span>' : '<span class="ok">no problems</span>') + (nw ? ', <span class="warn">' + nw + ' warning' + (nw > 1 ? 's' : '') + '</span>' : '');
    $('#ls-rev').innerHTML = rev.map(x => '<li class="' + x.lvl + '">' + esc(x.txt) + '</li>').join('');
  }
  // ---- editor ----
  function condEd(c, attrs, lab) {
    if (!c) return '';
    const v = vOf(c.v);
    if (v.d) return '<select ' + attrs + ' aria-label="' + esc(lab) + '"><option value="1"' + (c.x ? ' selected' : '') + '>yes</option><option value="0"' + (c.x ? '' : ' selected') + '>no</option></select>';
    return '<input type="number" step="any" inputmode="decimal" ' + attrs + ' value="' + c.x + '" aria-label="' + esc(lab) + '"> ' + esc(v.unit);
  }
  const varSel = (sel, attrs, none) => '<select ' + attrs + '>' + (none ? '<option value="">(no condition)</option>' : '') + tpl.vars.map(v => '<option value="' + v.id + '"' + (sel === v.id ? ' selected' : '') + '>' + esc(v.name) + '</option>').join('') + '</select>';
  const opSel = (c, attrs) => vOf(c.v).d ? '<span class="ls-eq">is</span>' : '<select ' + attrs + '>' + ['>=', '<=', '>', '<'].map(o => '<option value="' + o + '"' + (c.op === o ? ' selected' : '') + '>' + OPS[o] + '</option>').join('') + '</select>';
  const chips = (list, attr, i) => tpl.outs.map(o => '<button type="button" class="ls-och' + (list.includes(o.id) ? ' on' : '') + '" ' + attr + '="' + (i != null ? i + '|' : '') + o.id + '" aria-pressed="' + list.includes(o.id) + '">' + esc(o.name) + '</button>').join('');
  function editor() {
    const canTc = tpl.vars.some(v => v.id === 'T') && tpl.outs.some(o => o.id === 'HEAT') && tpl.outs.some(o => o.id === 'COOL');
    $('#ls-edfs').disabled = !editable();
    $('#ls-edperm').innerHTML = '<ul class="ls-edl">' + tpl.perm.map((c, i) => '<li>' + esc(L.condText(tpl, c)) + ' <button type="button" class="ls-x" data-pdel="' + i + '">Remove</button></li>').join('') + '</ul>' +
      '<div class="ls-add">' + varSel('ES', 'id="ls-pv" aria-label="Permissive: variable"') + '<select id="ls-po" aria-label="Permissive: comparison">' + ['=', '>=', '<='].map(o => '<option value="' + o + '">' + (o === '=' ? 'is' : OPS[o]) + '</option>').join('') + '</select><input id="ls-px" type="number" step="any" value="0" aria-label="Permissive: value (for yes/no signals 1 = yes, 0 = no)"><button type="button" class="btn btn-outline" id="ls-padd">Add permissive</button></div><p class="ls-hint">For yes/no signals use 1 for yes and 0 for no, with “is”.</p>';
    $('#ls-edsteps').innerHTML = tpl.steps.map((st, i) => {
      const c = st.until[0];
      const sum = (st.on.join(', ') || 'nothing on') + (st.tc != null ? ', TC ' + st.tc + ' °C' : '') + ' → ' + ([].concat(st.until.map(x => L.condText(tpl, x)), st.time ? ['at least ' + st.time + ' min'] : [], st.ask ? ['operator confirms'] : []).join(' and ') || 'moves on at once');
      return '<details class="ls-sc" data-si="' + i + '"' + (openSteps[i] ? ' open' : '') + '><summary><b>' + (i + 1) + '</b> ' + esc(st.name) + '<span>' + esc(sum) + '</span></summary><div class="ls-scb"><div class="ls-sch"><input type="text" data-sname="' + i + '" value="' + esc(st.name) + '" maxlength="40" aria-label="Name of step ' + (i + 1) + '">' +
        '<button type="button" class="ls-x" data-sup="' + i + '" aria-label="Move step ' + (i + 1) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="ls-x" data-sdn="' + i + '" aria-label="Move step ' + (i + 1) + ' down"' + (i < tpl.steps.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="ls-x" data-sdel="' + i + '" aria-label="Delete step ' + (i + 1) + '">Delete</button></div>' +
        '<div class="ls-row"><span class="ls-k">Turns on</span><div class="ls-chips2">' + chips(st.on, 'data-sout', i) + '</div></div>' +
        '<div class="ls-row"><span class="ls-k">Moves on when</span>' + varSel(c ? c.v : '', 'data-scv="' + i + '" aria-label="Transition signal for step ' + (i + 1) + '"', true) + (c ? opSel(c, 'data-sco="' + i + '" aria-label="Comparison for step ' + (i + 1) + '"') + condEd(c, 'data-st="' + i + '" data-j="0"', 'Transition value for step ' + (i + 1)) : '') +
        '<label class="ls-in">and at least <input type="number" min="0" step="1" data-tm="' + i + '" value="' + (st.time || 0) + '" aria-label="Minimum time for step ' + (i + 1) + '"> min</label></div>' +
        '<div class="ls-row"><label class="ls-in">Time limit <input type="number" min="0" step="1" data-mx="' + i + '" value="' + (st.max || 0) + '" aria-label="Overrun time for step ' + (i + 1) + ' (0 = none)"> min <small>(0 = none)</small></label>' +
        (canTc ? '<label class="ls-in">Temperature control <input type="number" step="any" data-stc="' + i + '" value="' + (st.tc != null ? st.tc : '') + '" placeholder="off" aria-label="Temperature control set point for step ' + (i + 1) + '"> °C</label>' : '') +
        '<label class="ls-in ls-wide">Operator prompt <input type="text" data-sask="' + i + '" value="' + esc(st.ask || '') + '" maxlength="120" placeholder="none: the step moves on by itself" aria-label="Operator confirmation for step ' + (i + 1) + '"></label></div></div></details>';
    }).join('');
    const scope = '<select id="ls-iscope" aria-label="New interlock: active in"><option value="">all steps</option>' + tpl.steps.map(st => '<option value="' + esc(st.name) + '">step: ' + esc(st.name) + '</option>').join('') + '</select>';
    $('#ls-edils').innerHTML = '<ul class="ls-edl">' + tpl.ils.map((il, i) => '<li><b>' + esc(il.id) + '</b> ' + esc(il.name) + ' <small>(' + esc(il.when.map(c => L.condText(tpl, c)).join(' and ')) + ')</small> <button type="button" class="ls-x" data-idel="' + i + '">Remove</button></li>').join('') + '</ul>' +
      '<div class="ls-newil"><h4>Add an interlock</h4><div class="ls-add"><label class="ls-in ls-wide">Name <input type="text" id="ls-iname" maxlength="40" placeholder="e.g. High-high jacket temperature"></label></div>' +
      '<div class="ls-add"><span class="ls-k">Trips when</span>' + varSel('T', 'id="ls-iv" aria-label="New interlock: signal"') + '<select id="ls-io" aria-label="New interlock: comparison">' + ['>=', '<=', '>', '<', '='].map(o => '<option value="' + o + '">' + (o === '=' ? 'is' : OPS[o]) + '</option>').join('') + '</select><input id="ls-ix" type="number" step="any" value="0" aria-label="New interlock: setting (for yes/no signals 1 = yes, 0 = no)"></div>' +
      '<div class="ls-row"><span class="ls-k">Closes or stops</span><div class="ls-chips2">' + chips(draftIL.off, 'data-iaoff') + '</div></div>' +
      '<div class="ls-row"><span class="ls-k">Opens or starts</span><div class="ls-chips2">' + chips(draftIL.on, 'data-iaon') + '</div></div>' +
      '<div class="ls-add"><label class="ls-in"><input type="checkbox" id="ls-ilatch" checked> Latched</label><label class="ls-in">Active in ' + scope + '</label><button type="button" class="btn btn-outline" id="ls-iadd">Add interlock</button></div></div>';
  }
  function keepFocus(fn) {
    const a = document.activeElement; let sel = null;
    if (a && root.contains(a)) {
      if (a.id) sel = '#' + CSS.escape(a.id);
      else { const k = Object.keys(a.dataset)[0]; if (k) sel = '[data-' + k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()) + '="' + CSS.escape(a.dataset[k]) + '"]'; }
    }
    fn();
    if (sel) { const n = root.querySelector(sel); if (n && !n.disabled) n.focus(); }
  }
  function edited(msg) {
    keepFocus(() => {
      if (run.state !== 'idle') newBatch(true);
      if (msg) logf('info', msg);
      draw(true);
    });
  }
  const edMsg = m => { $('#ls-edmsg').textContent = m; };
  function challenges() {
    const ck = chKey() === 'mine' ? key : chKey(), list = CH[chKey()], got = done[ck] = done[ck] || {};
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
      '<rect x="130" y="' + ly.toFixed(1) + '" width="120" height="' + (vy1 - ly).toFixed(1) + '" class="ls-liq' + (tpl.mimic === 'reactor' && s.T > 70 ? ' hot' : '') + '" clip-path="url(#ls-clip)"/>';
    if (tpl.mimic === 'still') { $('#ls-mim').innerHTML = still(); return; }
    if (tpl.mimic === 'reactor') {
      g += '<rect x="122" y="120" width="8" height="120" class="ls-jkt' + (o.HEAT || f.heat ? ' heat' : o.COOL && s.CW ? ' cool' : '') + '"/><rect x="250" y="120" width="8" height="120" class="ls-jkt' + (o.HEAT || f.heat ? ' heat' : o.COOL && s.CW ? ' cool' : '') + '"/>';
      [['N2', 140, 'N₂'], ['VENT', 162, 'Vent'], ['SOLV', 218, tpl.outs.some(x => x.id === 'DOSE') ? 'Solvent' : 'Charge'], ['DOSE', 240, 'Reagent']].filter(a => tpl.outs.some(x => x.id === a[0])).forEach(([id, x, t], k) => {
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
  function still() {
    const o = run.outs, s = run.s, f = run.faults, lv = Math.max(0, Math.min(100, s.Ltrue)), lr = Math.max(0, Math.min(100, s.LR));
    const y0 = 150, y1 = 260, ly = y1 - (y1 - y0) * lv / 100, ry0 = 170, ry1 = 255, lry = ry1 - (ry1 - ry0) * lr / 100;
    const jk = o.HEAT || f.heat ? ' heat' : o.COOL && s.CW ? ' cool' : '';
    const boiling = s.Ltrue > 1 && s.THtrue > 40 && (o.HEAT || f.heat);
    let g = '<rect x="32" y="190" width="8" height="66" class="ls-jkt' + jk + '"/><rect x="160" y="190" width="8" height="66" class="ls-jkt' + jk + '"/>' +
      '<rect x="40" y="' + y0 + '" width="120" height="' + (y1 - y0) + '" rx="18" class="ls-ves"/><clipPath id="ls-clip2"><rect x="41" y="' + y0 + '" width="118" height="' + (y1 - y0) + '" rx="17"/></clipPath>' +
      '<rect x="40" y="' + ly.toFixed(1) + '" width="120" height="' + (y1 - ly).toFixed(1) + '" class="ls-liq' + (s.T > 90 ? ' hot' : '') + '" clip-path="url(#ls-clip2)"/>' +
      '<rect x="88" y="44" width="24" height="106" class="ls-col"/>' + [60, 76, 92, 108, 124, 140].map(y => '<line x1="88" x2="112" y1="' + y + '" y2="' + y + '" class="ls-tray"/>').join('');
    const cdw = o.CDW && s.CW && !f.cdw;
    g += line('M100 44 V30 H222', boiling) + '<rect x="222" y="22" width="70" height="20" rx="8" class="ls-cond' + (cdw ? ' on' : '') + '"/>' + lab(257, 16, 'Condenser', 'middle');
    g += line('M200 56 H222', cdw) + VALVE(208, 56, o.CDW && !f.cdw) + lab(196, 70, 'Water' + (s.CW ? '' : ' lost') + (f.cdw ? ' valve shut' : ''), 'end');
    g += line('M282 42 V92 H112', boiling && cdw && !o.TAKE) + lab(196, 86, 'Reflux', 'middle');
    g += line('M282 92 H320 V' + ry0, o.TAKE && boiling) + VALVE(320, 120, o.TAKE, true) + lab(314, 112, 'Take-off', 'end');
    g += '<rect x="280" y="' + ry0 + '" width="80" height="' + (ry1 - ry0) + '" rx="12" class="ls-ves"/><rect x="280" y="' + lry.toFixed(1) + '" width="80" height="' + (ry1 - lry).toFixed(1) + '" class="ls-liq" rx="6"/>' + lab(320, 270, 'Receiver ' + lr.toFixed(0) + ' %', 'middle');
    g += line('M60 104 V' + y0, o.FEED) + VALVE(60, 124, o.FEED, true) + lab(60, 98, 'Feed', 'middle');
    g += line('M100 260 V288 H200', o.BOT) + VALVE(100, 274, o.BOT, true) + lab(206, 291, 'Residue', 'start');
    g += lab(176, 150, 'Still ' + s.T.toFixed(0) + ' °C', 'start') + lab(176, 168, 'Head ' + s.TH.toFixed(0) + ' °C', 'start') + lab(176, 186, 'P ' + s.P.toFixed(2) + ' bar g', 'start') + lab(176, 204, 'Level ' + lv.toFixed(0) + ' %', 'start');
    if (f.tstuck) g += '<text x="176" y="222" class="ls-ml ls-mbad">Head TT stuck</text>';
    if (run.state === 'held' || run.state === 'aborted') g += '<text x="100" y="215" text-anchor="middle" class="ls-mheld">' + (run.state === 'held' ? 'HELD' : 'ABORTED') + '</text>';
    return g;
  }
  function ilTable() {
    $('#ls-ils').innerHTML = '<thead><tr><th>On</th><th>Interlock</th><th>Status</th><th>Trips when</th><th>Action</th></tr></thead><tbody>' + tpl.ils.map((il, k) => {
      const c = il.when[0], v = tpl.vars.find(x => x.id === c.v);
      const more = il.when.slice(1).map(x => ' and ' + esc(L.condText(tpl, x))).join('');
      const cond = v.d ? esc(L.condText(tpl, c)) : esc(v.name) + ' ' + OPS[c.op] + ' <input type="number" step="any" inputmode="decimal" data-il="' + k + '" value="' + c.x + '" aria-label="Trip setting for ' + esc(il.name) + '"> ' + esc(v.unit);
      const act = [(il.off || []).length ? 'Off: ' + il.off.map(o => L.outName(tpl, o)).join(', ') : '', (il.offLive || []).length ? 'Off until well below the trip: ' + il.offLive.map(o => L.outName(tpl, o)).join(', ') : '', (il.on || []).length ? 'On: ' + il.on.map(o => L.outName(tpl, o)).join(', ') : '', (il.onIf || []).length ? 'On if nitrogen normal: ' + il.onIf.map(x => L.outName(tpl, x.o)).join(', ') : ''].filter(Boolean).join('. ');
      return '<tr><td><label class="ls-cb"><input type="checkbox" data-en="' + esc(il.id) + '"' + (cfg.disabled[il.id] ? '' : ' checked') + ' aria-label="Interlock ' + esc(il.id) + ' in service"></label></td><td><b>' + esc(il.id) + '</b> ' + esc(il.name) + (il.latch ? '' : ' <small>(not latched)</small>') + (il.step ? ' <small>(in step ' + esc(il.step) + ')</small>' : '') + '</td><td id="ls-st-' + esc(il.id) + '"></td><td>' + cond + more + '</td><td class="ls-act">' + esc(act) + '</td></tr>';
    }).join('') + '</tbody>';
    ilStatus();
  }
  function ilStatus() {
    tpl.ils.forEach(il => {
      const td = document.getElementById('ls-st-' + il.id); if (!td) return;
      const s = cfg.disabled[il.id] ? ['off', 'Bypassed'] : run.latched[il.id] ? ['bad', 'Tripped, latched'] : (run.liveOn || {})[il.id] && L.all(run.s, il.when) ? ['bad', 'Tripped'] : run.proven[il.id] ? ['ok', 'Healthy, proven'] : ['', 'Healthy'];
      td.className = 'ls-sts ' + s[0]; td.textContent = s[1];
    });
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
  $('#ls-ack').addEventListener('click', () => { if (L.confirm(run, logf)) { run.acks = (run.acks || 0) + 1; draw(); } });
  // ---- editor actions ----
  const renameRefs = (a, b) => tpl.ils.forEach(il => { ['step', 'after', 'before'].forEach(k => { if (il[k] === a) il[k] = b; }); });
  function nextId() { let n = 1; while (tpl.ils.some(il => il.id === 'IL' + n)) n++; return 'IL' + n; }
  function edClick(t) {
    let d = t.dataset;
    if (d.pdel != null) { tpl.perm.splice(+d.pdel, 1); return edited('Permissive removed'); }
    if (t.id === 'ls-padd') {
      const v = $('#ls-pv').value, dv = vOf(v).d, x = parseFloat($('#ls-px').value);
      if (!isFinite(x)) { $('#ls-px').focus(); return; }
      if (!dv && $('#ls-po').value === '=') { edMsg('“is” is only for yes/no signals. For ' + vOf(v).name.toLowerCase() + ', choose ≥ or ≤.'); $('#ls-po').focus(); return; }
      tpl.perm.push({ v, op: dv ? '=' : $('#ls-po').value, x: dv ? (x ? 1 : 0) : x }); edMsg('');
      return edited('Permissive added: ' + L.condText(tpl, tpl.perm[tpl.perm.length - 1]));
    }
    if (d.sup != null || d.sdn != null) {
      const i = +(d.sup != null ? d.sup : d.sdn), j = d.sup != null ? i - 1 : i + 1;
      if (j < 0 || j >= tpl.steps.length) return;
      const a = tpl.steps[i]; tpl.steps[i] = tpl.steps[j]; tpl.steps[j] = a; const oi = openSteps[i]; openSteps[i] = openSteps[j]; openSteps[j] = oi; return edited();
    }
    if (d.sdel != null) {
      const i = +d.sdel, nm = tpl.steps[i].name; tpl.steps.splice(i, 1); openSteps = {};
      return edited('Step deleted: ' + nm + (tpl.ils.some(il => [il.step, il.after, il.before].includes(nm)) ? '. Check the interlocks that referred to it.' : ''));
    }
    if (t.id === 'ls-sadd') { let n = tpl.steps.length + 1, nm = 'New step ' + n; while (tpl.steps.some(x => x.name === nm)) nm = 'New step ' + (++n); tpl.steps.push({ name: nm, on: [], until: [], time: 1 }); openSteps = {}; openSteps[tpl.steps.length - 1] = true; return edited('Step added: ' + nm); }
    if (d.sout) { const [i, o] = d.sout.split('|'), on = tpl.steps[+i].on, k = on.indexOf(o); if (k >= 0) on.splice(k, 1); else on.push(o); return edited(); }
    if (d.idel != null) { const il = tpl.ils.splice(+d.idel, 1)[0]; delete cfg.disabled[il.id]; return edited('Interlock removed: ' + il.id + ' ' + il.name); }
    if (d.iaoff || d.iaon) {
      const list = d.iaoff ? draftIL.off : draftIL.on, o = d.iaoff || d.iaon, k = list.indexOf(o);
      if (k >= 0) list.splice(k, 1); else { list.push(o); const other = d.iaoff ? draftIL.on : draftIL.off, m = other.indexOf(o); if (m >= 0) other.splice(m, 1); }
      root.querySelectorAll('[data-iaoff],[data-iaon]').forEach(b => { const on = (b.dataset.iaoff ? draftIL.off : draftIL.on).includes(b.dataset.iaoff || b.dataset.iaon); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      return;
    }
    if (t.id === 'ls-iadd') {
      const v = $('#ls-iv').value, dv = vOf(v).d, x = parseFloat($('#ls-ix').value), name = $('#ls-iname').value.trim();
      if (!name) { $('#ls-iname').focus(); return; }
      if (!isFinite(x)) { $('#ls-ix').focus(); return; }
      let op = $('#ls-io').value; if (dv) op = '='; else if (op === '=') { edMsg('“is” is only for yes/no signals. For ' + vOf(v).name.toLowerCase() + ', choose ≥, ≤, > or <.'); $('#ls-io').focus(); return; }
      edMsg('');
      const il = { id: nextId(), name, when: [{ v, op, x: dv ? (x ? 1 : 0) : x }], off: draftIL.off.slice(), on: draftIL.on.slice(), latch: $('#ls-ilatch').checked, why: 'Added by the user.' };
      const sc = $('#ls-iscope').value; if (sc) il.step = sc;
      tpl.ils.push(il); draftIL = { off: [], on: [] };
      return edited('Interlock added: ' + il.id + ' ' + il.name);
    }
  }
  function edChange(el) {
    const d = el.dataset;
    if (d.sname != null) {
      const st = tpl.steps[+d.sname], nm = el.value.trim() || st.name;
      if (nm !== st.name && tpl.steps.some(x => x !== st && x.name === nm)) { edMsg('Another step is already called "' + nm + '". Step names must be different.'); el.value = st.name; return; }
      edMsg(''); renameRefs(st.name, nm); st.name = nm; return edited();
    }
    if (d.scv != null) {
      const st = tpl.steps[+d.scv], v = el.value;
      if (!v) st.until = []; else { const dv = vOf(v).d, vv = tpl.vars.find(x => x.id === v); st.until = [{ v, op: dv ? '=' : '>=', x: dv ? 1 : +(vv.max * 0.5).toFixed(2) }]; }
      return edited();
    }
    if (d.sco != null) { const c = tpl.steps[+d.sco].until[0]; if (c) c.op = el.value; return edited(); }
    if (d.stc != null) { const st = tpl.steps[+d.stc], v = parseFloat(el.value); if (isFinite(v)) st.tc = v; else delete st.tc; return edited(); }
    if (d.sask != null) { const st = tpl.steps[+d.sask], v = el.value.trim(); if (v) st.ask = v; else delete st.ask; return edited(); }
    return false;
  }
  // ---- saved sequences ----
  const myMsg = m => { $('#ls-mymsg').textContent = m; };
  function snapshot(name) { return { format: 'pharmacheme-logic-sequence', version: 1, base: tpl.base || 'reactor', name, perm: tpl.perm, steps: tpl.steps, ils: tpl.ils }; }
  function refreshSel() { $('#ls-tpl').innerHTML = tplOptions(); $('#ls-tpl').value = key; }
  $('#ls-mysave').addEventListener('click', () => {
    const name = $('#ls-myname').value.trim();
    if (!name) { myMsg('Give the sequence a name first.'); $('#ls-myname').focus(); return; }
    mine[name] = JSON.parse(JSON.stringify(snapshot(name)));
    if (!saveMine()) { myMsg('This browser does not allow saving. Use Export instead.'); return; }
    provenBy['my:' + name] = run.proven; key = 'my:' + name; refreshSel(); myMsg('Saved as "' + name + '" in this browser.'); draw();
  });
  $('#ls-myexp').addEventListener('click', () => {
    const name = $('#ls-myname').value.trim() || tpl.name;
    save(name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.json', JSON.stringify(snapshot(name), null, 2), 'application/json');
    myMsg('Exported. Anyone can import the file here to run and review your sequence.');
  });
  function clean(m) {                                         // keep only what the engine understands; drop anything unknown
    const base = L.TEMPLATES[m && m.base]; if (!base) throw new Error('unknown base');
    const vars = base.vars.map(v => v.id), outs = base.outs.map(o => o.id), ops = ['>=', '<=', '>', '<', '='];
    const okx = x => (typeof x === 'number' && isFinite(x)) || (typeof x === 'string' && x.trim() !== '' && isFinite(+x));
    const cond = c => c && typeof c === 'object' && vars.includes(c.v) && ops.includes(c.op) && okx(c.x) ? { v: c.v, op: c.op, x: +c.x } : null;
    const conds = a => (Array.isArray(a) ? a : []).slice(0, 50).map(cond).filter(Boolean);
    const olist = a => [...new Set((Array.isArray(a) ? a : []).slice(0, 50).filter(o => outs.includes(o)))];
    const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
    const num = x => okx(x) && +x > 0 ? Math.min(1440, Math.round(+x)) : undefined;
    const hasTc = base.vars.some(v => v.id === 'T') && outs.includes('HEAT') && outs.includes('COOL');
    const usedIds = {};
    const steps = (Array.isArray(m.steps) ? m.steps : []).slice(0, 40).filter(st => st && typeof st === 'object').map(st => { const o = { name: str(st.name, 40) || 'Step', on: olist(st.on), until: conds(st.until).slice(0, 1) }; if (num(st.time)) o.time = num(st.time); if (num(st.max)) o.max = num(st.max); if (hasTc && okx(st.tc)) o.tc = +st.tc; if (str(st.ask, 120)) o.ask = str(st.ask, 120); if (st.slow) o.slow = true; return o; });
    const ils = (Array.isArray(m.ils) ? m.ils : []).slice(0, 40).filter(il => il && typeof il === 'object').map((il, k) => { let id = /^[A-Za-z][\w-]{0,7}$/.test(il && il.id) && !(il.id in Object.prototype) ? il.id : 'IL' + (k + 1); while (usedIds[id]) id = 'IL' + (++k + 1); usedIds[id] = 1;
      const o = { id, name: str(il.name, 60) || 'Interlock', when: conds(il.when).slice(0, 4), off: olist(il.off), on: olist(il.on), latch: !!il.latch, why: str(il.why, 300), hint: str(il.hint, 200) }; ['step', 'after', 'before'].forEach(f => { if (str(il[f], 40)) o[f] = str(il[f], 40); }); if (il.noHold) o.noHold = true; const ol = olist(il.offLive); if (ol.length) o.offLive = ol; const oi = (il.onIf || []).filter(x => outs.includes(x.o) && cond(x.c)).map(x => ({ o: x.o, c: cond(x.c) })); if (oi.length) o.onIf = oi; return o; }).filter(il => il.when.length);
    if (!steps.length) throw new Error('no steps');
    return { format: 'pharmacheme-logic-sequence', version: 1, base: m.base, name: str(m.name, 40) || 'Imported sequence', perm: conds(m.perm).slice(0, 20), steps, ils };
  }
  $('#ls-myimp').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        let data; try { data = JSON.parse(rd.result); } catch (x) { throw new Error('json'); }
        const m = clean(data); let name = m.name, n = 2; while (mine[name]) name = m.name + ' (' + (n++) + ')';
        m.name = name; mine[name] = m;
        if (!saveMine()) { delete mine[name]; myMsg('There is not enough browser storage to keep this sequence.'); e.target.value = ''; return; }
        const prev = key; key = 'my:' + name;
        try { refreshSel(); newBatch(false); } catch (x) { delete mine[name]; saveMine(); key = prev; refreshSel(); newBatch(false); throw new Error('run'); }
        myMsg('Imported "' + name + '".');
      } catch (err) {
        const why = { json: 'The file is not valid JSON.', 'unknown base': 'The file does not name one of the four base sequences.', 'no steps': 'The file has no usable steps.', run: 'The sequence in the file could not be loaded.' }[err.message];
        myMsg((why || 'That file is not a sequence exported from this tool.') + ' Export a sequence from this tool to see the expected format.');
      }
      e.target.value = '';
    };
    rd.readAsText(f);
  });
  $('#ls-mydel').addEventListener('click', () => {
    if (key.indexOf('my:') !== 0) return;
    if (!delArm) { delArm = true; $('#ls-mydel').textContent = 'Click again to delete'; setTimeout(() => { delArm = false; $('#ls-mydel').textContent = 'Delete this saved sequence'; }, 4000); return; }
    delArm = false; $('#ls-mydel').textContent = 'Delete this saved sequence';
    delete mine[key.slice(3)]; saveMine(); key = 'reactor'; refreshSel(); newBatch(false); myMsg('Deleted.');
  });
  root.addEventListener('click', e => {
    const ed = e.target.closest('#ls-ed button');
    if (ed && !ed.disabled && ed.closest('#ls-edfs')) { edClick(ed); return; }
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
    if (el.closest('#ls-edfs') && edChange(el) !== false) return;
    if (el.id === 'ls-myimp' || el.id === 'ls-myname' || (el.closest('.ls-newil')) || (el.closest('#ls-edperm') && !el.dataset.pdel)) return;
    if (el.dataset.en) { if (run.liveOn) delete run.liveOn[el.dataset.en]; if (el.checked) delete cfg.disabled[el.dataset.en]; else { cfg.disabled[el.dataset.en] = 1; delete run.latched[el.dataset.en]; } logf(el.checked ? 'info' : 'warn', el.dataset.en + (el.checked ? ' back in service' : ' bypassed. On a real plant a bypass needs a permit, a risk assessment and a time limit.')); }
    else if (el.dataset.il) { const c = tpl.ils[+el.dataset.il].when[0]; if (isFinite(v)) c.x = v; el.value = c.x; }
    else if (el.dataset.st) { const c = tpl.steps[+el.dataset.st].until[+el.dataset.j]; if (isFinite(v)) c.x = v; el.value = c.x; }
    else if (el.dataset.tm) { const st = tpl.steps[+el.dataset.tm]; if (isFinite(v)) st.time = Math.max(0, Math.min(1440, Math.round(v))); if (!st.time) delete st.time; el.value = st.time || 0; }
    else if (el.dataset.mx) { const st = tpl.steps[+el.dataset.mx]; if (isFinite(v)) st.max = Math.max(0, Math.min(1440, Math.round(v))); if (!st.max) delete st.max; el.value = st.max || 0; }
    else return;
    if (el.dataset.il) { doc(); draw(); return; }
    if (run.state === 'done' || run.state === 'aborted') return edited();
    keepFocus(() => { doc(); draw(); if (run.state === 'idle') editor(); });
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
  root.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.ls-sc')) openSteps[+d.dataset.si] = d.open; }, true);
  window.addEventListener('resize', () => chart());
  newBatch(false);
})();
