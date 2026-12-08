/* Full steam table page: tabs, kcal/kJ switch, find a pressure or temperature (exact value from IF97), print. Needs if97.js. */
(function () {
  'use strict';
  var KJ = 4.1868, ATM = 1.01325, unit = 'k';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function fx(x, d) { return x.toFixed(d); }
  function sig(x, n) { var d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(x)))); return x.toFixed(d); }

  /* tabs */
  var tabs = $$('.st-tabs [role="tab"]');
  function show(tab) {
    tabs.forEach(function (t) { var on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('#' + t.getAttribute('aria-controls')).hidden = !on; });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { show(t); });
    t.addEventListener('keydown', function (e) {
      var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k) return;
      var n = tabs[(i + k + tabs.length) % tabs.length]; show(n); n.focus(); e.preventDefault();
    });
    t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
  });

  /* superheated property switch */
  $$('.st-sub button').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('.st-sub button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      ['h', 'v', 's'].forEach(function (g) { $('#tbl-s' + g).hidden = g !== b.dataset.g; });
    });
  });

  /* kcal / kJ: each energy cell keeps the other unit in data-j */
  $$('.st-units button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.u === unit) return;
      unit = b.dataset.u;
      $$('.st-units button').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.u === unit); });
      $$('td[data-j]').forEach(function (td) { var o = td.textContent; td.textContent = td.getAttribute('data-j'); td.setAttribute('data-j', o); });
      $$('.u-k').forEach(function (e) { e.hidden = unit !== 'k'; });
      $$('.u-j').forEach(function (e) { e.hidden = unit !== 'j'; });
      $$('.st-find').forEach(function (f) { if (f.dataset.last) f.dispatchEvent(new Event('submit', { cancelable: true })); });
    });
  });
  var eU = function () { return unit === 'k' ? 'kcal/kg' : 'kJ/kg'; };
  var sU = function () { return unit === 'k' ? 'kcal/kg·K' : 'kJ/kg·K'; };
  var e = function (kj) { return fx(unit === 'k' ? kj / KJ : kj, 1); };
  var s = function (kj) { var v = unit === 'k' ? kj / KJ : kj; return fx(Math.abs(v) < 5e-5 ? 0 : v, 4); };

  /* highlight the matching row, or the two rows either side */
  function mark(tbl, key) {
    $$('tr.st-hit, tr.st-near', tbl).forEach(function (r) { r.classList.remove('st-hit', 'st-near'); });
    var rows = $$('tbody tr', tbl), lo = null, hi = null;
    rows.forEach(function (r) { var k = +r.dataset.k; if (Math.abs(k - key) < 1e-6) lo = hi = r; });
    if (lo) { lo.classList.add('st-hit'); scroll(lo); return true; }
    rows.forEach(function (r) { var k = +r.dataset.k; if (k < key) lo = r; if (k > key && !hi) hi = r; });
    [lo, hi].forEach(function (r) { if (r) r.classList.add('st-near'); });
    if (lo || hi) scroll(lo || hi);
    return false;
  }
  function scroll(r) {
    var w = r.closest('.st-wrap'), head = $('thead', w);
    w.scrollTop = r.offsetTop - (head ? head.offsetHeight : 0) - 40;
    if (w.getBoundingClientRect().top < 0 || w.getBoundingClientRect().top > innerHeight * 0.6) w.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function satLine(sat, pa) {
    var L = sat.L, V = sat.V;
    return 'T<sub>sat</sub> <b>' + fx(sat.T - 273.15, 2) + ' °C</b> · ' + sig(pa, 5) + ' bar abs = ' + fx(Math.abs(pa - ATM) < 5e-4 ? 0 : pa - ATM, 3) + ' barg · h<sub>f</sub> ' + e(L.h) + ' · h<sub>fg</sub> <b>' + e(V.h - L.h) + '</b> · h<sub>g</sub> ' + e(V.h) + ' ' + eU() +
      ' · v<sub>g</sub> ' + sig(V.v, 4) + ' m³/kg · s<sub>f</sub> ' + s(L.s) + ' · s<sub>g</sub> ' + s(V.s) + ' ' + sU();
  }
  var PU = { barg: function (v) { return v + ATM; }, bara: function (v) { return v; }, kscg: function (v) { return v * 0.980665 + ATM; }, mmhga: function (v) { return v * 1.33322e-3; } };
  function clear() { $$('tr.st-hit, tr.st-near').forEach(function (r) { r.classList.remove('st-hit', 'st-near'); }); }
  $$('.st-find').forEach(function (f) {
    var out = $('.st-out', f);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); f.dataset.last = '1'; clear();
      var kind = f.dataset.kind, ins = $$('input', f), v = parseFloat(ins[0].value);
      if (!isFinite(v)) { out.innerHTML = '<span class="bad">Enter a number.</span>'; return; }
      if (kind === 'p') {
        var pa = PU[$('select', f).value](v), st = IF97.sat(pa / 10);
        if (!st) { out.innerHTML = '<span class="bad">Outside the table: saturated steam is covered from 0.0061 to 165 bar abs (0.01 to 350 °C).</span>'; return; }
        var exact = mark($('#tbl-p'), +fx(pa - ATM, 4));
        out.innerHTML = (exact ? 'In the table (highlighted). ' : 'Between the highlighted rows. Exact value: ') + satLine(st, pa);
      } else if (kind === 't') {
        if (!(v >= 0.01 && v <= 350)) { out.innerHTML = '<span class="bad">Enter 0.01 to 350 °C.</span>'; return; }
        var P = IF97.psat(v + 273.15), T = v + 273.15, sat = { T: T, L: IF97.region1(T, P), V: IF97.region2(T, P) };
        var ex2 = mark($('#tbl-t'), v);
        out.innerHTML = (ex2 ? 'In the table (highlighted). ' : 'Between the highlighted rows. Exact value: ') + satLine(sat, P * 10);
      } else {
        var t = parseFloat(ins[1].value), pa2 = v + ATM;
        if (!isFinite(t)) { out.innerHTML = '<span class="bad">Enter a temperature too.</span>'; return; }
        var r = IF97.pt(t + 273.15, pa2 / 10), ts = IF97.sat(pa2 / 10);
        if (ts && Math.abs(t - (ts.T - 273.15)) < 0.05) { out.innerHTML = 'This is the saturation temperature at ' + v + ' barg (' + fx(ts.T - 273.15, 2) + ' °C): the steam is saturated, not superheated. See the <b>By pressure</b> table.'; return; }
        if (!r || !(pa2 > 0.0062)) { out.innerHTML = '<span class="bad">Outside the range covered (up to 1000 bar and 800 °C, outside the near-critical region).</span>'; return; }
        var state = r.region === 2 ? (ts ? 'Superheated by <b>' + fx(t - (ts.T - 273.15), 1) + ' °C</b> (T<sub>sat</sub> ' + fx(ts.T - 273.15, 1) + ' °C)' : 'Steam') : 'This is <b>liquid water</b> (below the boiling point' + (ts ? ' of ' + fx(ts.T - 273.15, 2) + ' °C' : '') + ')';
        out.innerHTML = state + ' · h <b>' + e(r.h) + ' ' + eU() + '</b> · v ' + sig(r.v, 4) + ' m³/kg · ρ ' + sig(1 / r.v, 4) + ' kg/m³ · s ' + s(r.s) + ' ' + sU();
        var g = $('.st-sub [aria-pressed="true"]').dataset.g; mark($('#tbl-s' + g), v);
      }
    });
  });

  $$('.st-print').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
})();
