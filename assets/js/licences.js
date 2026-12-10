(function () {
  var form = document.getElementById('lc-check'), out = document.getElementById('lc-out');
  if (!form || !out) return;
  var ALWAYS = ['reg', 'site', 'land', 'plan', 'osh', 'cto', 'fire', 'run'];
  var MAP = { ec: ['ec'], gw: ['gw'], solv: ['pesoplan', 'peso'], gas: ['pesoplan', 'peso'], boiler: ['boiler'], ht: ['elec'],
              haz: ['msihc', 'pli'], il: ['il'], prod: ['product'], eth: ['pesoplan', 'peso'] };
  var EXTRA = { ndps: ['NCB registration for controlled substances', '#r-acetylation', 4],
                eth: ['State excise licence for ethanol', '#r-ethanol', 4] };
  var stages = [].slice.call(document.querySelectorAll('.lc-stage'));
  function render() {
    var ticked = [].slice.call(form.querySelectorAll('input:checked')).map(function (x) { return x.value; });
    var need = {};
    ALWAYS.forEach(function (k) { need[k] = 1; });
    if (ticked.indexOf('ec') < 0) need.cte = 1;
    ticked.forEach(function (t) { (MAP[t] || []).forEach(function (k) { need[k] = 1; }); });
    var any = ticked.length > 0, html = '';
    stages.forEach(function (st, i) {
      var items = [];
      [].slice.call(st.querySelectorAll('.lc-chip')).forEach(function (c) {
        var on = !!need[c.getAttribute('data-k')];
        c.classList.toggle('lc-off', any && !on);
        if (any && !on) c.setAttribute('aria-label', c.textContent + ' (not needed)'); else c.removeAttribute('aria-label');
        if (on) items.push('<li><a href="' + c.getAttribute('href') + '">' + c.textContent + '</a></li>');
      });
      ticked.forEach(function (t) {
        var e = EXTRA[t];
        if (e && e[2] === i + 1) items.push('<li><a href="' + e[1] + '">' + e[0] + '</a></li>');
      });
      if (items.length) html += '<div class="lc-out-st"><b>Step ' + (i + 1) + ': ' + st.querySelector('.lc-head b').textContent + '</b><ul>' + items.join('') + '</ul></div>';
    });
    var n = (html.match(/<li>/g) || []).length;
    out.innerHTML = any ? '<p class="lc-count">Your list has <b>' + n + '</b> steps, in order:</p>' + html
                        : '<p class="lc-count">Tick the boxes that fit your plant. Even with none ticked, a plant needs the ' + ALWAYS.length + ' basics plus Consent to Establish.</p>';
  }
  form.addEventListener('change', render);
  render();
})();
