/* PharmaChemE virtual plant tour: animated plant scene, station-by-station walk-through */
(function () {
  'use strict';
  var root = document.getElementById('pt');
  var dataEl = document.getElementById('pt-data');
  if (!root || !dataEl) return;
  var D; try { D = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var S = D.stations, N = S.length;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---------- equipment drawings (simple line art, 120 x 110 box, origin top-left) ---------- */
  var ICON = {
    tank: '<rect x="25" y="25" width="70" height="70" rx="6"/><ellipse cx="60" cy="25" rx="35" ry="8"/><path class="lv" d="M27 62h66v31H27z"/>',
    column: '<rect x="42" y="5" width="36" height="100" rx="18"/><path d="M46 28h28M46 44h28M46 60h28M46 76h28" class="tr"/>',
    reactor: '<path d="M30 30h60v50a30 18 0 0 1-60 0z"/><ellipse cx="60" cy="30" rx="30" ry="7"/><path d="M60 8v62M48 70h24" class="ag"/><rect x="54" y="2" width="12" height="9"/><path class="lv" d="M32 55h56v25a28 14 0 0 1-56 0z"/>',
    furnace: '<rect x="20" y="30" width="80" height="70" rx="3"/><path d="M50 30V8h20v22"/><path class="fl" d="M40 92c0-14 10-14 8-26 8 8 10 14 6 26M64 92c0-12 9-12 7-22 7 7 9 12 5 22"/>',
    converter: '<rect x="35" y="5" width="50" height="100" rx="10"/><path class="bd" d="M38 25h44v10H38zM38 50h44v10H38zM38 75h44v10H38z"/>',
    exchanger: '<rect x="15" y="40" width="90" height="34" rx="17"/><path d="M28 50h64M28 57h64M28 64h64" class="tr"/><path d="M35 40V28M85 74v12"/>',
    boiler: '<rect x="15" y="35" width="90" height="45" rx="22"/><ellipse cx="60" cy="25" rx="22" ry="10"/><path d="M60 35V25"/><path class="st" d="M52 14c-3-4 3-6 0-10M66 14c-3-4 3-6 0-10"/>',
    kiln: '<path d="M8 60l100-22v22L8 82z"/><circle cx="35" cy="86" r="5"/><circle cx="80" cy="76" r="5"/><path class="fl" d="M100 52c6-2 8 2 12 0"/>',
    filter: '<circle cx="60" cy="52" r="30"/><path d="M30 52h60M60 22v60" class="tr"/><path d="M22 92h76" /><path class="lv" d="M34 72h52l-4 14H38z"/>',
    dryer: '<path d="M40 10h40v50l-15 35h-10L40 60z"/><path class="sp" d="M60 16v6M52 26l-3 5M68 26l3 5M60 34v6"/>',
    mill: '<circle cx="60" cy="58" r="34"/><circle cx="60" cy="58" r="8"/><path d="M60 24v68M26 58h68" class="tr"/>',
    cyclone: '<path d="M38 10h44v30L66 90H54L38 40z"/><path d="M30 18h8M60 10V0" /><path class="tr" d="M44 30h32"/>',
    compressor: '<circle cx="50" cy="58" r="28"/><path d="M50 30l40-10v76l-40-10" /><path class="tr" d="M50 44v28"/>',
    evaporator: '<rect x="40" y="5" width="40" height="70" rx="6"/><path d="M45 20v45M52 20v45M60 20v45M68 20v45M75 20v45" class="tr"/><path d="M50 75l10 25 10-25"/>',
    cell: '<rect x="10" y="35" width="100" height="55" rx="4"/><path d="M30 35v55M50 35v55M70 35v55M90 35v55" class="tr"/><path class="el" d="M20 25h20M80 25h20M30 25v10M90 25v10"/>',
    machine: '<rect x="8" y="48" width="104" height="18" rx="4"/><circle cx="22" cy="80" r="10"/><circle cx="48" cy="80" r="10"/><circle cx="74" cy="80" r="10"/><circle cx="100" cy="80" r="10"/><path class="tr" d="M8 40h104"/>',
    extruder: '<rect x="10" y="50" width="80" height="22" rx="4"/><path d="M90 50l20 11-20 11"/><path d="M30 50V28h20v22" /><path class="tr" d="M16 61h70"/>',
    press: '<circle cx="45" cy="55" r="22"/><circle cx="75" cy="55" r="22"/><path d="M10 55h13M97 55h13"/>',
    mixer: '<path d="M25 35h70l-10 60H35z"/><path d="M60 8v60M44 68h32" class="ag"/>',
    pack: '<path d="M25 45l35-15 35 15v40l-35 15-35-15z"/><path d="M25 45l35 15 35-15M60 60v40" class="tr"/>',
    separator: '<rect x="20" y="40" width="80" height="36" rx="18"/><path d="M60 40V20M60 76v18"/><path class="lv" d="M24 62h72v10a14 6 0 0 1-72 0z"/>',
    tower: '<rect x="44" y="0" width="32" height="105" rx="4"/><path class="sp" d="M54 10v6M66 10v6M60 20v6M54 30v6M66 30v6"/>'
  };

  /* ---------- markup ---------- */
  root.innerHTML =
    '<div class="pt-top"><b class="pt-title">' + esc(D.title) + '</b>' +
    '<div class="pt-ctl"><button type="button" class="pt-btn" data-a="play">Start the tour</button><button type="button" class="pt-btn ghost" data-a="all">Plant overview</button><button type="button" class="pt-btn ghost" data-a="motion" aria-pressed="' + (reduce ? 'false' : 'true') + '">' + (reduce ? 'Flow off' : 'Flow on') + '</button></div></div>' +
    '<div class="pt-stage"><svg class="pt-svg" role="group" aria-label="Plant scene: ' + esc(D.title) + '. Select a unit to visit it."></svg>' +
    '<div class="pt-hint">Tap any unit, or press Start</div></div>' +
    '<div class="pt-prog" role="tablist" aria-label="Tour stops"></div>' +
    '<div class="pt-panel" aria-live="polite"></div>';
  var svg = root.querySelector('.pt-svg'), panel = root.querySelector('.pt-panel'), prog = root.querySelector('.pt-prog'), hint = root.querySelector('.pt-hint');
  var flowOn = !reduce, cur = -1, timer = null, vb = null, anim = null;
  if (!flowOn) root.classList.add('still');

  prog.innerHTML = S.map(function (s, i) { return '<button type="button" role="tab" aria-selected="false" data-i="' + i + '" title="' + esc(s.n) + '" aria-label="Stop ' + (i + 1) + ': ' + esc(s.n) + '"><span>' + (i + 1) + '</span></button>'; }).join('');

  /* ---------- layout: snake through a grid ---------- */
  var L = {};
  function layout() {
    var narrow = root.clientWidth < 620, cols = narrow ? 2 : Math.min(4, N);
    var CW = 250, RH = 210, PADX = 30, PADY = 50;
    var rows = Math.ceil(N / cols);
    L = { cols: cols, W: cols * CW + PADX * 2, H: rows * RH + PADY + 20, pos: [] };
    for (var i = 0; i < N; i++) {
      var r = Math.floor(i / cols), c = i % cols; if (r % 2) c = cols - 1 - c;
      L.pos.push({ x: PADX + c * CW + CW / 2, y: PADY + r * RH + 70, r: r, c: c });
    }
    draw();
  }

  function pipe(a, b) {
    var p = L.pos[a], q = L.pos[b];
    if (p.r === q.r) return 'M' + (p.x + (q.x > p.x ? 58 : -58)) + ' ' + (p.y + 30) + 'H' + (q.x + (q.x > p.x ? -58 : 58));
    var side = (p.c === 0) ? -1 : 1; // go down on the outer edge
    var ex = p.x + side * 95;
    return 'M' + p.x + ' ' + (p.y + 72) + 'V' + (p.y + 112) + 'H' + ex + 'V' + (q.y - 52) + 'H' + q.x + 'V' + (q.y - 28);
  }

  function draw() {
    var h = '<defs><marker id="pta" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="16" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#C9A227"/></marker></defs>';
    h += '<rect class="pt-floor" x="0" y="0" width="' + L.W + '" height="' + L.H + '"/>';
    for (var gx = 0; gx < L.W; gx += 50) h += '<path class="pt-grid" d="M' + gx + ' 0V' + L.H + '"/>';
    for (var gy = 0; gy < L.H; gy += 50) h += '<path class="pt-grid" d="M0 ' + gy + 'H' + L.W + '"/>';
    for (var i = 0; i < N - 1; i++) {
      if (S[i + 1].brk) continue;
      var d = pipe(i, i + 1);
      h += '<path id="ptp' + i + '" class="pt-pipe" d="' + d + '" marker-end="url(#pta)"/>';
      if (flowOn) for (var k = 0; k < 3; k++) h += '<circle class="pt-dot" r="4"><animateMotion dur="3s" begin="' + (k) + 's" repeatCount="indefinite"><mpath href="#ptp' + i + '"/></animateMotion></circle>';
    }
    S.forEach(function (s, i) {
      var p = L.pos[i];
      if (s.brk) h += '<text class="pt-brk" x="' + p.x + '" y="' + (p.y - 75) + '">' + esc(s.brk) + '</text>';
      if (s.back != null && L.pos[s.back]) {
        var q = L.pos[s.back];
        h += '<path class="pt-rc" d="M' + (p.x + 40) + ' ' + (p.y - 30) + 'C' + (p.x + 80) + ' ' + (p.y - 110) + ' ' + (q.x + 80) + ' ' + (q.y - 110) + ' ' + (q.x + 40) + ' ' + (q.y - 34) + '" marker-end="url(#pta)"/>';
      }
      h += '<g class="pt-u' + (s.r ? ' key' : '') + '" data-i="' + i + '" tabindex="0" role="button" aria-label="Stop ' + (i + 1) + ': ' + esc(s.n) + '" transform="translate(' + (p.x - 60) + ' ' + (p.y - 55) + ')">' +
           '<rect class="pt-pad" x="-14" y="-14" width="148" height="190" rx="12"/><g class="pt-ic">' + (ICON[s.ic] || ICON.tank) + '</g>' +
           '<circle class="pt-num" cx="0" cy="0" r="13"/><text class="pt-numt" x="0" y="5">' + (i + 1) + '</text>';
      var words = s.n.split(' '), lines = [], c = '';
      words.forEach(function (w) { if ((c + ' ' + w).trim().length > 18 && c) { lines.push(c); c = w; } else c = (c + ' ' + w).trim(); }); if (c) lines.push(c);
      lines.slice(0, 3).forEach(function (ln, j) { h += '<text class="pt-lab" x="60" y="' + (128 + j * 15) + '">' + esc(ln) + '</text>'; });
      h += '</g>';
    });
    h += '<g class="pt-pin" opacity="0"><circle r="16" class="pt-pin-halo"/><circle r="9" class="pt-pin-dot"/><text y="-22" class="pt-pin-t">You are here</text></g>';
    svg.innerHTML = h;
    svg.querySelectorAll('.pt-u').forEach(function (g) {
      g.addEventListener('click', function () { stopPlay(); go(+g.dataset.i); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stopPlay(); go(+g.dataset.i); } });
    });
    if (cur >= 0) { mark(); setVB(focusBox(cur), true); pinTo(cur, -9); } else setVB([0, 0, L.W, L.H], true);
  }

  /* ---------- camera ---------- */
  function focusBox(i) {
    var p = L.pos[i], w = Math.min(L.W, L.cols === 2 ? 420 : 620), h = w * 0.62;
    var x = Math.max(0, Math.min(L.W - w, p.x - w / 2)), y = Math.max(0, Math.min(L.H - h, p.y - h / 2 + 10));
    return [x, y, w, Math.min(h, L.H)];
  }
  function setVB(t, now) {
    if (anim) cancelAnimationFrame(anim);
    if (now || reduce || !vb) { vb = t.slice(); svg.setAttribute('viewBox', vb.join(' ')); return; }
    var from = vb.slice(), t0 = performance.now(), dur = 700;
    (function step(ts) {
      var k = Math.min(1, (ts - t0) / dur); k = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      vb = from.map(function (v, j) { return v + (t[j] - v) * k; }); svg.setAttribute('viewBox', vb.join(' '));
      if (k < 1) anim = requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- stations ---------- */
  function chips(arr, cls) { return arr && arr.length ? '<ul class="pt-chips ' + cls + '">' + arr.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  function mark() {
    svg.querySelectorAll('.pt-u').forEach(function (g) { var i = +g.dataset.i; g.classList.toggle('on', i === cur); g.classList.toggle('done', i < cur); });
    prog.querySelectorAll('button').forEach(function (b) { var i = +b.dataset.i; b.setAttribute('aria-selected', String(i === cur)); b.classList.toggle('done', i < cur); });
  }
  var pinRun = 0;
  function pinTo(i, from) {
    var run = ++pinRun;
    var pin = svg.querySelector('.pt-pin'); if (!pin) return;
    var p = L.pos[i], end = [p.x, p.y - 82];
    pin.setAttribute('opacity', '1');
    var path = (from === i - 1 && !S[i].brk) ? svg.querySelector('#ptp' + from) : null;
    if (!path || reduce) { pin.setAttribute('transform', 'translate(' + end[0] + ' ' + end[1] + ')'); return; }
    var len = path.getTotalLength(), t0 = performance.now(), dur = 700;
    (function step(ts) {
      if (run !== pinRun) return;
      var k = Math.min(1, (ts - t0) / dur), q;
      if (k < 1) { q = path.getPointAtLength(len * k); pin.setAttribute('transform', 'translate(' + q.x + ' ' + (q.y - 20) + ')'); requestAnimationFrame(step); }
      else pin.setAttribute('transform', 'translate(' + end[0] + ' ' + end[1] + ')');
    })(t0);
  }
  function go(i) {
    if (i < 0 || i >= N) return;
    var prev = cur; cur = i; var s = S[i]; hint.hidden = true; pinTo(i, prev);
    mark(); setVB(focusBox(i));
    panel.innerHTML = '<p class="pt-step">Stop ' + (i + 1) + ' of ' + N + '</p><h3>' + esc(s.n) + '</h3>' +
      '<p>' + esc(s.t || s.d || '') + '</p>' +
      (s.c && s.c.length ? '<p class="pt-k">Conditions</p>' + chips(s.c, 'c') : '') +
      ((s.i && s.i.length) || (s.o && s.o.length) ? '<div class="pt-io">' + (s.i && s.i.length ? '<div><p class="pt-k">Goes in</p>' + chips(s.i, 'in') + '</div>' : '') + (s.o && s.o.length ? '<div><p class="pt-k">Comes out</p>' + chips(s.o, 'out') + '</div>' : '') + '</div>' : '') +
      (s.w ? '<div class="pt-watch"><b>What the operator watches</b><p>' + esc(s.w) + '</p></div>' : '') +
      '<div class="pt-nav"><button type="button" class="pt-btn ghost" data-a="prev"' + (i === 0 ? ' disabled' : '') + '>Previous</button>' +
      (i < N - 1 ? '<button type="button" class="pt-btn" data-a="next">Next: ' + esc(S[i + 1].n) + '</button>' : '<a class="pt-btn" href="#quiz">Tour done: test yourself</a>') + '</div>';
  }
  function stopPlay() { if (timer) { clearInterval(timer); timer = null; var b = root.querySelector('[data-a="play"]'); if (b) b.textContent = cur >= 0 ? 'Auto-play' : 'Start the tour'; } }
  function play() {
    var b = root.querySelector('[data-a="play"]');
    if (timer) { stopPlay(); return; }
    if (cur < 0 || cur >= N - 1) go(0); b.textContent = 'Pause tour';
    timer = setInterval(function () { if (cur >= N - 1) { stopPlay(); return; } go(cur + 1); }, 7000);
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.dataset.a;
    if (a === 'play') { if (cur < 0 && !timer) { go(0); b.textContent = 'Auto-play'; } else play(); }
    else if (a === 'next' || a === 'prev') { stopPlay(); go(cur + (a === 'next' ? 1 : -1)); var nb = panel.querySelector('.pt-nav [data-a="' + a + '"]:not([disabled])') || panel.querySelector('.pt-nav .pt-btn:not([disabled])'); if (nb) nb.focus(); }
    else if (a === 'all') { stopPlay(); cur = -1; mark(); var pn = svg.querySelector('.pt-pin'); if (pn) pn.setAttribute('opacity', '0'); setVB([0, 0, L.W, L.H]); panel.innerHTML = overview(); hint.hidden = false; }
    else if (a === 'motion') { flowOn = !flowOn; root.classList.toggle('still', !flowOn); b.setAttribute('aria-pressed', String(flowOn)); b.textContent = flowOn ? 'Flow on' : 'Flow off'; draw(); }
  });
  prog.addEventListener('click', function (e) { var b = e.target.closest('button[data-i]'); if (b) { stopPlay(); go(+b.dataset.i); } });
  root.addEventListener('keydown', function (e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'ArrowRight' && cur < N - 1) { stopPlay(); go(cur + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft' && cur > 0) { stopPlay(); go(cur - 1); e.preventDefault(); }
  });
  function overview() {
    return '<p class="pt-step">Plant overview</p><h3>' + N + ' stops from raw material to product</h3><p>' + esc(D.intro) + '</p><ol class="pt-list">' +
      S.map(function (s, i) { return '<li><button type="button" class="pt-link" data-go="' + i + '">' + esc(s.n) + '</button></li>'; }).join('') + '</ol>';
  }
  panel.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) { stopPlay(); go(+b.dataset.go); var h = panel.querySelector('h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } } });
  panel.innerHTML = overview();
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var was = L.cols; var n = root.clientWidth < 620 ? 2 : Math.min(4, N); if (n !== was) layout(); }, 150); });
  layout();
})();
