/* Plant economics: project NPV / IRR / payback, break-even and contribution, capex scaling and Lang factor estimate. Needs pce-kit.js.
   Money is in ₹ lakh (1 lakh = 1,00,000) unless a field says otherwise. */
(function () {
  'use strict';
  const K = window.PCEKit; if (!K) return;
  const F = K.F, G = K.G;
  const L = x => F(x, 2);

  /* ---------- project cash flow: NPV, IRR, payback ---------- */
  function flows(v) {
    const n = Math.max(1, Math.min(40, Math.round(v.life))), t = v.tax / 100, rows = [];
    let book = v.capex, sl = v.dep === 'sl' ? (v.capex - v.salv) / n : 0;
    const cf = [-(v.capex + v.wc)];
    for (let y = 1; y <= n; y++) {
      const gross = v.save * Math.pow(1 + v.esc / 100, y - 1) - v.opex;
      let d = 0;
      if (v.dep === 'sl') d = Math.max(0, Math.min(sl, book - v.salv));
      else if (v.dep === 'wdv') d = book * v.wdv / 100;
      book -= d;
      const taxable = gross - d, taxAmt = v.taxon === 'yes' ? t * taxable : 0;
      let c = gross - taxAmt;
      if (y === n) c += v.salv + v.wc;
      cf.push(c);
      rows.push({ y, gross, d, taxAmt, c });
    }
    return { cf, rows, n };
  }
  const npvAt = (cf, r) => cf.reduce((s, c, i) => s + c / Math.pow(1 + r, i), 0);
  function irr(cf) {
    let lo = -0.99, hi = 10, flo = npvAt(cf, lo), fhi = npvAt(cf, hi);
    if (flo > 0 && fhi > 0) return Infinity;
    if (!(flo > 0 && fhi < 0)) return NaN;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2, f = npvAt(cf, m); if (f > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function payback(cf, r) {
    let cum = 0;
    for (let i = 0; i < cf.length; i++) {
      const c = cf[i] / Math.pow(1 + (r || 0), i), prev = cum; cum += c;
      if (i > 0 && prev < 0 && cum >= 0) return i - 1 + (-prev) / c;
    }
    return NaN;
  }
  K.add('npv', {
    title: 'Project payback, NPV and IRR',
    sub: 'Cash flow of a plant project year by year, with income tax and depreciation. Money in ₹ lakh.',
    inputs: [
      { type: 'head', label: 'Project' },
      { k: 'capex', label: 'Capital cost', unit: '₹ lakh', v: 12, help: 'Installed cost: equipment, erection, piping, electrical, instruments, civil.' },
      { k: 'wc', label: 'Working capital tied up', unit: '₹ lakh', v: 0, help: 'Stocks and credit the project needs; returned at the end. Zero for most saving projects.' },
      { k: 'life', label: 'Project life', unit: 'years', v: 10, step: 1 },
      { k: 'salv', label: 'Salvage value at the end', unit: '₹ lakh', v: 0 },
      { type: 'head', label: 'Yearly benefit' },
      { k: 'save', label: 'Saving or extra margin in year 1', unit: '₹ lakh/yr', v: 5, help: 'Before tax: lower steam, power or solvent cost, or extra contribution from more output.' },
      { k: 'opex', label: 'Running cost of the project', unit: '₹ lakh/yr', v: 0.6, help: 'Power, maintenance, operator time for the new equipment.' },
      { k: 'esc', label: 'Yearly change in the saving', unit: '%/yr', v: 0, neg: true, help: 'For example +5 % if fuel prices are expected to rise.' },
      { type: 'head', label: 'Tax and money' },
      { k: 'taxon', label: 'Include income tax', type: 'sel', v: 'yes', opts: [['yes', 'Yes'], ['no', 'No (pre-tax view)']] },
      { k: 'tax', label: 'Tax rate', unit: '%', v: 25.17, show: v => v.taxon === 'yes', help: '25.17 % is the effective concessional rate (section 200 of the Income-tax Act, 2025, formerly section 115BAA). Ask accounts for your company rate.' },
      { k: 'dep', label: 'Tax depreciation', type: 'sel', v: 'wdv', opts: [['wdv', 'Written-down value (WDV)'], ['sl', 'Straight line'], ['none', 'None (not depreciable)']], show: v => v.taxon === 'yes' },
      { k: 'wdv', label: 'WDV rate', unit: '%/yr', v: 15, show: v => v.taxon === 'yes' && v.dep === 'wdv', help: '15 % is the general rate for plant and machinery; some energy-saving equipment qualifies for 40 %. Check with accounts.' },
      { k: 'rate', label: 'Discount rate (hurdle rate)', unit: '%/yr', v: 12, help: 'The return the company expects from its money, often its cost of capital plus a margin. Ask finance.' }
    ],
    example: { label: 'Condensate recovery', v: { capex: 12, wc: 0, life: 10, salv: 0, save: 5, opex: 0.6, esc: 0, taxon: 'yes', tax: 25.17, dep: 'wdv', wdv: 15, rate: 12 } },
    run(v) {
      if (v.life < 1 || v.tax > 100 || v.wdv > 100 || v.esc <= -100) throw new Error();
      const f = flows(v), r = v.rate / 100, none = f.cf[0] >= 0, npv = npvAt(f.cf, r), i = irr(f.cf), pb = payback(f.cf, 0), dpb = payback(f.cf, r);
      const outlay = v.capex + v.wc, pi = outlay > 0 ? (npv + outlay) / outlay : NaN;
      const notes = [];
      notes.push([npv >= 0 ? `At ${F(v.rate, 1)} % the project is worth <b>₹${L(npv)} lakh</b> more than leaving the money where it earns the hurdle rate: it passes.` : `At ${F(v.rate, 1)} % the project is worth <b>₹${L(-npv)} lakh less</b> than leaving the money where it earns the hurdle rate: it fails on these numbers.`, npv >= 0 ? 'good' : 'bad']);
      if (isFinite(pb) && pb > f.n - 1 && (v.salv > 0 || v.wc > 0)) notes.push(['Payback is reached only with the salvage value or working capital returned in the last year.', 'warn']);
      if (isFinite(pb) && pb <= 3 && npv < 0) notes.push(['A short payback with a negative NPV usually means the benefit stops soon after payback. Check the life.', 'warn']);
      if (!isFinite(pb) && !none) notes.push(['The project never pays back its cost within its life.', 'bad']);
      if (Math.round(v.life) !== v.life || v.life > 40) notes.push([`The life is taken as ${Math.max(1, Math.min(40, Math.round(v.life)))} whole years.`, 'warn']);
      if (v.taxon === 'yes') notes.push(['Tax is worked out on the saving less tax depreciation each year, assuming the company is profitable, so a loss in this project reduces tax on other profits. Ignored for simplicity: the half-rate depreciation for assets used under 180 days in their first year, tax depreciation still unclaimed at the end of the life, and tax on the salvage value (under the block-of-assets rule the sale price reduces the block instead).', '']);
      const tbl = f.rows.map(x => { const disc = x.c / Math.pow(1 + r, x.y); return [String(x.y), L(x.gross), v.taxon === 'yes' ? L(x.d) : '', v.taxon === 'yes' ? L(x.taxAmt) : '', L(x.c), L(disc)]; });
      let cum = f.cf[0], dcum = f.cf[0]; const cumRows = [[0, cum, dcum]];
      f.rows.forEach(x => { cum += x.c; dcum += x.c / Math.pow(1 + r, x.y); cumRows.push([x.y, cum, dcum]); });
      return {
        rows: [['NPV at the hurdle rate', L(npv), '₹ lakh'], ['IRR', i === Infinity ? 'above 1,000' : isFinite(i) ? F(i * 100, 1) : 'none', isFinite(i) || i === Infinity ? '%' : ''], ['Simple payback', none ? 'immediate' : isFinite(pb) ? F(pb, 1) : 'not within life', isFinite(pb) && !none ? 'years' : ''],
          ['Discounted payback', none ? 'immediate' : isFinite(dpb) ? F(dpb, 1) : 'not within life', isFinite(dpb) && !none ? 'years' : ''], ['Profitability index', isFinite(pi) ? F(pi, 2) : '–', 'PV of returns / outlay'], ['Total cash returned', L(f.cf.slice(1).reduce((a, b) => a + b, 0)), '₹ lakh']],
        tables: [{ title: 'Cash flow by year (₹ lakh)', head: ['Year', 'Saving less running cost', 'Tax depreciation', 'Tax', 'Cash flow', 'Discounted'], rows: [['0', '', '', '', L(f.cf[0]), L(f.cf[0])]].concat(tbl) }],
        svg: K.chart([{ name: 'Cumulative cash', pts: cumRows.map(p => [p[0], p[1]]) }, { name: 'Cumulative discounted', pts: cumRows.map(p => [p[0], p[2]]), dash: 1 }], { xl: 'Year', yl: '₹ lakh', title: 'Cumulative cash flow' }),
        notes
      };
    },
    refs: ['NPV = &Sigma; CF<sub>t</sub> / (1 + r)<sup>t</sup>; IRR is the r that makes NPV zero (bisection). Payback is interpolated within the year.', 'Peters, Timmerhaus &amp; West, <i>Plant Design and Economics for Chemical Engineers</i>, 5th ed., ch. 7 and 8.', 'Income-tax Act, 2025 (in force from 1 April 2026): section 33 (depreciation) and section 200 (concessional rate, formerly section 115BAA of the 1961 Act). Rates and rules change; confirm with your accounts team.']
  });

  /* ---------- break-even, contribution and the special-order test ---------- */
  K.add('breakeven', {
    title: 'Break-even and contribution',
    sub: 'For one product: contribution per kg, break-even volume, cost per kg against capacity use, and whether a low-price order adds profit.',
    inputs: [
      { type: 'head', label: 'Product' },
      { k: 'price', label: 'Selling price', unit: '₹/kg', v: 1450 },
      { k: 'vc', label: 'Variable cost', unit: '₹/kg', v: 1000, help: 'Cost that rises with every kg: raw materials, solvent make-up, utilities per batch, packing, effluent treatment, freight.' },
      { k: 'fc', label: 'Fixed cost', unit: '₹ lakh/month', v: 30, help: 'Cost that stays the same whether the plant runs or not: salaries, maintenance contracts, depreciation, interest, insurance, overheads.' },
      { k: 'cap', label: 'Capacity', unit: 'kg/month', v: 12000, step: 1 },
      { k: 'vol', label: 'Current sales', unit: 'kg/month', v: 8000, step: 1 },
      { type: 'head', label: 'Special order (optional)' },
      { k: 'oq', label: 'Order quantity', unit: 'kg/month', v: 2000, step: 1 },
      { k: 'op', label: 'Order price', unit: '₹/kg', v: 1150 },
      { k: 'ox', label: 'Extra variable cost for this order', unit: '₹/kg', v: 20, help: 'Special packing, testing or freight for this customer.' }
    ],
    example: { label: 'Batch API intermediate', v: { price: 1450, vc: 1000, fc: 30, cap: 12000, vol: 8000, oq: 2000, op: 1150, ox: 20 } },
    run(v) {
      if (v.cap <= 0) throw new Error();
      const cm = v.price - v.vc, fcR = v.fc * 1e5, be = cm > 0 ? fcR / cm : Infinity;
      const profit = (cm * v.vol - fcR) / 1e5, full = v.vol > 0 ? v.vc + fcR / v.vol : Infinity;
      const notes = [];
      if (cm <= 0) notes.push(['The price does not even cover the variable cost: every kg sold adds to the loss.', 'bad']);
      else notes.push([`Each kg sold contributes <b>₹${F(cm, 0)}</b> toward fixed cost. The plant breaks even at <b>${F(be, 0)} kg/month</b>, ${F(be / v.cap * 100, 0)} % of capacity.`, be <= v.cap ? 'good' : 'bad']);
      if (be > v.cap && cm > 0) notes.push(['Break-even is above capacity: at this price and cost the plant cannot make a profit on this product alone.', 'bad']);
      if (v.vol > v.cap) notes.push(['Current sales are above capacity.', 'warn']);
      const rows = [['Contribution per kg', F(cm, 0), '₹/kg'], ['Contribution margin', F(v.price > 0 ? cm / v.price * 100 : NaN, 1), '% of price'], ['Break-even volume', isFinite(be) ? F(be, 0) : 'none', isFinite(be) ? 'kg/month' : ''],
        ['Profit at current sales', L(profit), '₹ lakh/month'], ['Full cost per kg at current sales', isFinite(full) ? F(full, 0) : '–', '₹/kg'], ['Margin of safety', isFinite(be) && v.vol > 0 ? F((v.vol - be) / v.vol * 100, 0) : '–', '% of current sales']];
      if (v.oq > 0) {
        const spare = Math.max(0, v.cap - v.vol), fromSpare = Math.min(v.oq, spare), displaced = v.oq - fromSpare;
        const inc = (v.oq * (v.op - v.vc - v.ox) - displaced * cm) / 1e5;
        rows.push(['Special order: change in profit', L(inc), '₹ lakh/month']);
        notes.push([v.op - v.vc - v.ox > 0 && inc > 0
          ? (isFinite(full) && v.op < full ? `The order is priced <b>below full cost</b> (₹${F(full, 0)}/kg) but above variable cost, so it adds` : 'The order adds') + ` <b>₹${L(inc)} lakh a month</b>${displaced > 0 ? ' even after the regular sales it displaces' : ', because it uses spare capacity'}.`
          : (v.op - v.vc - v.ox <= 0 ? 'The order price does not cover its variable cost: it loses money on every kg.' : `The order needs ${F(displaced, 0)} kg/month of capacity now used for regular sales, and the contribution lost there is more than it brings. It reduces profit by ₹${L(-inc)} lakh a month.`), inc > 0 ? 'good' : 'bad']);
        notes.push([(v.op < v.price ? 'Before accepting, check that the low price won&rsquo;t leak to regular customers, and that the order' : 'Before accepting, check that the order') + ' doesn&rsquo;t need fixed cost of its own (extra shift, new equipment).', 'warn']);
      }
      const pts = [], prof = [], tbl = [];
      for (let u = 10; u <= 100; u += 5) { const q = v.cap * u / 100; pts.push([u, v.vc + fcR / q]); prof.push([u, (cm * q - fcR) / 1e5]); }
      [20, 30, 40, 50, 60, 70, 80, 90, 100].forEach(u => { const q = v.cap * u / 100; tbl.push([u + ' %', F(q, 0), F(v.vc + fcR / q, 0), L((cm * q - fcR) / 1e5)]); });
      const svg = K.chart([{ name: 'Full cost per kg', pts }, { name: 'Selling price', pts: [[10, v.price], [100, v.price]], dash: 1 }], { xl: 'Capacity used (%)', yl: '₹/kg', title: 'Cost per kg against capacity use', marks: isFinite(be) && be <= v.cap && be >= v.cap * 0.1 ? [[be / v.cap * 100, v.price, 'break-even']] : [] });
      return { rows, notes, svg, tables: [{ title: 'Cost and profit against capacity use', head: ['Capacity used', 'Output (kg/month)', 'Full cost (₹/kg)', 'Profit (₹ lakh/month)'], rows: tbl }] };
    },
    refs: ['Contribution = price &minus; variable cost. Break-even volume = fixed cost / contribution per kg. Full cost per kg = variable cost + fixed cost / volume.', 'Special order: change in profit = order quantity &times; (order price &minus; variable cost &minus; extra cost) &minus; contribution lost on displaced regular sales.', 'Horngren, Datar &amp; Rajan, <i>Cost Accounting: A Managerial Emphasis</i>, cost-volume-profit analysis and relevant costing.']
  });

  /* ---------- capex: scale a known cost, and Lang factor ---------- */
  K.add('capex-scale', {
    title: 'Scale a known cost to a new size and year',
    sub: 'Six-tenths rule with a cost index, for an order-of-magnitude estimate from an old quote or project.',
    inputs: [
      { k: 'cur', label: 'Known cost is in', type: 'sel', v: 'inr', opts: [['inr', '₹ lakh'], ['usd', 'US$ thousand'], ['eur', '€ thousand']] },
      { k: 'c1', label: 'Known cost', unit: 'in the currency above', v: 40, help: 'From an old purchase order, quote or project. Use the same scope: equipment only, or installed.' },
      { k: 'fx', label: 'Exchange rate', unit: '₹ per $ or €', v: 85, show: v => v.cur !== 'inr', help: 'Use the rate for the year of the new estimate.' },
      { k: 'q1', label: 'Known size', unit: 'any unit', v: 3, help: 'kL, m², kW, t/day... whatever sets the size. Same unit for both.' },
      { k: 'q2', label: 'New size', unit: 'same unit', v: 6 },
      { k: 'n', label: 'Scaling exponent', unit: '', v: 0.6, help: '0.6 is the classic default. Typical values run from about 0.4 to 0.8; check published exponents for the equipment type.' },
      { k: 'i1', label: 'Cost index when the known cost was set', unit: '', v: 708, help: 'Same index for both years, for example the Chemical Engineering Plant Cost Index (CEPCI) annual average. For equipment bought in India, the wholesale price index for machinery or your own purchase history may track prices better.' },
      { k: 'i2', label: 'Cost index now', unit: '', v: 798 },
    ],
    example: { label: '3 kL to 6 kL, 2021 to 2023', v: { cur: 'inr', c1: 40, q1: 3, q2: 6, n: 0.6, i1: 708, i2: 798, fx: 85 } },
    run(v) {
      if (v.q1 <= 0 || v.q2 <= 0 || v.i1 <= 0 || v.i2 <= 0) throw new Error();
      const ratio = v.q2 / v.q1, sz = Math.pow(ratio, v.n), esc = v.i2 / v.i1, c1r = v.cur === 'inr' ? v.c1 : v.c1 * 1000 * v.fx / 1e5, c2 = c1r * sz * esc;
      const notes = [[`Doubling the size multiplies cost by ${F(Math.pow(2, v.n), 2)} at this exponent, not by 2: cost per unit of capacity falls with size.`, 'lead']];
      if (ratio > 10 || ratio < 0.1) notes.push(['The size ratio is beyond about 10: the rule gets unreliable, because a bigger unit often changes design (more stages, a different material, a field-erected vessel).', 'warn']);
      notes.push(['This is a capacity-factored estimate, AACE Class 5: roughly &minus;20 to &minus;50 % and +30 to +100 %. Good for screening, not for a capex approval. Get quotes before the proposal.', 'warn']);
      return { rows: [['Estimated cost', L(c2), '₹ lakh'], ...(v.cur !== 'inr' ? [['Known cost in rupees', L(c1r), '₹ lakh']] : []), ['Size factor', F(sz, 3), '(new/old)^n'], ['Escalation factor', F(esc, 3), 'index now / then'], ['Cost per unit of size', G(c2 / v.q2, 3), '₹ lakh per unit']], notes };
    },
    refs: ['C<sub>2</sub> = C<sub>1</sub> &times; (Q<sub>2</sub>/Q<sub>1</sub>)<sup>n</sup> &times; (I<sub>now</sub>/I<sub>then</sub>).', 'Peters, Timmerhaus &amp; West, <i>Plant Design and Economics for Chemical Engineers</i>, 5th ed., ch. 6 (cost indexes and the six-tenths factor).', 'Chemical Engineering magazine, Plant Cost Index (CEPCI), published monthly.']
  });
  K.add('capex-lang', {
    title: 'Plant cost from equipment cost (Lang factor)',
    sub: 'Fixed capital from the delivered cost of the main equipment, for a new plant or a whole new block.',
    inputs: [
      { k: 'pe', label: 'Delivered cost of main equipment', unit: '₹ lakh', v: 250, help: 'Reactors, columns, exchangers, pumps, tanks, filters, dryers: the sum of quotes, delivered to site.' },
      { k: 'type', label: 'Type of plant', type: 'sel', v: '4.74', opts: [['3.10', 'Solids processing (3.10)'], ['3.63', 'Solids and fluids (3.63)'], ['4.74', 'Fluids processing (4.74)'], ['custom', 'My own factor']] },
      { k: 'lf', label: 'Lang factor', unit: '', v: 4.74, show: v => v.type === 'custom' },
      { k: 'wcp', label: 'Working capital', unit: '% of fixed capital', v: 15, help: 'Typically 10 to 20 % of fixed capital.' }
    ],
    example: { label: 'Fluid plant, ₹250 lakh equipment', v: { pe: 250, type: '4.74', lf: 4.74, wcp: 15 } },
    run(v) {
      const f = v.type === 'custom' ? v.lf : +v.type; if (f < 1) throw new Error();
      const fci = v.pe * f, wc = fci * v.wcp / 100;
      const split = [['Purchased equipment, delivered', v.pe], ['Installation, piping, instruments, electrical, civil, services and engineering', fci - v.pe]];
      return {
        rows: [['Fixed capital', L(fci), '₹ lakh'], ['Working capital', L(wc), '₹ lakh'], ['Total capital', L(fci + wc), '₹ lakh'], ['Lang factor used', F(f, 2), '']],
        notes: [[`Everything around the equipment (installation, piping, instruments, electrical, civil, services and engineering) adds up to ${F(f - 1, 2)} times the equipment cost here. That is why a plant costs far more than its equipment list.`, 'lead'],
          ['An equipment-factored estimate is AACE Class 4 at best: roughly &minus;15 to &minus;30 % and +20 to +50 %. An existing site with utilities, buildings and roads already in place usually needs less; a greenfield site more.', 'warn']],
        tables: [{ title: 'Split of fixed capital (₹ lakh)', head: ['Part', '₹ lakh', '% of fixed capital'], rows: split.map(s => [s[0], L(s[1]), F(s[1] / fci * 100, 0)]) }]
      };
    },
    refs: ['H. J. Lang, &ldquo;Simplified approach to preliminary cost estimates&rdquo;, <i>Chemical Engineering</i>, 55 (6), 112 (1948): factors 3.10, 3.63 and 4.74 on delivered equipment cost.', 'Peters, Timmerhaus &amp; West, <i>Plant Design and Economics for Chemical Engineers</i>, 5th ed., ch. 6, give their own factors on delivered equipment cost: 3.9, 4.1 and 4.8 for fixed capital (4.6, 4.9 and 5.7 for total capital). Use &ldquo;My own factor&rdquo; if your company uses those.']
  });
})();
