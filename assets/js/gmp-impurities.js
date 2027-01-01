/* Impurity limits: residual solvents (ICH Q3C R9), elemental impurities (ICH Q3D R2), nitrosamines (CPCA), Q3A thresholds, ICH M7 TTC. Engine: window.PCE_IMP. */
(function () {
  'use strict';
  // ICH Q3C(R9). Class 2: [name, PDE mg/day, ppm]
  const C1 = [['Benzene', 2], ['Carbon tetrachloride', 4], ['1,2-Dichloroethane', 5], ['1,1-Dichloroethene', 8], ['1,1,1-Trichloroethane', 1500]];
  const C2 = [['Acetonitrile', 4.1, 410], ['Chlorobenzene', 3.6, 360], ['Chloroform', 0.6, 60], ['Cumene', 0.7, 70], ['Cyclohexane', 38.8, 3880], ['Cyclopentyl methyl ether', 15, 1500], ['1,2-Dichloroethene', 18.7, 1870], ['Dichloromethane', 6.0, 600], ['1,2-Dimethoxyethane', 1.0, 100], ['N,N-Dimethylacetamide', 10.9, 1090], ['N,N-Dimethylformamide', 8.8, 880], ['1,4-Dioxane', 3.8, 380], ['2-Ethoxyethanol', 1.6, 160], ['Ethylene glycol', 6.2, 620], ['Formamide', 2.2, 220], ['Hexane', 2.9, 290], ['Methanol', 30.0, 3000], ['2-Methoxyethanol', 0.5, 50], ['Methyl butyl ketone', 0.5, 50], ['Methylcyclohexane', 11.8, 1180], ['Methyl isobutyl ketone', 45, 4500], ['N-Methylpyrrolidone', 5.3, 530], ['Nitromethane', 0.5, 50], ['Pyridine', 2.0, 200], ['Sulfolane', 1.6, 160], ['tert-Butyl alcohol', 35, 3500], ['Tetrahydrofuran', 7.2, 720], ['Tetralin', 1.0, 100], ['Toluene', 8.9, 890], ['1,1,2-Trichloroethene', 0.8, 80], ['Xylene', 21.7, 2170]];
  const C3 = ['Acetic acid', 'Acetone', 'Anisole', '1-Butanol', '2-Butanol', 'Butyl acetate', 'tert-Butyl methyl ether', 'Dimethyl sulfoxide', 'Ethanol', 'Ethyl acetate', 'Ethyl ether', 'Ethyl formate', 'Formic acid', 'Heptane', 'Isobutyl acetate', 'Isopropyl acetate', 'Methyl acetate', '3-Methyl-1-butanol', 'Methyl ethyl ketone', '2-Methyl-1-propanol', '2-Methyltetrahydrofuran', 'Pentane', '1-Pentanol', '1-Propanol', '2-Propanol', 'Propyl acetate', 'Triethylamine'];
  // ICH Q3D(R2) Table A.2.1, µg/day: [el, class, oral, parenteral, inhalation]
  const EL = [['Cd', '1', 5, 2, 3], ['Pb', '1', 5, 5, 5], ['As', '1', 15, 15, 2], ['Hg', '1', 30, 3, 1], ['Co', '2A', 50, 5, 3], ['V', '2A', 100, 10, 1], ['Ni', '2A', 200, 20, 6], ['Tl', '2B', 8, 8, 8], ['Au', '2B', 300, 300, 3], ['Pd', '2B', 100, 10, 1], ['Ir', '2B', 100, 10, 1], ['Os', '2B', 100, 10, 1], ['Rh', '2B', 100, 10, 1], ['Ru', '2B', 100, 10, 1], ['Se', '2B', 150, 80, 130], ['Ag', '2B', 150, 15, 7], ['Pt', '2B', 100, 10, 1], ['Li', '3', 550, 250, 25], ['Sb', '3', 1200, 90, 20], ['Ba', '3', 1400, 700, 300], ['Mo', '3', 3000, 1500, 10], ['Cu', '3', 3000, 300, 30], ['Sn', '3', 6000, 600, 60], ['Cr', '3', 11000, 1100, 3]];
  const CPCA = { 1: 18, '1f': 26.5, 2: 100, 3: 400, 4: 1500, 5: 1500 };                       // ng/day
  const solventLimit = (pdeMg, doseG) => pdeMg * 1000 / doseG;                   // ppm (µg/g)
  const elementLimit = (pdeUg, doseG) => pdeUg / doseG;                          // µg/g
  const nitrosamineLimit = (aiNg, mddMg) => aiNg / mddMg;                        // ng/mg = ppm
  function q3a(mddG) {
    const lo = mddG <= 2;
    return lo ? { rep: 0.05, id: Math.min(0.10, 1.0 / (mddG * 1000) * 100), qual: Math.min(0.15, 1.0 / (mddG * 1000) * 100) } : { rep: 0.03, id: 0.05, qual: 0.05 };
  }
  const M7 = [['Up to 1 month', 120], ['More than 1 month to 12 months', 20], ['More than 1 year to 10 years', 10], ['More than 10 years to lifetime', 1.5]];
  window.PCE_IMP = { C1, C2, C3, EL, CPCA, solventLimit, elementLimit, nitrosamineLimit, q3a, M7 };
  if (typeof document === 'undefined') return;
  const root = document.getElementById('imp'); if (!root) return;
  const $ = s => root.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sig = v => v == null || !isFinite(v) ? '–' : v >= 1000 ? Math.round(v).toLocaleString('en-IN') : v >= 10 ? (+v.toFixed(1)).toString() : (+v.toPrecision(3)).toString();
  let tab = 'solv';
  const TABS = [['solv', 'Residual solvents (Q3C)'], ['elem', 'Elemental impurities (Q3D)'], ['nitro', 'Nitrosamines'], ['q3a', 'Organic impurities (Q3A, M7)']];
  root.innerHTML = '<div class="gm-tabs" role="tablist" aria-label="Impurity type">' + TABS.map(t => '<button type="button" role="tab" id="imp-t-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="imp-p" aria-selected="' + (t[0] === tab) + '"' + (t[0] === tab ? '' : ' tabindex="-1"') + '>' + t[1] + '</button>').join('') + '</div><div id="imp-p" role="tabpanel" aria-labelledby="imp-t-solv"></div>';
  const KEEP = {};   // values typed in each tab, kept when switching tabs
  const dose = (id, v, lab) => '<label class="gm-f">' + lab + '<input type="number" min="0" step="any" id="' + id + '" value="' + esc(KEEP[id] != null ? KEEP[id] : v) + '"></label>';
  function panel() {
    const p = $('#imp-p'); p.setAttribute('aria-labelledby', 'imp-t-' + tab);
    if (tab === 'solv') {
      p.innerHTML = '<div class="gm-card"><div class="gm-row">' + dose('s-dose', 10, 'Daily dose of drug product, g/day') + '<label class="gm-f wide">Show<select id="s-show"><option value="2">Class 2 (limit)</option><option value="1">Class 1 (avoid)</option><option value="3">Class 3 (low toxicity)</option></select></label><label class="gm-f wide">Find a solvent<input type="search" id="s-find" placeholder="e.g. toluene" value="' + esc(KEEP['s-find'] || '') + '"></label></div>' +
        '<p class="gm-hint">Option 1 uses the ppm limits, which assume 10 g of drug product a day: an API that meets them needs no further calculation. For a lower daily dose, Option 2 allows a higher concentration: limit (ppm) = PDE (mg/day) × 1000 ÷ daily dose (g/day). In the finished product the total from all ingredients must stay within the PDE.</p><div class="gm-scroll" id="s-tab"></div></div>';
      solv();
    } else if (tab === 'elem') {
      p.innerHTML = '<div class="gm-card"><div class="gm-row">' + dose('e-dose', 10, 'Daily dose of drug product, g/day') + '<label class="gm-f">Route<select id="e-route"><option value="2">Oral</option><option value="3">Parenteral</option><option value="4">Inhalation</option></select></label></div>' +
        '<p class="gm-hint">Permitted concentration (µg/g) = PDE (µg/day) ÷ daily dose (g/day); Option 1 uses 10 g/day. The control threshold is 30 % of the PDE: below it, extra controls are not normally needed. Class 1 and 2A elements must be assessed for every product. Class 2B elements only when added on purpose (for example a palladium catalyst). Class 3 elements when added on purpose; if not added, all of them for inhalation products, and only Li, Sb and Cu for parenteral products.</p><div class="gm-scroll" id="e-tab"></div></div>';
      elem();
    } else if (tab === 'nitro') {
      p.innerHTML = '<div class="gm-card"><div class="gm-row"><label class="gm-f">Potency category (CPCA)<select id="n-cat"><option value="1">1: 18 ng/day (EMA)</option><option value="1f">1: 26.5 ng/day (US FDA)</option><option value="2">2: 100 ng/day</option><option value="3">3: 400 ng/day</option><option value="4">4: 1500 ng/day</option><option value="5">5: 1500 ng/day</option><option value="x">Other: enter the limit</option></select></label><label class="gm-f">Acceptable intake, ng/day<input type="number" min="0" step="any" id="n-ai" value="18"></label>' + dose('n-mdd', 500, 'Maximum daily dose of API, mg/day') + '</div><div class="gm-res" id="n-out"></div>' +
        '<p class="gm-hint">Limit (ppm in the API) = acceptable intake (ng/day) ÷ maximum daily dose (mg/day). The category comes from the carcinogenic potency categorisation approach, which scores the structure around the N-nitroso group; use a published compound-specific limit where one exists. Where more than one nitrosamine is present, the total risk must stay within the limit of the most potent one, or the combined approach your regulator accepts.</p></div>';
      nitro();
    } else {
      p.innerHTML = '<div class="gm-card"><h2>ICH Q3A thresholds for a new drug substance</h2><div class="gm-row">' + dose('a-mdd', 0.5, 'Maximum daily dose, g/day') + '</div><div id="a-out"></div>' +
        '<p class="gm-hint">Reporting, identification and qualification thresholds as a percentage of the API (or 1.0 mg/day total daily intake, whichever is lower, for doses up to 2 g/day). They do not apply to mutagenic impurities, which follow ICH M7.</p></div>' +
        '<div class="gm-card"><h2>ICH M7: mutagenic impurities</h2><div class="gm-row">' + dose('m-mdd', 500, 'Maximum daily dose of API, mg/day') + '<label class="gm-f wide">Treatment duration<select id="m-dur">' + M7.map((x, i) => '<option value="' + i + '"' + (i === 3 ? ' selected' : '') + '>' + x[0] + ' (' + x[1] + ' µg/day)</option>').join('') + '</select></label></div><div class="gm-res" id="m-out"></div>' +
        '<p class="gm-hint">Threshold of toxicological concern: 1.5 µg/day for lifetime exposure, higher for shorter treatment. Limit (ppm) = acceptable intake (µg/day) × 1000 ÷ daily dose (mg/day). Nitrosamines and other cohort-of-concern compounds are excluded from the TTC; for nitrosamines use the Nitrosamines tab.</p></div>';
      q3aRun();
    }
  }
  const num = id => parseFloat(($(id) || {}).value);
  function solv() {
    const d = num('#s-dose'), t = $('#s-tab'); if (!t) return;
    const fq = (($('#s-find') || {}).value || '').trim().toLowerCase(), hit = n => !fq || n.toLowerCase().includes(fq);
    const sh = ($('#s-show') || {}).value || '2';
    if (!(d > 0)) { t.innerHTML = '<p class="gm-warn">Enter a daily dose above zero.</p>'; return; }
    if (fq) {   // search across all three classes, closest names first
      const all = C1.map(x => [x[0], 'Class 1', '–', x[1] + ' (fixed limit)', '–']).concat(C2.map(x => [x[0], 'Class 2', x[1], x[2].toLocaleString('en-IN'), sig(solventLimit(x[1], d))]), C3.map(x => [x, 'Class 3', '50 or more', '5000', '5000 without justification']));
      const rank = n => { n = n.toLowerCase(); return n === fq ? 0 : n.startsWith(fq) ? 1 : n.split(/[\s,()-]+/).some(w => w.startsWith(fq)) ? 2 : 3; };
      const m = all.filter(x => hit(x[0])).sort((x, y) => rank(x[0]) - rank(y[0]) || x[0].localeCompare(y[0]));
      t.innerHTML = m.length ? '<table class="gm-t"><thead><tr><th>Solvent</th><th>Class</th><th>PDE, mg/day</th><th>Option 1 limit, ppm</th><th>Limit at ' + sig(d) + ' g/day, ppm</th></tr></thead><tbody>' + m.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + x[1] + '</td><td>' + x[2] + '</td><td>' + x[3] + '</td><td><b>' + x[4] + '</b></td></tr>').join('') + '</tbody></table><p class="gm-hint">Clear the search to browse by class.</p>' : '<p class="gm-warn">No solvent matches “' + esc(fq) + '”. ICH Q3C lists only the solvents shown in the three classes.</p>';
      return;
    }
    if (sh === '1') t.innerHTML = '<table class="gm-t"><thead><tr><th>Class 1 solvent</th><th>Limit, ppm</th></tr></thead><tbody>' + C1.filter(x => hit(x[0])).map(x => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>').join('') + '</tbody></table><p class="gm-hint">Avoid Class 1 solvents unless strongly justified in a risk-benefit assessment; if they cannot be avoided, keep within these limits.</p>';
    else if (sh === '3') t.innerHTML = '<p>Class 3 solvents have a PDE of 50 mg/day or more. Up to 5000 ppm (0.5 %) is acceptable without justification; higher amounts can be accepted if they are realistic for manufacture and GMP and are justified. A loss on drying test can be used when only Class 3 solvents are present.</p><p class="gm-hint">' + C3.filter(hit).join(', ') + '.</p>';
    else t.innerHTML = '<table class="gm-t"><thead><tr><th>Class 2 solvent</th><th>PDE, mg/day</th><th>Option 1 limit, ppm</th><th>Limit at ' + sig(d) + ' g/day, ppm</th></tr></thead><tbody>' + C2.filter(x => hit(x[0])).map(x => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td><td>' + x[2].toLocaleString('en-IN') + '</td><td><b>' + sig(solventLimit(x[1], d)) + '</b></td></tr>').join('') + '</tbody></table>';
  }
  function elem() {
    const d = num('#e-dose'), r = +($('#e-route') || {}).value || 2, t = $('#e-tab'); if (!t) return;
    if (!(d > 0)) { t.innerHTML = '<p class="gm-warn">Enter a daily dose above zero.</p>'; return; }
    t.innerHTML = '<table class="gm-t"><thead><tr><th>Element</th><th>Class</th><th>PDE, µg/day</th><th>Permitted, µg/g (ppm)</th><th>Control threshold (30 %), µg/g</th></tr></thead><tbody>' + EL.map(x => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td><td>' + x[r].toLocaleString('en-IN') + '</td><td><b>' + sig(elementLimit(x[r], d)) + '</b></td><td>' + sig(0.3 * elementLimit(x[r], d)) + '</td></tr>').join('') + '</tbody></table>';
  }
  function nitro() {
    const c = ($('#n-cat') || {}).value, ai = $('#n-ai');
    if (c && c !== 'x') ai.value = CPCA[c];
    const v = nitrosamineLimit(+ai.value, num('#n-mdd'));
    $('#n-out').innerHTML = isFinite(v) && v > 0 ? 'Limit in the API: <span class="gm-big">' + sig(v) + ' ppm</span> (' + sig(v * 1000) + ' ppb)' : '<span class="gm-warn">Enter an acceptable intake and a daily dose above zero.</span>';
  }
  function q3aRun() {
    const g = num('#a-mdd'), o = $('#a-out');
    if (o) o.innerHTML = g > 0 ? (() => { const t = q3a(g); return '<dl class="gm-kpi"><div><dt>Reporting</dt><dd>' + t.rep + ' %</dd></div><div><dt>Identification</dt><dd>' + sig(t.id) + ' %</dd></div><div><dt>Qualification</dt><dd>' + sig(t.qual) + ' %</dd></div></dl>'; })() : '<p class="gm-warn">Enter a daily dose above zero.</p>';
    const m = num('#m-mdd'), du = +(($('#m-dur') || {}).value || 3), mo = $('#m-out');
    if (mo) mo.innerHTML = m > 0 ? 'Acceptable intake ' + M7[du][1] + ' µg/day: limit <span class="gm-big">' + sig(M7[du][1] * 1000 / m) + ' ppm</span> in the API' : '<span class="gm-warn">Enter a daily dose above zero.</span>';
  }
  function go(t) { tab = t; root.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); panel(); }
  root.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  root.addEventListener('keydown', e => { if (!e.target.dataset.tab || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return; const bs = [...root.querySelectorAll('[data-tab]')], i = bs.indexOf(e.target);
    const nb = e.key === 'Home' ? bs[0] : e.key === 'End' ? bs[bs.length - 1] : bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; nb.focus(); go(nb.dataset.tab); e.preventDefault(); });
  root.addEventListener('input', e => { const id = e.target.id; if (id) KEEP[id] = e.target.value; if (/^s-/.test(id)) solv(); else if (/^e-/.test(id)) elem(); else if (id === 'n-ai') { $('#n-cat').value = 'x'; nitro(); } else if (/^n-/.test(id)) nitro(); else if (/^[am]-/.test(id)) q3aRun(); });
  root.addEventListener('change', e => { const id = e.target.id; if (id === 's-show') solv(); if (id === 'e-route') elem(); if (id === 'n-cat') nitro(); if (id === 'm-dur') q3aRun(); });
  panel();
})();
