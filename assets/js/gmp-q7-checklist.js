/* ICH Q7 self-inspection checklist (PharmaChemE). Questions are paraphrased; clause numbers point to ICH Q7. */
(function () {
  'use strict';
  const C = [
    ['2', 'Quality management', [
      ['2.11', 'Is there a written quality policy and a quality system covering everyone whose work affects API quality?', 'm'],
      ['2.13', 'Is there a quality unit independent of production, with both QA and QC responsibilities defined?', 'c'],
      ['2.22', 'Does only the quality unit release or reject all APIs, and intermediates used outside the company’s control?', 'c'],
      ['2.22', 'Does the quality unit review and approve batch records of critical steps before an API batch is released?', 'c'],
      ['2.22', 'Does the quality unit make sure critical deviations are investigated and resolved before release?', 'c'],
      ['2.22', 'Does the quality unit approve specifications, master production instructions and all procedures that affect quality?', 'm'],
      ['2.22', 'Does the quality unit approve changes that could affect quality, and review and approve validation protocols and reports?', 'm'],
      ['2.3', 'Are production responsibilities written: preparing and following instructions, reporting deviations, keeping facilities and equipment clean and maintained?', 'm'],
      ['2.4', 'Is there a programme of internal audits (self-inspection), with findings reported to management and corrective actions completed on time?', 'm'],
      ['2.5', 'Is a product quality review done regularly (normally every year) for each API?', 'm'],
      ['2.5', 'Does the review cover critical in-process and API results, failed batches, deviations, changes, stability, returns, complaints, recalls and how well earlier corrective actions worked?', 'm'],
      ['ICH Q9', 'Is quality risk management used to decide controls and to prioritise investigations and audits?', 'n']
    ]],
    ['3', 'Personnel', [
      ['3.10', 'Are there enough people with the education, training and experience for their jobs?', 'm'],
      ['3.11', 'Are responsibilities of everyone in API manufacture written down?', 'n'],
      ['3.12', 'Is training done by qualified people, covering the operations each person does and GMP, and is it recorded and periodically assessed?', 'm'],
      ['3.2', 'Do people follow hygiene rules: clean clothing suited to the work, head and other cover where needed, no eating, drinking or smoking in production areas?', 'm'],
      ['3.24', 'Are people with infectious disease or open lesions on exposed skin kept away from activities that could affect quality?', 'm'],
      ['3.3', 'Are consultants qualified for their work, and are records kept of their name, address, qualifications and the service they gave?', 'n']
    ]],
    ['4', 'Buildings and facilities', [
      ['4.10', 'Are buildings designed and laid out to make cleaning and maintenance easy and to reduce contamination?', 'm'],
      ['4.14', 'Are there defined areas or other controls for receipt, quarantine, sampling, storage of released and rejected materials, production, packaging and laboratories?', 'm'],
      ['4.2', 'Are utilities that can affect quality (steam, gases, compressed air, heating, ventilation, air conditioning) qualified and monitored, with action taken when limits are exceeded?', 'm'],
      ['4.20', 'Are drawings of these utility systems available?', 'n'],
      ['4.21', 'Is ventilation, air filtration and exhaust adequate to control contamination and cross-contamination, especially where APIs are exposed?', 'm'],
      ['4.3', 'Is process water at least of drinking-water quality, and is water of tighter quality (for example purified water) specified and monitored where the process needs it?', 'c'],
      ['4.4', 'Are dedicated facilities used for highly sensitising materials such as penicillins and cephalosporins?', 'c'],
      ['4.41', 'Is the need for dedicated facilities assessed for infectious, highly potent or toxic materials, with validated inactivation or cleaning where facilities are shared?', 'c'],
      ['4.43', 'Is the production of toxic non-pharmaceutical materials such as pesticides and herbicides kept out of the buildings and equipment used for APIs?', 'c'],
      ['4.5', 'Is lighting adequate for cleaning, maintenance and operations?', 'n'],
      ['4.6', 'Are sewage, refuse and other waste disposed of safely, on time and hygienically?', 'n'],
      ['4.7', 'Are there written sanitation procedures, including the use of pest control agents in a way that does not contaminate materials?', 'm']
    ]],
    ['5', 'Process equipment', [
      ['5.10', 'Is equipment of suitable design, size and location for its use, cleaning, sanitising and maintenance?', 'm'],
      ['5.11', 'Are product-contact surfaces made so they do not change the quality of the API (not reactive, additive or absorptive)?', 'm'],
      ['5.14', 'Are lubricants and heating or cooling fluids kept out of contact with materials, and food-grade lubricants used where contact is possible?', 'm'],
      ['5.13, 5.15', 'Is major equipment identified, and is closed or contained equipment used where appropriate?', 'n'],
      ['5.16', 'Are current drawings available for equipment and critical installations?', 'n'],
      ['5.20', 'Are there schedules and procedures for preventive maintenance, with records kept?', 'm'],
      ['5.21', 'Are there written cleaning procedures saying who cleans, how and with what, how cleanliness is checked, and the longest time allowed between the end of processing and cleaning?', 'm'],
      ['5.23, 5.24', 'Is equipment cleaned between batches, or at set intervals in a campaign, to prevent build-up and carry-over of impurities and degradants?', 'm'],
      ['5.26', 'Is the cleaning status of equipment shown and recorded?', 'n'],
      ['5.3', 'Are control, weighing, measuring, monitoring and test instruments critical to quality calibrated to a schedule, traceable to standards where they exist, with records?', 'c'],
      ['5.35', 'When an instrument is found out of calibration, is the effect on batches since the last good calibration investigated?', 'm'],
      ['5.4', 'Are GMP-related computerised systems validated, with the extent based on their criticality and complexity?', 'c'],
      ['5.43, 5.48', 'Is access to computerised systems controlled, with changes to data recorded (audit trail) and data backed up?', 'c'],
      ['5.47', 'Are changes to computerised systems made under change control and documented?', 'm'],
      ['5.46', 'Are incidents and failures of computerised systems recorded and investigated?', 'n']
    ]],
    ['6', 'Documentation and records', [
      ['6.10', 'Are all documents for API manufacture prepared, reviewed, approved and issued under written procedures, with a revision history?', 'm'],
      ['6.13', 'Are records kept for the required time: at least one year after the expiry date, or three years after complete distribution for APIs with retest dates?', 'm'],
      ['6.14', 'Are entries made at the time of the activity, indelibly, with the person identified, and are corrections signed, dated and leave the original readable?', 'c'],
      ['6.15', 'Are records available at the site where the activity happened, or retrievable promptly?', 'n'],
      ['6.2', 'Are equipment cleaning and use records (logbooks) kept, showing date, time, product, batch and who did it?', 'm'],
      ['6.3', 'Are records kept for raw materials, intermediates, labels and packaging: supplier, receipt, test results, use and disposition?', 'm'],
      ['6.4', 'Are master production instructions prepared, dated and signed by one person and checked by a person from the quality unit?', 'c'],
      ['6.5', 'Is a batch production record issued for each batch, checked as the correct version of the master, with a unique batch number?', 'm'],
      ['6.52', 'Does the batch record show dates and times, equipment used, materials and quantities, in-process results, yields, deviations and the signatures of people who did and checked each critical step?', 'c'],
      ['6.6', 'Do laboratory records hold the complete data: sample details, method, weights, raw data, calculations, results against specification and signatures?', 'c'],
      ['6.7', 'Are batch records of critical steps reviewed and approved by the quality unit before release, with deviations documented and explained?', 'c'],
      ['Data integrity guidance', 'Do data meet integrity expectations (attributable, legible, contemporaneous, original, accurate and complete), with no unofficial worksheets or trial injections?', 'c']
    ]],
    ['7', 'Materials management', [
      ['7.10', 'Are there written procedures for receipt, identification, quarantine, storage, handling, sampling, testing and approval or rejection of materials?', 'm'],
      ['7.12', 'Are critical materials bought only from suppliers approved by the quality unit, against agreed specifications?', 'c'],
      ['7.13', 'When the supplier of a critical material is not the manufacturer, is the name and address of the manufacturer known?', 'm'],
      ['7.2', 'Is each container checked on receipt for labelling, damage and seal integrity, and held in quarantine until sampled and released?', 'm'],
      ['7.30', 'Is at least one identity test done on every batch of each material, except where an exemption is justified?', 'c'],
      ['7.31', 'Is a supplier certificate of analysis used in place of other tests only after the supplier has been evaluated and at least three batches fully tested, with periodic full testing after that?', 'm'],
      ['7.33, 7.34', 'Are sampling plans scientifically sound, with samples taken in a way that prevents contamination of the sample and the remaining material?', 'm'],
      ['7.4', 'Are materials stored to prevent degradation and contamination, with the oldest stock used first, and rejected materials identified and segregated?', 'm'],
      ['7.5', 'Are materials re-evaluated after long storage or exposure to heat or humidity before use?', 'n']
    ]],
    ['8', 'Production and in-process controls', [
      ['8.10, 8.12', 'Are materials weighed or measured accurately on calibrated balances, with critical weighings checked by a second person or an equivalent system?', 'c'],
      ['8.14', 'Are actual yields compared with expected yields at defined steps, and are significant differences investigated?', 'm'],
      ['8.15', 'Are deviations recorded and explained, and critical deviations investigated with conclusions recorded?', 'c'],
      ['8.16', 'Is the processing status of major equipment shown, either on the equipment or in records?', 'n'],
      ['8.2', 'Are time limits set in the master instructions where they matter, and are deviations from them recorded and evaluated?', 'm'],
      ['8.3', 'Are in-process controls and their acceptance criteria written, approved by the quality unit, and done by qualified people?', 'm'],
      ['8.36', 'Are in-process results outside their limits recorded and acted on under a procedure, with a deviation or OOS investigation where the test is more than routine monitoring or adjustment of the process?', 'm'],
      ['8.4', 'Is blending of batches controlled: only batches that meet specification are blended, never to hide a failing batch?', 'c'],
      ['8.43, 8.44', 'Are blending processes controlled and documented, with traceability back to the individual batches?', 'm'],
      ['8.5', 'Is carry-over of residues between batches of the same API (for example in dryers or mills) controlled so it does not cause degradation or microbial contamination?', 'm'],
      ['8.51, 8.52', 'Are production operations designed to prevent contamination and cross-contamination, including when APIs are handled open after purification?', 'c']
    ]],
    ['9', 'Packaging and labelling', [
      ['9.10', 'Are there written procedures for receipt, sampling, testing, release and control of labels and packaging materials?', 'm'],
      ['9.2', 'Do containers protect the API from deterioration and contamination, and are reused containers cleaned to procedure with old labels removed?', 'm'],
      ['9.3', 'Is access to labels restricted, and are labels reconciled (issued, used, returned) with discrepancies investigated?', 'c'],
      ['9.44', 'Are packaging and labelling lines inspected for clearance before each operation to make sure no materials from the previous job remain?', 'm'],
      ['9.35, 9.36', 'Are printed labels checked to make sure they are correct, and is a specimen kept in the batch record?', 'm'],
      ['9.46', 'Are containers sealed so that it shows if they have been opened?', 'n']
    ]],
    ['10', 'Storage and distribution', [
      ['10.10', 'Are storage areas suitable, clean and controlled for temperature and humidity where needed, with records?', 'm'],
      ['10.11', 'Are quarantined, rejected, returned and recalled materials kept separate, physically or by another system that reliably prevents their use?', 'm'],
      ['10.20', 'Are APIs released to third parties only after release by the quality unit?', 'c'],
      ['10.21, 10.22', 'Are APIs transported in a way that does not affect quality, with any special storage conditions on the label?', 'm'],
      ['10.24', 'Is there a distribution system so that each batch can be traced and recalled if needed?', 'c']
    ]],
    ['11', 'Laboratory controls', [
      ['11.12', 'Are specifications, sampling plans and test procedures scientifically sound, approved by the quality unit and followed?', 'c'],
      ['11.13, 11.21', 'Do API specifications include a limit for impurities (organic, inorganic, residual solvents), with an impurity profile for each API?', 'c'],
      ['11.15', 'Are out-of-specification results investigated and documented under a written procedure?', 'c'],
      ['11.17', 'Are primary and secondary reference standards obtained, qualified, stored and used properly, with records?', 'm'],
      ['11.16', 'Are reagents and standard solutions prepared and labelled with dates, and used within their shelf life?', 'n'],
      ['11.2', 'Are intermediates and APIs tested to specification, and is the impurity profile compared periodically with the registered or historical profile?', 'm'],
      ['11.3', 'Are analytical methods validated (or verified for compendial methods) for their intended use?', 'c'],
      ['11.4', 'Are certificates of analysis issued for each batch, with name, grade, batch number, release date, retest or expiry date, tests, limits and results, signed by the quality unit?', 'm'],
      ['11.5', 'Is there a written ongoing stability programme with stability-indicating methods, storage containers that simulate the market pack, and at least one batch a year added?', 'c'],
      ['11.6', 'Are retest or expiry dates based on stability data, and are batches re-tested before use after the retest date?', 'm'],
      ['11.7', 'Are reserve samples of each API batch kept, in the market pack or equivalent, for one year after expiry or three years after distribution, whichever is longer (three years after complete distribution for retest-dated APIs), enough for two full analyses?', 'm']
    ]],
    ['12', 'Validation', [
      ['12.1', 'Is there a validation policy and a validation master plan covering processes, cleaning, analytical methods and computerised systems?', 'm'],
      ['12.3', 'Are equipment and utilities qualified (design, installation, operational and performance qualification) before validation?', 'c'],
      ['12.4', 'Is process validation normally prospective, with concurrent validation used only when justified and retrospective validation only in exceptional cases?', 'm'],
      ['12.5', 'Are critical process parameters identified and their ranges defined, and are enough consecutive successful batches (normally three) used?', 'c'],
      ['12.6', 'Are validated processes reviewed periodically to confirm they still work as intended?', 'm'],
      ['12.7', 'Are cleaning procedures validated for the worst-case residues, with limits that are achievable, measurable and based on pharmacological, toxicological or physiological activity?', 'c'],
      ['12.75, 12.76', 'Is cleaning monitored after validation, and are limits for microbial and endotoxin contamination set where relevant?', 'm'],
      ['12.8', 'Are analytical methods used for validation and release themselves validated, with records of changes?', 'm']
    ]],
    ['13', 'Change control', [
      ['13.1', 'Is there a formal change control system covering materials, specifications, methods, facilities, equipment, processes, labels and software?', 'c'],
      ['13.12', 'Are proposed changes drafted, reviewed and approved by the relevant departments and by the quality unit?', 'm'],
      ['13.13, 13.16', 'Is the effect of each change on quality evaluated, and the need for revalidation, stability testing and regulatory notification decided?', 'c'],
      ['13.17', 'Are customers told of changes from established processes that may affect quality?', 'm']
    ]],
    ['14', 'Rejection and re-use of materials', [
      ['14.1', 'Are batches that fail specification identified and quarantined, and their disposition recorded?', 'c'],
      ['14.2', 'Is reprocessing (repeating a step of the established process) done under procedure, and made part of the standard process if it is needed for most batches?', 'm'],
      ['14.3', 'Is reworking (a different process) evaluated before it is done, with extra testing, stability where needed and validation, and the impurity profile compared?', 'c'],
      ['14.4', 'Are recovered materials and solvents controlled to specifications, and are recovered solvents tested before reuse or mixing with fresh solvent?', 'm'],
      ['14.5', 'Are returned APIs quarantined, evaluated and their disposition recorded?', 'm']
    ]],
    ['15', 'Complaints and recalls', [
      ['15.1', 'Are all quality complaints recorded and investigated under a written procedure, with the response and follow-up recorded?', 'c'],
      ['15.12', 'Are complaint records reviewed to spot repeat problems?', 'n'],
      ['15.13, 15.14', 'Is there a written recall procedure saying who decides, who carries it out and how authorities and customers are informed?', 'c']
    ]],
    ['16', 'Contract manufacturers and laboratories', [
      ['16.1', 'Are contract manufacturers and laboratories evaluated for GMP compliance before use and audited periodically?', 'c'],
      ['16.12', 'Is there a written agreement defining the GMP responsibilities of each party, including the quality unit role?', 'c'],
      ['16.16', 'Are changes at the contractor made only with the contract giver’s approval?', 'm']
    ]],
    ['17', 'Agents, brokers, traders, distributors, repackers and relabellers', [
      ['17.2', 'Do agents and traders keep complete traceability: name and address of the original manufacturer, orders, shipping documents and the original certificate of analysis?', 'c'],
      ['17.4, 17.5', 'Are repacking and relabelling done under GMP, with stability data where the container changes?', 'm'],
      ['17.6', 'Is quality and regulatory information from the original manufacturer passed to customers, and complaints passed back?', 'm']
    ]],
    ['19', 'APIs for clinical trials', [
      ['19.2', 'Is there a quality unit independent of production approving each batch of API for clinical trials?', 'c'],
      ['19.3', 'Are equipment and facilities fit for purpose and calibrated, with cleaning appropriate to the stage of development?', 'm'],
      ['19.7', 'Are changes during development recorded, with enough documentation to reproduce the batches?', 'm']
    ]]
  ];
  const W = { c: 3, m: 2, n: 1 }, WN = { c: 'critical', m: 'major', n: 'minor' };
  const root = document.getElementById('q7'); if (!root) return;
  const KEY = 'pcme-q7-checklist';
  let A = {}; try { A = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { A = {}; }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ref = r => /^\d/.test(r) ? 'Q7 ' + r : r;
  const id = (ci, qi) => C[ci][0] + '-' + qi;
  const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  if (!A._date) A._date = today;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) { /* storage off */ } };
  root.innerHTML =
    '<div class="gm-card"><div class="gm-row"><label class="gm-f wide">Site or department<input type="text" id="q7-site" maxlength="80" value="' + esc(A._site || '') + '"></label><label class="gm-f">Date of review<input type="date" id="q7-date" value="' + esc(A._date) + '"></label><label class="gm-f wide">Reviewed by<input type="text" id="q7-by" maxlength="80" value="' + esc(A._by || '') + '"></label></div>' +
    '<p class="gm-hint">Answer each question for your site: Yes, Partly, No or Not applicable. Each question carries a weight (critical 3, major 2, minor 1). Your answers stay in this browser until you clear them.</p></div>' +
    '<div class="gq-sum" id="q7-sum" aria-live="polite"></div>' +
    '<div class="gm-act"><button type="button" class="gm-btn" id="q7-open">Open all chapters</button><button type="button" class="gm-btn" id="q7-close">Close all</button><button type="button" class="btn btn-outline" id="q7-csv">Download action plan (.csv)</button><button type="button" class="btn btn-outline" id="q7-print">Print report</button><button type="button" class="gm-x" id="q7-clear">Clear all answers</button></div>' +
    C.map((ch, ci) => '<details class="gq-ch" id="q7-ch-' + ch[0] + '"><summary><h2 class="t">Chapter ' + ch[0] + ': ' + esc(ch[1]) + '</h2><span class="gq-sc" data-sc="' + ci + '"></span></summary><div class="gq-bar"><i data-bar="' + ci + '" style="width:0"></i></div>' +
      ch[2].map((q, qi) => { const k = id(ci, qi), a = A[k] || {}; return '<div class="gq-q"><p id="q7q-' + k + '">' + esc(q[1]) + ' <small>' + ref(q[0]) + '</small> <span class="gq-w ' + q[2] + '">' + WN[q[2]] + '</span></p><div class="gq-a" role="radiogroup" aria-labelledby="q7q-' + k + '">' +
        [['y', 'Yes'], ['p', 'Partly'], ['n', 'No'], ['na', 'Not applicable']].map(o => '<label><input type="radio" name="' + k + '" value="' + o[0] + '"' + (a.v === o[0] ? ' checked' : '') + '> ' + o[1] + '</label>').join('') +
        '<textarea data-note="' + k + '" rows="1" placeholder="Evidence or action" aria-label="Evidence or action for ' + esc(ref(q[0])) + '">' + esc(a.t || '') + '</textarea></div></div>'; }).join('') + '</details>').join('');
  function score(list) {
    let got = 0, max = 0, n = 0, ans = 0, gaps = 0;
    list.forEach(([q, k]) => { n++; const v = (A[k] || {}).v; if (!v) return; ans++; if (v === 'na') return; const w = W[q[2]]; max += w; got += v === 'y' ? w : v === 'p' ? w / 2 : 0; if (v !== 'y') gaps++; });
    return { pct: max ? got / max * 100 : null, n, ans, gaps };
  }
  function update() {
    const all = [];
    C.forEach((ch, ci) => { const l = ch[2].map((q, qi) => [q, id(ci, qi)]); all.push(...l); const s = score(l);
      root.querySelector('[data-sc="' + ci + '"]').textContent = s.ans + ' of ' + s.n + ' answered' + (s.pct != null ? ' · ' + Math.round(s.pct) + ' %' : '');
      root.querySelector('[data-bar="' + ci + '"]').style.width = (s.pct || 0) + '%'; });
    const s = score(all), crit = all.filter(([q, k]) => q[2] === 'c' && ['n', 'p'].includes((A[k] || {}).v)).length;
    root.querySelector('#q7-sum').innerHTML = '<div><b>' + (s.pct != null ? Math.round(s.pct) + ' %' : '–') + '</b> <span>weighted compliance</span></div><div><b>' + s.ans + ' / ' + s.n + '</b> <span>answered</span></div><div><b>' + s.gaps + '</b> <span>gaps</span></div><div><b class="' + (crit ? 'gm-bad' : '') + '">' + crit + '</b> <span>critical gaps</span></div>';
  }
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.type === 'radio') { (A[t.name] = A[t.name] || {}).v = t.value; save(); update(); }
    if (t.id === 'q7-site') { A._site = t.value; save(); } if (t.id === 'q7-date') { A._date = t.value; save(); } if (t.id === 'q7-by') { A._by = t.value; save(); }
  });
  root.addEventListener('input', e => { const k = e.target.dataset.note; if (k) { (A[k] = A[k] || {}).t = e.target.value; save(); } });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'q7-open' || b.id === 'q7-close') root.querySelectorAll('details.gq-ch').forEach(d => { d.open = b.id === 'q7-open'; });
    if (b.id === 'q7-print') { root.querySelectorAll('details.gq-ch').forEach(d => { d.open = true; }); window.print(); }
    if (b.id === 'q7-clear') { if (!window.confirm('Clear all answers and notes? The site, date and reviewer are kept.')) return; A = { _site: A._site, _date: A._date, _by: A._by }; save(); root.querySelectorAll('input[type=radio]').forEach(r => { r.checked = false; }); root.querySelectorAll('textarea').forEach(t => { t.value = ''; }); update(); }
    if (b.id === 'q7-csv') {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', rows = [['ICH Q7 self-inspection', A._site || '', A._date || '', A._by || ''], [], ['Chapter', 'Clause', 'Question', 'Weight', 'Answer', 'Evidence or action', 'Priority']];
      const lab = { y: 'Yes', p: 'Partly', n: 'No', na: 'Not applicable' }, PR = { c: 'High', m: 'Medium', n: 'Low' }, gaps = [];
      C.forEach((ch, ci) => ch[2].forEach((qq, qi) => { const a = A[id(ci, qi)] || {}; if (a.v === 'n' || a.v === 'p') gaps.push([W[qq[2]], [ch[0] + ' ' + ch[1], ref(qq[0]), qq[1], WN[qq[2]], lab[a.v], a.t || '', PR[qq[2]]]]); }));
      gaps.sort((x, y) => y[0] - x[0]).forEach(g => rows.push(g[1]));
      if (!gaps.length) rows.push(['No gaps: every answered question is Yes or Not applicable.']);
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.href = u; a.download = 'ich-q7-self-inspection.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
  });
  update();
  window.PCE_Q7 = { chapters: C };
})();
