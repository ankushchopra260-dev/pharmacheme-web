/* Root cause analysis: problem, fishbone, why-chains, actions, review and PDF. Investigations stay in this browser. */
(function () {
  'use strict';
  const D = window.RCA_DATA, KEY = 'pce-rca-v1', root = typeof document !== 'undefined' && document.getElementById('rca');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), str = x => (typeof x === 'string' ? x : ''), arr = x => (Array.isArray(x) ? x : []), has = s => !!str(s).trim();
  const CATS = Object.keys(D.cats), ST = { u: 'Not checked', p: 'Possible', m: 'Most probable', c: 'Confirmed', w: 'Contributed', r: 'Ruled out' }, COL = { u: '#8fa6bb', p: '#6aaee0', m: '#E0A030', c: '#E8674E', w: '#c795e6', r: '#6fae8c' };
  const FOUND = { c: 1, m: 1, w: 1 }, TITLE = { c: 'Confirmed', m: 'Most probable cause (not proved)', w: 'Contributing weakness' }, own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const PF = [['what', 'What went wrong?', 'Loss on drying was 1.8 % after 8 h'], ['want', 'What should have happened?', 'Not more than 0.5 %'], ['where', 'Where?', 'Equipment, line or area'], ['when', 'When, and since when?', 'First seen, and how often'], ['size', 'How much?', 'Batches, kilograms, hours or cost'], ['now', 'What was done at once?', 'Made safe, held the batch, informed QA']];
  const IS = [['What', 'the problem', 'a similar problem you might expect'], ['Where', 'the place it happens', 'a similar place where it does not'], ['When', 'the time it happens', 'a time when it does not'], ['How much', 'the size or trend', 'a size or trend it could have had']];
  let seq = 0; const uid = () => 'k' + Date.now().toString(36) + (seq++).toString(36);
  /* accepts anything read from storage and returns a complete case */
  function norm(o) {
    o = o && typeof o === 'object' ? o : {}; const st = o.st && typeof o.st === 'object' ? o.st : {}, C = { id: str(o.id) || uid(), name: str(o.name), lib: own(D.lib, o.lib) ? o.lib : '', st: {}, isn: [], chg: str(o.chg), causes: [], acts: [] };
    PF.forEach(p => { C.st[p[0]] = str(st[p[0]]); }); IS.forEach((x, i) => { const r = arr(arr(o.isn)[i]); C.isn.push([str(r[0]), str(r[1])]); });
    arr(o.causes).forEach(x => { if (x && typeof x === 'object') C.causes.push({ id: str(x.id) || uid(), c: own(D.cats, x.c) ? x.c : 'E', t: str(x.t), k: str(x.k), s: own(ST, x.s) ? x.s : 'u', e: str(x.e), pr: str(x.pr), w: arr(x.w).filter(Array.isArray).map(w => [str(w[0]), w[1] === 'f' ? 'f' : 'a']) }); });
    arr(o.acts).forEach(a => { if (a && typeof a === 'object') C.acts.push({ cid: C.causes.some(x => x.id === a.cid) ? a.cid : '', t: str(a.t), k: D.kinds.some(k => k[0] === a.k) ? a.k : '', o: str(a.o), d: str(a.d), v: str(a.v) }); });
    return C;
  }
  function example() {
    const x = D.example, C = norm({ name: x.name, lib: x.lib, st: x.st, isn: x.isn, chg: x.chg, causes: x.causes }); C.ex = true;
    x.whys.forEach(w => { C.causes[w.i].w = w.w.map(a => a.slice()); }); C.acts = x.acts.map(a => ({ cid: C.causes[a.i].id, t: a.t, k: a.k, o: a.o, d: a.d, v: a.v })); return C;
  }
  const ROLE = '(?:human|operator|worker|workman|staff|chemist|technician|fitter|supervisor|engineer|person|he|she|they)';
  const PRE = new RegExp(`\\b${ROLE}s?(?:'s?)?\\s+(?:error|mistake|fault|negligence)\\b(?! is not)|\\b(?:error|mistake|negligence) (?:by|of) (?:the |an? )?${ROLE}|\\b${ROLE}s?\\b.{0,25}\\b(?:did(?:n't| not)|missed|forgot|overlooked|ignored|skipped|failed to|made (?:a|an) (?:mistake|error)|(?:used|opened|fitted|charged|took|read) (?:the |a )?wrong|(?:was|were) not trained)|\\bcareless|\\bnegligen|\\binattent|\\bcasual approach|\\buntrained|\\b(?:lack of|insufficient|inadequate|poor) (?:attention|awareness|training|care|knowledge|supervision)\\b(?! plan)|\\btraining (?:was |is )?(?:inadequate|insufficient|poor|not given)|\\b(?:sop|procedure|instruction|batch sheet|batch record)s? (?:was |were )?(?:not followed|violated|ignored)\\b(?!.*\\b(?:because|since|as)\\b)`, 'i');
  const PERSON = { test: s => PRE.test(str(s).replace(/[’‘]/g, "'")) };
  const chain = x => x.w.filter(w => has(w[0])), rootOf = x => { const w = chain(x); return w.length ? w[w.length - 1][0] : ''; }, live = C => C.causes.filter(x => has(x.t));
  /* what a careful reviewer would ask. Each item: [ok, text, tab] */
  function review(C) {
    const R = [], add = (ok, good, bad, tab) => R.push([!!ok, ok ? good : bad, tab]), L = live(C), found = L.filter(x => FOUND[x.s]), main = L.filter(x => x.s === 'c' || x.s === 'm'), n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
    const miss = ['what', 'want', 'where', 'when', 'size', 'now'].filter(k => !has(C.st[k])); add(!miss.length, 'The problem says what, where, when, how much, what was expected and what was done at once.', 'The problem statement has gaps: ' + miss.map(k => ({ what: 'what went wrong', want: 'what was expected', where: 'where', when: 'when', size: 'how much', now: 'what was done at once' }[k])).join(', ') + '.', 0);
    add(C.isn.filter(r => has(r[0]) && has(r[1])).length >= 2, 'The problem is compared with where or when it does not happen.', 'Fill in at least two lines of "where it happens and where it does not". They rule causes out quickly.', 0);
    add(has(C.chg), 'Recent changes were looked for.', 'Write down what changed before the problem began, or that you looked and found nothing.', 0);
    const cats = new Set(L.map(x => x.c)).size; add(cats >= 4, `Causes were looked for in ${cats} of 6 areas.`, `Causes cover only ${cats} of 6 areas. Look at the empty branches of the fishbone.`, 1);
    const un = L.filter(x => x.s === 'u').length, po = L.filter(x => x.s === 'p').length; add(L.length > 0 && !un, 'No cause is left unchecked.', L.length ? n(un, 'cause has', 'causes have') + ' not been checked yet.' : 'No causes listed yet.', 1);
    if (po) add(false, '', n(po, 'cause is', 'causes are') + ' still only possible. Confirm it, rule it out, or name the most probable one.'.replace('it, rule it', po === 1 ? 'it, rule it' : 'them, rule them'), 1);
    const dec = L.filter(x => FOUND[x.s] || x.s === 'r'), ne = dec.filter(x => !has(x.e)).length; if (dec.length) add(!ne, 'Every decision on a cause has evidence.', n(ne, 'cause was', 'causes were') + ' decided with no evidence written down.', 1);
    add(main.length > 0, main.some(x => x.s === 'c') ? n(main.filter(x => x.s === 'c').length, 'cause is', 'causes are') + ' confirmed.' : 'The most probable cause is named, and marked as not proved.', 'No cause is confirmed. If the evidence cannot settle it, mark the best supported one as most probable.', 1);
    found.forEach(x => {
      const w = chain(x), q = `"${x.t}"`, as = w.filter(a => a[1] !== 'f').length;
      if (w.length < 2) add(false, '', `${q}: ask why at least once or twice more. What is written may still be a symptom.`, 2);
      else if (PERSON.test(rootOf(x))) add(false, '', `${q}: the chain stops at a person. Ask what in the design, procedure, workload or checks let it happen.`, 2);
      else if (as && x.s !== 'm') add(false, '', `${q}: ${n(as, 'answer is', 'answers are')} still an assumption. Find the evidence.`.replace('are still an assumption', 'are still assumptions'), 2);
      else add(true, `${q}: the chain has at least two answers${as ? ', some of them assumptions' : ', all marked as facts'}. Check that the last one is something the plant can change.`, '', 2);
      if (x.s === 'm') add(has(x.pr), `${q}: it says what would prove the cause.`, `${q} is only probable. Write what would prove it.`, 2);
      if (!C.acts.some(a => a.cid === x.id && has(a.t))) add(false, '', `${q} has no action against it.`, 3);
    });
    const A = C.acts.filter(a => has(a.t)); if (A.length) {
      add(A.some(a => (D.kinds.find(k => k[0] === a.k) || [0, 0, 0])[2] === 3), 'At least one action changes the plant and does not rely on memory.', 'Every action relies on people remembering, or only repairs this one case. Look for one that changes the equipment, removes the step or checks automatically.', 3);
      const nl = A.filter(a => !C.causes.some(x => x.id === a.cid)).length; if (nl) add(false, '', n(nl, 'action is', 'actions are') + ' not linked to a cause.', 3);
      const nk = A.filter(a => !a.k).length; if (nk) add(false, '', n(nk, 'action has', 'actions have') + ' no type.', 3);
      const g = A.filter(a => !has(a.o) || !has(a.d)).length; add(!g, 'Every action has an owner and a date.', n(g, 'action has', 'actions have') + ' no owner or no date.', 3);
      const v = A.filter(a => !has(a.v)).length; add(!v, 'Every action has a check that it worked.', n(v, 'action has', 'actions have') + ' no check that it worked.', 3);
    }
    return R;
  }
  /* ---- fishbone ---- */
  function wrap(t, n, max) { const o = []; let l = ''; str(t).trim().split(/\s+/).forEach(w => { while (w.length > n) { if (l) { o.push(l); l = ''; } o.push(w.slice(0, n)); w = w.slice(n); } if ((l + ' ' + w).trim().length > n) { o.push(l); l = w; } else l = (l + ' ' + w).trim(); }); if (l) o.push(l); if (o.length > max) { o.length = max; o[max - 1] = o[max - 1].slice(0, n - 1) + '…'; } return o; }
  function bone(C, print) {
    const ink = print ? '#1b2733' : '#E8EDF2', dim = print ? '#8895a3' : '#4d6a86', bg = print ? '#ffffff' : 'none', gold = print ? '#8a6d10' : '#C9A227', L = live(C), W = 1120, y0 = 330, MAXN = 6;
    const pc = print ? { u: '#6b7886', p: '#2b6ca3', m: '#a86d00', c: '#b8321a', w: '#7d3fa3', r: '#2f7a53' } : COL; let s = `<rect x="-34" width="${W + 34}" height="660" fill="${bg}"/><path d="M20 ${y0}H880" stroke="${ink}" stroke-width="3"/><path d="M880 ${y0 - 9}l18 9l-18 9z" fill="${ink}"/>`;
    CATS.forEach((k, i) => {
      const top = i < 3, x1 = 290 + (i % 3) * 285, x0 = x1 - 90, y1 = top ? 48 : 612, all = L.filter(x => x.c === k), cs = all.slice(0, all.length > MAXN ? MAXN - 1 : MAXN);
      s += `<path d="M${x0} ${y1}L${x1} ${y0}" stroke="${dim}" stroke-width="2"/><text x="${x0}" y="${top ? 34 : 636}" text-anchor="middle" font-size="17" font-weight="700" fill="${gold}">${D.cats[k]}</text>`;
      const row = (j, lines, col, st) => { const y = top ? 76 + j * 42 : 584 - j * 42, x = x0 + (x1 - x0) * (y - y1) / (y0 - y1); s += `<path d="M${x - 14} ${y}H${x}" stroke="${col}" stroke-width="2"/><circle cx="${x - 14}" cy="${y}" r="4" fill="${col}"/>` + lines.map((t, q) => `<text x="${x - 24}" y="${y + 4 + (q - (lines.length - 1) / 2) * 15}" text-anchor="end" font-size="14" fill="${st === 'r' ? (print ? '#7a8794' : '#8fa6bb') : ink}"${st === 'c' || st === 'm' ? ' font-weight="700"' : ''}>${esc(t)}</text>`).join(''); };
      cs.forEach((x, j) => row(j, wrap(x.t, 27, 2), pc[x.s], x.s)); if (all.length > cs.length) row(cs.length, [`and ${all.length - cs.length} more`], dim, 'u');
    });
    const h = wrap(C.st.what || 'Describe the problem in step 1', 22, 6); s += `<rect x="904" y="${y0 - 70}" width="204" height="140" rx="8" fill="${print ? '#f6f1df' : '#12263a'}" stroke="${gold}" stroke-width="2"/>` + h.map((t, q) => `<text x="1006" y="${y0 + 5 + (q - (h.length - 1) / 2) * 19}" text-anchor="middle" font-size="15" font-weight="600" fill="${ink}">${esc(t)}</text>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-34 0 ${W + 34} 660"${print ? ` width="${(W + 34) * 2}" height="1320"` : ''} font-family="Inter, Arial, sans-serif" role="img" aria-label="Fishbone diagram of ${L.length} causes in six areas. The same causes are listed below.">${s}</svg>`;
  }
  const png = C => new Promise(ok => { const im = new Image(), c = document.createElement('canvas'); c.width = 2308; c.height = 1320; im.onload = () => { try { c.getContext('2d').drawImage(im, 0, 0, 2308, 1320); ok(c.toDataURL('image/png')); } catch (e) { ok(null); } }; im.onerror = () => ok(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(bone(C, true)); });
  window.RCA = { norm, review, example, bone, PERSON };
  if (!root) return;

  let DB = { cur: '', list: [] }, tab = 0, broken = false;
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.list)) return { cur: str(o.cur), list: o.list.filter(x => x && typeof x === 'object').map(x => { const c = norm(x); c.ex = !!x.ex; return c; }) }; } catch (e) { /* damaged or blocked */ } return null; };
  { const o = load(); if (o) DB = o; }
  if (!DB.list.length) DB.list.push(example());
  const cur = () => DB.list.find(c => c.id === DB.cur) || DB.list[0];
  /* another tab may have added or changed other investigations, so only the current one is replaced */
  const save = gone => {
    const C = cur(); if (!broken) { const o = load(); if (o) { const l = o.list.filter(c => c.id !== gone), i = l.findIndex(c => c.id === C.id); if (i < 0) l.push(C); else l[i] = C; DB.list = l; } }
    try { localStorage.setItem(KEY, JSON.stringify(DB)); broken = false; } catch (e) { broken = true; }
    const w = $('#rwarn'); if (w) w.hidden = !broken;
  };
  const touch = C => { if (!C.ex) return; C.ex = false; C.name = C.name.replace(/ \(worked example\)$/, ''); const o = $('#rsel').selectedOptions[0]; if (o) o.textContent = C.name || 'Untitled investigation'; const n = $('[data-n]'); if (n && n !== document.activeElement) n.value = C.name; };
  window.addEventListener('storage', e => { if (e.key !== KEY || broken || (document.hasFocus() && root.contains(document.activeElement))) return; const o = load(); if (o && o.list.length) { const id = DB.cur; DB.list = o.list; DB.cur = id; shell(); } });
  const TABS = ['Problem', 'Causes', 'Why?', 'Actions', 'Review'], $ = s => root.querySelector(s);
  const field = (l, attr, v, ph, cls) => `<label class="dec-f ${cls || ''}"><span>${l}</span><textarea rows="2" ${attr} placeholder="${esc(ph || '')}">${esc(v)}</textarea></label>`;
  const opts = (o, v) => o.map(x => `<option value="${esc(x[0])}"${x[0] === v ? ' selected' : ''}>${esc(x[1])}</option>`).join('');
  function shell() {
    const C = cur(); DB.cur = C.id;
    root.innerHTML = `<div class="dec-card rca-top"><label class="dec-f"><span>Investigation</span><select id="rsel">${opts(DB.list.map(c => [c.id, c.name || 'Untitled investigation']), C.id)}</select></label><div class="dec-btns"><button type="button" class="dec-b" data-a="new">Start a new one</button>${DB.list.some(c => c.ex) ? '' : '<button type="button" class="dec-b2" data-a="ex">Open the worked example</button>'}<button type="button" class="dec-b2" data-a="del">Delete this one</button></div><p class="dec-warn rca-w0" id="rwarn" role="alert"${broken ? '' : ' hidden'}>This browser is not saving your work. Download the PDF before you close the page.</p></div>
      <div class="rca-tabs" role="tablist" aria-label="Steps">${TABS.map((t, i) => `<button type="button" role="tab" id="rt${i}" aria-controls="rbody" aria-selected="${i === tab}" tabindex="${i === tab ? 0 : -1}" data-tab="${i}">${i + 1}. ${t}</button>`).join('')}</div><div id="rbody" role="tabpanel" aria-labelledby="rt${tab}"></div>`;
    body();
  }
  const next = () => (tab < 4 ? `<div class="dec-btns"><button type="button" class="dec-b" data-tab="${tab + 1}">Next: ${TABS[tab + 1]}</button></div>` : '');
  function body() {
    const C = cur(), b = $('#rbody'); let h = '';
    if (tab === 0) h = `<div class="dec-card"><h2>State the problem</h2><p class="dec-p">Write only what was seen. Leave the cause out of it.</p><label class="dec-f"><span>Name of this investigation</span><input data-n maxlength="90" value="${esc(C.name)}" placeholder="Short title or deviation number"></label><div class="dec-grid rca-2">${PF.map(p => field(p[1], `data-p="${p[0]}"`, C.st[p[0]], p[2])).join('')}</div></div>
      <div class="dec-card"><h2>Where it happens, and where it does not</h2><p class="dec-p">A true cause must explain both columns. If dryer 2 fails and dryer 1 does not on the same cake, the cake alone is unlikely to be the cause.</p>${IS.map((r, i) => `<div class="rca-is"><b>${r[0]}</b>${field('It is', `data-is="${i},0"`, C.isn[i][0], r[1])}${field('It is not', `data-is="${i},1"`, C.isn[i][1], r[2])}</div>`).join('')}${field('What changed before it began?', 'data-chg', C.chg, 'New lot, repair, new person, new setting, weather. Write "none found" if you looked.')}${next()}</div>`;
    if (tab === 1) h = `<div class="dec-card"><h2>Fishbone</h2><p class="rca-key">${Object.keys(ST).map(k => `<span><i style="background:${COL[k]}"></i>${ST[k]}</span>`).join('')}</p><div class="rca-bone" id="rbone" tabindex="0" aria-label="Fishbone diagram, scrolls sideways">${bone(C)}</div></div>
      <div class="dec-card"><h2>List the causes and check them</h2><p class="dec-p">Add the usual causes for your problem, delete those that can't apply, then go and look. Change the status only when you have seen the evidence.</p><p class="dec-warn">Some checks mean opening a line, entering a vessel, testing a trip or working near moving parts. Use your site's permit, isolation and gas test for those.</p><div class="rca-add"><label class="dec-f"><span>Type of problem</span><select id="rlib">${opts([['', 'Choose one']].concat(Object.keys(D.lib).map(k => [k, D.lib[k][0]])), C.lib)}</select></label><button type="button" class="dec-b" data-a="lib">Add the usual causes</button></div><p class="rca-msg" id="rmsg" role="status"></p>
      ${CATS.map(k => `<h3>${D.cats[k]}</h3>${C.causes.map((x, i) => (x.c === k ? `<div class="rca-c" data-s="${x.s}"><label class="dec-f"><span>Possible cause</span><input data-c="${i},t" value="${esc(x.t)}" maxlength="140"></label><label class="dec-f"><span>Status</span><select data-c="${i},s">${opts(Object.keys(ST).map(q => [q, ST[q]]), x.s)}</select></label><label class="dec-f rca-w"><span>Evidence${x.k ? '. To check: ' + esc(x.k) : ''}</span><textarea rows="2" data-c="${i},e" placeholder="What you saw, measured or read">${esc(x.e)}</textarea></label><button type="button" class="rca-x" data-delc="${i}" aria-label="Delete cause: ${esc(x.t || 'empty')}">Delete</button></div>` : '')).join('')}<button type="button" class="dec-b2 rca-plus" data-addc="${k}">Add a cause</button>`).join('')}${next()}</div>`;
    if (tab === 2) { const L = C.causes.map((x, i) => [x, i]).filter(a => has(a[0].t) && (FOUND[a[0].s] || a[0].s === 'p')).sort((a, b) => 'cmwp'.indexOf(a[0].s) - 'cmwp'.indexOf(b[0].s));
      h = `<div class="dec-card"><h2>Ask why</h2><p class="dec-p">Ask why until you reach something the plant can change. That may take three answers or seven. Mark each answer as a fact only if you can show the evidence.</p>${L.length ? '' : '<p class="dec-warn">Mark at least one cause as confirmed, contributed or probable in step 2. It will appear here.</p>'}</div>${L.map(([x, i]) => `<div class="dec-card"><h3 class="rca-h">${esc(x.t)} <small>${ST[x.s]}</small></h3><ol class="rca-why">${x.w.map((w, j) => `<li><label class="dec-f"><span>${j ? 'Why was that?' : 'Why did this happen?'}</span><textarea rows="2" data-w="${i},${j}">${esc(w[0])}</textarea></label><label class="dec-f"><span>This is</span><select data-wf="${i},${j}">${opts([['a', 'an assumption'], ['f', 'a fact']], w[1])}</select></label></li>`).join('')}</ol>${x.s === 'm' ? field('What would prove it?', `data-c="${i},pr"`, x.pr, 'The test, sample or trend to collect if it happens again') : ''}<div class="dec-btns"><button type="button" class="dec-b2" data-addw="${i}">Ask why${x.w.length ? ' again' : ''}</button>${x.w.length ? `<button type="button" class="dec-b2" data-delw="${i}">Remove the last answer</button>` : ''}</div><p class="dec-warn rca-pw" data-pw="${i}" hidden></p></div>`).join('')}<div class="dec-card">${next()}</div>`; }
    if (tab === 3) { const L = live(C).filter(x => FOUND[x.s] || x.s === 'p' || C.acts.some(a => a.cid === x.id)); h = `<div class="dec-card"><h2>Decide the actions</h2><p class="dec-p">Actions near the top of the "type" list last longer, because they don't depend on memory. Each needs one owner, a date and a way to see if it worked.</p>${C.acts.map((a, i) => `<div class="rca-a"><label class="dec-f rca-w"><span>Action</span><textarea rows="2" data-t="${i},t">${esc(a.t)}</textarea></label><label class="dec-f"><span>Against which cause</span><select data-t="${i},cid">${opts([['', 'Choose']].concat(L.map(x => [x.id, x.t])), a.cid)}</select></label><label class="dec-f"><span>Type</span><select data-t="${i},k">${opts([['', 'Choose']].concat(D.kinds), a.k)}</select></label><label class="dec-f"><span>Owner</span><input data-t="${i},o" value="${esc(a.o)}" maxlength="60"></label><label class="dec-f"><span>Due</span><input type="date" data-t="${i},d" value="${esc(a.d)}"></label><label class="dec-f rca-w"><span>How will you know it worked?</span><input data-t="${i},v" value="${esc(a.v)}" maxlength="160" placeholder="Measure, limit and number of batches or months"></label><button type="button" class="rca-x" data-dela="${i}" aria-label="Delete action: ${esc(a.t || 'empty')}">Delete</button></div>`).join('')}<div class="dec-btns"><button type="button" class="dec-b2" data-a="adda">Add an action</button></div>${next()}</div>`; }
    if (tab === 4) { const R = review(C), bad = R.filter(r => !r[0]), ro = live(C).filter(x => FOUND[x.s]); h = `<div class="dec-card"><h2>Is it ready to sign?</h2><p class="rca-score">${bad.length ? `<b>${bad.length}</b> ${bad.length === 1 ? 'point' : 'points'} to settle, ${R.length - bad.length} in order` : 'Nothing is missing on paper. Now ask someone outside the team to read it.'}</p><ul class="rca-rev">${bad.concat(R.filter(r => r[0])).map(r => `<li class="${r[0] ? 'ok' : 'no'}"><span>${esc(r[1])}</span>${r[0] ? '' : `<button type="button" data-tab="${r[2]}">Go to step ${r[2] + 1}</button>`}</li>`).join('')}</ul></div>
      <div class="dec-card"><h2>Result</h2>${ro.length ? ro.map(x => `<p class="rca-root" data-s="${x.s}"><small>${TITLE[x.s]}: ${esc(x.t)}</small>${esc(rootOf(x) || 'No why-chain yet')}</p>`).join('') : '<p class="dec-p">No confirmed or most probable cause yet.</p>'}<p class="dec-p">The checks above look at how complete the work is. They can't tell whether the cause is right. Prove it: take the cause away and see that the problem stays away. Bring it back on purpose only in a trial that is safe.</p><div class="dec-btns"><button type="button" class="dec-b" data-a="pdf">Download PDF</button></div></div>`; }
    b.innerHTML = h; if (tab === 2) C.causes.forEach((x, i) => person(i));
  }
  function person(i) { const p = root.querySelector(`[data-pw="${i}"]`); if (!p) return; const bad = PERSON.test(rootOf(cur().causes[i])); p.hidden = !bad; p.textContent = bad ? 'This stops at a person. Ask why again: was the step hard to do right, unclear, rushed, or not checked by anyone?' : ''; }
  function go(i, focus) { tab = i; shell(); const t = $('#rt' + i); if (focus) t.focus({ preventScroll: true }); if (t.scrollIntoView) root.scrollIntoView({ block: 'start' }); }
  function redraw() { const el = $('#rbone'); if (el) { const x = el.scrollLeft; el.innerHTML = bone(cur()); el.scrollLeft = x; } }
  root.addEventListener('input', e => {
    const t = e.target, d = t.dataset, C = cur(), v = t.value; let a; if (t.id === 'rsel') return; touch(C);
    if (d.n !== undefined) { C.name = v; const o = $('#rsel').selectedOptions[0]; if (o) o.textContent = v || 'Untitled investigation'; }
    else if (d.p) C.st[d.p] = v; else if (d.is) { a = d.is.split(','); C.isn[a[0]][a[1]] = v; } else if (d.chg !== undefined) C.chg = v;
    else if (d.c) { a = d.c.split(','); C.causes[a[0]][a[1]] = v; if (a[1] === 's') t.closest('.rca-c').dataset.s = v; if (a[1] !== 'e') redraw(); }
    else if (d.w) { a = d.w.split(','); C.causes[a[0]].w[a[1]][0] = v; person(+a[0]); } else if (d.wf) { a = d.wf.split(','); C.causes[a[0]].w[a[1]][1] = v; }
    else if (d.t) { a = d.t.split(','); C.acts[a[0]][a[1]] = v; } else if (t.id === 'rlib') C.lib = v; else return;
    save();
  });
  root.addEventListener('change', e => { if (e.target.id === 'rsel') { DB.cur = e.target.value; tab = 0; save(); shell(); } });
  root.addEventListener('keydown', e => { if (e.target.getAttribute('role') !== 'tab') return; const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); go((tab + k + 5) % 5, true); } });
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset, C = cur(), a = d.a;
    if (d.tab !== undefined) return go(+d.tab, true);
    if (d.addc || d.delc || d.addw || d.delw || d.dela || a === 'adda' || (a === 'lib' && C.lib)) touch(C);
    if (d.addc) { C.causes.push({ id: uid(), c: d.addc, t: '', k: '', s: 'u', e: '', w: [] }); save(); body(); $(`[data-c="${C.causes.length - 1},t"]`).focus(); return; }
    if (d.delc) { const x = C.causes[d.delc]; if ((has(x.e) || x.w.length) && !confirm('Delete this cause with its evidence and why-chain?')) return; C.causes.splice(d.delc, 1); C.acts.forEach(q => { if (q.cid === x.id) q.cid = ''; }); save(); body(); const f = root.querySelectorAll('[data-delc]'), g = [...f].find(q => +q.dataset.delc >= +d.delc) || $(`[data-addc="${x.c}"]`); g.focus(); return; }
    if (d.addw) { C.causes[d.addw].w.push(['', 'a']); save(); body(); $(`[data-w="${d.addw},${C.causes[d.addw].w.length - 1}"]`).focus(); return; }
    if (d.delw) { const w = C.causes[d.delw].w; if (has(w[w.length - 1][0]) && !confirm('Remove the last answer?')) return; w.pop(); save(); body(); $(`[data-addw="${d.delw}"]`).focus(); return; }
    if (d.dela) { if (has(C.acts[d.dela].t) && !confirm('Delete this action?')) return; C.acts.splice(d.dela, 1); save(); body(); $('[data-a=adda]').focus(); return; }
    if (a === 'adda') { C.acts.push({ cid: '', t: '', k: '', o: '', d: '', v: '' }); save(); body(); $(`[data-t="${C.acts.length - 1},t"]`).focus(); }
    if (a === 'lib') { const m = $('#rmsg'); if (!C.lib) { m.textContent = 'Choose the type of problem first.'; return; } const seen = new Set(C.causes.map(x => x.t.trim().toLowerCase())); let n = 0; D.lib[C.lib][1].forEach(x => { if (!seen.has(x[1].toLowerCase())) { C.causes.push({ id: uid(), c: x[0], t: x[1], k: x[2], s: 'u', e: '', w: [] }); n++; } }); save(); body(); $('#rmsg').textContent = n ? `${n} causes added. Delete those that can't apply.` : 'All the usual causes for this problem are already listed.'; }
    if (a === 'new') { const c = norm({}); DB.list.push(c); DB.cur = c.id; tab = 0; save(); shell(); $('[data-n]').focus(); }
    if (a === 'ex') { const c = example(); DB.list.push(c); DB.cur = c.id; tab = 0; save(); shell(); }
    if (a === 'del') { if (!confirm(`Delete "${C.name || 'Untitled investigation'}"? This can't be undone.`)) return; DB.list = DB.list.filter(c => c !== C); if (!DB.list.length) DB.list.push(norm({})); DB.cur = DB.list[0].id; tab = 0; save(C.id); shell(); }
    if (a === 'pdf') pdf(t);
  });
  async function pdf(btn) {
    if (!window.PCME_XL) { alert('Download is not available on this page.'); return; }
    btn.disabled = true; btn.textContent = 'Preparing…'; const C = cur(), L = live(C), dash = s => (has(s) ? s : '-'), name = id => (C.causes.find(x => x.id === id) || {}).t || '-', S = [], safe = x => (typeof x === 'string' ? x.replace(/&/g, '&amp;').replace(/</g, '&lt;') : x);
    if (/[\u0590-\u0fff\u3040-\u9fff\uac00-\ud7ff]|[\ud800-\udbff]/.test(JSON.stringify(C))) alert('The PDF tables can print English letters only. Hindi, Punjabi and other scripts, and emoji, will be missing.');
    try {
      const img = await png(C), ro = L.filter(x => FOUND[x.s]);
      S.push({ title: 'Problem', head: ['Question', 'Answer'], widths: [0.3, 0.7], rows: PF.map(p => [p[1], dash(C.st[p[0]])]).concat([['What changed before it began?', dash(C.chg)]]) });
      if (C.isn.some(r => has(r[0]) || has(r[1]))) S.push({ title: 'Where it happens and where it does not', head: ['', 'It is', 'It is not'], widths: [0.16, 0.42, 0.42], rows: IS.map((r, i) => [r[0], dash(C.isn[i][0]), dash(C.isn[i][1])]) });
      if (L.length) S.push({ title: 'Causes considered', image: img && { data: img, w: 1154, h: 660 }, head: ['Area', 'Possible cause', 'Status', 'Evidence'], widths: [0.14, 0.28, 0.13, 0.45], rows: CATS.flatMap(k => L.filter(x => x.c === k).map(x => [D.cats[k], x.t, ST[x.s], dash(x.e)])) });
      L.filter(x => (FOUND[x.s] || x.s === 'p') && chain(x).length).forEach(x => S.push({ title: `Why: ${x.t}`, head: ['No.', 'Answer', 'Basis'], widths: [0.08, 0.76, 0.16], rows: chain(x).map((w, j) => [String(j + 1), w[0], w[1] === 'f' ? 'Fact' : 'Assumption']) }));
      S.push({ title: 'Result', head: ['Status', 'Cause', 'Root cause'], widths: [0.2, 0.3, 0.5], bold: [2], rows: ro.length ? ro.map(x => [TITLE[x.s], x.t, dash(rootOf(x)) + (x.s === 'm' && has(x.pr) ? '. To prove it: ' + x.pr : '')]) : [['None found yet', '-', '-']] });
      const A = C.acts.filter(q => has(q.t)); if (A.length) S.push({ title: 'Actions', head: ['Action', 'Against', 'Type', 'Owner', 'Due', 'Check that it worked'], widths: [0.25, 0.16, 0.14, 0.15, 0.11, 0.19], rows: A.map(q => [q.t, name(q.cid), (D.kinds.find(k => k[0] === q.k) || ['', '-'])[1], dash(q.o), q.d ? q.d.split('-').reverse().join('-') : '-', dash(q.v)]) });
      S.push({ title: 'Review', head: ['Name', 'Role', 'Signature', 'Date'], widths: [0.3, 0.25, 0.27, 0.18], rows: [['Prepared by:', '', '', ''], ['Reviewed by:', '', '', ''], ['Approved by:', '', '', '']] });
      S.forEach((q, i) => { q.title = `${i + 1}. ` + safe(q.title); q.rows = q.rows.map(r => r.map(safe)); });
      await window.PCME_XL.report({ title: 'Root cause analysis', sub: safe(C.name) || 'Untitled investigation', sections: S, notes: review(C).filter(r => !r[0]).map(r => 'Open point: ' + safe(r[1])), link: location.href.split('#')[0], cta: 'Made with a free tool on pharmacheme.in', close: 'Working record. Follow your site procedure for deviations and incidents, and any reporting the law requires.' });
      btn.disabled = false; btn.textContent = 'Download PDF';
    } catch (e) { window.PCME_XL.fail(btn, e); }
  }
  save(); shell();
})();
