/* Liquid cartridge and bag filter sizing.
   Number of elements from a typical flow per 10-inch length (cartridges) or per bag at 1 cP (a dirt-loading and life limit),
   and a clean pressure drop check: housing loss (fixed at the design flow) + element medium loss, which is laminar and scales with flow per element and viscosity. Typical, maker-neutral guidance only:
   the element maker's flow and pressure-drop curves always win. Needs pce-kit.js. */
(function () {
  'use strict';
  var K = PCEKit, F = K.F, G = K.G, GPM = 0.227125; // 1 US gpm in m3/h
  /* typical flow at 1 cP, m3/h, per 10-inch length (cartridges) or per bag; and the hydraulic maximum */
  var TYPES = {
    depth: { n: 'Depth cartridge (melt-blown or string-wound), 2.5" OD', per: '10-inch length', q: { 1: 1, 5: 4, 10: 5, 25: 6, 50: 6, 100: 6 }, max: 10, co: 2.0 },
    pleat: { n: 'Pleated cartridge, 2.5" OD', per: '10-inch length', q: { 1: 5, 5: 5, 10: 5, 25: 5, 50: 5, 100: 5 }, max: 10, co: 2.0 },
    hf: { n: 'High-flow pleated cartridge, about 6" OD', per: '10-inch length', q: { 1: 30, 5: 30, 10: 30, 25: 30, 50: 30, 100: 30 }, max: 85, co: 2.0 },
    bag1: { n: 'Filter bag size #1 (about 7" × 16")', per: 'bag', q: { 1: 45, 5: 45, 10: 45, 25: 45, 50: 45, 100: 45 }, max: 90, co: 1.0 },
    bag2: { n: 'Filter bag size #2 (about 7" × 32")', per: 'bag', q: { 1: 90, 5: 90, 10: 90, 25: 90, 50: 90, 100: 90 }, max: 180, co: 1.0 }
  };
  /* bag pressure-drop multiplier for viscosity (published bag-maker correction tables): log-log interpolation */
  var BAGV = [[1, 1], [50, 4.5], [100, 8.3], [1000, 56.2], [10000, 430]];
  function bagF(mu) { if (mu <= 1) return 1; for (var i = 1; i < BAGV.length; i++) if (mu <= BAGV[i][0] || i === BAGV.length - 1) { var a = BAGV[i - 1], b = BAGV[i]; return Math.exp(Math.log(a[1]) + (Math.log(b[1]) - Math.log(a[1])) * (Math.log(mu) - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0]))); } }
  function visF(type, mu) { return /^bag/.test(type) ? bagF(mu) : Math.max(1, mu); }
  function qDef(type, mic) { return +(TYPES[type].q[mic] * GPM).toFixed(2); }
  var isBag = function (v) { return /^bag/.test(v.type); };

  K.add('filter-size', {
    title: 'Cartridge and bag filter sizing (liquids)',
    sub: 'Number of cartridges or bags for a flow, viscosity and micron rating, with the clean pressure drop and change-out point',
    inputs: [
      { k: 'Q', label: 'Liquid flow', unit: 'm³/h', v: 12 },
      { k: 'mu', label: 'Viscosity at filtering temperature', unit: 'cP', v: 1 },
      { k: 'type', label: 'Filter type', type: 'sel', v: 'depth', opts: Object.keys(TYPES).map(function (k) { return [k, TYPES[k].n]; }) },
      { k: 'len', label: 'Cartridge length', type: 'sel', v: '40', opts: [['10', '10 inch'], ['20', '20 inch'], ['30', '30 inch'], ['40', '40 inch']], show: function (v) { return v.type === 'depth' || v.type === 'pleat'; } },
      { k: 'lenh', label: 'High-flow cartridge length', type: 'sel', v: '40', opts: [['20', '20 inch'], ['40', '40 inch'], ['60', '60 inch']], show: function (v) { return v.type === 'hf'; } },
      { k: 'mic', label: 'Micron rating', type: 'sel', v: '10', opts: [['1', '1 µm'], ['5', '5 µm'], ['10', '10 µm'], ['25', '25 µm'], ['50', '50 µm'], ['100', '100 µm']] },
      { k: 'qref', label: 'Flow at 1 cP, per 10-inch length or per bag', unit: 'm³/h', v: qDef('depth', 10), help: 'Filled in with a typical value when you change the type or micron rating. Replace it with the maker’s figure if you have it' },
      { k: 'dpel', label: 'Clean ΔP of one element at that flow, 1 cP', unit: 'bar', v: 0.07, help: 'From the element maker’s curve at its rated water flow. About 0.07 bar (1 psi) per element is a common planning figure; with the defaults this gives close to the usual rule of rated flow ÷ viscosity in cP' },
      { k: 'dph', label: 'Housing ΔP at the design flow (clean, empty)', unit: 'bar', v: 0.05, help: 'Inlet, outlet and internals, from the housing maker. It does not change with viscosity in this model' },
      { k: 'dpa', label: 'Allowable clean ΔP', unit: 'bar', v: 0.14, help: 'Bag makers suggest about 0.14 bar (2 psi) clean for new installations, up to 0.2 bar where the dirt load is low' },
      { k: 'dpc', label: 'Change-out ΔP', unit: 'bar', v: 2.0, help: 'Typical: 1.0 to 2.5 bar for cartridges, 0.35 to 1.0 bar for bags. Never above the element’s maximum at the operating temperature' },
      { k: 'duty', label: 'Duty', type: 'sel', v: 'c', opts: [['c', 'Continuous (duplex housing)'], ['b', 'Batch or intermittent (single housing)']] }
    ],
    onSel: function (k, val, v) {
      if (k === 'type' || k === 'mic') { var o = { qref: qDef(v.type, v.mic) }; if (k === 'type') o.dpc = TYPES[v.type].co; return o; }
    },
    example: { v: { Q: 12, mu: 5, type: 'depth', len: '40', mic: '10', qref: 1.14, dpel: 0.07, dph: 0.05, dpa: 0.14, dpc: 2.0, duty: 'c' } },
    run: function (v) {
      var T = TYPES[v.type], bag = isBag(v), Lin = bag ? 0 : +(v.type === 'hf' ? v.lenh : v.len), Leq = bag ? 1 : Lin / 10;
      if (!(v.Q > 0) || !(v.mu > 0) || !(v.qref > 0) || !(v.dpel > 0) || !(v.dpa > 0) || !(v.dph >= 0)) return { rows: [], notes: [['Flow, viscosity, reference flow, element ΔP and allowable ΔP must be above zero.', 'bad']] };
      if (!(v.dpa > v.dph)) return { rows: [], notes: [['The housing alone uses up the allowable clean ΔP. Raise the allowable clean ΔP or choose a larger housing.', 'bad']] };
      var f = visF(v.type, v.mu), qL = v.qref * Leq;             // flow per element at 1 cP for this length
      var dpRatio = Math.min(1, (v.dpa - v.dph) / (v.dpel * f));   // ΔP limit on the element medium, laminar: ΔP ∝ q × f
      var qEl = qL * dpRatio;
      var n = Math.max(1, Math.ceil(v.Q / qEl - 1e-9)), qAct = v.Q / n, dpMed = v.dpel * (qAct / qL) * f, dpClean = v.dph + dpMed;
      var qMax = T.max * GPM * Leq, unit10 = bag ? 'per bag' : 'per element';
      var rows = [[bag ? 'Number of bags' : 'Number of ' + Lin + '-inch cartridges', F(n, 0), v.duty === 'c' ? 'in each of two housings (duplex)' : ''],
        ['Flow per ' + (bag ? 'bag' : 'cartridge'), G(qAct, 3), 'm³/h'], ['Allowable flow ' + unit10 + ' at ' + v.mu + ' cP', G(qEl, 3), 'm³/h (' + (dpRatio < 1 ? 'set by clean ΔP' : 'set by the 1 cP flow guide') + ')'],
        ['Viscosity factor on element ΔP', G(f, 3), '× the 1 cP value'], ['Estimated clean ΔP', G(dpClean, 2), 'bar (housing ' + G(v.dph, 2) + ' + element ' + G(dpMed, 2) + '; allowed ' + v.dpa + ')'],
        ['Change-out ΔP', F(v.dpc, 2), 'bar (' + F(v.dpc / dpClean, 0) + ' × clean)']];
      if (!bag) rows.splice(1, 0, ['Total cartridge length needed', F(Math.ceil(v.Q / (qEl / Leq) - 1e-9), 0), '10-inch equivalents']);
      var notes = [['n = Q / q<sub>element</sub>, with q<sub>element</sub> = q<sub>ref</sub> × (L/10 in) × min(1, (ΔP<sub>allowed</sub> − ΔP<sub>housing</sub>) / (ΔP<sub>element</sub> × f(&mu;))). The 1 cP flow guide limits dirt loading; the clean ΔP check cuts the flow further when the liquid is viscous. Only the element medium ΔP scales with viscosity.', 'lead']];
      notes.push([bag ? 'Bag viscosity factor from published bag-maker correction tables (4.5 at 50 cP, 8.3 at 100 cP, 56 at 1,000 cP). It rises more slowly than viscosity. Here it is applied to the bag ΔP only; the housing ΔP is kept fixed.'
        : 'Flow through a cartridge medium is laminar, so the pressure drop rises in proportion to viscosity. Below 1 cP no credit is taken: thin solvents do not let you put more flow through an element, because dirt loading and the maker’s maximum still apply.']);
      if (qAct > qMax) notes.push(['The flow per ' + (bag ? 'bag' : 'cartridge') + ' (' + G(qAct, 3) + ' m³/h) is above the usual hydraulic maximum of about ' + G(qMax, 3) + ' m³/h. Add elements.', 'bad']);
      if (v.mic <= 1 && v.type === 'pleat') notes.push(['Fine pleated grades (1 µm and below) often carry less flow per 10-inch than coarser ones. Check the maker’s curve.', 'warn']);
      if (v.mic <= 5 && bag) notes.push(['Fine felt bags (1 to 5 µm) have a higher clean ΔP than coarse ones. If the solids load is high, a bag pre-filter ahead of a cartridge stage usually works out cheaper.', 'warn']);
      if (v.mu > 20 || n > 50) notes.push(['Viscous duty: ' + n + ' elements at ' + v.mu + ' cP. For viscous liquids the allowable clean ΔP is usually set higher, often several tenths of a bar; confirm with the maker’s viscous-flow curve. Heating the liquid to cut its viscosity, or bags and high-flow elements with more area per housing, also reduce the count.', 'warn']);
      if (v.dpc / dpClean < 3) notes.push(['The change-out ΔP is less than three times the clean ΔP, so the elements will not hold much dirt before change. Add elements or raise the change-out point within the element rating.', 'warn']);
      notes.push([v.duty === 'c' ? 'Continuous duty: fit a duplex set (two housings with a changeover valve), each sized for the full flow, so one side can be opened while the other runs. Vent and drain both sides, and fit a ΔP gauge or transmitter across each.' : 'Batch duty: a single housing is enough if the elements can be changed between batches. Fit a ΔP gauge across it.']);
      notes.push(['Typical, maker-neutral figures. The element maker’s flow and pressure-drop data for your liquid, micron rating and temperature always take precedence. Most cartridges lose collapse strength when hot: check the maximum ΔP at the operating temperature.', 'warn']);
      var tables = [];
      if (!bag) {
        var lens = v.type === 'hf' ? [20, 40, 60] : [10, 20, 30, 40], need = v.Q / (qEl / Leq);
        tables.push({ title: 'Housing options: same total length in other element lengths', head: ['Element length', 'Elements needed', 'Flow per element, m³/h'],
          rows: lens.map(function (L) { var m = Math.ceil(need / (L / 10) - 1e-9); return [L + ' inch', F(m, 0), G(v.Q / m, 3)]; }) });
      }
      tables.push({ title: 'Worked steps', head: ['Step', 'Working'], rows: [
        ['1. Reference flow', 'q_ref = ' + v.qref + ' m³/h ' + (bag ? 'per bag' : 'per 10 inch') + ' at 1 cP' + (bag ? '' : '; × ' + Leq + ' for a ' + Lin + '-inch element = ' + G(v.qref * Leq, 3) + ' m³/h')],
        ['2. Viscosity', 'f(' + v.mu + ' cP) = ' + G(f, 3) + '; element ΔP at ' + G(qL, 3) + ' m³/h would be ' + v.dpel + ' × ' + G(f, 3) + ' = ' + G(v.dpel * f, 3) + ' bar'],
        ['3. Allowable clean ΔP', 'Room for the element (' + v.dpa + ' − ' + v.dph + ') = ' + G(v.dpa - v.dph, 3) + ' bar; ratio ' + G((v.dpa - v.dph) / (v.dpel * f), 3) + (dpRatio < 1 ? ', so ' + G(qL, 3) + ' × ' + G(dpRatio, 3) + ' = ' + G(qEl, 3) + ' m³/h' : ' ≥ 1, so no cut: ' + G(qEl, 3) + ' m³/h')],
        ['4. Number', v.Q + ' / ' + G(qEl, 3) + ' = ' + G(v.Q / qEl, 3) + ' → ' + n],
        ['5. Clean ΔP', v.dph + ' + ' + v.dpel + ' × (' + G(qAct, 3) + ' / ' + G(qL, 3) + ') × ' + G(f, 3) + ' = ' + G(dpClean, 2) + ' bar']] });
      return { rows: rows, tables: tables, notes: notes };
    },
    refs: ['Typical flows per 10-inch depth cartridge at 1 cP from maker-neutral reading of published cartridge data: about 1 US gpm (0.23 m³/h) at 1 µm, 4 gpm at 5 µm, 5 gpm at 10 µm, 6 gpm (1.4 m³/h) at 25 µm and coarser, never above 10 gpm (2.3 m³/h) per 10 inch.',
      'High-flow pleated cartridges (about 6" OD): published maximum ratings up to about 175 gpm per 20-inch element (350 per 40-inch, 500 per 60-inch); 30 gpm (6.8 m³/h) per 10 inch is used as a conservative design flow and 85 gpm (19 m³/h) per 10 inch as the maximum.',
      'Filter bags: housings for size #1 bags are commonly rated to about 90 gpm (20 m³/h) and size #2 to 100 to 180 gpm (23 to 41 m³/h) of water; half of the upper figure is used as a design flow. Clean ΔP 2 psi (0.14 bar) or less for new systems; change-out typically 5 to 15 psi (0.35 to 1.0 bar). Viscosity correction from published bag pressure-drop tables (applied here to the bag ΔP only).',
      'Depth cartridge change-out ΔP typically about 2.4 bar (35 psid) with a maximum of about 4 bar at 21 °C, falling sharply at higher temperature (polypropylene).',
      'Perry’s Chemical Engineers’ Handbook, section on solid–liquid separation (cartridge and bag filters); Darcy’s law for laminar flow through porous media.']
  });
})();
