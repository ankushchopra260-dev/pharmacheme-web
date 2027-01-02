/* PESO licence checker (India): is this chemical under PESO, and does this quantity need a licence? Data: assets/data/peso.json (tools/build_peso.py). */
(function () {
  'use strict';
  const box = document.getElementById('peso-app'); if (!box) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = s => box.querySelector(s), nf = x => x.toLocaleString('en-IN', { maximumFractionDigits: 1 });
  let D = [], cur = null;
  const q = $('#ps-q'), list = $('#ps-list'), out = $('#ps-out'), qty = $('#ps-v'), how = $('#ps-h');

  // Petroleum Act 1934 s.7 and s.8; forms and authorities from PESO's SOP for the Petroleum Rules, 2002. Returns [level, text].
  function licence(c, L, bulk) {
    if (bulk) {
      if (c === 'C' && L <= 45000) return ['ok', 'No storage licence up to 45,000 litres of Class C. PESO&rsquo;s FAQ still asks for a one-time approval from its office.'];
      return ['bad', 'Licence needed from <b>PESO</b>: <b>Form XV</b> (storage in an installation). A tank or container above 1,000 litres counts as bulk, so the drum exemption does not apply.'];
    }
    if (c === 'A') {
      if (L <= 30) return ['ok', 'No licence up to 30 litres of Class A in total, if it is not for sale. Use stoppered glass or stoneware up to 1 litre, or metal containers up to 25 litres.'];
      if (L <= 300) return ['warn', 'Licence needed from the <b>District Authority</b>: <b>Form XII</b> (Class A up to 300 litres, not in bulk).'];
      return ['bad', 'Licence needed from <b>PESO</b>: <b>Form XVI</b> (Class A above 300 litres in drums).'];
    }
    if (c === 'B') {
      if (L <= 2500) return ['ok', 'No licence up to 2,500 litres of Class B in total, with no container above 1,000 litres.'];
      if (L <= 25000) return ['warn', 'Licence needed from the <b>District Authority</b>: <b>Form XIII</b> (Class B up to 25,000 litres, not in bulk).'];
      return ['bad', 'Licence needed from <b>PESO</b>: <b>Form XVI</b> (Class B above 25,000 litres in drums).'];
    }
    if (L <= 45000) return ['ok', 'No storage licence up to 45,000 litres of Class C. PESO&rsquo;s FAQ still asks for a one-time approval from its office.'];
    return ['bad', 'Licence needed from <b>PESO</b>: <b>Form XVI</b> (Class C above 45,000 litres in drums).'];
  }
  window.PCME_PESO = { licence };

  function show() {
    if (!cur) { out.innerHTML = '<p class="ps-empty">Choose a chemical to see the answer.</p>'; return; }
    const d = cur, L = parseFloat(qty.value), okL = isFinite(L) && L > 0, bulk = how.value === 'bulk';
    const inP = d.k === 'named' || d.k === 'hc' || d.s === 'n-butyllithium' || d.s === 'special-denatured-spirit';
    const head = inP ? ['yes', 'Yes, comes under PESO'] : d.k === 'gas' ? ['yes', 'Yes, comes under PESO as a gas'] : d.k === 'mix' ? ['ask', 'Not clear in the law: ask PESO'] : d.k === 'no' ? ['ask', 'Not named in the law'] : ['no', 'No, not under the Petroleum Rules'];
    let h = '<div class="ps-ans ' + head[0] + '"><p class="ps-h">' + esc(d.n) + ': ' + head[1] + '</p><p>' + d.t + '.</p>' + (/\d/.test(d.f) ? '<p class="sv-mute">Flash point used: ' + esc(d.f) + ', closed cup. Check your own SDS.</p>' : '') + '</div>';
    if (inP) {
      if (!okL) h += '<p class="ps-empty">Enter the quantity in litres to see which licence applies.</p>';
      else { const r = licence(d.c, L, bulk); h += '<div class="ps-lic ' + r[0] + '"><p><b>' + nf(L) + (L === 1 ? ' litre ' : ' litres ') + (bulk ? 'in a tank or container above 1,000 litres' : 'in drums or containers up to 1,000 litres') + '</b></p><p>' + r[1] + '</p><p class="sv-mute">The limit is for everything of Class ' + d.c + ' you hold at the site, so add up all your Class ' + d.c + ' liquids, not only this one.</p></div>'; }
    } else if (d.k === 'gas') h += '<div class="ps-lic warn"><p>No licence for up to five cylinders of a toxic gas kept for your own use. Above that, a <b>Form F</b> licence to store filled cylinders.</p></div>';
    else if (d.k === 'no') h += '<div class="ps-lic"><p>Other rules still apply: the Factories Act licence, fire NOC, and the MSIHC Rules when you hold a threshold quantity of a flammable liquid. If you blend it with toluene, hexane or another hydrocarbon and the blend can burn, the blend counts as petroleum.</p></div>';
    h += '<p class="ps-go"><a class="btn btn-outline btn-sm" href="' + (window.PCE_BASE || '') + '/solvents/' + encodeURIComponent(d.s) + '/">All data for ' + esc(d.n) + '</a></p>';
    out.innerHTML = h;
  }
  function pick(s, quiet) { const d = D.find(x => x.s === s); if (!d) return; cur = d; q.value = d.n; list.innerHTML = ''; show(); if (!quiet) { try { history.replaceState(null, '', location.pathname + '?s=' + d.s); } catch (e) { /* ignore */ } } }
  function search() {
    const w = q.value.toLowerCase().trim(); if (!w) { list.innerHTML = ''; return; }
    const hit = D.filter(d => d.n.toLowerCase().includes(w) || d.q.includes(w)).sort((a, b) => (b.n.toLowerCase().startsWith(w) - a.n.toLowerCase().startsWith(w)) || a.n.localeCompare(b.n)).slice(0, 8);
    list.innerHTML = hit.length ? hit.map(d => '<button type="button" data-s="' + esc(d.s) + '">' + esc(d.n) + '</button>').join('') : '<p class="sv-mute">Not in our list of ' + D.length + ' chemicals. Use the three steps below with the flash point from your SDS.</p>';
  }
  q.addEventListener('input', search); q.addEventListener('focus', () => q.select());
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = list.querySelector('button'); if (b) pick(b.dataset.s); } });
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.s); });
  qty.addEventListener('input', show); how.addEventListener('change', show);
  fetch((window.PCE_BASE || '') + '/assets/data/peso.json').then(r => r.json()).then(j => { D = j; let s = ''; try { s = new URLSearchParams(location.search).get('s') || ''; } catch (e) { /* ignore */ } pick(D.some(d => d.s === s) ? s : 'toluene', true); }, () => { out.innerHTML = '<p class="ps-empty">The list could not load. Please refresh, or use the tables below.</p>'; });
})();
