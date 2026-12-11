/* Electric process heater sizing: duty for a flowing liquid or gas, or for heating a batch in a set time; heat loss allowance,
   efficiency and design margin; number of elements in multiples of three for a balanced three-phase load; line current;
   watt density against typical limits by fluid; sheath temperature against the hazardous-area temperature class.
   Needs pce-kit.js. */
(function () {
  'use strict';
  var K = PCEKit, F = K.F, G = K.G, KC = 860; // kcal/h per kW (859.85)
  /* typical maximum sheath watt density, W/in2 from published immersion-heater selection tables, shown in W/cm2 (1 W/in2 = 0.155 W/cm2) */
  var WD = {
    water: ['Clean process water', 45], dm: ['Demineralised or pure water', 45], mild: ['Mildly corrosive solution (5 to 15 %)', 23],
    sev: ['Severely corrosive solution', 15], lvo: ['Low-viscosity oil', 23], mvo: ['Medium-viscosity oil', 15], hvo: ['High-viscosity (heavy) oil', 6.5],
    htf: ['Thermal fluid (heat transfer oil), forced flow', 22], air: ['Air and gases, forced flow', 23], user: ['My own limit', NaN]
  };
  var wdDef = function (k) { return isFinite(WD[k][1]) ? +(WD[k][1] * 0.155).toFixed(1) : 2.0; };
  var TC = { T1: 450, T2: 300, T3: 200, T4: 135, T5: 100, T6: 85 };

  K.add('eheater', {
    title: 'Electric heater sizing',
    sub: 'Heater kW for a flowing liquid or gas or a batch heat-up, element count for a balanced three-phase load, line current, watt density and sheath temperature',
    inputs: [
      { k: 'mode', label: 'Service', type: 'sel', v: 'batch', opts: [['batch', 'Heat a batch in a tank in a set time'], ['flow', 'Heat a flowing liquid or gas (circulation heater)']] },
      { k: 'm', label: 'Mass flow', unit: 'kg/h', v: 2000, show: function (v) { return v.mode === 'flow'; } },
      { k: 'M', label: 'Batch mass', unit: 'kg', v: 3000, show: function (v) { return v.mode === 'batch'; } },
      { k: 'cp', label: 'Specific heat', unit: 'kcal/kg·°C', v: 1, help: 'Water 1.0, most solvents and oils 0.4 to 0.55, air 0.24' },
      { k: 'T1', neg: true, label: 'Start or inlet temperature', unit: '°C', v: 25 }, { k: 'T2', neg: true, label: 'Final or outlet temperature', unit: '°C', v: 80 },
      { k: 'th', label: 'Heat-up time', unit: 'h', v: 2, show: function (v) { return v.mode === 'batch'; } },
      { k: 'loss', label: 'Heat loss allowance', unit: '% of duty', v: 10, help: 'Losses from the tank or heater shell. Use the insulation heat loss calculator for a better figure' },
      { k: 'eff', label: 'Heater efficiency', unit: '%', v: 100, help: 'Resistance heating turns all the power into heat. Enter less than 100 only for losses not already in the allowance' },
      { k: 'mar', label: 'Design margin', unit: '%', v: 10 },
      { type: 'head', label: 'Elements' },
      { k: 'fl', label: 'Fluid (for the watt density limit)', type: 'sel', v: 'water', opts: Object.keys(WD).map(function (k) { return [k, WD[k][0]]; }) },
      { k: 'wdl', label: 'Maximum watt density', unit: 'W/cm²', v: wdDef('water'), help: 'Filled in with a typical value for the fluid. The heater maker’s limit wins' },
      { k: 'ekw', label: 'Rating of one element', unit: 'kW', v: 6 },
      { k: 'od', label: 'Sheath outside diameter', unit: 'mm', v: 11 },
      { k: 'hl', label: 'Heated length of one element', unit: 'mm', v: 3000, help: 'For a hairpin element count both legs, without the cold ends' },
      { type: 'head', label: 'Supply and area' },
      { k: 'V', label: 'Line voltage (three-phase)', unit: 'V', v: 415 }, { k: 'pf', label: 'Power factor', v: 1, help: '1.0 for resistance elements' },
      { k: 'zone', label: 'Area classification', type: 'sel', v: 'safe', opts: [['safe', 'Safe (non-hazardous) area'], ['z1', 'Zone 1'], ['z2', 'Zone 2']] },
      { k: 'tc', label: 'Temperature class required', type: 'sel', v: 'T3', opts: Object.keys(TC).map(function (k) { return [k, k + ' (' + TC[k] + ' °C)']; }), show: function (v) { return v.zone !== 'safe'; } },
      { k: 'h', label: 'Film coefficient on the sheath (optional)', unit: 'kcal/h·m²·°C', v: NaN, optional: true, help: 'From your heat transfer calculation. Gives an estimate of the sheath temperature' }
    ],
    onSel: function (k, val, v) { if (k === 'fl') return { wdl: wdDef(val) }; },
    example: { v: { mode: 'batch', M: 3000, cp: 1, T1: 25, T2: 80, th: 2, loss: 10, eff: 100, mar: 10, fl: 'water', wdl: 7, ekw: 6, od: 11, hl: 3000, V: 415, pf: 1, zone: 'safe', h: NaN } },
    run: function (v) {
      var dT = v.T2 - v.T1, batch = v.mode === 'batch';
      if (!(dT > 0)) return { rows: [], notes: [['The final temperature must be above the start temperature.', 'bad']] };
      if (!(v.eff > 0 && v.eff <= 100)) return { rows: [], notes: [['Efficiency must be above 0 and at most 100 %.', 'bad']] };
      if (!(v.ekw > 0) || !(v.V > 0) || !(v.pf > 0 && v.pf <= 1) || !(v.od > 0) || !(v.hl > 0) || !(v.wdl > 0) || (batch && !(v.th > 0))) return { rows: [], notes: [['Element rating, voltage, power factor (0 to 1), sheath size, heated length, watt density limit' + (batch ? ' and heat-up time' : '') + ' must be above zero.', 'bad']] };
      var Qb = batch ? v.M * v.cp * dT : NaN, duty = batch ? Qb / v.th : v.m * v.cp * dT; // kcal/h
      var lossH = duty * v.loss / 100, Preq = (duty + lossH) / KC / (v.eff / 100), Pdes = Preq * (1 + v.mar / 100);
      var n0 = Math.ceil(Pdes / v.ekw - 1e-9), n = Math.max(3, Math.ceil(n0 / 3) * 3), Pin = n * v.ekw, I = Pin * 1000 / (Math.sqrt(3) * v.V * v.pf);
      var area = Math.PI * v.od / 10 * v.hl / 10, wd = v.ekw * 1000 / area, hlMin = v.ekw * 1000 / (v.wdl * Math.PI * v.od / 10) * 10; // cm2, W/cm2, mm
      var rows = [['Installed heater rating', F(Pin, 1), 'kW (' + n + ' × ' + v.ekw + ' kW)'], ['Required rating with margin', F(Pdes, 1), 'kW'],
        ['Process duty', F(duty, 0), 'kcal/h (' + F(duty / KC, 1) + ' kW)'], ['Heat loss allowance', F(lossH, 0), 'kcal/h'],
        ['Load per phase', F(Pin / 3, 1), 'kW (' + n / 3 + ' elements per phase)'], ['Line current', F(I, 1), 'A at ' + v.V + ' V'],
        ['Watt density', F(wd, 2), 'W/cm² (limit ' + v.wdl + ')'], ['Minimum heated length per element for the limit', F(hlMin, 0), 'mm']];
      var notes = [['Duty = ' + (batch ? 'M c<sub>p</sub> ΔT / t' : 'm c<sub>p</sub> ΔT') + ' in kcal/h; kW = kcal/h ÷ 860. Rating = (duty + losses) ÷ efficiency × (1 + margin), rounded up to a whole number of elements in multiples of three. Line current I = P / (√3 V cos&phi;).', 'lead']];
      var tHeat = NaN;
      if (batch) {
        var net = Pin * KC * v.eff / 100 - lossH;
        tHeat = net > 0 ? Qb / net : NaN;
        rows.splice(4, 0, ['Heat-up time with the installed rating', isFinite(tHeat) ? F(tHeat * 60, 0) : '–', isFinite(tHeat) ? 'min (' + F(tHeat, 2) + ' h)' : 'losses exceed the input']);
      }
      notes.push(wd > v.wdl ? ['Watt density ' + F(wd, 2) + ' W/cm² is above the ' + v.wdl + ' W/cm² limit for this fluid. Use longer or more elements: each ' + v.ekw + ' kW element needs at least ' + F(hlMin, 0) + ' mm heated length at ' + v.od + ' mm OD.', 'bad']
        : ['Watt density ' + F(wd, 2) + ' W/cm² is within the ' + v.wdl + ' W/cm² limit for this fluid.', 'good']);
      if (v.fl === 'air') notes.push(['For air and gas heaters the allowable watt density falls as the outlet temperature rises and rises with gas velocity over the elements. Confirm with the maker’s chart for your velocity and outlet temperature.', 'warn']);
      if (v.fl === 'htf' || v.fl === 'mvo' || v.fl === 'hvo') notes.push(['Oils crack and coke on a hot sheath. Keep the film temperature below the oil maker’s limit, never run the heater without flow, and interlock it with a flow switch.', 'warn']);
      if (n !== n0) notes.push([n0 + ' elements would carry the load; ' + n + ' are used so each phase carries the same kW.']);
      notes.push(['Delta connection puts each element across the ' + v.V + ' V line voltage; star connection puts it across ' + F(v.V / Math.sqrt(3), 0) + ' V. Order elements rated for the connection you will use. Split the heater into steps or use a thyristor controller for close temperature control.']);
      if (isFinite(v.h) && v.h > 0) {
        var dTs = wd * 1e4 / (v.h * 1.163), Ts = v.T2 + dTs;
        rows.push(['Estimated sheath temperature', F(Ts, 0), '°C (' + F(v.T2, 0) + ' + ' + F(dTs, 0) + ')']);
        if (Ts > 650) notes.push(['Estimated sheath temperature ' + F(Ts, 0) + ' °C is beyond the usual limit of stainless steel sheaths (about 650 °C); only high-nickel sheaths such as Incoloy 800 (typically about 815 to 870 °C) go higher. Lower the watt density.', 'bad']);
        if (v.zone !== 'safe') notes.push(Ts >= TC[v.tc] ? ['Estimated sheath temperature ' + F(Ts, 0) + ' °C is at or above the ' + v.tc + ' limit of ' + TC[v.tc] + ' °C. Lower the watt density. A higher-temperature class (T2 or T1) is acceptable only if the auto-ignition temperature of every flammable material in the area allows it.', 'bad']
          : ['Estimated sheath temperature ' + F(Ts, 0) + ' °C is below the ' + v.tc + ' limit of ' + TC[v.tc] + ' °C in normal operation. The certified design must also cover dry running and low flow.', 'good']);
      }
      if (v.zone !== 'safe' && v.T2 >= TC[v.tc]) notes.push(['The process ' + (batch ? 'final' : 'outlet') + ' temperature (' + F(v.T2, 0) + ' °C) is already at or above the ' + v.tc + ' limit of ' + TC[v.tc] + ' °C. The sheath is always hotter than the fluid, so no heater can meet ' + v.tc + ' for this duty; nor can any other heated surface at this temperature. Recheck the temperature class the area really needs.', 'bad']);
      if (v.zone !== 'safe') notes.push(['Hazardous area (' + (v.zone === 'z1' ? 'Zone 1' : 'Zone 2') + '): the heater, its terminal box and its temperature limiter must be certified for the zone, gas group and temperature class ' + v.tc + ' (' + TC[v.tc] + ' °C). The hottest surface, usually the sheath when the heater runs dry or with low flow, must stay below this. Fit an independent over-temperature cut-out on the sheath or element. In India, flameproof and other Ex equipment also needs PESO approval.', 'warn']);
      else notes.push(['Fit an over-temperature cut-out independent of the controller, and a low-level or low-flow interlock so the elements are never energised dry.']);
      var tables = [{ title: 'Worked steps', head: ['Step', 'Working'], rows: [
        ['1. Duty', batch ? v.M + ' × ' + v.cp + ' × ' + dT + ' = ' + F(Qb, 0) + ' kcal per batch; ÷ ' + v.th + ' h = ' + F(duty, 0) + ' kcal/h' : v.m + ' × ' + v.cp + ' × ' + dT + ' = ' + F(duty, 0) + ' kcal/h'],
        ['2. In kW', F(duty, 0) + ' ÷ 860 = ' + F(duty / KC, 2) + ' kW'],
        ['3. Losses, efficiency, margin', '(' + F(duty / KC, 2) + ' × ' + F(1 + v.loss / 100, 2) + ') ÷ ' + F(v.eff / 100, 2) + ' × ' + F(1 + v.mar / 100, 2) + ' = ' + F(Pdes, 2) + ' kW'],
        ['4. Elements', F(Pdes, 2) + ' ÷ ' + v.ekw + ' = ' + F(Pdes / v.ekw, 2) + ' → ' + n0 + (n !== n0 ? ' → ' + n + ' (multiple of 3)' : '') + '; installed ' + F(Pin, 1) + ' kW'],
        ['5. Current', F(Pin * 1000, 0) + ' ÷ (1.732 × ' + v.V + ' × ' + v.pf + ') = ' + F(I, 1) + ' A'],
        ['6. Watt density', F(v.ekw * 1000, 0) + ' W ÷ (π × ' + F(v.od / 10, 2) + ' cm × ' + F(v.hl / 10, 0) + ' cm = ' + F(area, 0) + ' cm²) = ' + F(wd, 2) + ' W/cm²']].concat(batch && isFinite(tHeat) ? [['7. Heat-up time', F(Qb, 0) + ' ÷ (' + F(Pin, 1) + ' × 860 × ' + F(v.eff / 100, 2) + ' − ' + F(lossH, 0) + ') = ' + F(tHeat, 3) + ' h']] : []) },
        { title: 'Typical maximum watt density by fluid (published selection tables)', head: ['Fluid', 'W/in²', 'W/cm²'], rows: Object.keys(WD).filter(function (k) { return k !== 'user'; }).map(function (k) { return [WD[k][0], String(WD[k][1]), F(WD[k][1] * 0.155, 1)]; }) }];
      return { rows: rows, tables: tables, notes: notes };
    },
    refs: ['Duty from the sensible heat balance Q = m c<sub>p</sub> ΔT; 1 kW = 859.85 kcal/h (860 used).',
      'Typical maximum sheath watt densities from published immersion heater selection tables: clean or demineralised water 45 W/in², mildly corrosive solutions and low-viscosity oils 23 W/in², medium oils 15 W/in², heavy oils 6.5 W/in², heat transfer oils about 22 W/in², air and gases 23 W/in² (1 W/in² = 0.155 W/cm²). Process water heaters are often run at 45 to 60 W/in².',
      'IEC 60079-0, Explosive atmospheres, General requirements: temperature classes T1 450 °C, T2 300 °C, T3 200 °C, T4 135 °C, T5 100 °C, T6 85 °C (maximum surface temperature). IEC 60079-14 for selection and installation.',
      'Three-phase power P = √3 V I cos φ; for resistance heaters cos φ = 1.', 'Typical maximum sheath temperatures from published tubular heater data: copper 177 °C, carbon steel 399 °C, 304 and 316 stainless steel 649 °C, Incoloy 800 about 815 to 870 °C.']
  });
})();
