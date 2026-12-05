/* Stability pull schedule and reserve sample planner for APIs (ICH Q1, 2026; ICH Q7 11.5-11.7). */
(function () {
  'use strict';
  const COND = {
    z2: { n: 'Zones I and II', lt: '25 °C / 60 % RH', alt: '30 °C / 65 % RH', acc: '40 °C / 75 % RH', int: '30 °C / 65 % RH' },
    z3: { n: 'Zone III', lt: '30 °C / 35 % RH', alt: '30 °C / 65 % RH', acc: '40 °C / 75 % RH', int: null },
    z4a: { n: 'Zone IVa', lt: '30 °C / 65 % RH', alt: '30 °C / 75 % RH', acc: '40 °C / 75 % RH', int: null },
    z4b: { n: 'Zone IVb (India and other hot, humid countries)', lt: '30 °C / 75 % RH', alt: null, acc: '40 °C / 75 % RH', int: null },
    fr: { n: 'Refrigerated', lt: '5 °C ± 3 °C', alt: null, acc: '25 °C / 60 % RH', int: null },
    fz: { n: 'Frozen', lt: '−20 °C or below (as labelled)', alt: null, acc: '5 °C ± 3 °C or 25 °C ± 2 °C (excursion study)', int: null }
  };
  // Long-term time points: every 3 months in year 1, every 6 months in year 2, then annually.
  // Monthly for the first 3 months when the proposed retest period or shelf life (rp) is under 12 months.
  function ltPoints(months, rp) {
    const p = [0]; if (rp == null) rp = months;
    if (rp < 12) { [1, 2, 3].forEach(m => m <= months && p.push(m)); for (let m = 6; m <= months; m += 3) p.push(m); }
    else { for (let m = 3; m <= Math.min(12, months); m += 3) p.push(m); for (let m = 18; m <= Math.min(24, months); m += 6) p.push(m); for (let m = 36; m <= months; m += 12) p.push(m); }
    if (p[p.length - 1] !== months) p.push(months);
    return [...new Set(p)].sort((a, b) => a - b);
  }
  const addMonths = (d, m) => { const x = new Date(d.getTime()); const day = x.getDate(); x.setMonth(x.getMonth() + m); if (x.getDate() < day) x.setDate(0); return x; };
  function reserveUntil(type, exp, distEnd) {
    if (type === 'retest') return addMonths(distEnd, 36);
    const a = addMonths(exp, 12), b = addMonths(distEnd, 36); return a > b ? a : b;
  }
  window.PCE_STAB = { COND, ltPoints, addMonths, reserveUntil };
  if (typeof document === 'undefined') return;
  const root = document.getElementById('stab'); if (!root) return;
  const $ = s => root.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = d => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = iso(new Date());
  root.innerHTML =
    '<div class="gm-card"><h2>Study</h2><div class="gm-row">' +
    '<label class="gm-f">Study type<select id="st-type"><option value="reg">Registration (new API): 3 batches</option><option value="ong">Ongoing: 1 batch a year</option><option value="com">Commitment: first 3 commercial batches</option></select></label>' +
    '<label class="gm-f wide">Climatic zone<select id="st-zone">' + Object.keys(COND).map(k => '<option value="' + k + '"' + (k === 'z4b' ? ' selected' : '') + '>' + COND[k].n + '</option>').join('') + '</select></label>' +
    '<label class="gm-f">Long-term condition<select id="st-lt"></select></label>' +
    '<label class="gm-f">Batches<input type="number" min="1" max="12" step="1" id="st-n" value="3"></label>' +
    '<label class="gm-f">Start date<input type="date" id="st-d" value="' + today + '"></label>' +
    '<label class="gm-f">Long-term study length, months<input type="number" min="3" max="72" step="1" id="st-m" value="36"></label>' +
    '<label class="gm-f">Proposed retest period, months<input type="number" min="1" max="120" step="1" id="st-rp" value="36"></label>' +
    '<label class="gm-f">Accelerated<select id="st-acc"><option value="1">Yes, 6 months</option><option value="0">No</option></select></label>' +
    '<label class="gm-f">Intermediate<select id="st-int"><option value="0">Only if accelerated shows significant change</option><option value="1">Plan it now (12 months)</option></select></label>' +
    '</div><div class="gm-row" style="margin-top:8px"><label class="gm-f">Sample per pull per batch, g<input type="number" min="0" step="any" id="st-g" value="10"></label><label class="gm-f">Spare containers per batch, each condition<input type="number" min="0" step="1" id="st-sp" value="1"></label></div>' +
    '<p class="gm-hint">Testing frequency follows ICH Q1 (2026): long-term every 3 months in the first year, every 6 months in the second and yearly after that (monthly for the first 3 months when the proposed retest period is shorter than 12 months); accelerated at 0, 3 and 6 months; intermediate at 0, 6, 9 and 12 months. A new synthetic API needs 12 months long-term and 6 months accelerated data on 3 primary batches at submission.</p></div>' +
    '<div id="st-out" aria-live="polite"></div>' +
    '<div class="gm-card"><h2>Reserve samples (ICH Q7 11.7)</h2><div class="gm-row"><label class="gm-f">Dating<select id="rs-type"><option value="retest">Retest date</option><option value="exp">Expiry date</option></select></label><label class="gm-f">Expiry date<input type="date" id="rs-exp"></label><label class="gm-f">Last despatch of the batch<input type="date" id="rs-dist" value="' + today + '"></label><label class="gm-f">One full specification test needs, g<input type="number" min="0" step="any" id="rs-g" value="15"></label></div><div class="gm-res" id="rs-out"></div>' +
    '<p class="gm-hint">Keep reserve samples in the market pack or one that protects at least as well, for one year after the expiry date or three years after the batch is distributed, whichever is longer. For APIs with a retest date, keep them three years after the batch is completely distributed. Keep enough for at least two full compendial analyses, or two full specification analyses when there is no monograph.</p></div>';
  function ltOptions() {
    const c = COND[$('#st-zone').value], o = [c.lt].concat(c.alt ? [c.alt] : []);
    $('#st-lt').innerHTML = o.map(x => '<option>' + x + '</option>').join('');
  }
  function intState() {
    const z = $('#st-zone').value, ok = z === 'z2' && $('#st-lt').value === COND.z2.lt, sel = $('#st-int');
    sel.disabled = !ok; if (!ok) sel.value = '0';
    sel.title = ok ? '' : 'An intermediate condition applies only with long-term 25 °C / 60 % RH';
  }
  function run() {
    intState();
    const z = $('#st-zone').value, c = COND[z], lt = $('#st-lt').value, nRaw = +$('#st-n').value, m = +$('#st-m').value, rp = +$('#st-rp').value, d0 = new Date($('#st-d').value + 'T00:00:00');
    const gRaw = $('#st-g').value === '' ? 0 : +$('#st-g').value, spRaw = $('#st-sp').value === '' ? 0 : +$('#st-sp').value;
    const out = $('#st-out'), bad = [];
    if (isNaN(d0)) bad.push('Enter a start date.');
    if (!(m >= 3 && m <= 72 && Number.isInteger(m))) bad.push('Enter a study length of 3 to 72 whole months.');
    if (!(rp >= 1 && Number.isInteger(rp))) bad.push('Enter the proposed retest period in whole months.');
    if (!(nRaw >= 1 && nRaw <= 12 && Number.isInteger(nRaw))) bad.push('Enter 1 to 12 batches.');
    if (!(gRaw >= 0)) bad.push('The sample per pull cannot be negative.');
    if (!(spRaw >= 0 && Number.isInteger(spRaw))) bad.push('Spare containers must be a whole number, zero or more.');
    if (bad.length) { out.innerHTML = '<div class="gm-card"><ul class="gm-warn">' + bad.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></div>'; root._rows = null; return; }
    const n = nRaw, g = gRaw, sp = spRaw;
    const rows = [{ cond: 'Long-term ' + lt, pts: ltPoints(m, rp) }];
    if ($('#st-acc').value === '1') rows.push({ cond: 'Accelerated ' + c.acc, pts: [0, 3, 6] });
    const intOK = z === 'z2' && lt === c.lt;
    if ($('#st-int').value === '1' && intOK) rows.push({ cond: 'Intermediate ' + c.int, pts: [0, 6, 9, 12] });
    let total = 0;
    const warn = [];
    if ($('#st-type').value === 'reg' && m < 12) warn.push('A registration study needs at least 12 months of long-term data at submission for a new synthetic API.');
    if ($('#st-type').value === 'reg' && n < 3) warn.push('Registration needs 3 primary batches.');
    const tbl = rows.map(r => { const pulls = (r.pts.length + sp) * n; total += pulls * g; return '<h3>' + esc(r.cond) + '</h3><div class="gm-scroll"><table class="gm-t"><thead><tr><th>Month</th><th>Pull date</th><th>Batches</th><th>Sample, g</th></tr></thead><tbody>' + r.pts.map(p => '<tr><td>' + p + '</td><td>' + fmt(addMonths(d0, p)) + '</td><td>' + n + '</td><td>' + (g * n).toLocaleString('en-IN') + '</td></tr>').join('') + '</tbody></table></div><p class="gm-hint">' + r.pts.length + ' time points' + (sp ? ' + ' + sp + ' spare' : '') + ' × ' + n + ' batch' + (n > 1 ? 'es' : '') + ' = ' + pulls + ' containers, ' + (pulls * g).toLocaleString('en-IN') + ' g.</p>'; }).join('');
    out.innerHTML = '<div class="gm-card"><h2>Pull schedule</h2>' + (warn.length ? '<ul class="gm-warn">' + warn.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>' : '') + tbl +
      '<dl class="gm-kpi"><div><dt>Material to set down</dt><dd>' + total.toLocaleString('en-IN') + ' g</dd></div><div><dt>Last long-term pull</dt><dd>' + fmt(addMonths(d0, m)) + '</dd></div></dl>' +
      '<p class="gm-hint">Pull within the window your procedure allows (often ±7 days up to 6 months, ±14 days later). Use stability-indicating methods and a container that matches or simulates the market pack. If the accelerated study shows a significant change and long-term is 25 °C / 60 % RH, start the intermediate study.</p>' +
      '<div class="gm-act"><button type="button" class="btn btn-outline" id="st-csv">Download the schedule (.csv)</button><button type="button" class="btn btn-outline" id="st-print">Print</button></div></div>';
    root._rows = rows; root._d0 = d0; root._n = n; root._g = g;
    res();
  }
  function res() {
    const t = $('#rs-type').value, e = new Date($('#rs-exp').value + 'T00:00:00'), dist = new Date($('#rs-dist').value + 'T00:00:00'), g = $('#rs-g').value === '' ? 0 : +$('#rs-g').value;
    $('#rs-exp').disabled = t === 'retest';
    if (isNaN(dist) || (t === 'exp' && isNaN(e))) { $('#rs-out').innerHTML = '<span class="gm-warn">Enter the dates.</span>'; return; }
    if (!(g >= 0)) { $('#rs-out').innerHTML = '<span class="gm-warn">The quantity for one test cannot be negative.</span>'; return; }
    $('#rs-out').innerHTML = 'Keep the reserve sample until <span class="gm-big">' + fmt(reserveUntil(t, e, dist)) + '</span>, at least ' + (2 * g).toLocaleString('en-IN') + ' g per batch.';
  }
  root.addEventListener('change', e => { if (e.target.id === 'st-zone') ltOptions(); if (/^rs-/.test(e.target.id)) return res(); if (e.target.id === 'st-type') $('#st-n').value = e.target.value === 'ong' ? 1 : 3; run(); });
  root.addEventListener('input', e => { if (/^rs-/.test(e.target.id)) res(); });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'st-print') return window.print();
    if (b.id === 'st-csv' && root._rows) {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', rows = [['Condition', 'Month', 'Pull date', 'Batches', 'Sample (g)']];
      root._rows.forEach(r => r.pts.forEach(p => rows.push([r.cond, p, iso(addMonths(root._d0, p)), root._n, root._g * root._n])));
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.href = u; a.download = 'stability-pull-schedule.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
  });
  ltOptions(); run();
})();
