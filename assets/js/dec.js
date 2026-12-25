/* Three tools for a detailed engineering consultant (DEC) on a greenfield plant: scope and enquiry builder, bid comparison, deliverables schedule.
   Drafts are kept in this browser only. Needs dec-data.js; the PDF comes from pdf-export.js. */
(function () {
  'use strict';
  const D = window.DEC_DATA, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const F = (x, d) => isFinite(x) ? Number(x).toLocaleString('en-IN', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) : '–';
  const read = (k, def) => { try { const o = JSON.parse(localStorage.getItem(k) || 'null'); if (!o || typeof o !== 'object') return def; const r = Object.assign({}, def); Object.keys(def).forEach(q => { const a = def[q], b = o[q]; if (b != null && typeof b === typeof a && Array.isArray(a) === Array.isArray(b)) r[q] = b; }); return r; } catch (e) { return def; } };
  const write = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { /* storage blocked */ } };
  const num = s => s === '' || s == null ? NaN : +s;
  const FK = 'pce-dec-features';
  const feats = () => read(FK, { gmp: true, solv: true, tank: true, powder: false, steam: true, etp: true });
  const featBox = f => `<fieldset class="dec-feat"><legend>The plant has</legend>${D.features.map(x => `<label><input type="checkbox" data-f="${x[0]}"${f[x[0]] ? ' checked' : ''}><span><b>${x[1]}</b>${x[2]}</span></label>`).join('')}</fieldset>`;
  const on = (f, k) => !k || !!f[k];
  function pdf(btn, spec) {
    if (!window.PCME_XL) { alert('Download is not available on this page.'); return; }
    const t = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing…';
    const safe = x => (typeof x === 'string' ? x.replace(/&/g, '&amp;').replace(/</g, '&lt;') : x);
    spec.sub = safe(spec.sub); spec.notes = (spec.notes || []).map(safe); spec.sections.forEach(q => { q.head = q.head.map(safe); q.rows = q.rows.map(r => r.map(safe)); });
    window.PCME_XL.report(Object.assign({ link: location.href.split('#')[0], cta: 'Made with a free tool on pharmacheme.in', close: 'Generic planning aid. Check it against your own project, codes and contract before use.' }, spec)).then(() => { btn.disabled = false; btn.textContent = t; }, e => { window.PCME_XL.fail(btn, e); btn.textContent = t; });
  }

  /* =============== 1. scope and enquiry =============== */
  const eq = document.getElementById('dec-enquiry');
  if (eq && D) {
    const KEY = 'pce-dec-enquiry-v1', PARTY = { C: 'Consultant', O: 'Owner', V: 'Vendor or contractor', N: 'Not needed' }, ST = { r: 'Ready', p: 'In progress', c: 'Consultant to prepare' };
    const blank = () => ({ name: '', place: '', prod: '', cap: '', area: '', fee: 'lump', start: '', due: '', ld: '5', visits: '90', rounds: '2', reply: '3', sc: {}, inp: {}, ms: D.milestones.map(m => m[1]) });
    let S = read(KEY, blank()), f = feats(); if (S.ms.length !== D.milestones.length) S.ms = blank().ms;
    const party = (x, i) => S.sc[i] || x[2];
    const T = (k, l, ph, type) => `<label class="dec-f"><span>${l}</span><input data-t="${k}" type="${type || 'text'}" value="${esc(S[k])}" placeholder="${esc(ph || '')}" maxlength="160"></label>`;
    eq.innerHTML = '<div class="dec-card" id="e1"></div><div class="dec-card" id="e2"></div><div class="dec-card" id="e3"></div><div class="dec-card" id="e4"></div><div class="dec-card dec-doc" id="e5"></div>';
    const E = id => eq.querySelector('#' + id);
    E('e1').innerHTML = `<h2>1. The project</h2><div class="dec-grid">${T('name', 'Project name', 'Greenfield API plant')}${T('place', 'Location', 'Industrial area, district, state')}${T('prod', 'Products', 'Three intermediates and one API')}${T('cap', 'Capacity', '300 t a year, 24 h, 330 days')}${T('area', 'Plot and built-up area', '10 acres, 9,000 m² built up')}${T('start', 'Planned start of design', '', 'date')}${T('due', 'Bids due', '', 'date')}</div><div id="feat"></div>`;
    const draw = () => { drawScope(); drawInputs(); drawTerms(); drawDoc(); };
    function drawScope() {
      let g = ''; E('e2').innerHTML = `<h2>2. Who does what</h2><p class="dec-p">Most disputes with a consultant start with work that both sides thought the other was doing. Set a name against every line.</p><div class="dec-wrap"><table class="dec-t dec-stack"><thead><tr><th>Work</th><th>Done by</th></tr></thead><tbody>` +
        D.scope.map((x, i) => { if (!on(f, x[3])) return ''; let r = ''; if (x[0] !== g) { g = x[0]; r = `<tr class="dec-g"><th colspan="2">${g}</th></tr>`; }
          return r + `<tr><td>${esc(x[1])}${x[4] ? `<small>${esc(x[4])}</small>` : ''}</td><td><select data-s="${i}" aria-label="Done by: ${esc(x[1])}">${Object.keys(PARTY).map(p => `<option value="${p}"${party(x, i) === p ? ' selected' : ''}>${PARTY[p]}</option>`).join('')}</select></td></tr>`; }).join('') + '</tbody></table></div>';
    }
    function drawInputs() {
      E('e3').innerHTML = `<h2>3. What you will hand over</h2><p class="dec-p">A consultant prices the gaps in your basic package, or claims for them later. State what is ready.</p><div class="dec-wrap"><table class="dec-t dec-stack"><thead><tr><th>Owner's input</th><th>Status</th></tr></thead><tbody>${D.inputs.map((x, i) => `<tr><td>${esc(x)}</td><td><select data-i="${i}" aria-label="Status: ${esc(x)}">${Object.keys(ST).map(p => `<option value="${p}"${(S.inp[i] || 'p') === p ? ' selected' : ''}>${ST[p]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
    }
    const sum = () => S.ms.reduce((a, b) => a + (+b || 0), 0);
    function drawTerms() {
      E('e4').innerHTML = `<h2>4. Commercial terms to quote against</h2><div class="dec-grid"><label class="dec-f"><span>Fee basis</span><select data-t="fee"><option value="lump"${S.fee === 'lump' ? ' selected' : ''}>Lump sum, with rates for extra work</option><option value="hour"${S.fee === 'hour' ? ' selected' : ''}>Man-hour rates with a ceiling</option></select></label>${T('visits', 'Site man-days included', '', 'number')}${T('rounds', 'Review rounds included per document', '', 'number')}${T('reply', 'Reply to a site query within (working days)', '', 'number')}${T('ld', 'Cap on delay damages (% of fee)', '', 'number')}</div>
        <h3>Payment stages (% of fee)</h3><div class="dec-ms">${D.milestones.map((m, i) => `<label><span>${m[0]}</span><input type="number" min="0" max="100" data-m="${i}" value="${esc(S.ms[i])}"></label>`).join('')}</div><p class="dec-sum" id="msum"></p>`; msum();
    }
    function msum() { const s = sum(), el = E('e4').querySelector('#msum'); el.textContent = `Total ${F(s)} %` + (Math.abs(s - 100) > 0.01 ? '. It has to add up to 100 %.' : ''); el.classList.toggle('bad', Math.abs(s - 100) > 0.01); }
    const day = s => s ? s.split('-').reverse().join('-') : 'to be confirmed';
    function build() {
      const sc = D.scope.map((x, i) => [x, party(x, i)]).filter(x => on(f, x[0][3]) && x[1] !== 'N'), by = p => sc.filter(x => x[1] === p), lineOf = id => D.scope.findIndex(x => x[1].startsWith(D.link[id])), withC = i => on(f, D.scope[i][3]) && party(D.scope[i], i) === 'C', delv = D.items.filter(x => on(f, x[5]) && !x[6] && (!D.link[x[0]] || withC(lineOf(x[0])))), asb = D.scope.findIndex(x => x[1].startsWith('As-built'));
      const S1 = [['Project', S.name || 'to be confirmed'], ['Location', S.place || 'to be confirmed'], ['Products', S.prod || 'to be confirmed'], ['Capacity', S.cap || 'to be confirmed'], ['Plot and built-up area', S.area || 'to be confirmed'], ['The plant has', D.features.filter(x => f[x[0]]).map(x => x[1].replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())).join(', ') || 'none of the special features listed'], ['Planned start of design', day(S.start)], ['Bids due', day(S.due)]];
      return [
        { title: '1. Project', head: ['Item', 'Detail'], rows: S1, widths: [0.3, 0.7] },
        { title: '2. Scope of the consultant', head: ['Area', 'Work included'], rows: by('C').map(x => [x[0][0], x[0][1]]), widths: [0.3, 0.7] },
        { title: '3. Work by others', head: ['Work', 'Done by', 'Consultant to note'], rows: by('O').concat(by('V')).map(x => [x[0][1], PARTY[x[1]], x[1] === 'V' ? 'Design the tie-ins and review the documents' : 'State what you need, and by when']), widths: [0.5, 0.2, 0.3] },
        { title: '4. Inputs from the owner', head: ['Input', 'Status'], rows: D.inputs.map((x, i) => [x, ST[S.inp[i] || 'p']]), widths: [0.7, 0.3] },
        { title: '5. Documents to be delivered', head: ['Discipline', 'Documents'], rows: Object.keys(D.disc).map(k => [D.disc[k], delv.filter(x => x[1] === k).map(x => x[2]).join('; ')]).filter(r => r[1]).concat(withC(asb) ? [['After construction', 'As-built drawings and lists, with native files']] : []), widths: [0.24, 0.76] },
        { title: '6. Codes and standards', head: ['Subject', 'Minimum basis'], rows: D.codes.concat([['Statutory approvals', 'Central and state rules in force on the date of submission']]), widths: [0.36, 0.64] },
        { title: '7. How the work will be run', head: ['Point', 'Requirement'], widths: [0.3, 0.7], rows: [['Named team', 'Lead engineer for each discipline, with CV. Changes only with the owner\'s written consent.'], ['Checking', 'Every document prepared, checked and approved by different people before issue.'], ['Reviews', `HAZOP, and model reviews at 30 %, 60 % and 90 %. ${S.rounds || '–'} review rounds per document are included.`], ['Progress', 'Measured by documents issued against the agreed list. Man-hours spent do not count as progress.'], ['Changes', 'No extra work without a written change order that states cost and time.'], ['Site support', `${S.visits || '–'} site man-days included. Reply to site queries within ${S.reply || '–'} working days.`], ['Native files', 'Editable drawings, 3D model, calculations and lists handed over at each issue for construction and at the end.'], ['Confidentiality', 'Signed before process information is released. The design documents belong to the owner on payment.']] },
        { title: '8. Commercial terms', head: ['Point', 'Requirement'], widths: [0.3, 0.7], rows: [['Fee basis', S.fee === 'lump' ? 'Lump sum for the scope above, with man-hour rates by grade for extra work.' : 'Man-hour rates by grade, with estimated hours by discipline and a ceiling that can\'t be passed without approval.'], ['Show separately', 'Man-hours by discipline, site man-day rate, travel and stay, software or model charges, taxes.'], ['Validity of rates', 'Fixed until the last document is issued.'], ['Delay', `Damages for documents issued late for reasons within the consultant's control, capped at ${S.ld || '–'} % of the fee.`], ['Errors', 'Design errors corrected free of charge. Professional indemnity insurance kept in force through handover and for an agreed period after it.'], ['Limit of liability', 'State the total cap, and what is outside it.']] },
        { title: '9. Payment stages', head: ['Stage', '% of fee'], rows: D.milestones.map((m, i) => [m[0], String(S.ms[i])]).concat([['Total', F(sum())]]), widths: [0.8, 0.2] },
        { title: '10. What to send with the bid', head: ['No.', 'Document'], widths: [0.1, 0.9], rows: ['Filled scope table with every deviation listed. "Complied" without comment will be read as full acceptance.', 'Three similar plants designed in the last seven years, with a contact at each.', 'Organisation chart with named leads and their present workload.', 'Schedule with issue dates for the documents in section 5.', 'Man-hours by discipline and grade.', 'Sample P&ID, isometric and equipment layout from a past job, with client names removed.', 'Statement of any interest in equipment vendors or contractors.', 'Insurance certificate and registrations needed to sign statutory drawings.'].map((x, i) => [String(i + 1), x]) }
      ];
    }
    function drawDoc() {
      const n = D.scope.filter((x, i) => on(f, x[3])), c = p => n.filter(x => party(x, D.scope.indexOf(x)) === p).length, gaps = D.inputs.filter((x, i) => (S.inp[i] || 'p') !== 'r').length, notes = [];
      const who = t => { const i = D.scope.findIndex(x => x[1].startsWith(t)); return party(D.scope[i], i); };
      if (who('HAZOP chairperson') === 'C') notes.push('The consultant is down to chair the HAZOP of its own design. Use an independent chairperson.');
      if (who('Fire alarm') === 'N') notes.push('Fire alarm, CCTV and data network are marked as not needed. Check that nobody expects them later.');
      if (who('As-built') === 'N') notes.push('No as-built drawings. You will need them for maintenance, approvals and the next expansion.');
      if (who('Soil investigation') === 'N') notes.push('Soil investigation is marked as not needed. Foundations can\'t be designed without a soil report.');
      if ((S.inp[1] || 'p') === 'c' || (S.inp[2] || 'p') === 'c') notes.push('You are asking the consultant to prepare PFDs or P&IDs from scratch. That is basic engineering. Buy it as a separate first phase with its own fee.');
      if (Math.abs(sum() - 100) > 0.01) notes.push('The payment stages do not add up to 100 %.');
      E('e5').innerHTML = `<h2>5. Your enquiry document</h2><div class="dec-kpi"><div><b>${c('C')}</b>lines with the consultant</div><div><b>${c('O')}</b>with you</div><div><b>${c('V')}</b>with vendors</div><div><b>${gaps}</b>of ${D.inputs.length} inputs not ready</div></div>${notes.map(x => `<p class="dec-warn">${esc(x)}</p>`).join('')}
        <div class="dec-btns"><button type="button" class="dec-b" id="epdf">Download PDF</button><button type="button" class="dec-b2" id="ereset">Clear and start again</button></div>
        <details><summary>Read it on screen</summary>${build().map(s => `<h3>${s.title}</h3><div class="dec-wrap"><table class="dec-t"><thead><tr>${s.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${r.map(c2 => `<td>${esc(c2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}</details>`;
    }
    E('e1').querySelector('#feat').innerHTML = featBox(f);
    draw();
    eq.addEventListener('change', e => {
      const t = e.target.dataset;
      if (t.f) { f[t.f] = e.target.checked; write(FK, f); drawScope(); }
      else if (t.s !== undefined) S.sc[t.s] = e.target.value; else if (t.i !== undefined) S.inp[t.i] = e.target.value; else if (t.t) S[t.t] = e.target.value; else return;
      write(KEY, S); drawDoc();
    });
    eq.addEventListener('input', e => { const t = e.target.dataset; if (t.m !== undefined) { S.ms[t.m] = e.target.value; msum(); } else if (t.t && e.target.tagName === 'INPUT') S[t.t] = e.target.value; else return; write(KEY, S); drawDoc(); });
    eq.addEventListener('click', e => {
      if (e.target.id === 'epdf') pdf(e.target, { title: 'Enquiry for detailed engineering services', sub: [S.name, S.place].filter(Boolean).join('  ·  ') || 'Greenfield plant', sections: build(), notes: ['Draft for review. Have the technical scope checked by each discipline and the terms checked by your legal and commercial team before issue.', 'Confirm the edition of every code, and the central and state rules that apply to the site.'] });
      if (e.target.id === 'ereset' && confirm('Clear this enquiry and start again?')) { S = blank(); write(KEY, S); eq.querySelectorAll('#e1 [data-t]').forEach(i => { i.value = S[i.dataset.t] || ''; }); draw(); }
    });
  }

  /* =============== 2. bid comparison =============== */
  const bd = document.getElementById('dec-bids');
  const CRIT = [['Similar plants designed', 25, 'Same type of process, size and rules, finished in recent years'], ['Named team and its workload', 20, 'The people who will do your job, and what else they are on'], ['Scope understood, few deviations', 15, 'Quality of questions asked, and of the deviation list'], ['Method, 3D model and checking', 15, 'Checking procedure, clash checks, document control'], ['Process safety and GMP', 10, 'HAZOP follow-up, relief, hazardous areas, qualification'], ['Schedule', 10, 'Realistic dates, with your review time in them'], ['Site support', 5, 'Resident engineer, reply time']];
  const GATE = ['Accepts confidentiality and ownership of drawings', 'Professional indemnity insurance', 'No undisclosed link to vendors', 'Leads named, with CVs', 'Reference plant checked'];
  const EX = { names: ['Consultant A', 'Consultant B', 'Consultant C'], w: CRIT.map(c => c[1]), s: [[4, 4, 4, 4, 4, 3, 4], [3, 2, 3, 3, 2, 4, 2], [5, 4, 4, 5, 4, 3, 5]], g: [['y', 'y', 'y', 'y', 'y'], ['y', 'o', 'y', 'y', 'y'], ['y', 'y', 'y', 'y', 'y']],
    fee: [180, 140, 210], miss: [0, 30, 0], days: [60, 20, 90], rate: [15000, 12000, 16000], other: [0, 0, 0], hrs: [18000, 10500, 19000], need: 90, tw: 70, min: 60 };
  function evalBids(B) {
    const wt = B.w.reduce((a, b) => a + (+b || 0), 0);
    const r = B.names.map((n, i) => {
      const tech = wt > 0 ? B.w.reduce((a, w, k) => a + (+w || 0) * Math.max(0, Math.min(5, num(B.s[i][k]))) / 5, 0) / wt * 100 : NaN;
      const short = Math.max(0, (+B.need || 0) - (+B.days[i] || 0)), site = short * (+B.rate[i] || 0) / 1e5, price = num(B.fee[i]) + (+B.miss[i] || 0) + site + (+B.other[i] || 0);
      const gate = B.g[i].includes('n') ? 'n' : B.g[i].includes('o') ? 'o' : 'y';
      return { n: n || 'Bidder ' + (i + 1), i, tech, site, price, gate, rate: num(B.fee[i]) * 1e5 / num(B.hrs[i]), hrs: num(B.hrs[i]), ok: gate !== 'n' && tech >= +B.min && price > 0 };
    });
    const q = r.filter(x => x.ok), low = q.length ? Math.min(...q.map(x => x.price)) : NaN, t = +B.tw / 100;
    r.forEach(x => { x.fin = x.ok ? low / x.price * 100 : NaN; x.tot = x.ok ? t * x.tech + (1 - t) * x.fin : NaN; });
    const rank = q.slice().sort((a, b) => b.tot - a.tot || a.price - b.price); rank.forEach((x, k) => { x.rank = k + 1; });
    let flip = null;
    if (rank.length > 1) rank.slice(1).forEach(c => { const a = rank[0], dt = a.tech - c.tech, df = a.fin - c.fin, w = -df / (dt - df); if (isFinite(w) && w > 0 && w < 1 && Math.abs(w - t) > 1e-9) { const d = Math.abs(w - t); if (!flip || d < flip.d) flip = { w: w * 100, d, n: c.n }; } });
    return { r, rank, wt, flip };
  }
  if (bd) {
    const KEY = 'pce-dec-bids-v1', clone = o => JSON.parse(JSON.stringify(o)); let B = read(KEY, clone(EX));
    const n0 = B.names.length, okRow = (a, m) => a.length === n0 && a.every(r => Array.isArray(r) && r.length === m);
    if (n0 < 2 || n0 > 5 || B.w.length !== CRIT.length || !okRow(B.s, CRIT.length) || !okRow(B.g, GATE.length) || ['fee', 'miss', 'days', 'rate', 'other', 'hrs'].some(k => B[k].length !== n0)) B = clone(EX);
    const save = () => write(KEY, B), COM = [['fee', 'Quoted fee', '₹ lakh, before tax'], ['miss', 'Cost of missing scope', '₹ lakh, your estimate'], ['days', 'Site man-days included', 'days'], ['rate', 'Rate for extra site days', '₹ per day'], ['other', 'Travel, model and other charges', '₹ lakh'], ['hrs', 'Man-hours quoted', 'hours']];
    function draw() {
      const n = B.names.length, th = B.names.map((x, i) => `<th><input class="dec-nm" data-n="${i}" value="${esc(x)}" aria-label="Name of bidder ${i + 1}" maxlength="40"></th>`).join('');
      bd.innerHTML = `<div class="dec-card"><h2>1. Points each bidder must meet</h2><p class="dec-hint">Swipe the tables sideways to see every bidder.</p><p class="dec-p">A "No" removes the bidder. "Open" means you still have to clear it before award.</p><div class="dec-wrap"><table class="dec-t dec-wide"><thead><tr><th>Must meet</th>${th}</tr></thead><tbody>${GATE.map((g, k) => `<tr><td>${g}</td>${B.names.map((x, i) => `<td><select data-g="${i},${k}" aria-label="${g}, bidder ${i + 1}">${[['y', 'Yes'], ['o', 'Open'], ['n', 'No']].map(o => `<option value="${o[0]}"${B.g[i][k] === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
      <div class="dec-card"><h2>2. Technical score</h2><p class="dec-p">Score each point from 0 to 5: 0 not answered, 3 meets the need, 5 clearly better. Do this before you open the prices.</p><div class="dec-wrap"><table class="dec-t dec-wide"><thead><tr><th>Criterion</th><th>Weight</th>${B.names.map((x, i) => `<th data-h="${i}">${esc(x)}</th>`).join('')}</tr></thead><tbody>${CRIT.map((c, k) => `<tr><td>${c[0]}<small>${c[2]}</small></td><td><input type="number" min="0" data-w="${k}" value="${esc(B.w[k])}" aria-label="Weight: ${c[0]}"></td>${B.names.map((x, i) => `<td><input type="number" min="0" max="5" step="0.5" data-s="${i},${k}" value="${esc(B.s[i][k])}" aria-label="${c[0]}, bidder ${i + 1}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
      <div class="dec-card"><h2>3. Price on the same basis</h2><p class="dec-p">Add what each bid leaves out, so that every price covers the same work.</p><div class="dec-wrap"><table class="dec-t dec-wide"><thead><tr><th>Item</th>${B.names.map((x, i) => `<th data-h="${i}">${esc(x)}</th>`).join('')}</tr></thead><tbody>${COM.map(c => `<tr><td>${c[1]}<small>${c[2]}</small></td>${B.names.map((x, i) => `<td><input type="number" min="0" data-c="${c[0]},${i}" value="${esc(B[c[0]][i])}" aria-label="${c[1]}, bidder ${i + 1}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="dec-grid"><label class="dec-f"><span>Site man-days you need</span><input type="number" min="0" data-o="need" value="${esc(B.need)}"></label><label class="dec-f"><span>Weight of the technical score (%)</span><input type="number" min="0" max="100" data-o="tw" value="${esc(B.tw)}"></label><label class="dec-f"><span>Lowest technical score you accept</span><input type="number" min="0" max="100" data-o="min" value="${esc(B.min)}"></label></div>
      <div class="dec-btns">${n < 5 ? '<button type="button" class="dec-b2" data-a="add">Add a bidder</button>' : ''}${n > 2 ? '<button type="button" class="dec-b2" data-a="del">Remove the last bidder</button>' : ''}<button type="button" class="dec-b2" data-a="ex">Load the example</button><button type="button" class="dec-b2" data-a="clr">Clear</button></div></div>
      <div class="dec-card dec-doc" id="bres" aria-live="polite"></div>`; res();
    }
    let last = null;
    function res() {
      const R = evalBids(B), out = bd.querySelector('#bres'), notes = []; last = { R, notes };
      const bad = B.fee.some(x => !(num(x) > 0)) || B.s.some(a => a.some(x => !isFinite(num(x)) || num(x) < 0 || num(x) > 5)) || !(+B.tw >= 0 && +B.tw <= 100), neg = B.w.concat(B.miss, B.days, B.rate, B.other, B.hrs, B.need, B.min).some(x => !(+x >= 0));
      const why = neg ? 'Weights, costs, days, rates and hours can\'t be negative.' : !(R.wt > 0) ? 'The technical weights must add up to more than zero.' : bad ? 'Fill in a fee for every bidder, scores between 0 and 5, and a technical weight between 0 and 100 %.' : '';
      if (why) { last = null; out.innerHTML = `<h2>4. Result</h2><p class="dec-warn">${why}</p>`; return; }
      if (Math.abs(R.wt - 100) > 0.01) notes.push(`The technical weights add up to ${F(R.wt, 0)}. The scores have been scaled to 100.`);
      const by = R.r.slice().sort((a, b) => a.price - b.price)[0], raw = R.r.slice().sort((a, b) => num(B.fee[a.i]) - num(B.fee[b.i]))[0];
      if (raw.price - num(B.fee[raw.i]) > 0.005) notes.push(`${raw.n} has the lowest quoted fee, but its price on the same basis is ₹${F(raw.price, 1)} lakh, ₹${F(raw.price - num(B.fee[raw.i]), 1)} lakh more than quoted.`);
      R.r.filter(x => !x.ok).forEach(x => notes.push(x.gate === 'n' ? `${x.n} is out: it fails a point every bidder must meet.` : `${x.n} is out: its technical score of ${F(x.tech, 0)} is below ${F(+B.min, 0)}.`));
      R.r.filter(x => x.ok && x.gate === 'o').forEach(x => notes.push(`${x.n} still has an open point to clear before award.`));
      const hs = R.r.map(x => x.hrs).filter(x => x > 0).sort((a, b) => a - b);
      if (hs.length > 2) { const med = hs.length % 2 ? hs[(hs.length - 1) / 2] : (hs[hs.length / 2 - 1] + hs[hs.length / 2]) / 2; R.r.filter(x => x.hrs > 0 && x.hrs < 0.75 * med).forEach(x => notes.push(`${x.n} quotes ${F(x.hrs)} man-hours against a middle value of ${F(med)}. Ask which documents it has left out.`)); }
      if (R.rank.length > 1 && Math.abs(R.rank[0].tot - R.rank[1].tot) < 0.05) notes.push(`${R.rank[0].n} and ${R.rank[1].n} are level. ${R.rank[0].price < R.rank[1].price - 0.005 ? 'The lower price is shown first. ' : ''}Settle it with interviews and reference checks.`);
      if (R.flip) notes.push(`The order changes if the technical weight ${R.flip.w < +B.tw ? 'falls below' : 'rises above'} ${F(R.flip.w, 0)} %: ${R.flip.n} would then come first. ${R.flip.d < 0.1 ? 'That is close, so settle it with interviews and reference checks.' : ''}`.trim());
      const w = R.rank[0];
      out.innerHTML = `<h2>4. Result</h2>${w ? `<p class="dec-win">First: <b>${esc(w.n)}</b>, ${F(w.tot, 1)} points</p>` : '<p class="dec-warn">No bidder meets both the must-meet points and the lowest technical score.</p>'}
        <div class="dec-wrap"><table class="dec-t dec-res"><thead><tr><th>Bidder</th><th>Technical</th><th>Price, same basis (₹ lakh)</th><th>Price score</th><th>Total</th><th>Rank</th></tr></thead><tbody>${R.r.map(x => `<tr${x.rank === 1 ? ' class="dec-first"' : ''}><td>${esc(x.n)}</td><td>${F(x.tech, 1)}</td><td>${F(x.price, 1)}</td><td>${F(x.fin, 1)}</td><td>${F(x.tot, 1)}</td><td>${x.rank || 'out'}</td></tr>`).join('')}</tbody></table></div>${notes.map(x => `<p class="dec-note">${esc(x)}</p>`).join('')}
        <div class="dec-btns"><button type="button" class="dec-b" data-a="pdf">Download PDF</button></div>`;
    }
    bd.addEventListener('input', e => {
      const t = e.target.dataset, v = e.target.value; let a;
      if (t.n !== undefined) { B.names[t.n] = v; bd.querySelectorAll(`[data-n="${t.n}"]`).forEach(i => { if (i !== e.target) i.value = v; }); bd.querySelectorAll(`[data-h="${t.n}"]`).forEach(h => { h.textContent = v; }); }
      else if (t.w !== undefined) B.w[t.w] = v; else if (t.s) { a = t.s.split(','); B.s[a[0]][a[1]] = v; } else if (t.g) { a = t.g.split(','); B.g[a[0]][a[1]] = v; } else if (t.c) { a = t.c.split(','); B[a[0]][a[1]] = v; } else if (t.o) B[t.o] = v; else return;
      save(); res();
    });
    bd.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'add') { B.names.push('Consultant ' + 'ABCDE'[B.names.length]); B.s.push(CRIT.map(() => 3)); B.g.push(GATE.map(() => 'o')); ['fee', 'miss', 'days', 'rate', 'other', 'hrs'].forEach(k => B[k].push(k === 'fee' || k === 'hrs' ? '' : 0)); }
      if (a === 'del' && !confirm('Remove ' + (B.names[B.names.length - 1] || 'the last bidder') + '?')) return;
      if (a === 'ex' && JSON.stringify(B) !== JSON.stringify(EX) && !confirm('Replace your bids with the example?')) return;
      if (a === 'del') { B.names.pop(); B.s.pop(); B.g.pop(); ['fee', 'miss', 'days', 'rate', 'other', 'hrs'].forEach(k => B[k].pop()); }
      if (a === 'ex') B = clone(EX);
      if (a === 'clr') { if (!confirm('Clear all bids?')) return; B = clone(EX); B.s = B.s.map(x => x.map(() => '')); B.g = B.g.map(x => x.map(() => 'o')); ['fee', 'miss', 'days', 'rate', 'other', 'hrs'].forEach(k => { B[k] = B[k].map(() => k === 'fee' || k === 'hrs' ? '' : 0); }); }
      if (a === 'pdf') {
        if (!last) return; const R = last.R, n = B.names.length, nm = R.r.map(x => x.n), W = f1 => [f1].concat(nm.map(() => (1 - f1) / n)), g = { y: 'Yes', o: 'Open', n: 'No' };
        return pdf(e.target, { title: 'Comparison of detailed engineering bids', sub: nm.join(', '), sections: [
          { title: 'Result', head: ['Bidder', 'Technical', 'Price (Rs lakh)', 'Price score', 'Total', 'Rank'], rows: R.r.map(x => [x.n, F(x.tech, 1), F(x.price, 1), F(x.fin, 1), F(x.tot, 1), String(x.rank || 'out')]), widths: [0.3, 0.14, 0.18, 0.14, 0.12, 0.12] },
          { title: 'Points each bidder must meet', head: ['Point'].concat(nm), rows: GATE.map((q, k) => [q].concat(B.g.map(x => g[x[k]]))), widths: W(0.4) },
          { title: 'Technical score (0 to 5)', head: ['Criterion', 'Weight'].concat(nm), rows: CRIT.map((c, k) => [c[0], String(B.w[k])].concat(B.s.map(x => String(x[k])))), widths: [0.34, 0.1].concat(nm.map(() => 0.56 / n)) },
          { title: 'Price on the same basis', head: ['Item'].concat(nm), rows: COM.map(c => [c[1] + ' (' + c[2] + ')'].concat(B[c[0]].map(x => isFinite(num(x)) ? num(x).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '-'))).concat([['Extra site days to reach ' + B.need + ' (Rs lakh)'].concat(R.r.map(x => F(x.site, 1))), ['Price on the same basis (Rs lakh)'].concat(R.r.map(x => F(x.price, 1)))]), widths: W(0.4) }],
          notes: last.notes.concat([`Total = ${B.tw} % × technical score + ${100 - B.tw} % × price score. Price score = lowest price among qualified bidders / this bidder's price × 100.`]) });
      }
      save(); draw();
    });
    draw();
  }

  /* =============== 3. deliverables schedule =============== */
  /* forward pass. P: { size, rev, ord, ven }, all in weeks. Returns start, first issue and final issue of each document, in weeks from day 0. */
  function plan(f, P) {
    const it = D.items.filter(x => on(f, x[5])), M = {}, map = {}; it.forEach(x => { map[x[0]] = x; });
    const go = id => {
      if (M[id]) return M[id]; const x = map[id]; let s = 0, drv = null;
      x[4].forEach(p => { const first = p[0] === '~', k = first ? p.slice(1) : p; if (!map[k]) return; const r = go(k), t = first ? r.first : r.fin; if (t > s + 1e-9) { s = t; drv = { k, first }; } });
      const typ = x[6] || '', d = typ === 'v' ? P.ord + P.ven : typ === 'q' ? P.quo : Math.round(x[3] * P.size * 2) / 2, first = s + d;
      return (M[id] = { id, x, s, d, first, fin: typ ? first : first + P.rev + 1, drv, crit: false });
    };
    it.forEach(x => go(x[0]));
    const all = it.map(x => M[x[0]]), end = Math.max(...all.map(r => r.fin)); let c = all.find(r => r.fin === end); const path = []; let viaFirst = false;
    while (c) { c.crit = true; path.unshift({ r: c, first: viaFirst }); if (!c.drv) break; viaFirst = c.drv.first; c = M[c.drv.k]; }
    return { all, end, path };
  }
  window.DEC_CALC = { evalBids, plan, EX };
  const sh = document.getElementById('dec-schedule');
  if (sh && D) {
    const KEY = 'pce-dec-schedule-v1', iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    let S = read(KEY, { start: iso(new Date()), size: '1', rev: '2', quo: '3', ord: '4', ven: '6', st: {}, disc: '' }), f = feats();
    const CR = { n: 0, w: 20, i: 60, f: 100 }, SN = { n: 'Not started', w: 'Being prepared', i: 'Issued for review', f: 'Final issue' };
    const P = () => ({ size: +S.size, rev: +S.rev, quo: +S.quo, ord: +S.ord, ven: +S.ven });
    const dt = w => { const d = new Date(S.start + 'T00:00:00'); d.setDate(d.getDate() + Math.round(w * 7)); return d; }, show = w => dt(w).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
    sh.innerHTML = `<div class="dec-card"><h2>1. The project</h2><div class="dec-grid"><label class="dec-f"><span>Design starts on</span><input type="date" data-p="start" value="${esc(S.start)}"></label><label class="dec-f"><span>Size of the plant</span><select data-p="size">${[['0.7', 'Small: one block'], ['1', 'Medium: two or three blocks'], ['1.4', 'Large: full site']].map(o => `<option value="${o[0]}"${S.size === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label>
      <label class="dec-f"><span>Your review time per document (weeks)</span><input type="number" min="0" max="12" step="0.5" data-p="rev" value="${esc(S.rev)}"></label><label class="dec-f"><span>Weeks for vendors to quote</span><input type="number" min="0" max="52" data-p="quo" value="${esc(S.quo)}"></label><label class="dec-f"><span>Weeks to place an equipment order</span><input type="number" min="0" max="52" data-p="ord" value="${esc(S.ord)}"></label><label class="dec-f"><span>Weeks for approved vendor drawings</span><input type="number" min="0" max="52" data-p="ven" value="${esc(S.ven)}"></label></div>${featBox(f)}</div><div class="dec-card dec-doc" id="s2" aria-live="polite"></div><div class="dec-card" id="s3"></div>`;
    if (!['0.7', '1', '1.4'].includes(S.size)) S.size = '1';
    if (!S.disc && window.matchMedia && matchMedia('(max-width:700px)').matches) S.disc = 'PRO';
    let R = null;
    const okP = () => { const p = P(); return /^\d{4}-\d\d-\d\d$/.test(S.start) && !isNaN(dt(0)) && [p.rev, p.quo, p.ord, p.ven].every(x => isFinite(x) && x >= 0 && x <= 52); };
    function top() {
      const p = P(), w = R.all.reduce((a, r) => a + (r.x[6] ? 0 : r.d), 0), now = (new Date() - dt(0)) / 6048e5, own = r => (r.x[6] ? 0 : r.d);
      const act = R.all.reduce((a, r) => a + own(r) * CR[S.st[r.id] || 'n'] / 100, 0) / w * 100, pl = R.all.reduce((a, r) => a + own(r) * (now >= r.fin ? 1 : now >= r.first ? 0.6 : now >= r.s ? 0.2 : 0), 0) / w * 100;
      const more = plan(f, Object.assign(P(), { rev: p.rev + 1 })).end - R.end, late = R.all.filter(r => !r.x[6] && now > r.fin && (S.st[r.id] || 'n') !== 'f').length, crit = R.path.map(x => x.r.x[2] + (x.r.x[6] ? '' : x.first ? ' (first issue)' : ' (final issue)'));
      sh.querySelector('#s2').innerHTML = `<h2>2. What drives the date</h2><div class="dec-kpi"><div><b>${F(R.end, 0)}</b>weeks of design</div><div><b>${show(R.end)}</b>last design document</div><div><b>+${F(more, 1)}</b>weeks if your review takes one week longer</div><div><b>${F(act, 0)} %</b>done${now > 0 ? `, ${F(pl, 0)} % planned by today` : ''}</div></div>
        ${late ? `<p class="dec-warn">${late} document${late > 1 ? 's are' : ' is'} past the planned date and not final.</p>` : ''}<h3>The chain that sets the end date</h3><ol class="dec-path">${crit.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <p class="dec-p">Building foundation drawings are final on <b>${show(R.all.find(r => r.id === 'str').fin)}</b>. Piping isometrics are final on <b>${show(R.all.find(r => r.id === 'iso').fin)}</b>.</p><div class="dec-btns"><button type="button" class="dec-b" data-a="pdf">Download PDF</button><button type="button" class="dec-b2" data-a="clr">Clear all statuses</button></div>`;
    }
    function table() {
      const el = sh.querySelector('#s3'), n = R.end || 1, pc = x => (x / n * 100).toFixed(2);
      el.innerHTML = `<h2>3. Documents and dates</h2><label class="dec-f dec-sel"><span>Discipline</span><select data-d>${['<option value="">All disciplines</option>'].concat(Object.keys(D.disc).filter(k => R.all.some(r => r.x[1] === k)).map(k => `<option value="${k}"${S.disc === k ? ' selected' : ''}>${D.disc[k]}</option>`)).join('')}</select></label>
        <p class="dec-key"><i class="a"></i>prepared <i class="b"></i>reviewed and revised <i class="c"></i>on the chain that sets the end date</p><div class="dec-wrap"><table class="dec-t dec-sch"><thead><tr><th>Document</th><th>First issue</th><th>Final issue</th><th class="dec-barh">Weeks 0 to ${F(n, 0)}</th><th>Status</th></tr></thead><tbody>${Object.keys(D.disc).filter(k => !S.disc || S.disc === k).map(k => { const rs = R.all.filter(r => r.x[1] === k); return rs.length ? `<tr class="dec-g"><th colspan="5">${D.disc[k]}</th></tr>` + rs.map(r => `<tr${r.crit ? ' class="dec-cr"' : ''}><td>${esc(r.x[2])}</td><td data-l="First issue">${r.x[6] ? '–' : show(r.first)}</td><td data-l="${r.x[6] ? 'Done by' : 'Final issue'}">${show(r.fin)}</td><td class="dec-barc"><span class="dec-bar" aria-hidden="true"><i class="a" style="left:${pc(r.s)}%;width:${pc(r.d)}%"></i><i class="b" style="left:${pc(r.first)}%;width:${pc(r.fin - r.first)}%"></i></span></td><td>${r.x[6] ? '<small>not counted</small>' : `<select data-st="${r.id}" aria-label="Status: ${esc(r.x[2])}">${Object.keys(SN).map(q => `<option value="${q}"${(S.st[r.id] || 'n') === q ? ' selected' : ''}>${SN[q]}</option>`).join('')}</select>`}</td></tr>`).join('') : ''; }).join('')}</tbody></table></div>`;
    }
    function calc() { if (!okP()) { R = null; sh.querySelector('#s2').innerHTML = '<h2>2. What drives the date</h2><p class="dec-warn">Enter a start date, and weeks between 0 and 52.</p>'; sh.querySelector('#s3').innerHTML = ''; return; } R = plan(f, P()); top(); table(); }
    sh.addEventListener('change', e => {
      const t = e.target.dataset;
      if (t.f) { f[t.f] = e.target.checked; write(FK, f); } else if (t.p) S[t.p] = e.target.value; else if (t.d !== undefined) { S.disc = e.target.value; write(KEY, S); return table(); } else if (t.st) { S.st[t.st] = e.target.value; write(KEY, S); return top(); } else return;
      write(KEY, S); calc();
    });
    sh.addEventListener('click', e => {
      const a = e.target.dataset.a;
      if (a === 'clr' && confirm('Set every document back to not started?')) { S.st = {}; write(KEY, S); calc(); }
      if (a === 'pdf' && R) pdf(e.target, { title: 'Detailed engineering deliverables and schedule', sub: `Design starts ${show(0)}, last document ${show(R.end)}`, sections: [{ title: 'Basis', head: ['Item', 'Value'], widths: [0.6, 0.4], rows: [['Plant size factor', S.size], ['Owner review per document (weeks)', String(S.rev)], ['Weeks for vendors to quote', String(S.quo)], ['Weeks to place an equipment order', String(S.ord)], ['Weeks for approved vendor drawings', String(S.ven)], ['The plant has', D.features.filter(x => f[x[0]]).map(x => x[1].replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())).join(', ') || 'none of the listed features'], ['Weeks of design', F(R.end, 0)]] }]
        .concat(Object.keys(D.disc).map(k => ({ title: D.disc[k], head: ['Document', 'First issue', 'Final issue', 'Sets end date', 'Status'], widths: [0.46, 0.13, 0.13, 0.12, 0.16], rows: R.all.filter(r => r.x[1] === k).map(r => [r.x[2], r.x[6] ? '-' : show(r.first), show(r.fin), r.crit ? 'yes' : '', r.x[6] ? '' : SN[S.st[r.id] || 'n']]) })).filter(s => s.rows.length)),
        notes: ['Weeks of work are generic starting points. Replace them with the consultant\'s own schedule after award.', 'Final issue = first issue + owner review + one week to revise. Progress credit: 20 % when started, 60 % at first issue, 100 % at final issue, weighted by weeks of work.'] });
    });
    calc();
  }
})();
