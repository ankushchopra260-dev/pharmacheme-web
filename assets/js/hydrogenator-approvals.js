/* Hydrogenator installation in India: hydrogen licence checker and approval checklist. Uses dec.css. Nothing leaves the browser.
   Limits: Gas Cylinders Rules, 2016 rule 44 and Form F; SMPV(U) Rules, 2016 rules 2, 3 and 22 (Table 1); MSIHC Rules, 1989 Schedule 3. */
(function () {
  'use strict';
  /* kg of hydrogen in V litres of water capacity at P bar(g) and 25 degC; Z = 1 + 0.0006 P fits hydrogen within about 1 % to 200 bar */
  const mass = (V, P) => (P + 1.013) * 1e5 * V / 1000 * 2.016e-3 / ((1 + 0.0006 * (P + 1.013)) * 8.314 * 298.15), NM3 = 0.0899;
  const TAB = [[2000, 5, 1], [10000, 10, 1], [20000, 15, 1.5], [40000, 20, 2], [Infinity, 30, 2]];
  function check(I) {
    const kgC = I.n * mass(I.vc, I.pc), kgV = I.vv > 0 ? I.nv * mass(I.vv, I.pv) : 0, tot = kgC + kgV, R = [], row = TAB.find(r => I.vv <= r[0]);
    const lic = I.n > 25 || kgC > 200;
    R.push(['Cylinders', I.n === 0 ? 'none' : lic ? 'Form F licence needed' : 'No storage licence needed', I.n === 0 ? 'No cylinders entered.' : lic ? `Above ${I.n > 25 ? '25 cylinders' : '200 kg'}. Keep 3 m clear all round the shed and a fence at least 2 m high.` : 'Own use, within 25 cylinders and 200 kg. Ask PESO how your other flammable gas cylinders count. The storage and handling rules still apply.', lic ? 1 : 0]);
    const hours = I.q > 0 ? kgV / NM3 / I.q : NaN;
    if (!(I.vv > 0)) R.push(['Buffer vessel', 'none', 'No vessel entered.', 0]);
    else if (I.vv <= 1000) R.push(['Buffer vessel', 'Outside the SMPV(U) Rules', 'The rules start above 1,000 litres of water capacity for each vessel. PESO may treat a container this size as a gas cylinder, so ask before you rely on this. It is still a pressure vessel for the state factory inspectorate.', 0]);
    else if (I.src === 'site' && hours <= 16) R.push(['Buffer vessel', 'Exemption may apply', `The hydrogen is made on site and the vessel holds ${hours.toFixed(1)} h of feed, within the 16 h limit. Get PESO's view in writing.`, 1]);
    else if (I.src === 'site' && !isFinite(hours)) R.push(['Buffer vessel', 'Enter the hydrogen feed', 'The 16 h exemption depends on the design feed rate. Without it, plan for a Form LS-1A licence.', 1]);
    else R.push(['Buffer vessel', 'Form LS-1A licence needed', `${I.src === 'site' ? `It holds ${hours.toFixed(1)} h of feed, above the 16 h limit.` : 'The hydrogen is bought in, so do not count on the exemption for gas made and used in the same plant.'} Keep ${row[1]} m to buildings and the property line${I.nv > 1 ? `, and ${row[2]} m between vessels` : ''}.`, 1]);
    R.push(['Major accident hazard rules', tot >= 50000 ? 'Upper threshold reached' : tot >= 2000 ? 'Lower threshold reached' : 'Hydrogen alone is below 2 tonnes', tot >= 2000 ? 'Notify the site and prepare the on-site emergency plan' + (tot >= 50000 ? ', with a safety report and safety audits.' : '.') : 'Add the hydrogen elsewhere on site. Check your solvents and other listed chemicals separately.', tot >= 2000 ? 1 : 0]);
    return { R, kgC, kgV, tot, hours, one: mass(I.vc, I.pc) };
  }
  const LIST = [
    ['Before you fix the location', ['Hydrogen quantity, pressure and supply method written down', 'Environmental clearance checked for this product and capacity', 'Consent to Establish amended, if the board asks for it', 'Site layout shows hydrogen, solvents, boundary, roads and air intakes', 'Distances checked against PESO rules, the state rules and the insurer']],
    ['Before you order', ['Autoclave design code, pressure, temperature and vacuum rating fixed', 'Relief case worked out, including runaway', 'HAZOP done with an independent chairperson', 'Hazardous area drawing made, with gas group and temperature class', 'Electrical items approved by PESO for gas group IIC and the right temperature class', 'Interlock list agreed: what closes the hydrogen valve']],
    ['Before you build', ['Factory plan approval, with the hydrogenation block shown', 'Fire service approval for the building', 'PESO approval of the cylinder shed or vessel drawing', 'Structure designed for light roof and explosion relief']],
    ['Before hydrogen comes in', ['PESO licence in hand after inspection, or proof that none is needed', 'Autoclave: maker\'s data report, material certificates, hydrotest certificate and nameplate', 'Autoclave and other vessels examined by a competent person, and entered in the register', 'Relief valve and rupture disc certificates', 'Piping: weld records, pressure test and leak test', 'Earthing and lightning protection readings', 'Gas detectors calibrated, alarms and shut-off tested', 'Consent to Operate covers the product', 'Hazardous waste authorisation covers the spent catalyst', 'Chief Inspector informed of the new hazardous process', 'Workers medically examined, supervisors qualified', 'Final fire NOC in hand', 'Procedures, permits and training for purge, charging and filtration', 'On-site emergency plan updated and drill done', 'Hydrogen safety data sheet available at the unit']],
    ['Every year after that', ['PESO licence validity and conditions checked', 'Vessel examination and test due dates met', 'Relief valves tested, detectors calibrated', 'Spent catalyst sent to an authorised recycler or disposal facility, with manifests kept', 'No change to the approved drawing without written approval']]];
  const LAW = [
    ['25 cylinders or 200 kg for own use without a licence', 'Gas Cylinders Rules, 2016, rule 44'],
    ['Shed: 3 m clear, 2 m fence, 1 m from oxidising gas, two 10 kg extinguishers', 'Gas Cylinders Rules, 2016, Form F, conditions 4, 5(b) and 16'],
    ['Vessel distances from 5 m to 30 m', 'SMPV(U) Rules, 2016, rule 22, Table 1'],
    ['Exemption up to 16 hours of feed within a processing plant', 'SMPV(U) Rules, 2016, rule 3'],
    ['Storage vessel: relief valve test yearly, hydraulic test within 5 years', 'SMPV(U) Rules, 2016, rules 18 and 19'],
    ['Autoclave: 6 months external, 12 months internal, 4 years hydrostatic', 'Model Factories Rules, rule 62. Check your state rules'],
    ['Major hazard thresholds: hydrogen 2 t and 50 t', 'MSIHC Rules, 1989, Schedule 3'],
    ['Spent catalyst stored for not more than 90 days', 'Hazardous and Other Wastes Rules, 2016, rule 8']];
  window.HYA = { mass, check, LIST };
  if (typeof document === 'undefined') return;
  const el = document.getElementById('h2-check'), ck = document.getElementById('h2-list'), KEY = 'pce-h2-checklist-v1', $ = (r, s) => r.querySelector(s);
  const F = (x, d) => isFinite(x) ? x.toLocaleString('en-IN', { maximumFractionDigits: d == null ? 1 : d }) : '–';
  let last = null, done = {};
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) done = o; } catch (e) { /* storage blocked */ }
  if (el) {
    const N = (id, l, v, x) => `<label class="dec-f"><span>${l}</span><input type="number" inputmode="decimal" id="${id}" value="${v}" min="0" ${x || ''}></label>`;
    el.innerHTML = `<div class="dec-card"><div class="dec-grid">${N('hn', 'Hydrogen cylinders on site, full (count each one in a bundle)', 32, 'step="1"')}${N('hvc', 'Water capacity of one cylinder (litres)', 46.7)}${N('hpc', 'Filling pressure (bar g)', 150)}${N('hnv', 'Number of buffer vessels', 1, 'step="1"')}${N('hvv', 'Water capacity of each vessel (litres, 0 if none)', 2000)}${N('hpv', 'Vessel working pressure (bar g)', 10)}${N('hq', 'Design hydrogen feed to the reactor (Nm³ an hour)', 20)}<label class="dec-f"><span>Where the hydrogen comes from</span><select id="hs"><option value="buy">Bought in cylinders, bundles or trailers</option><option value="site">Made on our site</option></select></label></div><div id="hout" aria-live="polite"></div></div>`;
    const run = () => {
      const g = id => { const v = $(el, '#' + id).value; return v === '' ? NaN : +v; }, I = { n: g('hn'), vc: g('hvc'), pc: g('hpc'), nv: g('hnv'), vv: g('hvv'), pv: g('hpv'), q: g('hq'), src: $(el, '#hs').value }, o = $(el, '#hout');
      const nums = [I.n, I.vc, I.pc, I.nv, I.vv, I.pv, I.q]; last = null;
      const err = nums.some(x => !(x >= 0)) ? 'Fill in every box with zero or a positive number.' : I.n % 1 || I.nv % 1 ? 'Enter whole numbers of cylinders and vessels.' : I.vc > 1000 ? 'This check covers cylinders up to 1,000 litres. Hydrogen tubes up to 3,000 litres can also count as cylinders, so ask PESO which licence and distances apply. Do not enter them as buffer vessels.' : I.pc > 300 || I.pv > 300 ? 'This check works up to 300 bar.' : '';
      if (err) { o.innerHTML = `<p class="dec-warn">${err}</p>`; return; }
      if (!I.nv) I.vv = 0; const C = check(I); last = { I, C };
      o.innerHTML = `<div class="dec-kpi"><div><b>${F(C.one, 2)} kg</b>in one cylinder</div><div><b>${F(C.kgC)} kg</b>in all cylinders</div><div><b>${F(C.kgV)} kg</b>in the vessels</div><div><b>${F(C.tot)} kg</b>in total</div></div>${C.R.map(r => `<p class="${r[3] ? 'dec-warn' : 'dec-note'}"><b>${r[0]}: ${r[1]}.</b> ${r[2]}</p>`).join('')}`;
    };
    el.addEventListener('input', run); run();
  }
  if (ck) {
    const all = LIST.reduce((a, g) => a + g[1].length, 0), cnt = () => LIST.reduce((a, g, i) => a + g[1].filter((x, j) => done[i + '-' + j] === 1).length, 0);
    ck.innerHTML = `<div class="dec-card"><p class="dec-p" id="hcount" role="status"></p>${LIST.map((g, i) => `<fieldset class="h2-set"><legend>${g[0]}</legend>${g[1].map((x, j) => `<label><input type="checkbox" data-k="${i}-${j}"${done[i + '-' + j] === 1 ? ' checked' : ''}><span>${x}</span></label>`).join('')}</fieldset>`).join('')}<div class="dec-btns"><button type="button" class="dec-b" id="hpdf">Download PDF</button><button type="button" class="dec-b2" id="hclr">Clear ticks</button></div></div>`;
    const show = () => { $(ck, '#hcount').textContent = `${cnt()} of ${all} done. Your ticks stay in this browser.`; }, save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* storage blocked */ } show(); };
    ck.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { if (e.target.checked) done[k] = 1; else delete done[k]; save(); } });
    ck.addEventListener('click', e => {
      if (e.target.id === 'hclr' && confirm('Clear all ticks?')) { done = {}; ck.querySelectorAll('input').forEach(i => { i.checked = false; }); save(); }
      if (e.target.id !== 'hpdf') return; const b = e.target; if (!window.PCME_XL) { alert('Download is not available on this page.'); return; }
      const S = []; if (last) { const I = last.I, C = last.C; S.push({ title: 'Hydrogen on site', head: ['Item', 'Value'], widths: [0.6, 0.4], rows: [['Cylinders', `${I.n} of ${I.vc} litres at ${I.pc} bar g`], ['Buffer vessels', I.vv > 0 ? `${I.nv} of ${I.vv} litres at ${I.pv} bar g` : 'none'], ['Hydrogen in total', F(C.tot) + ' kg']] }, { title: 'What the quantities mean', head: ['Subject', 'Result', 'Note'], widths: [0.2, 0.25, 0.55], rows: C.R.map(r => r.slice(0, 3)) }); }
      LIST.forEach((g, i) => S.push({ title: g[0], head: ['Item', 'Done', 'By', 'Date'], widths: [0.62, 0.1, 0.15, 0.13], rows: g[1].map((x, j) => [x, done[i + '-' + j] === 1 ? 'Yes' : '', '', '']) }));
      S.push({ title: 'Where the limits come from', head: ['Limit', 'Source'], widths: [0.55, 0.45], rows: LAW });
      b.disabled = true; b.textContent = 'Preparing…';
      window.PCME_XL.report({ title: 'Hydrogenator installation: approvals checklist', sub: 'India', sections: S, notes: ['Rules read in December 2026. PESO, the state factory inspectorate, the pollution control board and your licence conditions prevail.'], link: location.href.split('#')[0], cta: 'Made with a free tool on pharmacheme.in', close: 'General guide, not legal advice. Confirm every limit with the authority before you build.' }).then(() => { b.disabled = false; b.textContent = 'Download PDF'; }, x => window.PCME_XL.fail(b, x));
    });
    show();
  }
})();
