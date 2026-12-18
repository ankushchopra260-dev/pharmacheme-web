/* PharmaChemE historian simulator page: settings, trend screen, CSV download, find-the-fault and answer key. Uses historian-sim.js. */
(function () {
  'use strict';
  const H = window.PCE_HISTSIM, box = document.getElementById('hs-app'); if (!H || !box) return;
  const $ = s => box.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const P = new URLSearchParams(location.search);
  const st = { unit: H.UNITS[P.get('unit')] ? P.get('unit') : 'boiler', days: Math.max(3, Math.min(90, Math.round(+P.get('days') || 30))), interval: [1, 5, 15, 60].includes(+P.get('int')) ? +P.get('int') : 5, faults: [0, 1, 2, 3].includes(+P.get('faults')) && P.get('faults') != null ? +P.get('faults') : 2, fuel: H.FUELS[P.get('fuel')] ? P.get('fuel') : 'png', seed: +P.get('seed') || Math.floor(Math.random() * 90000) + 10000 };
  if (st.interval === 1 && st.days > 30) st.days = 30;
  let res = null, shown = false, view = null;
  const COLORS = ['#4f9bd4', '#e0a82e', '#7fd1a8', '#c792ea', '#f07178', '#89ddff', '#ffcb6b', '#c3e88d', '#f78c6c', '#82aaff'];

  box.innerHTML = `
<form class="pd-form" id="hs-form" autocomplete="off">
  <label class="pd-f"><span>Plant unit</span><select id="hs-unit">${Object.entries(H.UNITS).map(([k, u]) => '<option value="' + k + '">' + esc(u.n) + '</option>').join('')}</select></label>
  <label class="pd-f" id="hs-fuelw"><span>Boiler fuel</span><select id="hs-fuel">${Object.entries(H.FUELS).map(([k, f]) => '<option value="' + k + '">' + esc(f.n) + '</option>').join('')}</select></label>
  <div class="pd-row"><label class="pd-f"><span>Days of data</span><input id="hs-days" type="number" min="3" max="90" step="1"></label>
  <label class="pd-f"><span>One reading every</span><select id="hs-int"><option value="1">1 min</option><option value="5">5 min</option><option value="15">15 min</option><option value="60">1 hour</option></select></label></div>
  <div class="pd-row"><label class="pd-f"><span>Hidden faults</span><select id="hs-faults"><option value="0">None (a healthy unit)</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
  <label class="pd-f"><span>Seed</span><input id="hs-seed" type="number" min="1" max="999999" step="1"></label></div>
  <p class="pd-note">The same seed and settings always give the same data, so a trainer can hand out one data set to a whole class.</p>
  <div class="pd-row"><button type="submit" class="go">Make the data</button><button type="button" id="hs-new">New seed</button></div>
</form>
<div class="pd-main">
  <div class="pd-sum" id="hs-sum"></div>
  <div class="pd-acts"><button type="button" id="hs-csv">Download CSV</button><a id="hs-mb" class="btn btn-outline btn-sm" href="#">Check its mass balance</a></div>
  <div class="pd-trends"><canvas id="hs-cv" aria-label="Trend of every tag against time"></canvas><div class="pd-read" id="hs-read" hidden></div></div>
  <div class="pd-quiz" id="hs-quiz"></div>
  <div class="pd-key" id="hs-key" hidden></div>
  <details><summary style="cursor:pointer;color:var(--brass);font-size:14px">Tag list</summary><table class="pd-tags" id="hs-tags"></table></details>
</div>`;
  const form = $('#hs-form');
  const sync = () => { $('#hs-unit').value = st.unit; $('#hs-fuel').value = st.fuel; $('#hs-days').value = st.days; $('#hs-int').value = st.interval; $('#hs-faults').value = st.faults; $('#hs-seed').value = st.seed; $('#hs-fuelw').hidden = st.unit !== 'boiler'; };
  sync();
  $('#hs-unit').onchange = e => { st.unit = e.target.value; $('#hs-fuelw').hidden = st.unit !== 'boiler'; };
  $('#hs-new').onclick = () => { st.seed = Math.floor(Math.random() * 900000) + 1000; $('#hs-seed').value = st.seed; make(); };
  form.onsubmit = e => { e.preventDefault(); make(); };

  function read() { st.unit = $('#hs-unit').value; st.fuel = $('#hs-fuel').value; st.days = Math.max(3, Math.min(90, Math.round(+$('#hs-days').value || 30))); st.interval = [1, 5, 15, 60].includes(+$('#hs-int').value) ? +$('#hs-int').value : 5;
    if (st.interval === 1 && st.days > 30) { st.days = 30; } st.faults = Math.max(0, Math.min(3, +$('#hs-faults').value || 0)); st.seed = Math.max(1, Math.round(+$('#hs-seed').value || 1)); sync(); }
  function make() { read(); shown = false;
    try { res = H.generate({ unit: st.unit, days: st.days, interval: st.interval, faults: st.faults, seed: st.seed, fuel: st.fuel }); } catch (e) { $('#hs-sum').innerHTML = '<p class="pd-err">' + esc(e.message) + '</p>'; return; }
    const q = new URLSearchParams({ unit: st.unit, days: st.days, int: st.interval, faults: st.faults, seed: st.seed }); if (st.unit === 'boiler') q.set('fuel', st.fuel);
    history.replaceState(null, '', location.pathname + '?' + q.toString());
    $('#hs-mb').href = '/design-tools/mass-balance-checker/?' + q.toString(); $('#hs-mb').hidden = st.unit === 'reactor';
    $('#hs-sum').innerHTML = '<span><b>' + esc(res.name) + '</b></span><span><b>' + res.t.length.toLocaleString('en-IN') + '</b> readings of <b>' + res.tags.length + '</b> tags</span><span>' + esc(H.fmt(res.t[0])) + ' to ' + esc(H.fmt(res.t[res.t.length - 1])) + '</span><span>Seed <b>' + st.seed + '</b></span>';
    $('#hs-tags').innerHTML = '<tr><th>Tag</th><th>What it measures</th><th>Unit</th></tr>' + res.tags.map(x => '<tr><td>' + esc(x.tag) + '</td><td>' + esc(x.desc) + '</td><td>' + esc(x.unit) + '</td></tr>').join('') + '<tr><td colspan="3" style="font-family:inherit;color:var(--muted)">' + esc(res.note) + '</td></tr>';
    quiz(); $('#hs-key').hidden = true; draw(); }
  function draw() { if (!res) return; const cv = $('#hs-cv');
    view = H.strips(cv, { t: res.t, series: res.tags.map((x, i) => ({ name: x.tag, desc: x.desc, unit: x.unit, data: res.data[x.tag], color: COLORS[i % COLORS.length] })),
      shade: shown ? res.faults.map(f => ({ t0: f.startT, t1: f.endT, names: f.tags })) : [] }); }
  addEventListener('resize', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 150); });
  /* readout under the pointer: time and every tag's value */
  const cv = $('#hs-cv'), rd = $('#hs-read');
  cv.addEventListener('pointermove', e => { if (!res || !view) return; const r = cv.getBoundingClientRect(), px = e.clientX - r.left; if (px < view.LBL) { rd.hidden = true; return; }
    const i = H.nearest(res.t, view.x2t(px)); rd.innerHTML = '<b>' + esc(H.fmt(res.t[i])) + '</b><br>' + res.tags.map(x => esc(x.tag) + ' ' + H.num(res.data[x.tag][i]) + ' ' + esc(x.unit)).join('<br>'); rd.hidden = false; });
  cv.addEventListener('pointerleave', () => { rd.hidden = true; });

  function quiz() { const q = $('#hs-quiz'), k = res.faults.length, types = Object.entries(H.UNITS[res.unit].faults);
    if (!k) { q.innerHTML = '<h3>Find the faults</h3><p class="pd-note">This data set has no hidden fault: a healthy unit to learn what normal looks like. Choose 1 to 3 hidden faults and press Make the data to practise.</p><div class="pd-acts"><button type="button" id="hs-show">Show the answer key</button></div>'; $('#hs-show').onclick = reveal; return; }
    q.innerHTML = '<h3>Find the faults</h3><p class="pd-note">' + k + ' fault' + (k > 1 ? 's are' : ' is') + ' hidden in this data. Look at the trends (or download the CSV and use your own tools), then say what you think happened and on which day it started.</p>' +
      Array.from({ length: k }, (_, j) => '<div class="pd-qrow"><label class="pd-f"><span>Fault ' + (j + 1) + '</span><select data-q="' + j + '"><option value="">Choose…</option>' + types.map(([t, n]) => '<option value="' + t + '">' + esc(n) + '</option>').join('') + '</select></label><label class="pd-f"><span>Started on day</span><input type="number" min="1" max="' + st.days + '" data-d="' + j + '" placeholder="1 to ' + st.days + '"></label></div>').join('') +
      '<div class="pd-acts"><button type="button" class="go" id="hs-check">Check my answers</button><button type="button" id="hs-show">Show the answer key</button></div><div id="hs-score"></div>';
    $('#hs-check').onclick = () => { const used = new Set(); let hit = 0; const lines = [];
      for (let j = 0; j < k; j++) { const t = box.querySelector('[data-q="' + j + '"]').value, d = +box.querySelector('[data-d="' + j + '"]').value; const f = res.faults.find(x => x.type === t && !used.has(x));
        if (!t) { lines.push('<span class="pd-no">Fault ' + (j + 1) + ': not answered.</span>'); continue; }
        if (!f) { lines.push('<span class="pd-no">Fault ' + (j + 1) + ': “' + esc(H.UNITS[res.unit].faults[t]) + '” is not in this data.</span>'); continue; }
        used.add(f); const day = Math.floor((f.startT - res.t[0]) / 86400000) + 1, tol = f.shape === 'gradual' ? 4 : 2, okDay = d && Math.abs(d - day) <= tol;
        if (okDay) hit++; lines.push('<span class="' + (okDay ? 'pd-ok' : 'pd-no') + '">Fault ' + (j + 1) + ': right fault' + (okDay ? ', and the day is close enough.' : d ? '; it started on day ' + day + ', not ' + d + '.' : '; you did not give a day.') + '</span>'); }
      $('#hs-score').innerHTML = '<p class="pd-score">' + hit + ' of ' + k + ' found with the right start day.</p><p class="pd-note">' + lines.join('<br>') + '</p>'; reveal(); };
    $('#hs-show').onclick = reveal; }
  function reveal() { shown = true; draw(); const key = $('#hs-key'), t0 = res.t[0];
    key.innerHTML = '<h3>Answer key</h3>' + (res.faults.length ? '<ol>' + res.faults.map(f => '<li><b>' + esc(f.name) + '</b><br><span>Starts ' + esc(H.fmt(f.startT)) + ' (day ' + (Math.floor((f.startT - t0) / 86400000) + 1) + ')' + (f.endT ? ', ends ' + esc(H.fmt(f.endT)) : '') + ', ' + (f.shape === 'gradual' ? 'gradual' : f.shape === 'episode' ? 'comes and goes' : 'sudden') + '. Tags: ' + esc(f.tags.join(', ')) + '.</span><br>' + esc(f.hint) + '</li>').join('') + '</ol>' : '<p class="pd-note">No fault was hidden in this data.</p>') +
      '<p class="pd-note">The shaded bands on the trends mark each fault on the tags it affects.</p><div class="pd-acts"><button type="button" id="hs-pdf">Download answer key (PDF)</button></div>';
    key.hidden = false; $('#hs-pdf').onclick = pdf; }
  $('#hs-csv').onclick = () => { if (!res) return; const blob = new Blob([H.csv(res)], { type: 'text/csv' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'historian-' + res.unit + '-' + st.days + 'd-seed' + st.seed + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); };
  function pdf() { const btn = $('#hs-pdf'); if (!window.PCME_XL || !window.PCME_XL.report) { alert('Download is not available on this page.'); return; }
    btn.disabled = true; btn.textContent = 'Preparing…'; const t0 = res.t[0];
    window.PCME_XL.report({ title: 'Historian simulator: answer key', sub: res.name + ', ' + st.days + ' days, one reading every ' + (st.interval === 60 ? 'hour' : st.interval + ' min') + ', seed ' + st.seed,
      sections: [{ title: 'Hidden faults', head: ['Fault', 'Starts', 'Shape', 'Tags', 'What to look for'], rows: res.faults.length ? res.faults.map(f => [f.name, H.fmt(f.startT) + ' (day ' + (Math.floor((f.startT - t0) / 86400000) + 1) + ')', f.shape === 'gradual' ? 'Gradual' : f.shape === 'episode' ? 'Comes and goes' : 'Sudden', f.tags.join(', '), f.hint]) : [['None', '', '', '', 'A healthy unit']], widths: [.2, .16, .1, .14, .4] },
        { title: 'Tags', head: ['Tag', 'What it measures', 'Unit'], rows: res.tags.map(x => [x.tag, x.desc, x.unit]), widths: [.2, .6, .2] }],
      notes: [res.note, 'Simulated data for training. The models are simplified: use the data to practise finding faults, not to design equipment.'], link: location.href })
      .then(() => { btn.disabled = false; btn.textContent = 'Download answer key (PDF)'; }, e => window.PCME_XL.fail(btn, e)); }
  make();
})();
