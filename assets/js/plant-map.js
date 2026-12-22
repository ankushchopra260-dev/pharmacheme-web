/* Plant map: unit hover panel on /plant-map/, map clicks, and the filter tabs on unit pages */
(function () {
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var calm = false; try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
  var dataEl = document.getElementById('pmData'), D = null;
  try { D = dataEl ? JSON.parse(dataEl.textContent) : null; } catch (e) { D = null; }
  var panel = document.getElementById('pmPanel');
  function render(k) {
    var p = D && D[k]; if (!p || !panel) return;
    panel.innerHTML = '<span class="pm-tag">' + esc(p.c) + '</span><h2>' + esc(p.n) + '</h2><p>' + esc(p.d) + '</p><h3>Open first</h3><ul>' +
      p.top.map(function (x) { return '<li><a href="' + esc(x.u) + '">' + esc(x.t) + '<i>' + esc(x.k) + '</i></a></li>'; }).join('') +
      '</ul><h3>' + esc(p.hh) + '</h3><ul class="pm-prob">' +
      p.tr.map(function (x) { return '<li><a href="' + esc(x.u) + '">' + esc(x.p) + '</a></li>'; }).join('') +
      '</ul><a class="pm-open" href="' + esc(p.h) + '">Open ' + esc(p.n) + ': ' + p.total + ' pages</a>';
  }
  document.querySelectorAll('svg.pfd').forEach(function (svg) {
    var tour = svg.hasAttribute('data-tour');
    var cur = svg.getAttribute('data-cur') || (panel ? 'R-200' : null);
    var mark = function (k) { svg.querySelectorAll('g.u').forEach(function (g) { g.classList.toggle('on', g.getAttribute('data-u') === k); }); };
    svg.classList.add('sel'); if (cur) mark(cur);
    svg.querySelectorAll('g.u').forEach(function (g) {
      var k = g.getAttribute('data-u'), href = g.getAttribute('data-href');
      g.setAttribute('role', 'link');
      if (D && D[k]) g.setAttribute('aria-label', D[k].n + ', ' + D[k].total + ' pages');
      else { var t = g.querySelector('.nm'); if (t) g.setAttribute('aria-label', t.textContent); }
      var go = function () {
        var st = tour && document.querySelector('.pm-step[data-u="' + k + '"]');
        if (st) st.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); else location.href = href;
      };
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      if (panel) {
        var show = function () { mark(k); render(k); };
        g.addEventListener('mouseenter', show); g.addEventListener('focus', show);
      }
    });
  });
  /* unit pages: filter, and on a phone show the first few cards with a button for the rest */
  var tabs = document.querySelectorAll('.pm-tabs button'), cards = document.querySelectorAll('#pmCards .pm-card'), more = document.getElementById('pmMore');
  var phone = window.matchMedia ? matchMedia('(max-width:900px)') : { matches: false }, cur = 'All', open = false, FEW = 8;
  function show() {
    var n = 0;
    cards.forEach(function (c) {
      var hit = cur === 'All' || c.getAttribute('data-k') === cur; if (hit) n++;
      c.hidden = !hit || (phone.matches && !open && n > FEW);
    });
    if (more) { more.hidden = !(phone.matches && !open && n > FEW); more.textContent = 'Show all ' + n; }
  }
  tabs.forEach(function (b) {
    b.addEventListener('click', function () {
      cur = b.getAttribute('data-t'); open = false;
      tabs.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      show();
    });
  });
  if (more) more.addEventListener('click', function () { open = true; show(); if (cards.length) { var c = Array.prototype.filter.call(cards, function (x) { return !x.hidden; })[FEW]; if (c) c.focus({ preventScroll: true }); } });
  var help = document.querySelector('details.pm-trb');
  function fold() { if (help) help.open = !phone.matches; }
  var bar = document.querySelector('.site-header, header'), tb = document.querySelector('.pm-tabs');
  if (bar && tb && /sticky|fixed/.test(getComputedStyle(bar).position)) tb.style.setProperty('--pm-top', bar.offsetHeight + 'px');
  if (cards.length) { show(); fold(); if (phone.addEventListener) phone.addEventListener('change', function () { show(); fold(); }); }

  /* tour: the map follows the step being read */
  var steps = document.querySelectorAll('.pm-step'), tmap = document.querySelector('svg.pfd[data-tour]'), where = document.getElementById('pmWhere');
  if (steps.length && tmap && window.IntersectionObserver) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        if (!x.isIntersecting) return;
        var k = x.target.getAttribute('data-u');
        steps.forEach(function (s) { s.classList.toggle('now', s === x.target); });
        tmap.querySelectorAll('g.u').forEach(function (g) { var on = g.getAttribute('data-u') === k; g.classList.toggle('on', on); if (on && where) { var t = g.querySelector('.nm'); where.textContent = k + (t ? ' ' + t.textContent : ''); } });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    steps.forEach(function (s) { io.observe(s); });
  }

  /* search box on the map page: same index and ranking as the header search */
  var find = document.getElementById('pmFind'), q = document.getElementById('pmQ'), res = document.getElementById('pmRes');
  if (find && q && res) {
    find.hidden = false;
    var draw = function () {
      var S = window.PCESearch, v = q.value.trim();
      if (!v || !S) { res.innerHTML = ''; return; }
      S.load().then(function () {
        if (q.value.trim() !== v) return;
        var hits = S.search(v).slice(0, 6);
        res.innerHTML = hits.length ? hits.map(function (r) { return '<a href="' + S.base + S.esc(r.u) + '"><b>' + S.esc(S.clean(r.t)) + '</b><i>' + S.esc(r.k || '') + '</i></a>'; }).join('')
          : '<p>Nothing found for &ldquo;' + S.esc(v) + '&rdquo;. Try a shorter word, a chemical name or a CAS number.</p>';
      });
    };
    q.addEventListener('input', draw);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var a = res.querySelector('a'); if (a) location.href = a.href; }
      if (e.key === 'Escape') { q.value = ''; res.innerHTML = ''; }
    });
    document.addEventListener('click', function (e) { if (!find.contains(e.target)) res.innerHTML = ''; });
    q.addEventListener('focus', draw);
    if (window.MutationObserver) new MutationObserver(function () { find.classList.toggle('has', !!res.firstChild); }).observe(res, { childList: true });
  }
})();
