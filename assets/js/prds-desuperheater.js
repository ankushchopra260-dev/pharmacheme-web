/* Pressure reducing and desuperheating station (PRDS): spray water flow from an energy balance, temperature after the
   pressure reducing valve (isenthalpic throttling), and checks on the outlet set point and spray water pressure.
   Steam and water properties from IAPWS-IF97 (if97.js, regions 1, 2 and 4). Needs pce-kit.js and if97.js. */
(function () {
  'use strict';
  var K = PCEKit, F = K.F, G = K.G, W = window.IF97, ATM = 1.01325, TK = 273.15, KJ = 4.1868;
  var kc = function (h) { return [F(h / KJ, 1), 'kcal/kg (' + F(h, 1) + ' kJ/kg)']; };
  /* temperature of superheated steam at P (MPa) with enthalpy h (kJ/kg), by bisection in region 2 */
  function tFromH(P, h) {
    var st = W.sat(P), lo = st ? st.T : 273.16, hi = 1073.15;
    var hlo = W.region2(lo, P).h, hhi = W.region2(hi, P).h;
    if (h < hlo - 1e-9 || h > hhi) return NaN;
    for (var i = 0; i < 80; i++) { var mid = (lo + hi) / 2; if (W.region2(mid, P).h > h) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  }
  K.add('prds', {
    title: 'PRDS: pressure reducing and desuperheating station',
    sub: 'Spray water flow, steam temperature after the pressure reducing valve and outlet set point checks, with IAPWS-IF97 steam properties',
    inputs: [
      { type: 'head', label: 'Inlet steam' },
      { k: 'p1', label: 'Inlet steam pressure', unit: 'barg', v: 17.5 },
      { k: 'c1', label: 'Inlet steam condition', type: 'sel', v: 'sat', opts: [['sat', 'Dry saturated'], ['sh', 'Superheated'], ['wet', 'Wet (enter dryness fraction)']] },
      { k: 'x1', label: 'Dryness fraction of inlet steam', v: 0.98, step: 0.01, show: function (v) { return v.c1 === 'wet'; }, help: '1 = dry saturated; 0.98 means 2 % water by mass' },
      { k: 't1', label: 'Inlet steam temperature', unit: '°C', v: 300, show: function (v) { return v.c1 === 'sh'; } },
      { type: 'head', label: 'Outlet steam' },
      { k: 'p2', label: 'Outlet steam pressure', unit: 'barg', v: 3.5 },
      { k: 'tm', label: 'Outlet temperature set point', type: 'sel', v: 'dt', opts: [['dt', 'Superheat in °C'], ['t', 'Temperature in °C']] },
      { k: 'dt', label: 'Superheat above saturation at outlet', unit: '°C', v: 5, show: function (v) { return v.tm === 'dt'; }, help: 'Default 5 °C: close enough to saturation for good heat transfer, far enough to control without wet steam' },
      { k: 't2', label: 'Outlet steam temperature', unit: '°C', v: 160, show: function (v) { return v.tm === 't'; } },
      { k: 'fb', label: 'Steam flow given at', type: 'sel', v: 'out', opts: [['out', 'Outlet (after spray)'], ['in', 'Inlet (before spray)']] },
      { k: 'm', label: 'Steam flow', unit: 'kg/h', v: 5000 },
      { type: 'head', label: 'Spray water' },
      { k: 'pw', label: 'Spray water pressure at the desuperheater', unit: 'barg', v: 8 },
      { k: 'tw', label: 'Spray water temperature', unit: '°C', v: 90, help: 'Boiler feed water or condensate. Use demineralised or condensate quality water' }
    ],
    example: { v: { p1: 40, c1: 'sh', t1: 400, p2: 10, tm: 'dt', dt: 5, fb: 'out', m: 10000, pw: 55, tw: 105 } },
    run: function (v) {
      var P1 = (v.p1 + ATM) / 10, P2 = (v.p2 + ATM) / 10, Pw = (v.pw + ATM) / 10; // MPa abs
      if (!(P2 < P1)) return { rows: [], notes: [['Outlet pressure must be below inlet pressure.', 'bad']] };
      if (!(P2 > 0.0062) || P1 > 16.5) return { rows: [], notes: [['Pressures must be between vacuum (above 0.06 bar abs) and about 164 barg for this calculator.', 'bad']] };
      var s1 = W.sat(P1), s2 = W.sat(P2), h1, T1, notes = [];
      if (v.c1 === 'sat') { h1 = s1.V.h; T1 = s1.T; }
      else if (v.c1 === 'wet') {
        if (!(v.x1 > 0 && v.x1 <= 1)) return { rows: [], notes: [['Dryness fraction must be above 0 and not more than 1.', 'bad']] };
        h1 = s1.L.h + v.x1 * (s1.V.h - s1.L.h); T1 = s1.T;
      }
      else {
        if (!(v.t1 + TK > s1.T + 0.05)) return { rows: [], notes: [['At ' + v.p1 + ' barg steam saturates at ' + F(s1.T - TK, 1) + ' °C. Enter a higher temperature or choose dry saturated.', 'bad']] };
        var r1 = W.pt(v.t1 + TK, P1); if (!r1 || r1.region !== 2) return { rows: [], notes: [['Inlet condition is outside the range covered (up to 800 °C).', 'bad']] };
        h1 = r1.h; T1 = v.t1 + TK;
      }
      var Ts2 = s2.T, hg2 = s2.V.h, hf2 = s2.L.h;
      /* after the PRV: h constant */
      var Tthr = h1 >= hg2 ? tFromH(P2, h1) : NaN, xthr = h1 < hg2 ? (h1 - hf2) / (hg2 - hf2) : 1;
      var T2 = v.tm === 'dt' ? Ts2 + v.dt : v.t2 + TK, sup = T2 - Ts2;
      if (sup < -0.05) return { rows: [['Saturation temperature at outlet', F(Ts2 - TK, 1), '°C']], notes: [['The target ' + F(T2 - TK, 1) + ' °C is below the saturation temperature at ' + v.p2 + ' barg (' + F(Ts2 - TK, 1) + ' °C). Spray water cannot cool steam below saturation: the extra water stays as liquid and runs down the line. Set at least saturation + 3 °C.', 'bad']] };
      var h2 = Math.abs(sup) <= 0.05 ? hg2 : W.region2(T2, P2).h;
      if (!(h1 >= hg2)) return { rows: [['Steam dryness after the pressure reducing valve', F(xthr, 3), ''], ['Saturation temperature at outlet', F(Ts2 - TK, 1), '°C']], notes: [['Throttling this steam to ' + v.p2 + ' barg gives wet steam (dryness ' + F(xthr, 3) + '). No desuperheating is needed; fit a separator and trap instead.', 'bad']] };
      if (T2 >= Tthr - 0.05) return { rows: [['Temperature after the pressure reducing valve', F(Tthr - TK, 1), '°C'], ['Saturation temperature at outlet', F(Ts2 - TK, 1), '°C']], notes: [['Steam after the pressure reducing valve is already at ' + F(Tthr - TK, 1) + ' °C, at or below the target of ' + F(T2 - TK, 1) + ' °C. No spray water is needed.', 'good']] };
      var rw = W.pt(v.tw + TK, Pw), sw = W.sat(Math.min(Pw, 16.5));
      if (!rw || rw.region !== 1) return { rows: [], notes: [['Spray water at ' + v.tw + ' °C and ' + v.pw + ' barg is not liquid (it boils at ' + (sw ? F(sw.T - TK, 1) : '–') + ' °C). Lower its temperature or raise its pressure.', 'bad']] };
      var hw = rw.h;
      var mw, mi, mo;
      if (v.fb === 'out') { mo = v.m; mw = mo * (h1 - h2) / (h1 - hw); mi = mo - mw; }
      else { mi = v.m; mw = mi * (h2 > hw ? (h1 - h2) / (h2 - hw) : NaN); mo = mi + mw; }
      var dP = v.pw - v.p2, bal = mi * h1 + mw * hw - mo * h2;
      var rows = [['Spray water flow', F(mw, 0), 'kg/h'], ['Inlet steam flow', F(mi, 0), 'kg/h'], ['Outlet steam flow', F(mo, 0), 'kg/h'],
        ['Water per kg of inlet steam', F(mw / mi, 4), 'kg/kg'], ['Water as % of outlet steam', F(mw / mo * 100, 2), '%'],
        ['Inlet steam enthalpy h₁'].concat(kc(h1)), ['Outlet steam enthalpy h₂'].concat(kc(h2)), ['Spray water enthalpy h_w'].concat(kc(hw)),
        ['Saturation temperature at outlet', F(Ts2 - TK, 1), '°C'], ['Outlet temperature set point', F(T2 - TK, 1), '°C (' + F(sup, 1) + ' °C superheat)'],
        ['Temperature after the PRV, before spray', F(Tthr - TK, 1), '°C (' + F(Tthr - Ts2, 1) + ' °C superheat)'],
        ['Inlet saturation temperature', F(s1.T - TK, 1), '°C'], ['Spray water pressure above outlet steam', F(dP, 1), 'bar']];
      notes.unshift(['Energy balance over the desuperheater: m<sub>w</sub> = m<sub>out</sub> (h<sub>1</sub> − h<sub>2</sub>)/(h<sub>1</sub> − h<sub>w</sub>) = m<sub>in</sub> (h<sub>1</sub> − h<sub>2</sub>)/(h<sub>2</sub> − h<sub>w</sub>). The pressure reducing valve keeps h constant (throttling), so h<sub>1</sub> is also the enthalpy just before the spray.', 'lead']);
      if (Math.abs(sup) <= 0.05) notes.push(['Target is exactly saturation. On paper this gives dry saturated steam, but in practice any extra water stays as liquid. Desuperheaters are normally set at least 3 °C above saturation.', 'bad']);
      else if (sup <= 3) notes.push(['Only ' + F(sup, 1) + ' °C above saturation. Below about 3 °C the controller cannot tell dry steam from wet, and water carries over. Approach to saturation by type: variable-orifice about 2.5 to 3 °C, venturi about 3 °C, steam-atomising about 6 °C, simple spray nozzle 8 to 10 °C.', 'warn']);
      else if (sup < 8) notes.push(['Set point ' + F(sup, 1) + ' °C above saturation. Reachable with variable-orifice (about 2.5 to 3 °C) and venturi (about 3 °C) types' + (sup >= 6 ? ' and steam-atomising types (about 6 °C)' : '; steam-atomising types reach about 6 °C') + '. Simple spray nozzles usually hold 8 to 10 °C above saturation; check the data sheet.']);
      if (dP <= 0) notes.push(['Spray water pressure is not above the steam pressure. Water will not enter the line.', 'bad']);
      else if (dP < 3.5) notes.push(['Water is ' + F(dP, 1) + ' bar above the steam, below the conservative 3.5 bar flag used here. Spring-assisted spray nozzles often need 3.5 bar or more above the steam pressure; simpler fixed nozzles 1 to 2 bar, plus the drop across the water control valve. Variable-orifice designs work with less than 1 bar. Check the data sheet.', 'warn']);
      else notes.push(['Water pressure is ' + F(dP, 1) + ' bar above the steam, above the conservative 3.5 bar flag (spring-assisted spray nozzles often need 3.5 bar or more). Allow for the drop across the water control valve too.', 'good']);
      if (Tthr - TK > 0 && T2 - Ts2 > 0 && (Tthr - Ts2) < 10) notes.push(['Only ' + F(Tthr - Ts2, 1) + ' °C of superheat after the PRV. The water flow is small and a desuperheater may not be worth it.']);
      notes.push(['Water must evaporate before the temperature sensor: keep the straight pipe length and sensor distance after the desuperheater that its maker asks for, and fit a drain pocket with a trap downstream.']);
      var steps = [
 ['1. Inlet', v.c1 === 'wet' ? 'Wet steam at ' + F(P1 * 10, 3) + ' bar abs, dryness ' + v.x1 + ': h₁ = h_f + x·h_fg = ' + F(s1.L.h, 1) + ' + ' + v.x1 + ' × ' + F(s1.V.h - s1.L.h, 1) + ' = ' + F(h1, 1) + ' kJ/kg = ' + F(h1 / KJ, 1) + ' kcal/kg'
          : v.c1 === 'sat' ? 'Dry saturated at ' + F(P1 * 10, 3) + ' bar abs: T = ' + F(T1 - TK, 2) + ' °C, h₁ = h_g = ' + F(h1, 1) + ' kJ/kg = ' + F(h1 / KJ, 1) + ' kcal/kg'
          : F(v.t1, 1) + ' °C at ' + F(P1 * 10, 3) + ' bar abs (T_sat ' + F(s1.T - TK, 1) + ' °C): h₁ = ' + F(h1, 1) + ' kJ/kg = ' + F(h1 / KJ, 1) + ' kcal/kg'],
        ['2. After the PRV', 'h stays ' + F(h1, 1) + ' kJ/kg at ' + F(P2 * 10, 3) + ' bar abs; h_g there is ' + F(hg2, 1) + ' kJ/kg, so the steam is superheated; solving h(T) = h₁ gives T = ' + F(Tthr - TK, 1) + ' °C'],
        ['3. Outlet target', 'T_sat at ' + F(P2 * 10, 3) + ' bar abs = ' + F(Ts2 - TK, 2) + ' °C; set point ' + F(T2 - TK, 2) + ' °C; h₂ = ' + F(h2, 1) + ' kJ/kg = ' + F(h2 / KJ, 1) + ' kcal/kg'],
        ['4. Spray water', F(v.tw, 1) + ' °C at ' + F(Pw * 10, 3) + ' bar abs (compressed liquid): h_w = ' + F(hw, 1) + ' kJ/kg = ' + F(hw / KJ, 1) + ' kcal/kg'],
        v.fb === 'out' ? ['5. Water flow', 'm_w = m_out (h₁ − h₂)/(h₁ − h_w) = ' + F(mo, 0) + ' × (' + F(h1, 1) + ' − ' + F(h2, 1) + ')/(' + F(h1, 1) + ' − ' + F(hw, 1) + ') = ' + F(mw, 1) + ' kg/h']
          : ['5. Water flow', 'm_w = m_in (h₁ − h₂)/(h₂ − h_w) = ' + F(mi, 0) + ' × (' + F(h1, 1) + ' − ' + F(h2, 1) + ')/(' + F(h2, 1) + ' − ' + F(hw, 1) + ') = ' + F(mw, 1) + ' kg/h'],
        v.fb === 'out' ? ['6. Inlet steam', 'm_in = m_out − m_w = ' + F(mo, 0) + ' − ' + F(mw, 1) + ' = ' + F(mi, 1) + ' kg/h'] : ['6. Outlet steam', 'm_out = m_in + m_w = ' + F(mi, 0) + ' + ' + F(mw, 1) + ' = ' + F(mo, 1) + ' kg/h'],
        ['7. Check', 'm_in·h₁ + m_w·h_w − m_out·h₂ = ' + F(bal / 3600, 3) + ' kW (should be zero)']
      ];
      return { rows: rows, tables: [{ title: 'Worked steps', head: ['Step', 'Working'], rows: steps }], notes: notes };
    },
    refs: ['IAPWS, <i>Revised Release on the IAPWS Industrial Formulation 1997 for the Thermodynamic Properties of Water and Steam</i> (IAPWS-IF97), 2007: regions 1, 2 and 4.',
      'US Department of Energy, <i>Improving Steam System Performance: A Sourcebook for Industry</i>, 2nd ed. (2012), and DOE steam tip sheet <i>Steam Pressure Reduction: Opportunities and Issues</i>.',
      'Bureau of Energy Efficiency, India, <i>Energy Efficiency in Thermal Utilities</i> (Book 2), Chapter 3, Steam system.']
  });
})();
