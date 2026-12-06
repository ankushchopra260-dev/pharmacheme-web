/* Chemical process industries: flow animation toggle, self-test, hub filter */
(function () {
  document.querySelectorAll('.pf-anim').forEach(function (b) {
    b.addEventListener('click', function () {
      var fig = b.closest('.pf-fig'), on = fig.classList.toggle('paused');
      b.setAttribute('aria-pressed', on ? 'false' : 'true'); b.textContent = on ? 'Play flow' : 'Pause flow';
    });
  });
  document.querySelectorAll('[data-quiz]').forEach(function (qz) {
    var btn = qz.querySelector('.pq-check'), sc = qz.querySelector('.pq-score');
    btn.addEventListener('click', function () {
      var qs = qz.querySelectorAll('.pq-q'), right = 0, done = 0;
      qs.forEach(function (q) {
        var c = q.querySelector('input:checked'); q.classList.remove('ok', 'bad');
        if (!c) return; done++;
        var ok = +c.value === +q.dataset.ans; if (ok) right++;
        q.classList.add(ok ? 'ok' : 'bad');
        var w = q.querySelector('.pq-why');
        if (!w.hasAttribute('data-t')) w.setAttribute('data-t', w.textContent);
        w.textContent = (ok ? 'Correct. ' : 'Not quite. ') + w.getAttribute('data-t'); w.hidden = false;
      });
      sc.textContent = done < qs.length ? 'Answer all ' + qs.length + ' questions (' + done + ' done).' : right + ' of ' + qs.length + ' correct.';
    });
  });
  var f = document.getElementById('ph-filter');
  if (f) {
    f.hidden = false;
    f.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      f.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      var c = b.dataset.c;
      document.querySelectorAll('.ph-sec').forEach(function (s) { s.hidden = c !== 'all' && s.dataset.c !== c; });
    });
  }
})();
