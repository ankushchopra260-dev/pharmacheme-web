/* Acid strength from density, and density from strength.
   Reads the density table on the page (table[data-acid]) and interpolates linearly. */
(function () {
  'use strict';
  const box = document.querySelector('[data-acid-calc]');
  const tbl = document.querySelector('table[data-acid]');
  if (!box || !tbl) return;
  const mw = +tbl.dataset.mw, basicity = +(tbl.dataset.n || 1);
  const rows = [...tbl.querySelectorAll('tbody tr')].map(r => [+r.cells[0].textContent, +r.cells[1].textContent]).filter(r => isFinite(r[0]) && isFinite(r[1]));
  const $ = s => box.querySelector(s);
  const fmt = (v, d) => v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  function dens(w) {
    for (let i = 1; i < rows.length; i++) if (w <= rows[i][0]) { const [w0, d0] = rows[i - 1], [w1, d1] = rows[i]; return d0 + (d1 - d0) * (w - w0) / (w1 - w0); }
    return null;
  }
  function strength(d) {
    /* density rises with strength up to the maximum; above it the reading is ambiguous */
    let top = 0; rows.forEach((r, i) => { if (r[1] > rows[top][1]) top = i; });
    if (d < rows[0][1] || d > rows[top][1]) return null;
    for (let i = 1; i <= top; i++) if (d <= rows[i][1]) { const [w0, d0] = rows[i - 1], [w1, d1] = rows[i]; return { w: w0 + (w1 - w0) * (d - d0) / (d1 - d0), nearTop: i >= top - 1 && top < rows.length - 1 }; }
    return null;
  }
  function out(w, d, note) {
    const gl = d * 1000 * w / 100, m = gl / mw;
    $("[data-o]").innerHTML = `<div><span>Strength</span><b>${fmt(w, 1)} % w/w</b></div><div><span>Density at 20 &deg;C</span><b>${fmt(d, 4)} g/mL</b></div><div class="hi"><span>Acid per litre</span><b>${fmt(gl, 0)} g/L</b></div><div><span>Molarity</span><b>${fmt(m, 2)} mol/L${basicity > 1 ? ' (' + fmt(m * basicity, 2) + ' N)' : ''}</b></div>` + (note ? `<p class="sv-mute" style="grid-column:1/-1;margin:6px 0 0">${note}</p>` : '');
  }
  function run() {
    const mode = $('[data-mode]').value, v = parseFloat($('[data-v]').value);
    const lo = rows[0][0], hi = rows[rows.length - 1][0];
    if (!isFinite(v)) { $('[data-o]').innerHTML = '<p class="sv-mute">Enter a value.</p>'; return; }
    if (mode === 'w') {
      if (v < lo || v > hi) { $('[data-o]').innerHTML = `<p class="sv-mute">Enter a strength between ${lo} and ${hi} %.</p>`; return; }
      out(v, dens(v));
    } else {
      const r = strength(v);
      if (!r) { $('[data-o]').innerHTML = `<p class="sv-mute">That density is outside the table, or above the maximum density, where one reading fits two strengths. Check the strength by titration.</p>`; return; }
      out(r.w, v, r.nearTop ? 'Near the top of the table the density changes very little with strength, so a small reading error gives a large strength error. Confirm by titration.' : '');
    }
  }
  $('[data-mode]').addEventListener('change', () => { const w = $('[data-mode]').value === 'w'; $('[data-unit]').textContent = w ? '% w/w' : 'g/mL'; $('[data-v]').value = w ? box.dataset.w : box.dataset.d; $('[data-v]').step = w ? '0.1' : '0.0001'; run(); });
  $('[data-v]').addEventListener('input', run);
  run();
})();
