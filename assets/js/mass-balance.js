/* PharmaChemE mass balance checker for historian data.
   Reads a CSV (time in the first column, one tag per column), adds the flows in and out, compares the imbalance with
   what the meters' accuracy allows, finds when it shifted (a step or a gradual drift) and which tags changed at the same time.
   Everything runs in the browser; the file is not uploaded anywhere. Uses historian-sim.js for the sample data and the trend strips. */
(function () {
  'use strict';
  const H = window.PCE_HISTSIM, box = document.getElementById('mb-app'); if (!H || !box) return;
  const $ = s => box.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const num = H.num, fmt = H.fmt;
  let D = null, cols = [], result = null;

  box.innerHTML = `
<div class="pd-form">
  <label class="pd-drop" id="mb-drop"><input type="file" id="mb-file" accept=".csv,.txt,text/csv" hidden><b>Choose a CSV file</b> or drop it here<br><span>Time in the first column, one tag per column. The file stays in your browser.</span></label>
  <p class="pd-note" style="text-align:center">or try it on simulated data</p>
  <div class="pd-row"><label class="pd-f"><span>Sample unit</span><select id="mb-su"><option value="boiler">Steam boiler</option><option value="column">Distillation column</option></select></label>
  <label class="pd-f"><span>Seed</span><input id="mb-ss" type="number" min="1" value="4242"></label></div>
  <div class="pd-row"><label class="pd-f"><span>Days</span><input id="mb-sd" type="number" min="3" max="90" value="30"></label><label class="pd-f"><span>Faults</span><select id="mb-sf"><option>0</option><option>1</option><option selected>2</option><option>3</option></select></label></div>
  <button type="button" id="mb-sample">Load sample data</button>
  <p class="pd-err" id="mb-err" hidden></p>
</div>
<div class="pd-main">
  <div class="pd-sum" id="mb-sum"><span>Load a file or the sample data to start.</span></div>
  <div id="mb-mapw" hidden>
    <p class="pd-note">Mark each flow meter as <b>In</b> or <b>Out</b> and give its accuracy (± % of reading). Use <b>Watch</b> for tags that may explain a change: fuel, temperatures, valve positions, conductivity. All flows must be in the same unit; use <b>× factor</b> to convert (for example m³/h × density).</p>
    <div style="overflow-x:auto"><table class="pd-map" id="mb-map"></table></div>
    <div class="pd-acts" style="margin-top:10px"><button type="button" class="go" id="mb-go">Check the balance</button></div>
  </div>
  <div id="mb-out" hidden>
    <div class="pd-verdict" id="mb-verdict"></div>
    <div class="pd-trends"><canvas id="mb-cv" aria-label="Imbalance against time with the meter tolerance band"></canvas><div class="pd-read" id="mb-read" hidden></div></div>
    <div id="mb-tables"></div>
    <div class="pd-acts"><button type="button" id="mb-pdf">Download PDF report</button></div>
  </div>
</div>`;

  /* ---------- reading the data ---------- */
  /* times: 2026-12-01 14:05, 2026/12/01, 01-12-2026 14:05 (or 12/01/2026 when mdy), 2:05 PM, Excel serial numbers */
  function mk(y, mo, d, h, mi, se, ap) { y = +y; mo = +mo; d = +d; h = +(h || 0); mi = +(mi || 0); se = +(se || 0);
    if (ap) { ap = ap.toUpperCase(); if (h < 1 || h > 12) return NaN; if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0; }
    if (mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate() || h > 23 || mi > 59 || se > 59) return NaN;
    return new Date(y, mo - 1, d, h, mi, se).getTime(); }
  function parseTime(s, mdy) { s = String(s).trim().replace(/^"|"$/g, ''); let m; const T = '(?:[ T,]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\.\\d+)?\\s*([AaPp][Mm])?)?\\s*$';
    if ((m = new RegExp('^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})' + T).exec(s))) return mk(m[1], m[2], m[3], m[4], m[5], m[6], m[7]);
    if ((m = new RegExp('^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4})' + T).exec(s))) return mdy ? mk(m[3], m[1], m[2], m[4], m[5], m[6], m[7]) : mk(m[3], m[2], m[1], m[4], m[5], m[6], m[7]);
    if (/^\d+(\.\d+)?$/.test(s)) { const v = +s; if (v > 20000 && v < 80000) return Math.round((v - 25569) * 86400000 + new Date().getTimezoneOffset() * 60000); if (v > 1e12) return v; }
    return NaN; }
  function parseCSV(text) { text = text.replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/, 1)[0]; const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = text.split(/\r?\n/).filter(r => r.trim()); if (rows.length < 3) throw new Error('The file has fewer than 3 rows.');
    const split = r => { const out = []; let cur = '', q = false; for (const ch of r) { if (ch === '"') q = !q; else if (ch === delim && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
    const head = split(rows[0]); if (head.length < 3) throw new Error('Found ' + head.length + ' column' + (head.length === 1 ? '' : 's') + '. The file needs a time column and at least two tags.');
    const n = rows.length - 1, t = new Float64Array(n), data = head.slice(1).map(() => new Float64Array(n)); let bad = 0, k = 0;
    /* day first unless that fails and month first reads every row */
    const raw = rows.slice(1).map(r => split(r)), cnt = mdy => raw.reduce((a, c) => a + (isFinite(parseTime(c[0], mdy)) ? 1 : 0), 0), dmy = cnt(false), mdyN = cnt(true),
      jumps = mdy => { let j = 0, prev = null; raw.forEach(c => { const v = parseTime(c[0], mdy); if (!isFinite(v)) return; if (prev != null && Math.abs(v - prev) > 2 * 86400000) j++; prev = v; }); return j; },
      MDY = mdyN > dmy || (mdyN === dmy && dmy > 0 && jumps(true) < jumps(false)); /* when both read, the order that gives a steady time series wins */
    for (let i = 0; i < raw.length; i++) { const c = raw[i], tm = parseTime(c[0], MDY); if (!isFinite(tm)) { bad++; continue; } t[k] = tm;
      for (let j = 1; j < head.length; j++) { const v = parseFloat(String(c[j] == null ? '' : c[j]).replace(/,/g, delim === ',' ? '' : '.')); data[j - 1][k] = isFinite(v) ? v : NaN; } k++; }
    if (k < 3) throw new Error('Could not read the time in the first column. Use a format like 2026-12-01 14:05 or 01-12-2026 14:05, and check that the dates are real (no 31 February).');
    const names = head.slice(1).map((h, i) => h || 'Column ' + (i + 2));
    return { t: t.slice(0, k), names, data: data.map(a => a.slice(0, k)), skipped: bad, mdy: MDY }; }
  function useData(d, roles) { D = d; const order = Array.from(D.t.keys()).sort((a, b) => D.t[a] - D.t[b]); if (order.some((v, i) => v !== i)) { D.t = Float64Array.from(order, i => D.t[i]); D.data = D.data.map(a => Float64Array.from(order, i => a[i])); }
    cols = D.names.map((nm, i) => { const g = guess(nm, roles && roles[i]); return { name: nm, role: g.role, acc: g.acc, f: 1, i }; });
    const span = (D.t[D.t.length - 1] - D.t[0]) / 86400000;
    $('#mb-sum').innerHTML = '<span><b>' + D.t.length.toLocaleString('en-IN') + '</b> rows, <b>' + D.names.length + '</b> tags</span><span>' + esc(fmt(D.t[0])) + ' to ' + esc(fmt(D.t[D.t.length - 1])) + ' (' + span.toFixed(1) + ' days)</span>' + (D.mdy ? '<span>Dates read as month/day/year</span>' : '') + (D.skipped ? '<span>' + D.skipped + ' rows skipped (no time)</span>' : '');
    mapTable(); $('#mb-mapw').hidden = false; $('#mb-out').hidden = true; err(''); }
  function guess(nm, role) { if (role) return { role, acc: role === 'watch' ? '' : /FT-10[23]|FT-20[1-3]/.test(nm) ? 1 : 2 };
    return { role: 'watch', acc: '' }; }
  function mapTable() { $('#mb-map').innerHTML = '<tr><th>Tag</th><th>Role</th><th>Accuracy ± %</th><th>× factor</th><th>Average</th></tr>' + cols.map((c, j) => { const a = D.data[c.i]; let s = 0, k = 0; for (const v of a) if (isFinite(v)) { s += v; k++; }
      return '<tr><td>' + esc(c.name) + '</td><td><select data-r="' + j + '">' + [['in', 'In'], ['out', 'Out'], ['watch', 'Watch'], ['skip', 'Ignore']].map(([v, l]) => '<option value="' + v + '"' + (c.role === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></td><td><input type="number" min="0.1" max="20" step="0.1" data-a="' + j + '" value="' + (c.acc === '' ? '' : c.acc) + '" placeholder="2"></td><td><input type="number" step="any" data-f="' + j + '" value="' + c.f + '"></td><td>' + (k ? num(s / k) : '–') + '</td></tr>'; }).join('');
    box.querySelectorAll('[data-r]').forEach(el => el.onchange = () => { cols[+el.dataset.r].role = el.value; const a = box.querySelector('[data-a="' + el.dataset.r + '"]'); if (['in', 'out'].includes(el.value) && !a.value) a.value = 2; });
    box.querySelectorAll('[data-a]').forEach(el => el.onchange = () => { cols[+el.dataset.a].acc = el.value === '' ? '' : +el.value; });
    box.querySelectorAll('[data-f]').forEach(el => el.onchange = () => { cols[+el.dataset.f].f = +el.value || 1; }); }
  const err = m => { const e = $('#mb-err'); e.textContent = m; e.hidden = !m; };

  /* ---------- the balance ---------- */
  function bucketize(t, arrs, ms) { const out = { t: [], v: arrs.map(() => []) }; let b0 = Math.floor(t[0] / ms) * ms, sums = arrs.map(() => 0), cnt = arrs.map(() => 0);
    const push = () => { if (cnt.some(c => c)) { out.t.push(b0 + ms / 2); arrs.forEach((_, j) => out.v[j].push(cnt[j] ? sums[j] / cnt[j] : NaN)); } };
    for (let i = 0; i < t.length; i++) { const b = Math.floor(t[i] / ms) * ms; if (b !== b0) { push(); b0 = b; sums = arrs.map(() => 0); cnt = arrs.map(() => 0); } arrs.forEach((a, j) => { const v = a[i]; if (isFinite(v)) { sums[j] += v; cnt[j]++; } }); }
    push(); return out; }
  const mean = a => { let s = 0, k = 0; for (const v of a) if (isFinite(v)) { s += v; k++; } return k ? s / k : NaN; };
  const sd = a => { const m = mean(a); let s = 0, k = 0; for (const v of a) if (isFinite(v)) { s += (v - m) * (v - m); k++; } return k > 1 ? Math.sqrt(s / (k - 1)) : 0; };
  function sse(a, i0, i1) { let s = 0, s2 = 0, k = 0; for (let i = i0; i < i1; i++) { const v = a[i]; s += v; s2 += v * v; k++; } return k ? s2 - s * s / k : 0; }
  function linfit(a, i0, i1) { let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (let i = i0; i < i1; i++) { n++; sx += i; sy += a[i]; sxx += i * i; sxy += i * a[i]; } const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a0 = (sy - b * sx) / n; let e = 0; for (let i = i0; i < i1; i++) { const r = a[i] - a0 - b * i; e += r * r; } return { a0, b, e }; }
  /* best single step in y[a..b) */
  function best(y, a, b) { const n = b - a, s0 = sse(y, a, b), m = 2; if (n < 2 * m) return null; let st = null;
    for (let k = a + m; k <= b - m; k++) { const e = sse(y, a, k) + sse(y, k, b); if (!st || e < st.e) st = { k, e }; }
    return { s0, st, bef: mean(y.slice(a, st.k)), aft: mean(y.slice(st.k, b)), resid: Math.sqrt(st.e / Math.max(1, n - 2)), n }; }
  /* steps found one at a time (binary segmentation); steps in a row with the same sign are one drift */
  function changes(y, tol) { const st = [], noise = (() => { const d = []; for (let i = 1; i < y.length; i++) d.push(Math.abs(y[i] - y[i - 1])); d.sort((p, q) => p - q); return (d[d.length >> 1] || 0) / .954; })();
    const seg = (a, b) => { if (st.length >= 8) return; const r = best(y, a, b); if (!r || r.s0 <= 0) return;
      const d = r.aft - r.bef, nMin = Math.min(r.st.k - a, b - r.st.k);
      if (r.st.e < .7 * r.s0 && Math.abs(d) > Math.max(.2 * tol, 3.5 * noise * Math.sqrt(1 / nMin + 1 / (r.n - nMin)))) { st.push({ k: r.st.k, d }); seg(a, r.st.k); seg(r.st.k, b); } };
    seg(0, y.length); st.sort((p, q) => p.k - q.k);
    const out = []; st.forEach(x => { const l = out[out.length - 1]; if (l && x.k - l.k2 <= 2 && Math.sign(x.d) === Math.sign(l.size)) { l.k2 = x.k; l.size += x.d; l.n++; } else out.push({ k: x.k, k2: x.k, size: x.d, n: 1 }); });
    out.forEach((c, j) => { const lo = j ? out[j - 1].k2 : 0, hi = j < out.length - 1 ? out[j + 1].k : y.length;
      c.bef = mean(y.slice(lo, c.k)); c.aft = mean(y.slice(c.k2, hi)); c.size = c.aft - c.bef; c.kind = c.n >= 3 || c.k2 - c.k >= 2 ? 'drift' : 'step'; });
    return out.filter(c => Math.abs(c.size) > .2 * tol).sort((p, q) => Math.abs(q.size) - Math.abs(p.size)).slice(0, 3).sort((p, q) => p.k - q.k); }

  function run() { if (!D) return; const ins = cols.filter(c => c.role === 'in'), outs = cols.filter(c => c.role === 'out');
    if (!ins.length || !outs.length) { err('Mark at least one flow as In and one as Out.'); return; } err('');
    const n = D.t.length, In = new Float64Array(n), Out = new Float64Array(n), V2 = new Float64Array(n);
    for (let i = 0; i < n; i++) { let a = 0, b = 0, v2 = 0, okA = true;
      ins.forEach(c => { const v = D.data[c.i][i] * c.f; if (!isFinite(v)) okA = false; a += v; v2 += Math.pow((+c.acc || 2) / 100 * v, 2); });
      outs.forEach(c => { const v = D.data[c.i][i] * c.f; if (!isFinite(v)) okA = false; b += v; v2 += Math.pow((+c.acc || 2) / 100 * v, 2); });
      In[i] = okA ? a : NaN; Out[i] = okA ? b : NaN; V2[i] = okA ? v2 : NaN; }
    const span = D.t[n - 1] - D.t[0], ms = span > 20 * 86400000 ? 86400000 : span > 5 * 86400000 ? 8 * 3600000 : span > 36 * 3600000 ? 3600000 : 15 * 60000;
    const chartMs = span > 4 * 86400000 ? 3600000 : 15 * 60000;
    const pct = Float64Array.from(In, (a, i) => a > 0 ? (a - Out[i]) / a * 100 : NaN), tolp = Float64Array.from(In, (a, i) => a > 0 ? Math.sqrt(V2[i]) / a * 100 : NaN);
    const B = bucketize(D.t, [pct], ms), valid = B.v[0].map((v, i) => isFinite(v) ? i : -1).filter(i => i >= 0), y = valid.map(i => B.v[0][i]), ty = valid.map(i => B.t[i]);
    if (!(mean(In) > 0)) { err('The flow in is zero or negative over the file. Check that the In meters are marked right and the × factors are not zero.'); return; }
    if (y.length < 8) { err('Not enough data with all flows present to check the balance. Use a file of at least a day, with all flows filled in.'); return; }
    const avg = mean(pct), tol = mean(tolp), Inm = mean(In);
    /* flows outside the balance that follow the load (fuel, reflux, steam…) give a check that does not depend on the balance meters */
    const flowName = c => /\/\s*(h|hr|min|d|day|s)\b|lpm|gpm|m³|sm3|nm3|^\s*f[a-z]{0,2}[-_ ]?\d/i.test(c.name), refs = cols.filter(c => c.role === 'watch' && flowName(c) && Math.abs(corr(D.data[c.i], In)) > .6);
    const sel = (a, t0, t1) => { const out = []; for (let i = 0; i < n; i++) if (D.t[i] >= t0 && D.t[i] < t1 && isFinite(a[i])) out.push(a[i]); return out; };
    /* place a change to the hour, and tell a step from a drift, on hourly averages around it */
    const refine = (t0, t1) => { const idx = []; for (let i = 0; i < n; i++) if (D.t[i] >= t0 && D.t[i] < t1 && isFinite(pct[i])) idx.push(i); if (idx.length < 12) return null;
      const hB = bucketize(Float64Array.from(idx, i => D.t[i]), [Float64Array.from(idx, i => pct[i])], Math.min(3600000, ms)), hy = hB.v[0].filter(isFinite), ht = hB.t.filter((_, i) => isFinite(hB.v[0][i])), h = hy.length; if (h < 6) return null;
      let sk = 1, se = Infinity; for (let k = 1; k < h; k++) { const e = sse(hy, 0, k) + sse(hy, k, h); if (e < se) { se = e; sk = k; } }
      let rp = null; const stp = Math.max(1, Math.floor(h / 60));
      for (let k1 = 1; k1 < h - 2; k1 += stp) for (let k2 = k1 + 3; k2 < h; k2 += stp) { let sg = 0, sgg = 0, sy = 0, sgy = 0; for (let i = 0; i < h; i++) { const g = i < k1 ? 0 : i >= k2 ? 1 : (i - k1 + .5) / (k2 - k1); sg += g; sgg += g * g; sy += hy[i]; sgy += g * hy[i]; }
        const det = h * sgg - sg * sg; if (Math.abs(det) < 1e-9) continue; const dl = (h * sgy - sg * sy) / det, mu = (sy - dl * sg) / h; let e = 0; for (let i = 0; i < h; i++) { const g = i < k1 ? 0 : i >= k2 ? 1 : (i - k1 + .5) / (k2 - k1), r2 = hy[i] - mu - dl * g; e += r2 * r2; } if (!rp || e < rp.e) rp = { k1, k2, e }; }
      const bw = (ht[1] - ht[0]) || 3600000;
      if (rp && rp.e < .7 * se && (ht[rp.k2] - ht[rp.k1]) >= 8 * 3600000) return { kind: 'drift', at: ht[rp.k1] - bw / 2, endAt: ht[rp.k2] - bw / 2 };
      return { kind: 'step', at: ht[sk] - bw / 2 }; };
    const CH = changes(y, tol).map(c => { const r0 = refine(ty[Math.max(0, c.k - 1)] - ms / 2, ty[Math.min(ty.length - 1, c.k2)] + ms / 2) ||
        { kind: c.kind, at: ty[c.k] - ms / 2, endAt: c.kind === 'drift' ? ty[c.k2] - ms / 2 : null };
      if (c.k2 >= ty.length - 1 && r0.kind === 'drift') r0.endAt = null; return Object.assign(c, r0); });
    /* a drift followed soon by more change the same way is one drift */
    for (let j = CH.length - 2; j >= 0; j--) { const c = CH[j], d = CH[j + 1]; if (c.kind === 'drift' && c.endAt && Math.sign(c.size) === Math.sign(d.size) && d.at - c.endAt < 3 * 86400000) {
      c.endAt = d.endAt || (d.kind === 'step' ? d.at : null); c.aft = d.aft; c.size = c.aft - c.bef; CH.splice(j + 1, 1); } }
    CH.forEach((c, j) => {
      /* windows before and after, kept clear of the neighbouring changes and short enough that slow process swings stay out */
      const end = c.endAt || c.at, prevT = j ? (CH[j - 1].endAt || CH[j - 1].at) : D.t[0], nextT = j < CH.length - 1 ? CH[j + 1].at : D.t[n - 1] + 1;
      const gapB = c.at - prevT, gapA = nextT - end, w = Math.max(3 * 3600000, Math.min(86400000, gapB * .8, gapA * .8)), skip = c.kind === 'step' ? Math.min(2 * 3600000, gapA * .1) : 0;
      const bW = [c.at - w, c.at], aW = c.endAt || c.kind === 'step' ? [end + skip, end + skip + w] : [nextT - w, nextT];
      /* the load moves every flow by the same factor; flows that break away from the rest are the ones that changed */
      const grp = ins.concat(outs).concat(refs), rows = [];
      cols.filter(c2 => c2.role !== 'skip').forEach(c2 => { const a = D.data[c2.i], b0 = sel(a, bW[0], bW[1]), a0 = sel(a, aW[0], aW[1]); if (b0.length < 5 || a0.length < 5) return;
        const mb = mean(b0), ma = mean(a0); rows.push({ c: c2, mb, ma, lr: mb > 0 && ma > 0 ? Math.log(ma / mb) : null, z: (ma - mb) / (sd(b0) || 1e-9), d: ma - mb, inGrp: grp.includes(c2), isRef: refs.includes(c2), flowLike: grp.includes(c2) }); });
      const G = rows.filter(x => x.inGrp && x.lr != null), thr = .015; let L = 0, bestS = null;
      G.forEach(p => G.forEach(q => { const cand = (p.lr + q.lr) / 2, far = x => Math.abs(x.lr - cand) > thr, sc = G.filter(x => !x.isRef && far(x)).length * 1e6 + G.filter(x => x.isRef && far(x)).length * 1e3 + G.reduce((s2, x) => s2 + Math.min(Math.abs(x.lr - cand), thr), 0); if (bestS == null || sc < bestS) { bestS = sc; L = cand; } }));
      rows.forEach(x => { x.rel = x.inGrp && x.lr != null ? (Math.exp(x.lr - L) - 1) * 100 : null; x.moved = x.rel != null && Math.abs(x.lr - L) > thr; });
      rows.sort((p, q) => (q.moved - p.moved) || Math.abs(q.rel != null ? q.rel / 1.5 : q.z) - Math.abs(p.rel != null ? p.rel / 1.5 : p.z));
      Object.assign(c, { list: rows, load: (Math.exp(L) - 1) * 100 }); });

    result = { ins, outs, avg, tol, Inm, CH, chartMs, pct, tolp, In, Out, refs };
    show(); }
  function corr(a, b) { let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0; const step = Math.max(1, Math.floor(a.length / 4000)); for (let i = 0; i < a.length; i += step) { const x = a[i], y = b[i]; if (!isFinite(x) || !isFinite(y)) continue; n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; }
    const v = (n * saa - sa * sa) * (n * sbb - sb * sb); return v > 0 ? (n * sab - sa * sb) / Math.sqrt(v) : 0; }

  /* ---------- results ---------- */
  function show() { const r = result, lastLv = r.CH.length ? r.CH[r.CH.length - 1].aft : null, cls = Math.abs(r.avg) <= r.tol && (lastLv == null || Math.abs(lastLv) <= r.tol) ? 'good' : 'bad', sign = v => { const x = v.toFixed(2); return x === '-0.00' ? '0.00' : (v > 0 ? '+' : '') + x; };
    const uo = c => { const m = /\(([^)]+)\)\s*$/.exec(c.name); return m ? m[1] : ''; }, us = r.ins.concat(r.outs).map(uo), fu = us.every(u => u && u === us[0]) && r.ins.concat(r.outs).every(c => c.f === 1) ? us[0] : '';
    let h = '<p><b>' + (Math.abs(r.avg) <= r.tol ? 'Over the whole period the balance closes within the meters’ accuracy.' : 'Over the whole period the balance does not close within the meters’ accuracy.') + '</b> In minus out averages ' + sign(r.avg) + ' % of the flow in; the meters allow about ±' + r.tol.toFixed(2) + ' % (combined accuracy of ' + (r.ins.length + r.outs.length) + ' meters).</p>';
    if (!r.CH.length) h += '<p>No clear step or drift in the balance over the period: what you see is meter noise and process swings.</p>';
    r.CH.forEach((c, j) => { const lead = r.CH.length > 1 ? (j + 1) + '. ' : '';
      if (c.kind === 'step') h += '<p><b>' + lead + 'The balance shifted in one step around ' + fmt(c.at) + '</b>, from ' + sign(c.bef) + ' % to ' + sign(c.aft) + ' % (' + sign(c.size) + ' points). That is about ' + num(Math.abs(c.size) / 100 * r.Inm) + (fu ? ' ' + esc(fu) : ' in the flow unit') + ' that ' + (c.size > 0 ? 'goes in but is not measured coming out' : 'comes out on the meters but was not measured going in') + ', from then on.</p>';
      else h += '<p><b>' + lead + (c.endAt ? 'The balance drifted between ' + fmt(c.at) + ' and ' + fmt(c.endAt) + '</b>, from ' + sign(c.bef) + ' % to ' + sign(c.aft) + ' % (' + sign(c.size) + ' points), then held there.' : 'The balance started drifting around ' + fmt(c.at) + '</b> and moved ' + sign(c.size) + ' points by the end of the data.') + ' A slow change like this is typical of a meter drifting.</p>';
      const movers = c.list.filter(x => x.moved && ['in', 'out'].includes(x.c.role)), refMv = c.list.filter(x => x.moved && x.isRef), others = c.list.filter(x => x.c.role === 'watch' && !x.isRef && Math.abs(x.z) > 3);
      const rn = r.refs.map(q => q.name), list = a => a.length > 2 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a.join(' and ');
      const pc = x => esc(x.c.name) + ' ' + sign(x.rel) + ' %', also = others.length ? ' Other tags that moved at the same time: ' + list(others.slice(0, 4).map(x => esc(x.c.name) + ' (' + (x.d > 0 ? '+' : '') + num(x.d) + ')')) + '.' : '';
      if (c.list.filter(x => x.inGrp && x.lr != null).length < 3) h += '<p>With only two flows to compare, the tool cannot tell which meter moved. Mark a flow that follows the load but is not in the balance as Watch (fuel or steam for a boiler, for example) and check again.' + also + '</p>';
      else if (movers.length === 1) { const top = movers[0], same = refMv.filter(x => Math.sign(x.rel) === Math.sign(top.rel));
        h += '<p><b>Suspect: ' + esc(top.c.name) + '.</b> Against the other flows' + (rn.length ? ' (and ' + list(rn.map(esc)) + ', which follow the load without being in the balance)' : '') + ', it changed by ' + sign(top.rel) + ' % while the rest kept in step. ';
        if (same.length) h += 'But ' + list(same.map(pc)) + ' moved with it, so the change looks real, not a meter fault: more material ' + (top.c.role === 'in' ? 'went in and is leaving by a path no meter sees (a leak, a drain, a vent)' : 'left on this side') + '.';
        else if (rn.length) h += 'The load checks stayed with the other flows, so either this meter is wrong or material ' + (top.c.role === 'out' ? 'leaves between the process and this meter' : 'enters or leaves where no meter sees it') + '. A meter check, or a tank dip, tells which.';
        else h += 'Either this meter is wrong or material ' + (top.c.role === 'out' ? 'leaves between the process and this meter' : 'enters or leaves where no meter sees it') + '.';
        h += also + '</p>'; }
      else if (movers.length > 1 && (() => { const side = movers[0].c.role, other = (side === 'in' ? r.outs : r.ins); return other.length === 1 && movers.every(x => x.c.role === side && Math.sign(x.rel) === Math.sign(movers[0].rel)) && (side === 'in' ? r.ins : r.outs).every(q => movers.some(x => x.c === q)); })()) {
        const one = (movers[0].c.role === 'in' ? r.outs : r.ins)[0], up = movers[0].rel < 0;
        h += '<p><b>Suspect: ' + esc(one.name) + '.</b> Every flow on the other side moved the same way against it (' + list(movers.slice(0, 3).map(pc)) + '), so the common factor is ' + esc(one.name) + ', reading ' + (up ? 'high' : 'low') + ' against the rest. Unequal shifts between those flows are normal when the composition or split changes. If ' + esc(one.name) + ' checks out, look for material ' + (one.role === 'in' ? 'leaving' : 'entering') + ' where no meter sees it.' + also + '</p>'; }
      else if (movers.length > 1) h += '<p>Several flows broke away from the rest at the same time (' + list(movers.slice(0, 3).map(pc)) + '). Look for one cause behind them, such as a change in the process or in a shared reference.' + also + '</p>';
      else h += '<p>None of the flows broke away from the others at that moment. Material may be leaving by a path that no meter sees, or all the flows were affected alike.' + (refMv.length ? ' ' + list(refMv.map(pc)) + ' changed against the flows.' : '') + also + '</p>'; });
    if (lastLv != null && Math.abs(lastLv) > r.tol) h += '<p><b>Now:</b> since the last change the balance runs at ' + sign(lastLv) + ' %, outside the ±' + r.tol.toFixed(2) + ' % the meters allow.</p>';
    if (!r.refs.length && r.CH.length && r.ins.length + r.outs.length >= 3) h += '<p class="pd-note">Tip: a flow that follows the load but is not in the balance (fuel for a boiler, for example), marked as Watch, gives the tool one more check on which meter moved.</p>';
    $('#mb-verdict').className = 'pd-verdict ' + cls; $('#mb-verdict').innerHTML = h;
    /* tables */
    const flows = r.ins.concat(r.outs);
    let t = '<table class="pd-tags"><tr><th>Flow</th><th>Side</th><th>Average</th><th>Accuracy</th>' + r.CH.map((c, j) => '<th>Change' + (r.CH.length > 1 ? ' ' + (j + 1) : '') + ' vs load</th>').join('') + '</tr>' + flows.map(c => '<tr><td>' + esc(c.name) + '</td><td>' + (c.role === 'in' ? 'In' : 'Out') + '</td><td>' + num(mean(D.data[c.i]) * c.f) + '</td><td>±' + (+c.acc || 2) + ' %</td>' + r.CH.map(ch => { const x = ch.list.find(q => q.c === c); return '<td>' + (x && x.rel != null ? sign(x.rel) + ' %' : '–') + '</td>'; }).join('') + '</tr>').join('') + '</table>';
    r.CH.forEach((ch, j) => { const w = ch.list.filter(x => x.c.role === 'watch'); if (!w.length) return;
      t += '<h3 style="font-size:15px;margin:14px 0 6px">Watch tags around ' + esc(fmt(ch.at)) + '</h3><table class="pd-tags"><tr><th>Tag</th><th>Before</th><th>After</th><th>Change</th></tr>' + w.slice(0, 10).map(x => '<tr><td>' + esc(x.c.name) + (x.isRef ? ' <span style="color:var(--muted)">(load reference)</span>' : '') + '</td><td>' + num(x.mb) + '</td><td>' + num(x.ma) + '</td><td>' + (x.flowLike && x.rel != null ? sign(x.rel) + ' % vs load' : (x.d > 0 ? '+' : '') + num(x.d) + (Math.abs(x.z) > 2.5 ? ' (clear)' : ' (within normal swing)')) + '</td></tr>').join('') + '</table>'; });
    $('#mb-tables').innerHTML = t; $('#mb-out').hidden = false; chart(); }
  let view = null, CH = null;
  function chart() { const r = result; if (!r) return; const cv = $('#mb-cv'), CB = bucketize(D.t, [r.pct, r.tolp, r.In, r.Out], r.chartMs);
    const tl = mean(CB.v[1]); CH = { t: Float64Array.from(CB.t), s: [{ name: 'In − Out', desc: '% of flow in', unit: '%', data: Float64Array.from(CB.v[0]), band: [-tl, tl], ref: 0, color: '#e0a82e' }, { name: 'Flow in', desc: r.ins.map(c => c.name).join(' + '), unit: '', data: Float64Array.from(CB.v[2]), color: '#4f9bd4' }, { name: 'Flow out', desc: r.outs.map(c => c.name).join(' + '), unit: '', data: Float64Array.from(CB.v[3]), color: '#7fd1a8' }] };
    view = H.strips(cv, { t: CH.t, series: CH.s, marks: r.CH.map(c => c.at), h: 84 }); }
  addEventListener('resize', () => { clearTimeout(chart.t); chart.t = setTimeout(chart, 150); });
  const cv = $('#mb-cv'), rd = $('#mb-read');
  cv.addEventListener('pointermove', e => { if (!view || !CH) return; const b = cv.getBoundingClientRect(), px = e.clientX - b.left; if (px < view.LBL) { rd.hidden = true; return; }
    const i = H.nearest(CH.t, view.x2t(px)); rd.innerHTML = '<b>' + esc(fmt(CH.t[i])) + '</b><br>' + CH.s.map(s => esc(s.name) + ' ' + num(s.data[i]) + (s.unit ? ' ' + s.unit : '')).join('<br>'); rd.hidden = false; });
  cv.addEventListener('pointerleave', () => { rd.hidden = true; });

  $('#mb-pdf').onclick = () => { const r = result, btn = $('#mb-pdf'); if (!r || !window.PCME_XL) return; btn.disabled = true; btn.textContent = 'Preparing…';
    const strip = h => new DOMParser().parseFromString(h, 'text/html').body.textContent;
    const paras = [...$('#mb-verdict').querySelectorAll('p')].map(p => strip(p.innerHTML));
    const flows = r.ins.concat(r.outs);
    window.PCME_XL.report({ title: 'Mass balance check', sub: fmt(D.t[0]) + ' to ' + fmt(D.t[D.t.length - 1]) + ', ' + D.t.length.toLocaleString('en-IN') + ' readings',
      sections: [{ title: 'Result', head: ['Finding'], rows: paras.map(p => [p]), widths: [1] },
        { title: 'Flows in the balance', head: ['Flow', 'Side', 'Average', 'Accuracy'].concat(r.CH.map((c, j) => 'Change' + (r.CH.length > 1 ? ' ' + (j + 1) : '') + ' vs load')), rows: flows.map(c => [c.name, c.role === 'in' ? 'In' : 'Out', num(mean(D.data[c.i]) * c.f), '±' + (+c.acc || 2) + ' %'].concat(r.CH.map(ch => { const x = ch.list.find(q => q.c === c); return x && x.rel != null ? (x.rel > 0 ? '+' : '') + x.rel.toFixed(2) + ' %' : '–'; }))), widths: (() => { const k = r.CH.length; return [.3, .08, .14, .12].concat(Array(k).fill(.36 / Math.max(1, k))).map((v, i, a) => k ? v : [.4, .14, .26, .2][i]).slice(0, 4 + k); })() }]
        .concat(r.CH.filter(ch => ch.list.some(x => x.c.role === 'watch')).map(ch => ({ title: 'Watch tags around ' + fmt(ch.at), head: ['Tag', 'Before', 'After', 'Change'], rows: ch.list.filter(x => x.c.role === 'watch').slice(0, 12).map(x => [x.c.name + (x.isRef ? ' (load reference)' : ''), num(x.mb), num(x.ma), x.flowLike && x.rel != null ? (x.rel > 0 ? '+' : '') + x.rel.toFixed(2) + ' % vs load' : (x.d > 0 ? '+' : '') + num(x.d)]), widths: [.34, .2, .2, .26] }))),
      notes: ['Tolerance: root-sum-square of each meter’s accuracy times its reading, as a % of the flow in.', 'Steps and drifts are found on averaged data; "vs load" compares a tag with the load reference (watch tags that follow the flow, or the other flows) before and after the change.', 'Checked in the browser on pharmacheme.in; the data file was not uploaded.'], link: D && D.sample ? location.origin + D.sample : undefined })
      .then(() => { btn.disabled = false; btn.textContent = 'Download PDF report'; }, e => { btn.disabled = false; btn.textContent = 'Download PDF report'; alert(e.message || 'Download failed.'); }); };

  /* ---------- inputs ---------- */
  const fileIn = $('#mb-file'), drop = $('#mb-drop');
  const readFile = f => { if (!f) return; if (f.size > 60 * 1024 * 1024) { err('The file is larger than 60 MB. Export fewer days or a longer interval.'); return; }
    const fr = new FileReader(); fr.onload = () => { try { useData(parseCSV(String(fr.result))); try { history.replaceState(null, '', location.pathname); } catch (e2) { /* ignore */ } } catch (e) { err(e.message); } }; fr.readAsText(f); };
  fileIn.onchange = () => readFile(fileIn.files[0]);
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); readFile(e.dataTransfer.files[0]); });
  function sample(o) { const res = H.generate(o), names = res.tags.map(x => x.tag + ' (' + x.unit + ')');
    /* in the column, reflux and steam follow the distillate make, not the feed, so they are left out as load checks */
    useData({ t: res.t, names, data: res.tags.map(x => res.data[x.tag]), skipped: 0 }, res.tags.map(x => o.unit === 'column' && /^FT-20[45]$/.test(x.tag) ? 'skip' : x.role));
    const q = '?unit=' + o.unit + '&seed=' + o.seed + '&days=' + o.days + '&faults=' + o.faults + '&int=' + (o.interval || 5) + (o.fuel && o.fuel !== 'png' ? '&fuel=' + o.fuel : '');
    D.sample = location.pathname + q; try { history.replaceState(null, '', q); } catch (e) { /* ignore */ } return res; }
  $('#mb-sample').onclick = () => { try { sample({ unit: $('#mb-su').value, seed: +$('#mb-ss').value || 1, days: Math.max(3, Math.min(90, +$('#mb-sd').value || 30)), faults: +$('#mb-sf').value, interval: 5 }); } catch (e) { err(e.message); } };
  $('#mb-go').onclick = run;
  const P = new URLSearchParams(location.search);
  if (['boiler', 'column'].includes(P.get('unit'))) { $('#mb-su').value = P.get('unit'); $('#mb-ss').value = +P.get('seed') || 1; const dd = Math.max(3, Math.min(90, Math.round(+P.get('days') || 30))), ff = [0, 1, 2, 3].includes(+P.get('faults')) && P.get('faults') != null ? +P.get('faults') : 2, ii = [1, 5, 15, 60].includes(+P.get('int')) ? +P.get('int') : 5; $('#mb-sd').value = dd; $('#mb-sf').value = String(ff);
    try { sample({ unit: P.get('unit'), seed: +P.get('seed') || 1, days: ii === 1 ? Math.min(30, dd) : dd, faults: ff, interval: ii, fuel: H.FUELS && H.FUELS[P.get('fuel')] ? P.get('fuel') : 'png' }); run(); } catch (e) { err(e.message); } }
  window.PCE_MB = { parseCSV, parseTime, changes };
})();
