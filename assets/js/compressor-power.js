/* Gas compressor power and discharge temperature: equal pressure ratio per stage, intercooling to a set temperature,
   isentropic head (reciprocating, oil-injected screw) or polytropic head (centrifugal), shaft power, motor size and cooler duties.
   Ideal gas with an average k and Z, as in the GPSA Engineering Data Book (Section 13) and Perry's (Section 10). Needs pce-kit.js. */
(function () {
  'use strict';
  var K = PCEKit, F = K.F, G = K.G;
  var RU = 8.314462618, KCAL = 859.845, VN = 22.414, PN = 1.01325, TN = 273.15, g0 = 9.80665;
  /* k = cp/cv near 25 °C and 1 atm, molecular weight in kg/kmol */
  var GAS = { air: ['Air', 1.40, 28.96], n2: ['Nitrogen', 1.40, 28.01], co2: ['Carbon dioxide', 1.29, 44.01], ch4: ['Methane', 1.31, 16.04],
    h2: ['Hydrogen', 1.41, 2.016], nh3: ['Ammonia', 1.31, 17.03] };
  /* typical defaults: efficiency (%), largest pressure ratio per stage for the stage suggestion */
  var TYPE = { recip: ['Reciprocating', 80, 3.5], screw: ['Screw, oil-injected', 75, 15], cent: ['Centrifugal', 78, 3] };
  /* common IEC 60072-1 motor output ratings, kW */
  var IEC = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000];
  /* saturation pressure (bar abs) for gases that can condense in coolers: ln P = A − B/(T + C), T in °C. Fitted to NIST saturation data
     (NH3 −33 to 132 °C, CO2 −40 to 31 °C), within about 1 %. Tc = critical temperature, °C */
  var VAP = { nh3: { A: 11.1176, B: 2502.11, C: 258.797, Tc: 132.4 }, co2: { A: 11.1990, B: 2188.14, C: 286.121, Tc: 31.0 } };
  function psat(g, T) { var c = VAP[g]; return Math.exp(c.A - c.B / (T + c.C)); }
  var mtxt = function (kw) { return F(kw, kw < 1 ? 2 : kw < 10 ? 1 : 0); };
  function motor(kw) { for (var i = 0; i < IEC.length; i++) if (IEC[i] >= kw - 1e-9) return IEC[i]; return Math.ceil(kw / 100) * 100; }

  /* one compressor case. v in page units; returns stages and totals */
  function solve(v, n) {
    var k = v.k, M = v.M, Z = v.Z, R = RU / M, T1 = v.T1 + TN, Tic = v.Tic + TN, rt = v.P2 / v.P1, r = Math.pow(rt, 1 / n);
    var m; // kg/s
    if (v.qu === 'nm3h') m = v.Q / VN * M / 3600;
    else if (v.qu === 'kgh') m = v.Q / 3600;
    else m = v.Q / 3600 * v.P1 * 100 / ((v.Z1 > 0 ? v.Z1 : Z) * R * T1);
    var cent = v.type === 'cent', eta = (cent ? v.etaP : v.etaIs) / 100, ek = (k - 1) / k, en = ek / eta; // (n-1)/n for the polytropic path
    var cp = k / (k - 1) * R, st = [], P = v.P1;
    for (var i = 0; i < n; i++) {
      var Ti = i === 0 ? T1 : Tic, Pd = P * r;
      var His = Z * R * Ti / ek * (Math.pow(r, ek) - 1), T2s = Ti * Math.pow(r, ek), Hp = cent ? Z * R * Ti / en * (Math.pow(r, en) - 1) : NaN;
      var T2 = cent ? Ti * Math.pow(r, en) : Ti + (T2s - Ti) / eta;
      var Wg = cent ? m * Hp / eta : m * His / eta;
      var last = i === n - 1, Tout = last ? (v.ac === 'y' ? Tic : T2) : Tic;
      var Tchk = cent ? T2 : (v.type === 'recip' ? T2s : NaN);
      st.push({ i: i + 1, Pi: P, Pd: Pd, Ti: Ti, T2s: T2s, T2: T2, His: His, Hp: Hp, Wg: Wg, Tchk: Tchk, Qa: m * Z * R * Ti / (P * 100) * 3600, cool: (v.type === 'screw') ? NaN : m * cp * (T2 - Tout), Tout: Tout });
      P = Pd;
    }
    var Wg = st.reduce(function (a, s) { return a + s.Wg; }, 0), Ws = Wg / (v.etaM / 100);
    var Nm3h = m * 3600 / M * VN;
    return { m: m, r: r, n: n, st: st, Wg: Wg, Ws: Ws, Nm3h: Nm3h, Qa1: st[0].Qa, cp: cp, R: R, eta: eta, en: en, ek: ek, T1: T1, Tic: Tic };
  }
  /* smallest number of stages that keeps the ratio per stage and the discharge temperature inside the limits */
  function stagesAuto(v) {
    var rt = v.P2 / v.P1;
    for (var n = 1; n <= 8; n++) {
      if (Math.pow(rt, 1 / n) > v.rmax + 1e-9) continue;
      if (v.type === 'screw') return n;
      var s = solve(v, n);
      if (s.st.every(function (x) { return x.Tchk - TN <= v.Tlim + 1e-9; })) return n;
    }
    return 0;
  }

  var isCent = function (v) { return v.type === 'cent'; }, auto = function (v) { return v.nst === 'auto'; };
  K.add('compressor-power', {
    title: 'Gas compressor power and discharge temperature',
    sub: 'Stages, discharge temperature, head, shaft power, motor size and intercooler duty for air and process gases',
    inputs: [
      { type: 'head', label: 'Gas' },
      { k: 'gas', label: 'Gas', type: 'sel', v: 'air', opts: Object.keys(GAS).map(function (g) { return [g, GAS[g][0]]; }).concat([['custom', 'Other gas (enter k, MW and Z)']]) },
      { k: 'k', label: 'Ratio of specific heats k = cp/cv', v: 1.4, help: 'At average suction and discharge temperature. Filled in for the listed gases (near 25 °C)' },
      { k: 'M', label: 'Molecular weight', unit: 'kg/kmol', v: 28.96 },
      { k: 'Z', label: 'Average compressibility Z', v: 1, help: 'Average of suction and discharge. 1 for air and nitrogen at these pressures' },
      { type: 'head', label: 'Flow and pressures' },
      { k: 'Q', label: 'Gas flow', v: 500 },
      { k: 'qu', label: 'Flow unit', type: 'sel', v: 'nm3h', opts: [['nm3h', 'Nm³/h (0 °C, 1.01325 bar)'], ['kgh', 'kg/h'], ['am3h', 'm³/h actual at suction']] },
      { k: 'Z1', label: 'Compressibility Z at suction (for the actual flow)', v: 1, show: function (v) { return v.qu === 'am3h'; } },
      { k: 'P1', label: 'Suction pressure', unit: 'bara', v: 1.013 },
      { k: 'T1', label: 'Suction temperature', unit: '°C', v: 35 },
      { k: 'P2', label: 'Discharge pressure', unit: 'bara', v: 8.013, help: '7 barg = 8.013 bara' },
      { type: 'head', label: 'Machine' },
      { k: 'type', label: 'Compressor type', type: 'sel', v: 'recip', opts: Object.keys(TYPE).map(function (t) { return [t, TYPE[t][0]]; }) },
      { k: 'etaIs', label: 'Isentropic efficiency', unit: '%', v: 80, show: function (v) { return !isCent(v); }, help: 'Typical: reciprocating 75 to 85 %, oil-injected screw 70 to 80 %. Use the vendor figure when you have it' },
      { k: 'etaP', label: 'Polytropic efficiency', unit: '%', v: 78, show: isCent, help: 'Typical 75 to 82 % for process and plant-air centrifugals' },
      { k: 'etaM', label: 'Mechanical efficiency (bearings, seals, gearbox or belts)', unit: '%', v: 95 },
      { k: 'nst', label: 'Number of stages', type: 'sel', v: 'auto', opts: [['auto', 'Suggest for me'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']] },
      { k: 'rmax', label: 'Largest pressure ratio per stage', v: 3.5, show: auto, help: 'Used only for the suggestion. About 3 to 4 for reciprocating, about 3 per cooled section for centrifugal' },
      { k: 'Tlim', label: 'Discharge temperature limit', unit: '°C', v: 150, show: function (v) { return auto(v) && v.type !== 'screw'; }, help: 'Reciprocating: API 618 limits predicted discharge temperature to 150 °C (135 °C for hydrogen-rich gas). Centrifugal: API 617 has no fixed limit; use the vendor\'s limit for seals and materials.' },
      { k: 'Tic', label: 'Gas temperature after each intercooler', unit: '°C', v: 40, help: 'Cooling water inlet plus about 8 to 10 °C approach' },
      { k: 'ac', label: 'After-cooler on the last stage (to the same temperature)', type: 'sel', v: 'y', opts: [['y', 'Yes'], ['n', 'No']] },
      { k: 'mg', label: 'Motor margin over shaft power', unit: '%', v: 10 }
    ],
    onSel: function (k, val, v) {
      if (k === 'gas' && GAS[val]) return { k: GAS[val][1], M: GAS[val][2], Z: 1, Z1: 1, Tlim: val === 'h2' ? 135 : 150 };
      if (k === 'type') { var t = TYPE[val], o = { rmax: t[2] }; if (val === 'cent') o.etaP = t[1]; else o.etaIs = t[1]; return o; }
      return null;
    },
    example: { v: { gas: 'air', k: 1.4, M: 28.96, Z: 1, Q: 500, qu: 'nm3h', P1: 1.013, T1: 35, P2: 8.013, type: 'recip', etaIs: 80, etaM: 95, nst: 'auto', rmax: 3.5, Tlim: 150, Tic: 40, ac: 'y', mg: 10 } },
    run: function (v) {
      if (!(v.P2 > v.P1)) return { rows: [], notes: [['Discharge pressure must be above suction pressure.', 'bad']] };
      if (!(v.P1 > 0) || !(v.k > 1) || !(v.M > 0) || !(v.Z > 0) || !(v.Q > 0)) return { rows: [], notes: [['Enter a flow above zero, k above 1, and molecular weight and Z above zero.', 'bad']] };
      var cent = isCent(v), eKey = cent ? 'etaP' : 'etaIs';
      if (!(v[eKey] > 0 && v[eKey] <= 100) || !(v.etaM > 0 && v.etaM <= 100)) return { rows: [], notes: [['Efficiencies must be between 0 and 100 %.', 'bad']] };
      if (v.T1 + TN <= 0 || v.Tic + TN <= 0) return { rows: [], notes: [['Temperatures must be above absolute zero.', 'bad']] };
      var notes = [], n;
      if (v.nst === 'auto') {
        if (!(v.rmax > 1)) return { rows: [], notes: [['Largest ratio per stage must be above 1.', 'bad']] };
        n = stagesAuto(v);
        if (!n) return { rows: [], notes: [['No stage count up to 8 keeps every stage inside the ratio and temperature limits. Lower the intercooler temperature, raise the limits or pick the stages yourself.', 'bad']] };
      } else n = +v.nst;
      var s = solve(v, n), rt = v.P2 / v.P1, mot = motor(s.Ws * (1 + v.mg / 100));
      var spN = s.Ws / s.Nm3h * 100, spA = s.Ws / (s.Qa1 / 60);
      var C = function (T) { return F(T - TN, 0); };
      var rows = [['Shaft power', G(s.Ws, 3), 'kW'], [(mot > 1000 ? 'Suggested motor (rounded up to the next 100 kW, ' : 'Suggested motor (next IEC rating, ') + F(v.mg, 0) + ' % margin)', mtxt(mot), 'kW'],
        ['Number of stages' + (v.nst === 'auto' ? ' (suggested)' : ''), String(n), ''], ['Pressure ratio per stage', F(s.r, 3), '(overall ' + F(rt, 2) + ')'],
        ['Gas power (sum of stages)', G(s.Wg, 3), 'kW'],
        ['Discharge temperature of stage 1' + (cent ? ' (polytropic)' : v.type === 'screw' ? ' (dry, without oil)' : ' (with efficiency)'), C(s.st[0].T2), '°C'],
        ['Mass flow', G(s.m * 3600, 4), 'kg/h'], ['Normal flow', G(s.Nm3h, 4), 'Nm³/h'], ['Actual flow at suction', G(s.Qa1, 4), 'm³/h'],
        ['Specific power', F(spN, 2), 'kW per 100 Nm³/h'], ['Specific power on suction volume', F(spA, 2), 'kW per m³/min']];
      var head = cent ? ['Stage', 'Suction bara', 'Discharge bara', 'Ratio', 'In °C', 'T₂ isentropic °C', 'T₂ polytropic °C', 'Isentropic head kJ/kg', 'Polytropic head kJ/kg', 'Polytropic head m', 'Gas power kW', v.ac === 'y' ? 'Cooler duty kcal/h' : 'Intercooler kcal/h']
        : ['Stage', 'Suction bara', 'Discharge bara', 'Ratio', 'In °C', 'T₂ isentropic °C', 'T₂ with efficiency °C', 'Isentropic head kJ/kg', 'Isentropic head m', 'Gas power kW'].concat(v.type === 'screw' ? [] : [v.ac === 'y' ? 'Cooler duty kcal/h' : 'Intercooler kcal/h']);
      var trows = s.st.map(function (x) {
        var r0 = [String(x.i), F(x.Pi, 3), F(x.Pd, 3), F(s.r, 3), C(x.Ti), C(x.T2s), C(x.T2), F(x.His, 1)];
        r0 = r0.concat(cent ? [F(x.Hp, 1), F(x.Hp * 1000 / g0, 0)] : [F(x.His * 1000 / g0, 0)]);
        r0.push(G(x.Wg, 3));
        if (v.type !== 'screw') r0.push(x.cool > 0.0005 ? F(x.cool * KCAL, 0) : '–');
        return r0;
      });
      var coolTot = s.st.reduce(function (a, x) { return a + (x.cool > 0 ? x.cool : 0); }, 0);
      if (v.type !== 'screw') {
        var ic = s.st.slice(0, -1).reduce(function (a, x) { return a + x.cool; }, 0), acd = s.st[n - 1].cool;
        if (n > 1) rows.push(['Intercooler duty (all intercoolers)', F(ic * KCAL, 0), 'kcal/h']);
        if (v.ac === 'y') rows.push(['After-cooler duty', F(acd * KCAL, 0), 'kcal/h']);
      } else {
        var Tend = v.ac === 'y' ? s.Tic : 90 + TN; // oil-injected: without an after-cooler, air taken as leaving at 90 °C
        var oil = Math.max(0, s.Wg - s.m * s.cp * (Tend - s.T1));
        rows.push([v.ac === 'y' ? 'Heat to oil cooler and after-cooler' : 'Heat to oil cooler (air leaving at about 90 °C)', F(oil * KCAL, 0), 'kcal/h']);
      }
      /* worked steps */
      var x1 = s.st[0], steps = [
        ['1. Mass flow', v.qu === 'nm3h' ? 'm = ' + G(v.Q, 4) + ' Nm³/h ÷ 22.414 × ' + v.M + ' = ' + G(s.m * 3600, 4) + ' kg/h = ' + G(s.m, 4) + ' kg/s'
          : v.qu === 'kgh' ? 'm = ' + G(v.Q, 4) + ' kg/h = ' + G(s.m, 4) + ' kg/s'
          : 'm = P₁·Q/(Z₁·R·T₁) = ' + v.P1 + '×100 × ' + G(v.Q, 4) + '/3600 ÷ (' + (v.Z1 > 0 ? v.Z1 : v.Z) + ' × ' + G(s.R, 4) + ' × ' + F(s.T1, 2) + ') = ' + G(s.m, 4) + ' kg/s'],
        ['2. Gas constant', 'R = 8.3145 / M = 8.3145 / ' + v.M + ' = ' + G(s.R, 4) + ' kJ/kg·K'],
        ['3. Ratio per stage', 'r = (P₂/P₁)^(1/n) = (' + v.P2 + '/' + v.P1 + ')^(1/' + n + ') = ' + F(s.r, 4)],
        ['4. Exponent', cent ? '(n−1)/n = (k−1)/(k·ηp) = ' + F(s.ek, 4) + ' / ' + F(s.eta, 3) + ' = ' + F(s.en, 4) : '(k−1)/k = (' + v.k + '−1)/' + v.k + ' = ' + F(s.ek, 4)],
        ['5. Stage 1 isentropic temperature', 'T₂s = T₁·r^((k−1)/k) = ' + F(x1.Ti, 2) + ' × ' + F(s.r, 4) + '^' + F(s.ek, 4) + ' = ' + F(x1.T2s, 1) + ' K = ' + F(x1.T2s - TN, 1) + ' °C'],
        cent ? ['6. Stage 1 polytropic temperature', 'T₂ = T₁·r^((n−1)/n) = ' + F(x1.Ti, 2) + ' × ' + F(s.r, 4) + '^' + F(s.en, 4) + ' = ' + F(x1.T2 - TN, 1) + ' °C']
          : ['6. Stage 1 actual temperature', 'T₂ = T₁ + (T₂s − T₁)/ηis = ' + F(x1.Ti, 2) + ' + ' + F(x1.T2s - x1.Ti, 1) + '/' + F(s.eta, 3) + ' = ' + F(x1.T2 - TN, 1) + ' °C'],
        cent ? ['7. Stage 1 polytropic head', 'Hp = Z·R·T₁·(n/(n−1))·(r^((n−1)/n) − 1) = ' + v.Z + ' × ' + G(s.R, 4) + ' × ' + F(x1.Ti, 2) + ' / ' + F(s.en, 4) + ' × (' + F(Math.pow(s.r, s.en), 4) + ' − 1) = ' + F(x1.Hp, 2) + ' kJ/kg']
          : ['7. Stage 1 isentropic head', 'His = Z·R·T₁·(k/(k−1))·(r^((k−1)/k) − 1) = ' + v.Z + ' × ' + G(s.R, 4) + ' × ' + F(x1.Ti, 2) + ' / ' + F(s.ek, 4) + ' × (' + F(Math.pow(s.r, s.ek), 4) + ' − 1) = ' + F(x1.His, 2) + ' kJ/kg'],
        ['8. Stage 1 gas power', 'W = m·H/η = ' + G(s.m, 4) + ' × ' + F(cent ? x1.Hp : x1.His, 2) + ' / ' + F(s.eta, 3) + ' = ' + G(x1.Wg, 4) + ' kW'],
        ['9. All stages and shaft', 'Gas power ' + G(s.Wg, 4) + ' kW ÷ ηm ' + F(v.etaM / 100, 3) + ' = ' + G(s.Ws, 4) + ' kW; × ' + F(1 + v.mg / 100, 2) + ' = ' + G(s.Ws * (1 + v.mg / 100), 4) + ' kW → ' + mtxt(mot) + ' kW motor' + (mot > 1000 ? ' (rounded up; above the IEC list)' : '')],
        v.type !== 'screw' ? ['10. Cooler duty', 'Q = m·cp·(T₂ − T_cooled), cp = k/(k−1)·R = ' + F(s.cp, 4) + ' kJ/kg·K; stage 1: ' + G(s.m, 4) + ' × ' + F(s.cp, 4) + ' × (' + F(x1.T2 - TN, 1) + ' − ' + F(x1.Tout - TN, 1) + ') = ' + G(x1.cool, 4) + ' kW × 859.85 = ' + F(x1.cool * KCAL, 0) + ' kcal/h']
          : ['10. Oil cooler', 'Heat removed ≈ gas power − m·cp·(T_delivered − T₁) = ' + G(s.Wg, 4) + ' − ' + G(s.m, 4) + ' × ' + F(s.cp, 4) + ' × (' + F((v.ac === 'y' ? v.Tic : 90) - v.T1, 1) + ') = ' + G(Math.max(0, s.Wg - s.m * s.cp * ((v.ac === 'y' ? v.Tic : 90) - v.T1)), 4) + ' kW × 859.85 = ' + F(Math.max(0, s.Wg - s.m * s.cp * ((v.ac === 'y' ? v.Tic : 90) - v.T1)) * KCAL, 0) + ' kcal/h'],
        ['11. Specific power', G(s.Ws, 4) + ' kW ÷ ' + G(s.Nm3h, 4) + ' Nm³/h × 100 = ' + F(spN, 2) + ' kW per 100 Nm³/h']
      ];
      notes.push([cent ? 'Polytropic path for a centrifugal: (n−1)/n = (k−1)/(k·η<sub>p</sub>), H<sub>p</sub> = Z R T<sub>1</sub> n/(n−1) (r<sup>(n−1)/n</sup> − 1), gas power = m H<sub>p</sub>/η<sub>p</sub>. ' + (n > 1 ? 'Equal ratio per stage, gas cooled to ' + v.Tic + ' °C between stages.' : 'Single stage.')
        : 'Isentropic path: H<sub>is</sub> = Z R T<sub>1</sub> k/(k−1) (r<sup>(k−1)/k</sup> − 1), gas power = m H<sub>is</sub>/η<sub>is</sub>, shaft power = gas power/η<sub>m</sub>. ' + (n > 1 ? 'Equal ratio per stage, gas cooled to ' + v.Tic + ' °C between stages.' : 'Single stage.'), 'lead']);
      if (cent) notes.push(['Equivalent isentropic efficiency of stage 1: ' + F(x1.His / (x1.Hp / s.eta) * 100, 1) + ' % (polytropic ' + F(s.eta * 100, 1) + ' %).']);
      if (v.type === 'recip') notes.push(['Reciprocating: GPSA estimates discharge temperature with the isentropic relation; with jacket-cooled cylinders the measured value is usually between the isentropic and the "with efficiency" column. The stage suggestion checks the isentropic value against the limit.']);
      if (v.type === 'screw') notes.push(['Oil-injected screw: the oil takes up most of the heat of compression, so the air–oil mixture usually leaves the element at about 80 to 100 °C. The temperature in the table is the dry value without oil and is only for reference. These machines are normally single-stage up to about 13 barg.', 'warn']);
      var hot = s.st.filter(function (x) { return isFinite(x.Tchk) && x.Tchk - TN > v.Tlim + 1e-9; });
      if (hot.length && v.type === 'recip') notes.push([(hot.length > 1 ? 'Stages ' : 'Stage ') + hot.map(function (x) { return x.i; }).join(', ') + (hot.length > 1 ? ' exceed' : ' exceeds') + ' the ' + v.Tlim + ' °C discharge temperature limit (API 618: 150 °C, 135 °C for hydrogen-rich gas). Add a stage or cool harder between stages.', 'bad']);
      if (hot.length && cent) notes.push([(hot.length > 1 ? 'Stages ' : 'Stage ') + hot.map(function (x) { return x.i; }).join(', ') + (hot.length > 1 ? ' are' : ' is') + ' above the ' + v.Tlim + ' °C limit you set. API 617 has no fixed discharge temperature limit; check the vendor\'s limit for seals and materials.', 'warn']);
      if (v.type !== 'screw' && s.r > (v.type === 'cent' ? 3.5 : 4.5)) notes.push(['Ratio per stage ' + F(s.r, 2) + ' is high for a ' + (cent ? 'centrifugal section' : 'reciprocating cylinder') + '. Check with the vendor.', 'warn']);
      if (v.type === 'screw') notes.push(['Oil-injected screw: no discharge temperature limit is applied here; the oil temperature limit is set by the vendor.']);
      if (cent && v.M < 10) { var Hpt = s.st.reduce(function (a, x) { return a + x.Hp; }, 0), nimp = Math.ceil(Hpt / 30);
        if (nimp > 8) notes.push(['Low molecular weight gas: total polytropic head ' + F(Hpt, 0) + ' kJ/kg (' + F(Hpt * 1000 / g0, 0) + ' m). One impeller gives only about 30 kJ/kg (3,000 m, the GPSA guide figure), so this needs about ' + nimp + ' impellers. Hydrogen-rich duties like this usually go to reciprocating machines.', 'warn']); }
      if (v.type === 'screw' && s.r > 15) notes.push(['Ratio above about 15 in one oil-injected screw stage is unusual. Check with the vendor.', 'warn']);
      if (v.Tic < v.T1 && n > 1) notes.push(['Intercooler outlet is colder than the suction gas. Check cooling water temperature.', 'warn']);
      if (v.gas === 'air') notes.push([v.type === 'screw' ? 'For air, moisture condenses in the after-cooler. Its latent heat is not included; fit a drain trap on the after-cooler.' : 'For air, moisture condenses in the intercoolers and after-cooler. Its latent heat is not included in the cooler duty; fit drain traps on each cooler.']);
      if (VAP[v.gas]) {
        var cv = VAP[v.gas], cond = s.st.filter(function (x) { var cooled = x.i < n || v.ac === 'y'; var Tc = x.Tout - TN; return cooled && Tc < cv.Tc && x.Pd > psat(v.gas, Tc); });
        if (cond.length) notes.push([GAS[v.gas][0] + ' condenses in the cooler after stage ' + cond.map(function (x) { return x.i + ' (' + F(x.Pd, 1) + ' bara, saturation pressure at ' + F(x.Tout - TN, 0) + ' °C is ' + F(psat(v.gas, x.Tout - TN), 1) + ' bara)'; }).join(', ') + '. A pure gas cooled below its saturation temperature condenses completely, so the cooler duty shown (sensible heat only) is far too low. Raise the cooler outlet temperature or size that cooler as a condenser.', 'bad']);
        else notes.push([GAS[v.gas][0] + ': checked, no cooler outlet falls below the saturation temperature at its pressure' + (v.gas === 'co2' ? ' (CO₂ cannot condense above its critical temperature, 31.0 °C)' : '') + '.', 'good']);
      }
      if (cent) notes.push(['Centrifugals have a surge limit at low flow. The power here is for the duty point only; check turndown on the vendor\'s performance curve.', 'warn']);
      if (v.Z < 0.9 || v.Z > 1.05) notes.push(['Z far from 1: the average-Z method gets rough. For high-pressure or non-ideal gases, use an equation of state and the vendor\'s performance curve.', 'warn']);
      notes.push(['Not included: pressure drop in intercoolers, separators and pulsation dampers (each adds a little power) and motor losses. Motor input power = shaft power ÷ motor efficiency.']);
      return { rows: rows, tables: [{ title: 'Stage by stage', head: head, rows: trows }, { title: 'Worked steps', head: ['Step', 'Working'], rows: steps }], notes: notes };
    },
    refs: ['Gas Processors Suppliers Association, <i>Engineering Data Book</i>, Section 13 (Compressors and expanders): isentropic and polytropic head, discharge temperature and power.',
      '<i>Perry\'s Chemical Engineers\' Handbook</i>, 9th ed., Section 10 (transport and storage of fluids): compression of gases, multistage compression with intercooling.',
      'API Standard 618, <i>Reciprocating Compressors for Petroleum, Chemical, and Gas Industry Services</i>: discharge temperature limit 150 °C (135 °C for hydrogen-rich service).',
      'API Standard 617, <i>Axial and Centrifugal Compressors</i>: driver sized for at least 110 % of the maximum power required.',
      'IEC 60072-1: standard output ratings of rotating electrical machines.']
  });
  if (typeof window !== 'undefined') window.PCECompressor = { solve: solve, stagesAuto: stagesAuto, motor: motor };
})();
