/* Process safety incident timeline: region and hazard filters */
(function () {
  var box = document.getElementById('ps-tl-filter');
  var list = document.getElementById('ps-tl');
  if (!box || !list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll('.ps-inc'));
  var count = document.getElementById('ps-tl-count');
  var none = document.getElementById('ps-tl-none');
  var jump = document.querySelector('.ps-tl-jump');
  var region = 'all', type = 'all';
  function apply() {
    var n = 0;
    items.forEach(function (li) {
      var ok = (region === 'all' || li.getAttribute('data-region') === region) &&
               (type === 'all' || (' ' + li.getAttribute('data-type') + ' ').indexOf(' ' + type + ' ') >= 0);
      li.hidden = !ok;
      if (ok) n++;
    });
    var all = region === 'all' && type === 'all';
    count.textContent = all ? 'Showing all ' + items.length + ' incidents' : 'Showing ' + n + ' of ' + items.length + ' incidents';
    none.hidden = n > 0;
    if (jump) jump.hidden = !all;
  }
  function press(group, btn) {
    box.querySelectorAll('button[data-' + group + ']').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
  }
  box.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-region')) { region = b.getAttribute('data-region'); press('region', b); }
    else if (b.hasAttribute('data-type')) { type = b.getAttribute('data-type'); press('type', b); }
    apply();
  });
  box.hidden = false;
})();
