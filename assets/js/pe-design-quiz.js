/* Self-test for the process design engineer interview article */
(function () {
  'use strict';
  const root = document.getElementById('pdq');
  if (!root) return;
  const AREAS = {
    del: ['Deliverables and project stages', '#deliverables'],
    line: ['Line sizing', '#line-sizing'],
    rel: ['Relief systems', '#relief'],
    ctl: ['Control philosophy', '#control'],
    eq: ['Equipment specifications', '#equipment'],
    std: ['Codes and standards', '#standards']
  };
  const Q = [
    ['del', 'Which of these is normally a basic engineering deliverable?', ['Piping isometrics', 'Heat and material balance with process datasheets', 'Instrument hook-up drawings', 'Cable schedules'], 1, 'Basic engineering fixes the process: PFD, heat and material balance, process datasheets, P&IDs for review, control philosophy. Isometrics, hook-ups and cable schedules are detailed engineering.'],
    ['del', 'What does a cause and effect chart show?', ['Root causes of past incidents', 'Which trip initiators act on which final elements', 'The cost effect of each design change', 'The sequence of a batch'], 1, 'Rows are causes (a high-high level, a low flow, a push button), columns are effects (close a valve, stop a pump). It is the bridge between the control philosophy and the safety system logic.'],
    ['line', '50 m³/h of water in 3 inch schedule 40 pipe runs at about 2.9 m/s with about 1.0 bar per 100 m. Is it a good pump suction line?', ['Yes, that is normal for suction', 'No, it is far too fast for suction; 6 inch is needed', 'Yes, as long as the pump is above the tank', 'No, it is too slow and solids will settle'], 1, 'Suction lines are sized for low loss to protect NPSH, typically about 0.6 to 1.2 m/s. In 4 inch it is still 1.7 m/s and 0.26 bar per 100 m, fine for discharge but not suction; 6 inch gives 0.74 m/s and 0.03 bar per 100 m.'],
    ['line', 'Using the API RP 14E erosional velocity with C = 100, what is the limit for a two-phase mixture of density 50 kg/m³?', ['About 5 m/s', 'About 17 m/s', 'About 50 m/s', 'About 120 m/s'], 1, 'In SI units Ve ≈ 1.22 C / √ρm = 122 / √50 ≈ 17 m/s. Many projects design to a fraction of this.'],
    ['rel', 'What is the usual limit on non-recoverable inlet pressure loss to a pressure relief valve?', ['1 % of set pressure', '3 % of set pressure', '10 % of set pressure', '21 % of set pressure'], 1, 'API 520 Part II gives 3 % of set pressure as the normal limit, to avoid chatter. Above it, an engineering analysis is needed.'],
    ['rel', 'At 10 % overpressure, a conventional spring-loaded relief valve can tolerate built-up back pressure of about:', ['3 % of set pressure', '10 % of set pressure', '50 % of set pressure', 'Any value, as long as the outlet is open'], 1, 'About 10 % at 10 % overpressure. Above that, use a balanced bellows or pilot-operated valve and check the capacity correction.'],
    ['rel', 'What accumulation is allowed for the fire case on an ASME Section VIII Division 1 vessel?', ['10 %', '16 %', '21 %', '50 %'], 2, '10 % for a single valve, 16 % for multiple valves, 21 % for fire.'],
    ['rel', 'Under current API 521, when can tube rupture of a shell-and-tube exchanger be left out as a relief case?', ['When the tubes are stainless steel', 'When the low-pressure side’s corrected hydrotest pressure is at least the high-pressure side’s design pressure', 'When the exchanger is smaller than 10 m²', 'Never'], 1, 'This replaced the older "10/13 rule". If the low-pressure side cannot be overpressured beyond its test pressure, no relief is needed for this case.'],
    ['ctl', 'Cooling water to the jacket of a reactor with an exothermic reaction. What fail position should the control valve have?', ['Fail open', 'Fail closed', 'Fail in last position', 'It does not matter'], 0, 'On loss of air or signal the safe state is maximum cooling, so fail open. The heating valve on the same jacket would fail closed.'],
    ['ctl', 'What is split-range control?', ['Two controllers sharing one valve', 'One controller output driving two valves over different parts of its range', 'A controller with two set points', 'Measuring one variable with two transmitters'], 1, 'For example, as the output rises from 0 to 50 % the cooling valve closes from fully open to shut, and from 50 to 100 % the steam valve opens. A small dead band at the changeover stops both being open at once.'],
    ['ctl', 'A pump discharge valve is on flow control, but the suction drum level must not fall too low. Which scheme handles both?', ['Cascade', 'Ratio', 'Override with a low selector', 'Feedforward'], 2, 'Both controllers write to a low selector; the lower output wins. Normally flow control has the valve; if the level falls, the level controller takes over and throttles.'],
    ['eq', 'A common project rule for NPSH margin on a centrifugal pump is:', ['NPSHa equal to NPSHr', 'NPSHa at least NPSHr plus about 1 m (or a ratio such as 1.1 to 1.3)', 'NPSHa at least 10 m', 'NPSHr plus 0.1 m'], 1, 'NPSHr is defined at 3 % head drop, so some cavitation already exists at NPSHa = NPSHr. Projects add a margin of about 1 m or a ratio; Hydraulic Institute guidance asks for more in some services.'],
    ['eq', 'Which standard covers welded atmospheric storage tanks up to about 17 kPa(g)?', ['API 610', 'API 620', 'API 650', 'ASME B31.3'], 2, 'API 650. API 620 covers large field-erected tanks at higher internal pressure, up to about 103 kPa(g) (15 psig). Venting is to API 2000.'],
    ['std', 'Process piping inside a plant is designed to:', ['ASME B31.1', 'ASME B31.3', 'ASME B31.4', 'API 5L'], 1, 'B31.3 is process piping. B31.1 is power piping, B31.4 liquid pipelines; API 5L is a line pipe material specification.'],
    ['std', 'The standard hydrotest pressure for an ASME Section VIII Division 1 vessel is:', ['1.1 × MAWP', '1.3 × MAWP × stress ratio', '1.5 × design pressure', '2 × operating pressure'], 1, 'Since the 1999 addenda, 1.3 × MAWP × the ratio of allowable stress at test to design temperature. B31.3 piping uses 1.5 × design pressure × the stress ratio.']
  ];
  // spread the right answers across positions (fixed order, so the page reads the same every time)
  Q.forEach((q, i) => { const n = q[2].length, r = (i * 3 + 1) % n; q[2] = q[2].slice(r).concat(q[2].slice(0, r)); q[3] = (q[3] - r + n) % n; });
  const ans = new Array(Q.length).fill(null);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  root.innerHTML = Q.map((q, i) =>
    '<fieldset class="pdq-q" id="pdq-' + i + '"><legend><span>' + (i + 1) + '.</span> ' + esc(q[1]) + ' <small>' + esc(AREAS[q[0]][0]) + '</small></legend>' +
    q[2].map((o, j) => '<label><input type="radio" name="pdq' + i + '" value="' + j + '"> ' + esc(o) + '</label>').join('') +
    '<button type="button" class="pdq-chk" data-chk="' + i + '" disabled>Check answer</button><p class="pdq-fb" role="status" tabindex="-1" hidden></p></fieldset>').join('') +
    '<div class="pdq-end"><p class="pdq-prog" id="pdq-prog">0 of ' + Q.length + ' answered</p><button type="button" class="btn btn-outline" id="pdq-reset">Start again</button></div><div id="pdq-res" class="pdq-res" hidden aria-live="polite"></div>';
  // choosing an option (mouse or arrow keys) only selects it; "Check answer" commits
  root.addEventListener('change', e => {
    const m = e.target.name && e.target.name.match(/^pdq(\d+)$/); if (!m) return;
    const b = root.querySelector('[data-chk="' + m[1] + '"]'); if (b) b.disabled = false;
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-chk]'); if (!b) return;
    const i = +b.dataset.chk, sel = root.querySelector('input[name="pdq' + i + '"]:checked'); if (!sel || ans[i] != null) return;
    ans[i] = +sel.value; b.hidden = true;
    const fs = root.querySelector('#pdq-' + i), ok = ans[i] === Q[i][3];
    fs.classList.add(ok ? 'ok' : 'no');
    fs.querySelectorAll('input').forEach(x => { x.disabled = true; if (+x.value === Q[i][3]) x.parentNode.classList.add('right'); });
    const fb = fs.querySelector('.pdq-fb'); fb.hidden = false; fb.innerHTML = '<b>' + (ok ? 'Right.' : 'Not quite.') + '</b> ' + esc(Q[i][4]); fb.focus();
    update();
  });
  root.querySelector('#pdq-reset').addEventListener('click', () => {
    ans.fill(null);
    root.querySelectorAll('.pdq-q').forEach(fs => { fs.classList.remove('ok', 'no'); fs.querySelector('.pdq-fb').hidden = true; const cb = fs.querySelector('.pdq-chk'); cb.hidden = false; cb.disabled = true; fs.querySelectorAll('input').forEach(x => { x.disabled = false; x.checked = false; x.parentNode.classList.remove('right'); }); });
    update(); root.querySelector('#pdq-0 input').focus();
  });
  function update() {
    const n = ans.filter(a => a != null).length;
    root.querySelector('#pdq-prog').textContent = n + ' of ' + Q.length + ' answered';
    const res = root.querySelector('#pdq-res');
    if (n < Q.length) { res.hidden = true; return; }
    const by = {};
    Q.forEach((q, i) => { const a = by[q[0]] = by[q[0]] || [0, 0]; a[1]++; if (ans[i] === q[3]) a[0]++; });
    const tot = Q.filter((q, i) => ans[i] === q[3]).length;
    res.hidden = false;
    res.innerHTML = '<p class="pdq-score">' + tot + ' out of ' + Q.length + '</p><table class="art-table"><thead><tr><th>Area</th><th>Score</th><th>Read again</th></tr></thead><tbody>' +
      Object.keys(AREAS).map(k => { const a = by[k]; return '<tr><td>' + AREAS[k][0] + '</td><td>' + a[0] + ' / ' + a[1] + '</td><td>' + (a[0] < a[1] ? '<a href="' + AREAS[k][1] + '">' + AREAS[k][0] + '</a>' : 'Good') + '</td></tr>'; }).join('') +
      '</tbody></table>';
  }
})();
