/* Loss on drying, vacuum dryer drying time, nitrogen purging and MTSR. Needs pce-kit.js.
   Vapour pressures: Antoine, log10 P(mmHg) = A - B / (C + T °C). */
(function () {
  'use strict';
  const K = window.PCEKit; if (!K) return;
  const F = K.F, G = K.G;

  /* ---------- loss on drying ---------- */
  const dryBasis = l => l / (100 - l) * 100;
  K.add('lod-lab', {
    title: 'LOD from sample weights', sub: 'Weigh the sample before and after drying to constant weight.',
    inputs: [{ k: 'w0', label: 'Empty dish', unit: 'g', v: 25.12 }, { k: 'w1', label: 'Dish + wet sample', unit: 'g', v: 30.14 }, { k: 'w2', label: 'Dish + dried sample', unit: 'g', v: 29.41 }],
    run(v) {
      const wet = v.w1 - v.w0, dry = v.w2 - v.w0; if (!(wet > 0 && dry > 0 && dry <= wet)) throw new Error();
      const l = (wet - dry) / wet * 100;
      return { rows: [['Loss on drying (wet basis)', F(l, 2), '%'], ['Same moisture on dry basis', F(dryBasis(l), 2), 'kg per 100 kg dry'], ['Weight lost', F(wet - dry, 3), 'g'], ['Dry sample', F(dry, 3), 'g']],
        notes: [['LOD counts everything that evaporates: solvent, water and any product that sublimes or breaks down. Use gas chromatography for a named solvent and Karl Fischer for water.', '']] };
    },
    refs: ['LOD (wet basis) = weight lost / wet sample weight × 100. Dry the sample at the temperature, pressure and time given in the product specification.']
  });
  K.add('lod-batch', {
    title: 'Solvent to remove from a wet cake', sub: 'Product weight, solvent to evaporate and the residual solvent if all the LOD is solvent.',
    inputs: [{ k: 'm', label: 'Wet cake', unit: 'kg', v: 228 }, { k: 'l0', label: 'LOD now', unit: '%', v: 15 }, { k: 'l1', label: 'Target LOD', unit: '%', v: 0.5 }],
    run(v) {
      if (!(v.m > 0 && v.l0 < 100 && v.l1 < v.l0)) throw new Error();
      const dry = v.m * (1 - v.l0 / 100), end = dry / (1 - v.l1 / 100), rem = v.m - end;
      return { rows: [['Solvent to remove', F(rem, 1), 'kg'], ['Product at target LOD', F(end, 1), 'kg'], ['Fully dry product', F(dry, 1), 'kg'], ['Solvent in the cake now', F(v.m - dry, 1), 'kg'], ['Share of the solvent removed', F(rem / (v.m - dry) * 100, 1), '%'], ['Target LOD as ppm', F(v.l1 * 1e4, 0), 'ppm']],
        notes: [[`If all of the ${G(v.l1, 2)} % is one solvent, that is up to ${F(v.l1 * 1e4, 0)} ppm. Compare it with the ICH Q3C limit for that solvent, for example 890 ppm for toluene and 3,000 ppm for methanol (Option 1, for doses up to 10 g a day).`, v.l1 * 1e4 > 890 ? 'warn' : '']] };
    },
    refs: ['Fully dry product = wet cake × (1 − LOD/100). Product at target = dry product / (1 − target LOD/100).', 'ICH Q3C, Impurities: Guideline for Residual Solvents.']
  });
  K.add('lod-charge', {
    title: 'Wet weight to charge', sub: 'How much wet material holds the pure weight the recipe asks for.',
    inputs: [{ k: 'need', label: 'Pure material needed', unit: 'kg', v: 150 }, { k: 'l', label: 'LOD of the wet material', unit: '%', v: 12 }, { k: 'a', label: 'Assay on dry basis', unit: '%', v: 98.5 }],
    run(v) {
      if (!(v.need > 0 && v.l < 100 && v.a > 0 && v.a <= 102)) throw new Error();
      const ch = v.need / (1 - v.l / 100) / (v.a / 100), sol = ch * v.l / 100;
      return { rows: [['Charge', F(ch, 1), 'kg wet'], ['Solvent or water that comes with it', F(sol, 1), 'kg'], ['Extra over the recipe weight', F(ch - v.need, 1), 'kg']],
        notes: [['Count the solvent or water that comes with the wet material in the batch volume, and check that the reaction can take it.', '']] };
    },
    refs: ['Charge = pure weight / [(1 − LOD/100) × assay/100], with the assay reported on the dry basis. If the assay is reported as is, leave LOD at zero; the solvent line then reads zero too.']
  });

  /* ---------- drying time in a vacuum contact dryer ---------- */
  const SOL = { methanol: ['Methanol', 8.08097, 1582.271, 239.726, 263], toluene: ['Toluene', 6.95087, 1342.31, 219.187, 86], water: ['Water', 8.07131, 1730.63, 233.426, 539], ethanol: ['Ethanol', 8.1122, 1592.864, 226.184, 202],
    ipa: ['Isopropanol (IPA)', 8.87829, 2010.33, 252.636, 159], ea: ['Ethyl acetate', 7.10179, 1244.95, 217.881, 87.6], acetone: ['Acetone', 7.11714, 1210.595, 229.664, 124], acn: ['Acetonitrile', 7.0735, 1279.2, 224.01, 174], heptane: ['n-Heptane', 6.89385, 1264.37, 216.636, 76] };
  const tb = (s, mbar) => SOL[s][2] / (SOL[s][1] - Math.log10(mbar * 0.750062)) - SOL[s][3];
  /* latent heat at the dryer temperature: Watson, from the value at the normal boiling point; critical temperatures in K */
  const TC = { methanol: 512.6, toluene: 591.8, water: 647.1, ethanol: 513.9, ipa: 508.3, ea: 523.3, acetone: 508.1, acn: 545.5, heptane: 540.2 };
  const latent = (k, T) => SOL[k][4] * Math.pow((TC[k] - T - 273.15) / (TC[k] - tb(k, 1013.25) - 273.15), 0.38);
  const solOpts = Object.keys(SOL).map(k => [k, SOL[k][0]]);
  const X = l => l / (100 - l);
  function dryModel(v) {
    const s = SOL[v.sol], T = tb(v.sol, v.p), dT = v.tj - T, x0 = X(v.l0), xc = X(v.lc), xe = X(v.le), xf = X(v.lf);
    if (!(v.m > 0 && v.a > 0 && v.u > 0 && v.p > 0 && x0 > xf && xf > xe && v.l0 < 100 && v.lc < 100 && v.p <= 1100 && v.cp > 0 && v.cp <= 1.2)) throw new Error();
    if (dT <= 0) return { cold: true, T };
    const lam = latent(v.sol, T), R = v.u * v.a * dT / lam;                                   // kg/h at constant rate
    const xk = Math.min(x0, Math.max(xc, xf)), warm = Math.max(0, T - v.t0) * v.m * (v.cp + x0 * 0.55) / (v.u * v.a * Math.max(1, v.tj - (Math.max(T, v.t0) + v.t0) / 2));
    const t1 = v.m * (x0 - xk) / R;
    let t2 = 0; const xs = Math.min(x0, xc);
    if (xf < xs) t2 = v.m * (xc - xe) / R * Math.log((xs - xe) / (xf - xe));
    const pts = []; const lod = x => x / (1 + x) * 100;
    if (warm > 0) pts.push([0, lod(x0)]);
    for (let i = 0; i <= 10; i++) pts.push([warm + t1 * i / 10, lod(x0 - (x0 - xk) * i / 10)]);
    if (t2 > 0) for (let i = 1; i <= 40; i++) { const t = t2 * i / 40; pts.push([warm + t1 + t, lod(xe + (xs - xe) * Math.exp(-R * t / (v.m * (xc - xe))))]); }
    return { T, dT, R, Rm: x0 < xc ? R * (x0 - xe) / (xc - xe) : R, warm, t1, t2, tot: warm + t1 + t2, rem: v.m * (x0 - xf), pts, lam };
  }
  K.add('drytime', {
    title: 'Vacuum dryer drying time', sub: 'Contact dryers heated through the wall: filter-dryers, cone and paddle dryers, tray dryers.',
    inputs: [
      { type: 'head', label: 'Cake' },
      { k: 'm', label: 'Dry product in the dryer', unit: 'kg', v: 200, help: 'Solids only, without the solvent.' },
      { k: 'sol', label: 'Solvent', type: 'sel', v: 'methanol', opts: solOpts },
      { k: 'l0', label: 'LOD at the start', unit: '%', v: 25 }, { k: 'lf', label: 'LOD to reach', unit: '%', v: 0.5 },
      { k: 'lc', label: 'Critical LOD', unit: '%', v: 10, help: 'Where the surface starts to dry out and the rate begins to fall. Read it off a drying curve; often 5 to 20 %.' },
      { k: 'le', label: 'Equilibrium LOD', unit: '%', v: 0.1, help: 'The lowest LOD this product reaches at these conditions, however long it dries.' },
      { type: 'head', label: 'Dryer' },
      { k: 'a', label: 'Heated area in contact with the cake', unit: 'm²', v: 3, help: 'Only the wall, base or tray area the cake touches.' },
      { k: 'u', label: 'Overall U', unit: 'kcal/h·m²·°C', v: 25, help: 'Often 10 to 80: high for a wet, stirred cake, low for a dry or still bed. Best taken from a past batch.' },
      { k: 'tj', label: 'Jacket temperature', unit: '°C', v: 60 }, { k: 'p', label: 'Vacuum in the dryer', unit: 'mbar abs', v: 50 },
      { k: 't0', label: 'Cake temperature at the start', unit: '°C', v: 25 }, { k: 'cp', label: 'Specific heat of the dry product', unit: 'kcal/kg·°C', v: 0.3 }
    ],
    run(v) {
      const r = dryModel(v);
      if (r.cold) return { rows: [['Solvent boils at', F(r.T, 1), '°C']], notes: [['The jacket is not hotter than the boiling point of the solvent at this pressure, so there is nothing to drive the drying. Lower the pressure or raise the jacket temperature.', 'bad']] };
      const n = [];
      if (r.t1 > 0 && r.t2 > r.t1) n.push([`The falling-rate period takes ${F(r.t2 / r.tot * 100, 0)} % of the time but removes only ${F(v.m * (Math.min(X(v.l0), X(v.lc)) - X(v.lf)) / r.rem * 100, 0)} % of the solvent. Better spinning or blowing before drying shortens the first part only.`, '']);
      if (v.sol === 'water' && r.T < 0.5) n.push(['Water freezes at this pressure. The cake would freeze-dry, and this model does not apply.', 'bad']);
      else if (r.T < 5) n.push([`At ${G(v.p, 3)} mbar this solvent boils at ${F(r.T, 1)} °C, so the condenser needs coolant well below that. If it can't condense, the vapour goes to the vacuum pump and the pressure rises.`, 'warn']);
      n.push(['Near the end the product warms towards the jacket temperature. Keep the jacket below the temperature the product can stand.', '']);
      n.push(['This is an estimate. Fit U, the critical LOD and the equilibrium LOD to one real batch before you rely on it.', 'warn']);
      return { rows: [['Total drying time', F(r.tot, 1), 'h'], ['Warm-up', F(r.warm, 1), 'h'], ['Constant-rate period', F(r.t1, 1), 'h'], ['Falling-rate period', F(r.t2, 1), 'h'], ['Solvent removed', F(r.rem, 1), 'kg'], ['Highest vapour rate', F(r.Rm, 1), 'kg/h'], ['Condenser duty at that rate', F(r.Rm * r.lam, 0), 'kcal/h'], ['Solvent boils at', F(r.T, 1), '°C'], ['Dry product per m² of heated area', F(v.m / v.a, 0), 'kg/m²']],
        svg: K.chart([{ name: 'LOD', pts: r.pts }], { title: 'LOD against drying time', xl: 'Time (h)', yl: 'LOD (%)', ymin: 0 }), notes: n };
    },
    refs: ['Constant rate: evaporation (kg/h) = U·A·(T jacket − T boiling) / latent heat. Falling rate: taken as proportional to the moisture above equilibrium, which gives t = [M(Xc − Xe) / rate]·ln[(Xc − Xe)/(Xf − Xe)], with X on the dry basis.',
      'Boiling temperature from the Antoine equation at the dryer pressure; latent heat corrected to that temperature with the Watson equation. Bound solvent, solvent of crystallisation and case-hardened lumps dry more slowly than this model.', 'Perry\'s Chemical Engineers\' Handbook, solids-drying fundamentals.']
  });
  K.add('dryscale', {
    title: 'Scale a drying time from lab or pilot', sub: 'Same product, same solvent and same LODs. The cake load per m², the temperature difference and U change.',
    inputs: [
      { k: 'sol', label: 'Solvent', type: 'sel', v: 'methanol', opts: solOpts },
      { type: 'head', label: 'Measured trial' },
      { k: 't1', label: 'Drying time', unit: 'h', v: 3 }, { k: 'm1', label: 'Dry product', unit: 'kg', v: 5 }, { k: 'a1', label: 'Heated area in contact', unit: 'm²', v: 0.25 }, { k: 'j1', label: 'Jacket temperature', unit: '°C', v: 60 }, { k: 'p1', label: 'Vacuum', unit: 'mbar abs', v: 50 },
      { type: 'head', label: 'Plant dryer' },
      { k: 'm2', label: 'Dry product', unit: 'kg', v: 200 }, { k: 'a2', label: 'Heated area in contact', unit: 'm²', v: 3 }, { k: 'j2', label: 'Jacket temperature', unit: '°C', v: 60 }, { k: 'p2', label: 'Vacuum', unit: 'mbar abs', v: 50 },
      { k: 'ur', label: 'Plant U compared with the trial', unit: '%', v: 100, help: '100 % if the cake is stirred the same way. Lower for a deeper or less stirred bed.' }
    ],
    run(v) {
      if (!(v.t1 > 0 && v.m1 > 0 && v.a1 > 0 && v.m2 > 0 && v.a2 > 0 && v.ur > 0 && v.p1 > 0 && v.p2 > 0)) throw new Error();
      const d1 = v.j1 - tb(v.sol, v.p1), d2 = v.j2 - tb(v.sol, v.p2); if (!(d1 > 0 && d2 > 0)) return { rows: [['Solvent boils at, trial', F(v.j1 - d1, 1), '°C'], ['Solvent boils at, plant', F(v.j2 - d2, 1), '°C']], notes: [['A jacket is not hotter than the boiling point of the solvent at that pressure, so there is nothing to drive the drying.', 'bad']] };
      const l1 = v.m1 / v.a1, l2 = v.m2 / v.a2, t = v.t1 * (l2 / l1) * (d1 / d2) / (v.ur / 100);
      return { rows: [['Plant drying time', F(t, 1), 'h'], ['Times longer than the trial', F(t / v.t1, 1), '×'], ['Cake load, trial', F(l1, 0), 'kg/m²'], ['Cake load, plant', F(l2, 0), 'kg/m²'], ['Jacket minus boiling point, trial', F(d1, 1), '°C'], ['Jacket minus boiling point, plant', F(d2, 1), '°C']],
        notes: [[`The plant carries ${F(l2 / l1, 2)} times the cake per square metre, has ${F(d2 / d1, 2)} times the temperature difference and ${F(v.ur / 100, 2)} times the U of the trial. Drying time rises with the first and falls with the other two.`, ''], ['If drying is limited by solvent moving inside the crystals, the time depends on particle size and temperature, and changes less with cake load than this shows.', 'warn']] };
    },
    refs: ['t plant = t trial × (M/A) plant / (M/A) trial × ΔT trial / ΔT plant × U trial / U plant. Valid while heat through the wall sets the drying rate.']
  });

  /* ---------- nitrogen purging ---------- */
  const ATM = 1.01325, N2W = 'Vent to a safe place outdoors. Nitrogen can kill without warning: test the air before anyone enters.';
  K.add('n2purge-cyc', {
    title: 'Pressure or vacuum purge', sub: 'How many cycles bring the oxygen below the limit, and how much nitrogen they use.',
    inputs: [
      { k: 'mode', label: 'Method', type: 'sel', v: 'p', opts: [['p', 'Pressure purge: pressurise with nitrogen, then vent'], ['v', 'Vacuum purge: pull vacuum, then break with nitrogen']] },
      { k: 'V', label: 'Gas space to purge', unit: 'm³', v: 2.5, help: 'The full vessel volume if it is empty, plus connected lines and the condenser if they are open to it.' },
      { k: 'ph', label: 'Nitrogen pressure', unit: 'bar g', v: 1, show: v => v.mode === 'p' },
      { k: 'pv', label: 'Vacuum reached', unit: 'mbar abs', v: 100, show: v => v.mode === 'v' },
      { k: 'y0', label: 'Oxygen at the start', unit: '%', v: 21 }, { k: 'yn', label: 'Oxygen in the nitrogen', unit: '%', v: 0.1, help: '0.1 % for 99.9 % nitrogen; PSA nitrogen is often 0.1 to 1 %.' },
      { k: 't', label: 'Gas temperature', unit: '°C', v: 25 },
      { type: 'head', label: 'Oxygen limit' },
      { k: 'by', label: 'Set the target from', type: 'sel', v: 'loc60', opts: [['loc60', 'LOC, no continuous oxygen monitoring with interlock'], ['loc2', 'LOC, with continuous oxygen monitoring and interlock'], ['man', 'My own target']] },
      { k: 'loc', label: 'LOC of the vapour or gas', unit: '%', v: 9.5, show: v => v.by !== 'man', help: 'With nitrogen, from NFPA 69 (adjusted values) or your own test: about 9.5 % for toluene, 8 % for methanol, 4.6 % for hydrogen. A hot or pressurised vessel can have a lower LOC.' },
      { k: 'yt', label: 'Target oxygen', unit: '%', v: 5, show: v => v.by === 'man' }
    ],
    example: { label: 'Example: empty 2.5 m³ reactor, toluene', v: {} },
    run(v) {
      const tgt = v.by === 'man' ? v.yt : v.by === 'loc2' ? (v.loc >= 5 ? v.loc - 2 : 0.6 * v.loc) : (v.loc >= 7.5 ? v.loc - 4.5 : 0.4 * v.loc);
      const hi = v.mode === 'p' ? v.ph + ATM : ATM, lo = v.mode === 'p' ? ATM : v.pv / 1000;
      if (!(v.V > 0 && lo > 0 && hi > lo && v.y0 > 0 && v.y0 <= 21.1 && tgt > 0 && tgt < 21 && (v.by === 'man' || v.loc < 21) && v.t > -270)) throw new Error();
      const r = lo / hi, per = v.V * (hi - lo) / ATM * 273.15 / (v.t + 273.15), rows = [];
      if (v.yn >= tgt) return { rows: [['Target oxygen', F(tgt, 1), '%']], notes: [['This nitrogen holds more oxygen than the target allows. No number of cycles will reach it. Use purer nitrogen.', 'bad']] };
      const n = v.y0 <= tgt ? 0 : Math.ceil(Math.log((tgt - v.yn) / (v.y0 - v.yn)) / Math.log(r) - 1e-9), y = i => v.yn + (v.y0 - v.yn) * Math.pow(r, i);
      if (n > 200) throw new Error();
      for (let i = 0; i <= Math.min(n + 2, 12); i++) rows.push([String(i), F(y(i), 2), F(per * i, 1), y(i) <= tgt + 1e-7 ? 'yes' : 'no']);
      const notes = [];
      if (v.mode === 'p') notes.push([`Check that the vessel, sight glasses and hoses are rated for ${G(v.ph, 3)} bar g, and that the relief device won't open.`, 'warn']);
      else notes.push(['Check that the vessel is rated for full vacuum, and hold the vacuum to test for leaks: a leaking flange draws air in on every cycle.', 'warn']);
      if (v.by === 'loc2' && v.loc < 5) notes.push(['The LOC is below 5 %, so the target is 60 % of it.', '']);
      if (v.by === 'loc60' && v.loc < 7.5) notes.push(['The LOC is below 7.5 %, so the target is 40 % of it.', '']);
      if (v.by === 'man') notes.push(['Check this target against the LOC of your material. It is not compared with any limit here.', 'warn']);
      notes.push(['The sum assumes the gas mixes fully in each cycle. Dead legs, dip pipes and long nozzles purge slowly. Confirm with an oxygen analyser before charging solvent.', 'warn'], [N2W, 'bad']);
      return { rows: [['Cycles needed', F(n, 0), ''], ['Oxygen after them', F(y(n), 2), '%'], ['Target oxygen', F(tgt, 2), '%'], ['Nitrogen per cycle', F(per, 2), 'Nm³'], ['Nitrogen in total', F(per * n, 2), 'Nm³'], ['Oxygen left after each cycle', F(r * 100, 0), '% of before']],
        tables: [{ title: 'Oxygen after each cycle', head: ['Cycle', 'Oxygen (%)', 'Nitrogen used (Nm³)', 'At or below target'], rows }], notes };
    },
    refs: ['A pressure purge starts and vents at atmospheric pressure; a vacuum purge starts at and is broken back to it. O₂ after n cycles = O₂ in nitrogen + (O₂ start − O₂ in nitrogen) × (P low / P high)ⁿ, pressures absolute. Nitrogen per cycle = V × (P high − P low) / 1.013, corrected to 0 °C.',
      'NFPA 69, Standard on Explosion Prevention Systems: 2019 and 2024 editions, 7.7.2: with continuous monitoring and safety interlocks, at least 2 percentage points below the LOC, or at or below 60 % of an LOC under 5 %. Without them, at least 4.5 points below the LOC, or at or below 40 % of an LOC under 7.5 %, with the oxygen checked on a regular schedule.']
  });
  K.add('n2purge-sweep', {
    title: 'Sweep-through purge', sub: 'Nitrogen flows in at one nozzle and out at another. For vessels that take neither pressure nor vacuum.',
    inputs: [{ k: 'V', label: 'Gas space to purge', unit: 'm³', v: 2.5 }, { k: 'q', label: 'Nitrogen flow', unit: 'Nm³/h', v: 20 }, { k: 'y0', label: 'Oxygen at the start', unit: '%', v: 21 }, { k: 'yn', label: 'Oxygen in the nitrogen', unit: '%', v: 0.1 }, { k: 'yt', label: 'Target oxygen', unit: '%', v: 5 },
      { k: 'k', label: 'Mixing factor', unit: '0 to 1', v: 0.25, help: '1 is perfect mixing. 0.25 is a cautious figure for one inlet and one outlet; lower if they are close together.' }, { k: 't', label: 'Gas temperature', unit: '°C', v: 25 }],
    run(v) {
      if (!(v.V > 0 && v.q > 0 && v.k > 0 && v.k <= 1 && v.y0 > v.yt && v.y0 <= 21.1 && v.t > -270)) throw new Error();
      if (v.yn >= v.yt) return { rows: [['Target oxygen', F(v.yt, 1), '%']], notes: [['This nitrogen holds more oxygen than the target allows. Use purer nitrogen.', 'bad']] };
      const ch = Math.log((v.y0 - v.yn) / (v.yt - v.yn)), vn = v.V * 273.15 / (v.t + 273.15), n = vn * ch / v.k, id = vn * ch;
      return { rows: [['Nitrogen needed', F(n, 1), 'Nm³'], ['Purge time', F(n / v.q * 60, 0), 'min'], ['Volume changes', F(ch / v.k, 1), ''], ['Nitrogen with perfect mixing', F(id, 1), 'Nm³']],
        notes: [['The mixing factor is a judgement, not a measurement. Put the inlet and the vent at opposite ends, and measure oxygen at the vent and at the far corner.', 'warn'], ['Keep the vent open and unrestricted. A sweep purge must not pressurise the vessel.', ''], [N2W, 'bad']] };
    },
    refs: ['Nitrogen = V × ln[(O₂ start − O₂ in nitrogen) / (O₂ target − O₂ in nitrogen)] / mixing factor, for a well-mixed gas space at atmospheric pressure.', 'NFPA 69, annex on purging methods.']
  });

  /* ---------- MTSR and Stoessel class ---------- */
  function cls(tp, mtsr, mtt, td) {
    if (mtsr >= td) return td <= mtt ? 5 : 4;      // ties go to the more severe class
    if (mtsr >= mtt) return 3;
    return mtt < td ? 1 : 2;
  }
  const CT = { 1: 'No boiling and no decomposition expected at the MTSR.', 2: 'The MTSR is below the decomposition limit, but if the batch stays hot for long it can drift up to it, and boiling won\'t stop it.', 3: 'The batch reaches its boiling point first. Boiling holds the temperature only if the condenser and vent can take the vapour.', 4: 'Boiling is the only barrier before decomposition. If the condenser fails or is too small, the decomposition follows.', 5: 'The decomposition starts before boiling can help. Change the process, and don\'t rely on emergency measures alone.' };
  K.add('mtsr', {
    title: 'MTSR and criticality class', sub: 'How hot the batch gets if cooling fails at the worst moment.',
    inputs: [
      { type: 'head', label: 'Heat of the reaction' },
      { k: 'by', label: 'Heat given as', type: 'sel', v: 'kg', opts: [['kg', 'kcal per kg of batch'], ['mol', 'kcal per mol of limiting reagent'], ['tot', 'Total kcal for the batch']] },
      { k: 'qk', label: 'Heat released', unit: 'kcal/kg batch', v: 62, show: v => v.by === 'kg', help: 'Per kg of the final batch, all reagents in.' },
      { k: 'qm', label: 'Heat released', unit: 'kcal/mol', v: 30, show: v => v.by === 'mol' }, { k: 'nm', label: 'Limiting reagent', unit: 'kmol', v: 6.2, show: v => v.by === 'mol' },
      { k: 'qt', label: 'Heat released', unit: 'kcal', v: 186000, show: v => v.by === 'tot' },
      { k: 'M', label: 'Final batch weight', unit: 'kg', v: 3000 }, { k: 'cp', label: 'Specific heat of the batch', unit: 'kcal/kg·°C', v: 0.43, help: 'About 0.4 to 0.5 for organic solvents and 1.0 for water. In kcal, not kJ: divide kJ/kg·°C by 4.187.' },
      { type: 'head', label: 'When cooling fails' },
      { k: 'tp', label: 'Process temperature', unit: '°C', v: 60 },
      { k: 'x', label: 'Largest accumulation', unit: '%', v: 46, help: 'Reagent added but not yet reacted, as a share of the full recipe amount. 100 % when everything is charged at the start. From reaction calorimetry for a dosed batch.' },
      { k: 'Mf', label: 'Batch weight at that moment', unit: 'kg', v: 3000, help: 'Less than the final weight if dosing is not finished. If unsure, use the weight before dosing: it gives the higher answer.' },
      { type: 'head', label: 'Limits' },
      { k: 'mtt', label: 'MTT (boiling point or relief temperature)', unit: '°C', v: 111, help: 'Boiling point at the operating pressure, with the vent path open.' },
      { k: 'hastd', label: 'Is TD24 known?', type: 'sel', v: 'yes', opts: [['yes', 'Yes, from testing'], ['no', 'No']] },
      { k: 'td', label: 'TD24', unit: '°C', v: 140, show: v => v.hastd === 'yes', help: 'Temperature at which the decomposition would take 24 hours to run away. From adiabatic testing or a DSC evaluation. Do not enter the DSC onset: TD24 is usually well below it.' }
    ],
    example: { label: 'Example: 3,000 kg toluene batch, 1 h dosing', v: {} },
    run(v) {
      const Q = v.by === 'kg' ? v.qk * v.M : v.by === 'mol' ? v.qm * 1000 * v.nm : v.qt;
      if (!(Q > 0 && v.M > 0 && v.cp >= 0.2 && v.cp <= 1.2 && v.x <= 100 && v.Mf > 0 && v.Mf <= v.M * 1.0001 && v.mtt >= v.tp)) throw new Error();
      const ad = Q / (v.M * v.cp), eff = ad * v.M / v.Mf, mtsr = v.tp + v.x / 100 * eff, has = v.hastd === 'yes', lim = has ? Math.min(v.mtt, v.td) : v.mtt, xmax = Math.max(0, Math.min(100, Math.ceil((lim - v.tp) / eff * 100 - 1e-9) - 1));
      const rows = [['MTSR', F(mtsr, 0), '°C'], ['Adiabatic temperature rise, full reaction', F(ad, 0), '°C']], notes = [];
      if (has && v.td <= v.tp) { rows.push(['TD24', F(v.td, 0), '°C']); return { rows, notes: [['TD24 is at or below the process temperature. The batch can run away at normal operating temperature. Do not run it at these conditions.', 'bad']] }; }
      if (has) { const c = cls(v.tp, mtsr, v.mtt, v.td); rows.splice(1, 0, ['Stoessel criticality class', String(c), '(1 to 5)']); notes.push([`<b>Class ${c}.</b> ${CT[c]}`, c === 1 && lim - mtsr > 10 ? 'good' : c <= 3 ? 'warn' : 'bad']); }
      else notes.push(['Without TD24 the class can\'t be given. Test the final reaction mass, not only the raw materials, before scale-up. Staying below the MTT does not show the batch is safe.', 'bad'], [mtsr > v.mtt ? 'The MTSR is above the MTT: the batch would reach its boiling point.' : 'The MTSR is below the MTT.', mtsr > v.mtt ? 'warn' : '']);
      rows.push(['Severity of the main reaction alone', ad < 50 ? 'low' : ad <= 200 ? 'medium' : 'high', ''], [`Accumulation that keeps the MTSR below ${has && v.td < v.mtt ? 'TD24' : 'the MTT'}`, F(xmax, 0), '% or less'], ['MTSR with everything charged at once', F(v.tp + ad, 0), '°C']);
      if (v.mtt <= v.tp) notes.push(['The process runs at its boiling point, so a cooling failure is held only by the condenser and the vent. Check what happens if the condenser fails.', 'warn']);
      else if (v.x > xmax) notes.push([`Accumulation would have to come down from ${F(v.x, 0)} % to ${F(xmax, 0)} % or less. Dose more slowly, or change the process. Don\'t change the reaction temperature on this result alone: running cooler can raise the accumulation, and running warmer brings the batch closer to boiling and decomposition. Measure the accumulation again after any change.`, 'warn']);
      if (has && cls(v.tp, mtsr, v.mtt, v.td) <= 3 && lim - mtsr <= 10 && lim > mtsr) notes.push(['The MTSR is within 10 °C of a limit. A small error in the heat or the accumulation could change the class.', 'warn']);
      notes.push(['The result assumes dosing stops when cooling fails. Interlock it.', 'warn']);
      notes.push(['This is a screening result. It leaves out side reactions, gas evolution and the pressure they cause. If the reaction or decomposition gives off gas, the class alone is not enough. Use tested data and have the result checked by someone qualified in reaction safety.', 'warn']);
      return { rows, notes };
    },
    refs: ['ΔTad = Q / (M × cp). MTSR = Tp + accumulation × ΔTad × (final weight / weight at the time of failure).', 'Stoessel, F., <i>Thermal Safety of Chemical Processes</i>, 2nd ed., Wiley-VCH, 2020: criticality classes 1 to 5, and severity bands of 50 and 200 °C.']
  });
})();
