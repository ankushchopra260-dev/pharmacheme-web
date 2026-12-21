/* Plant map: unit hover panel on /plant-map/, map clicks, and the filter tabs on unit pages */
(function () {
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var dataEl = document.getElementById('pmData'), D = null;
  try { D = dataEl ? JSON.parse(dataEl.textContent) : null; } catch (e) { D = null; }
  var panel = document.getElementById('pmPanel');
  function render(k) {
    var p = D && D[k]; if (!p || !panel) return;
    panel.innerHTML = '<span class="pm-tag">' + esc(p.c) + '</span><h2>' + esc(p.n) + '</h2><p>' + esc(p.d) + '</p><h3>Key tools</h3><ul>' +
      p.top.map(function (x) { return '<li><a href="' + esc(x.u) + '">' + esc(x.t) + '<i>' + esc(x.k) + '</i></a></li>'; }).join('') +
      '</ul><h3>When something goes wrong</h3><ul class="pm-prob">' +
      p.tr.map(function (x) { return '<li><a href="' + esc(x.u) + '">' + esc(x.p) + '</a></li>'; }).join('') +
      '</ul><a class="pm-open" href="' + esc(p.h) + '">Open ' + esc(p.n) + ': ' + p.total + ' pages</a>';
  }
  document.querySelectorAll('svg.pfd').forEach(function (svg) {
    var cur = svg.getAttribute('data-cur') || (panel ? 'R-200' : null);
    var mark = function (k) { svg.querySelectorAll('g.u').forEach(function (g) { g.classList.toggle('on', g.getAttribute('data-u') === k); }); };
    svg.classList.add('sel'); if (cur) mark(cur);
    svg.querySelectorAll('g.u').forEach(function (g) {
      var k = g.getAttribute('data-u'), href = g.getAttribute('data-href');
      g.setAttribute('role', 'link');
      if (D && D[k]) g.setAttribute('aria-label', D[k].n + ', ' + D[k].total + ' pages');
      else { var t = g.querySelector('.nm'); if (t) g.setAttribute('aria-label', t.textContent); }
      var go = function () { location.href = href; };
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      if (panel) {
        var show = function () { mark(k); render(k); };
        g.addEventListener('mouseenter', show); g.addEventListener('focus', show);
      }
    });
  });
  var tabs = document.querySelectorAll('.pm-tabs button'), cards = document.querySelectorAll('#pmCards .pm-card');
  tabs.forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-t');
      tabs.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      cards.forEach(function (c) { c.hidden = t !== 'All' && c.getAttribute('data-k') !== t; });
    });
  });
})();
