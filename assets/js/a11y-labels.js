/* PharmaChemE: give every form control a name screen readers can announce.
   Calculators build their inputs in tables and grids with the label in a sibling cell; where a control has no label,
   take the text of that cell (or the nearest label, legend or placeholder) and set it as aria-label. */
(function () {
  'use strict';
  function text(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : ''; }
  function named(el) {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title) return true;
    if (el.labels && el.labels.length && text(el.labels[0])) return true;
    return false;
  }
  function guess(el) {
    var row = el.closest('tr');
    if (row) { var c = row.querySelector('th, td'); if (c && !c.contains(el) && text(c)) return text(c); }
    if (el.type === 'file') return 'Open a saved file';
    for (var p = el, i = 0; p && i < 3; i++, p = p.parentElement) {
      for (var sib = p.previousElementSibling; sib; sib = sib.previousElementSibling) {
        if (!sib.querySelector('input, select, textarea, button')) { var t = text(sib); if (t && t.length < 80) return t; continue; }
        var ls = sib.querySelectorAll('label, legend'); if (ls.length && text(ls[ls.length - 1])) return text(ls[ls.length - 1]);
        break;
      }
    }
    return el.placeholder || el.name || '';
  }
  function fix(root) {
    (root.querySelectorAll ? root : document).querySelectorAll('input:not([type=hidden]):not([type=button]):not([type=submit]), select, textarea').forEach(function (el) {
      if (named(el) || el.closest('[hidden]')) return; var g = guess(el); if (g) el.setAttribute('aria-label', g);
    });
  }
  var queued = false;
  function later() { if (queued) return; queued = true; setTimeout(function () { queued = false; fix(document); }, 300); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { fix(document); }); else fix(document);
  try { new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* old browser */ }
})();
