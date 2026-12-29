/* Counts the steps to a purchase in GA4, so we can see where buyers stop:
   offer_click > view_item > sign_in_start > begin_checkout > upi_app_open > payment_ref_sent.
   Sends the item name, price and page only. Never the email, the UTR or anything typed. */
(function () {
  'use strict';
  function off() { try { return localStorage.getItem('pcme-consent') === 'denied'; } catch (e) { return false; } }
  function send(name, p) { if (off()) return; try { if (typeof window.gtag === 'function') window.gtag('event', name, p); if (typeof window.clarity === 'function') window.clarity('event', name); } catch (e) { /* ignore */ } }
  var pg = document.querySelector('.ex-page'), ts = document.getElementById('ts-panel'), pn = document.getElementById('ex-panel') || ts;
  var id = pg ? pg.getAttribute('data-item') : ts ? 'gate-test-series' : '';
  var val = pn ? parseInt(String(pn.getAttribute('data-price') || '').replace(/\D/g, ''), 10) || 0 : 0;
  function item(i, v) { return { currency: 'INR', value: v, item_id: i, items: [{ item_id: i, price: v }] }; }
  if (id) send('view_item', item(id, val));
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var a = t.closest('a[href]');
    if (a && !a.closest('.site-nav, .site-footer, .breadcrumbs')) {
      var m = a.pathname && a.pathname.match(/^\/(?:exclusive\/(.+?)|gate\/(test-series))\/?$/);
      if (m && a.pathname !== location.pathname) send('offer_click', { item_id: m[1] || 'gate-test-series', from_page: location.pathname });
    }
    var b = t.closest('button, a'); if (!b) return;
    if (/^(ex|ts)-in$/.test(b.id)) send('sign_in_start', { item_id: id });
    else if (/^(ex|ts)-top-buy$/.test(b.id)) send('buy_button', { item_id: id });
    else if (/^(ex|ts)-req$/.test(b.id)) send('begin_checkout', item(id, val));
    else if (b.hasAttribute('data-path-req')) send('begin_checkout', { item_id: 'path-' + b.getAttribute('data-path-req'), currency: 'INR' });
    else if (b.classList.contains('upi-app')) send('upi_app_open', { item_id: id });
  }, true);
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f.classList || !f.classList.contains('upi-utr')) return;
    var i = f.querySelector('input'); if (i && /^\d{12}$/.test(i.value.trim())) send('payment_ref_sent', { item_id: id });
  }, true);
})();
