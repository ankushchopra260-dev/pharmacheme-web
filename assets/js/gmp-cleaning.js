/* Cleaning validation limits (MACO) for shared equipment. Engine: window.PCE_CLEAN. */
(function () {
  'use strict';
  // MACO in mg carried from product A into the next batch of product B
  function maco(a, b) {
    const MBS = b.batch * 1e6, out = {};                                    // kg -> mg
    if (a.pde > 0 && b.maxDose > 0) out.pde = a.pde * MBS / b.maxDose;        // PDE mg/day x MBS mg / max daily dose mg/day
    if (a.minDose > 0 && b.maxDose > 0) out.dose = (a.minDose / (a.sf || 1000)) * MBS / b.maxDose;
    out.ppm = 10 * b.batch;                                                   // 10 mg per kg of next product
    return out;
  }
  function pdeFromNoael(noael, bw, F) { return noael * bw / F.reduce((p, v) => p * (v || 1), 1); }
  function limits(m, area, swab, recov, rinseL) {
    const surf = m * 1000 / area;                                             // µg/cm²
    return { surf, swabCorr: surf * swab, swabRaw: surf * swab * recov, rinse: rinseL > 0 ? m / rinseL : null };   // µg per swab, mg/L
  }
  window.PCE_CLEAN = { maco, pdeFromNoael, limits };
  if (typeof document === 'undefined') return;
  const root = document.getElementById('cv'); if (!root) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 2 : d, minimumFractionDigits: 0 });
  const sig = v => v == null || !isFinite(v) ? '–' : v >= 100 ? f(v, 0) : v >= 1 ? f(v, 2) : (+v).toPrecision(3);
  const defP = () => [
    { name: 'Product A', pde: 0.5, minDose: 10, maxDose: 200, batch: 150 },
    { name: 'Product B', pde: 5, minDose: 50, maxDose: 1000, batch: 300 },
    { name: 'Product C', pde: 0.05, minDose: 1, maxDose: 20, batch: 60 }
  ];
  const defS = () => ({ area: 250000, swab: 100, recov: 70, rinse: 200, sf: 1000, use: { pde: true, dose: true, ppm: true } });
  let P = defP(), S = defS();
  const COL = { pde: 'PDE, mg/day', minDose: 'minimum therapeutic dose, mg/day', maxDose: 'maximum daily dose, mg/day', batch: 'batch size, kg' };
  try { const o = JSON.parse(localStorage.getItem('pcme-cleaning') || 'null'); if (o && o.P) { P = o.P; S = Object.assign(S, o.S); } } catch (e) { /* storage off */ }
  const save = () => { try { localStorage.setItem('pcme-cleaning', JSON.stringify({ P, S })); } catch (e) { /* storage off */ } };
  root.innerHTML =
    '<div class="gm-card"><h2>Products on the shared equipment</h2><p class="gm-hint">One row per product made in the same equipment train. PDE is the health-based exposure limit from your toxicologist (mg/day). Minimum therapeutic dose is for the dose-based check. Maximum daily dose and batch size are of the product as the next product; for an API, use the finished-product daily dose of the API and the API batch size.</p>' +
    '<div class="gm-scroll"><table class="gm-t" id="cv-p"></table></div><div class="gm-act"><button type="button" class="gm-btn" id="cv-add">Add a product</button></div></div>' +
    '<div class="gm-card"><h2>Equipment and sampling</h2><div class="gm-row">' +
    '<label class="gm-f">Shared product-contact area, cm²<input type="number" min="1" step="any" data-s="area" value="' + S.area + '"></label>' +
    '<label class="gm-f">Swab area, cm²<input type="number" min="1" step="any" data-s="swab" value="' + S.swab + '"></label>' +
    '<label class="gm-f">Swab recovery, % (1 to 100)<input type="number" min="1" max="100" step="any" data-s="recov" value="' + S.recov + '"></label>' +
    '<label class="gm-f">Final rinse volume, L<input type="number" min="0" step="any" data-s="rinse" value="' + S.rinse + '"></label>' +
    '<label class="gm-f">Safety factor for dose method<input type="number" min="1" step="any" data-s="sf" value="' + S.sf + '"></label></div>' +
    '<div class="gm-row" style="margin-top:8px"><span class="gm-hint" style="margin:0">Criteria to use:</span>' + [['pde', 'Health-based (PDE)'], ['dose', 'Minimum dose ÷ <span id="cv-sfl">' + S.sf + '</span>'], ['ppm', '10 ppm']].map(o => '<span class="gq-a" style="display:inline-flex"><label><input type="checkbox" data-u="' + o[0] + '"' + (S.use[o[0]] ? ' checked' : '') + '> ' + o[1] + '</label></span>').join('') + '</div></div>' +
    '<div class="gm-act"><button type="button" class="gm-x" id="cv-reset">Reset to the example</button></div><div id="cv-out" aria-live="polite"></div>' +
    '<details class="gm-card"><summary style="cursor:pointer;font-weight:600">PDE from a NOAEL (if your toxicologist has not given one)</summary><p class="gm-hint">PDE = NOAEL × body weight ÷ (F1 × F2 × F3 × F4 × F5), as in the EMA guideline on health-based exposure limits and ICH Q3C. Use a lowest-observed-effect level only with an extra factor. This is a first estimate: the PDE used for release must come from a qualified toxicologist’s assessment.</p><div class="gm-row">' +
    '<label class="gm-f">NOAEL, mg/kg/day<input type="number" min="0" step="any" id="cv-noael" value="1"></label><label class="gm-f">Body weight, kg<input type="number" min="1" step="any" id="cv-bw" value="50"></label>' +
    [['F1', 'Species (rat 5, dog 2, monkey 3, mouse 12)', 5], ['F2', 'Variability between people', 10], ['F3', 'Study length (up to 10 for short studies)', 1], ['F4', 'Severity of effect (1 to 10)', 1], ['F5', 'No NOAEL found (up to 10)', 1]].map(x => '<label class="gm-f">' + x[0] + ' <small>' + x[1] + '</small><input type="number" min="1" step="any" data-f="' + x[0] + '" value="' + x[2] + '"></label>').join('') +
    '</div><p class="gm-res" id="cv-pde"></p></details>';
  function table() {
    root.querySelector('#cv-p').innerHTML = '<thead><tr><th>Product</th><th>PDE, mg/day</th><th>Minimum therapeutic dose, mg/day</th><th>Maximum daily dose, mg/day</th><th>Batch size, kg</th><th></th></tr></thead><tbody>' +
      P.map((p, i) => '<tr><td><input type="text" data-p="' + i + '|name" value="' + esc(p.name) + '" aria-label="Product ' + (i + 1) + ' name"></td>' + ['pde', 'minDose', 'maxDose', 'batch'].map(k => '<td><input type="number" min="0" step="any" data-p="' + i + '|' + k + '" value="' + (p[k] == null ? '' : p[k]) + '" aria-label="' + esc(p.name) + ', ' + COL[k] + '"></td>').join('') + '<td><button type="button" class="gm-x" data-del="' + i + '"' + (P.length <= 2 ? ' disabled' : '') + '>Remove</button></td></tr>').join('') + '</tbody>';
  }
  function run() {
    const ok = P.every(p => p.batch > 0 && p.maxDose > 0) && S.area > 0 && S.swab > 0 && S.recov > 0;
    const out = root.querySelector('#cv-out');
    if (!ok) { out.innerHTML = '<div class="gm-card"><p class="gm-warn">Enter a batch size and maximum daily dose for every product, and a surface area, swab area and recovery above zero.</p></div>'; return; }
    const pairs = [];
    P.forEach((a, i) => P.forEach((b, j) => { if (i === j) return; const m = maco(Object.assign({ sf: S.sf }, a), b); const c = Object.keys(m).filter(k => S.use[k] && m[k] != null); if (!c.length) return; const g = c.reduce((x, k) => m[k] < m[x] ? k : x, c[0]); pairs.push({ i, j, m, g, v: m[g] }); }));
    if (!pairs.length) { out.innerHTML = '<div class="gm-card"><p class="gm-warn">Tick at least one criterion and give the data it needs.</p></div>'; return; }
    const worst = pairs.reduce((x, p) => p.v < x.v ? p : x, pairs[0]), L = limits(worst.v, S.area, S.swab, Math.min(100, S.recov) / 100, S.rinse);
    const gname = { pde: 'PDE', dose: 'dose', ppm: '10 ppm' };
    out.innerHTML = '<div class="gm-card"><h2>Worst case</h2><p>The lowest carry-over limit is from <b>' + esc(P[worst.i].name) + '</b> into <b>' + esc(P[worst.j].name) + '</b>, set by the ' + gname[worst.g] + ' criterion. Use it for the whole equipment train unless you validate product by product.</p>' +
      '<dl class="gm-kpi"><div><dt>MACO</dt><dd>' + sig(worst.v) + ' mg</dd></div><div><dt>Surface limit</dt><dd>' + sig(L.surf) + ' µg/cm²</dd></div><div><dt>Swab limit, recovery-corrected</dt><dd>' + sig(L.swabCorr) + ' µg per swab</dd></div><div><dt>Swab limit, as measured</dt><dd>' + sig(L.swabRaw) + ' µg per swab</dd></div><div><dt>Rinse limit</dt><dd>' + (L.rinse == null ? '–' : sig(L.rinse) + ' mg/L (ppm)') + '</dd></div></dl>' +
      (L.surf > 1 ? '<p class="gm-warn">Residues may become visible from about 1 to 4 µg/cm², depending on the product and surface. With a surface limit of ' + sig(L.surf) + ' µg/cm², the visual-clean check may be the tighter test.</p>' : '') +
      '<p class="gm-hint">“Recovery-corrected” is the limit for a result already divided by the swab recovery; “as measured” is the limit for the raw swab result (limit × recovery). Use one, not both.</p></div>' +
      '<div class="gm-card"><h2>Every product change</h2><div class="gm-scroll"><table class="gm-t"><thead><tr><th>From (residue)</th><th>Into (next batch)</th><th>MACO by PDE, mg</th><th>By dose, mg</th><th>By 10 ppm, mg</th><th>Governs</th><th>Surface limit, µg/cm²</th></tr></thead><tbody>' +
      pairs.map(p => '<tr class="' + (p === worst ? 'gov' : '') + '"><td>' + esc(P[p.i].name) + '</td><td>' + esc(P[p.j].name) + '</td>' + ['pde', 'dose', 'ppm'].map(k => '<td>' + (S.use[k] ? sig(p.m[k]) : '–') + '</td>').join('') + '<td>' + gname[p.g] + '</td><td>' + sig(p.v * 1000 / S.area) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="gm-hint">MACO by PDE = PDE of the residue × batch size of the next product ÷ its maximum daily dose. By dose = minimum therapeutic dose ÷ safety factor × batch size ÷ maximum daily dose. By 10 ppm = 10 mg per kg of the next batch. The lowest of the criteria you use governs each change.</p>' +
      '<div class="gm-act"><button type="button" class="btn btn-outline" id="cv-csv">Download the table (.csv)</button><button type="button" class="btn btn-outline" id="cv-print">Print</button></div></div>';
    root._pairs = pairs; root._L = L; root._worst = worst;
  }
  function pde() {
    const g = id => +root.querySelector(id).value, F = ['F1', 'F2', 'F3', 'F4', 'F5'].map(k => +root.querySelector('[data-f="' + k + '"]').value), o = root.querySelector('#cv-pde');
    if (!(g('#cv-noael') > 0)) { o.innerHTML = 'Enter a NOAEL above zero.'; return; }
    if (!(g('#cv-bw') > 0)) { o.innerHTML = 'Enter a body weight above zero.'; return; }
    if (F.some(x => !(x >= 1))) { o.innerHTML = 'Each factor F1 to F5 must be 1 or more.'; return; }
    o.innerHTML = 'PDE ≈ <b>' + sig(pdeFromNoael(g('#cv-noael'), g('#cv-bw'), F)) + ' mg/day</b> (total factor ' + f(F.reduce((p, x) => p * x, 1), 0) + ')';
  }
  root.addEventListener('change', e => {
    const t = e.target, d = t.dataset, v = parseFloat(t.value);
    if (d.p) { const [i, k] = d.p.split('|'); P[+i][k] = k === 'name' ? t.value : (t.value === '' || !(v >= 0) ? null : v);
      if (k === 'name') root.querySelectorAll('[data-p^="' + i + '|"]').forEach(x => { const kk = x.dataset.p.split('|')[1]; if (kk !== 'name') x.setAttribute('aria-label', (t.value || 'Product ' + (+i + 1)) + ', ' + COL[kk]); });
      save(); run(); return; }
    if (d.s) { if (!(v > 0) && d.s !== 'rinse') { t.value = S[d.s]; return; } let w = v >= 0 ? v : 0; if (d.s === 'recov') { w = Math.min(100, Math.max(1, w)); t.value = w; } if (d.s === 'sf') { w = Math.max(1, w); t.value = w; root.querySelector('#cv-sfl').textContent = w; } S[d.s] = w; save(); run(); return; }
    if (d.u) { S.use[d.u] = t.checked; save(); run(); return; }
    if (t.id && t.id.startsWith('cv-') || d.f) pde();
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cv-add') { P.push({ name: 'Product ' + String.fromCharCode(65 + P.length), pde: null, minDose: null, maxDose: null, batch: null }); table(); save(); run(); return; }
    if (b.dataset.del) { P.splice(+b.dataset.del, 1); table(); save(); run(); return; }
    if (b.id === 'cv-print') return window.print();
    if (b.id === 'cv-reset') { if (!window.confirm('Replace your products and settings with the example?')) return; P = defP(); S = defS(); save();
      root.querySelectorAll('[data-s]').forEach(x => { x.value = S[x.dataset.s]; }); root.querySelectorAll('[data-u]').forEach(x => { x.checked = S.use[x.dataset.u]; }); root.querySelector('#cv-sfl').textContent = S.sf; table(); run(); return; }
    if (b.id === 'cv-csv' && root._pairs) {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', L = root._L, n = v => v == null || !isFinite(v) ? '' : String(+(+v).toPrecision(4)), GN = { pde: 'PDE', dose: 'Dose', ppm: '10 ppm' };
      const rows = [['From', 'Into', 'MACO PDE (mg)', 'MACO dose (mg)', 'MACO 10 ppm (mg)', 'Governs', 'Surface limit (µg/cm²)']].concat(root._pairs.map(p => [P[p.i].name, P[p.j].name, S.use.pde ? n(p.m.pde) : 'not used', S.use.dose ? n(p.m.dose) : 'not used', S.use.ppm ? n(p.m.ppm) : 'not used', GN[p.g], n(p.v * 1000 / S.area)]));
      rows.push([], ['Shared area (cm²)', S.area], ['Swab area (cm²)', S.swab], ['Recovery (%)', S.recov], ['Safety factor (dose method)', S.sf], ['Worst-case MACO (mg)', n(root._worst.v)], ['Swab limit recovery-corrected (µg/swab)', n(L.swabCorr)], ['Swab limit as measured (µg/swab)', n(L.swabRaw)], ['Rinse limit (mg/L)', n(L.rinse)]);
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.href = u; a.download = 'cleaning-validation-limits.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
  });
  table(); run(); pde();
})();
