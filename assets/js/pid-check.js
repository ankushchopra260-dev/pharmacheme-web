/* PharmaChemE P&ID rule checker. Pure function over the drawing tool's document:
   items [{id, sym, tag, name}], lines [{id, a, b, svc, no, size, valves:[{id, k, t, tag, fail}]}], inst [{id, k, tag, on, t, set}], tb {dwgno, rev}.
   Lines run a -> b in the flow direction. Rule IDs match /design-tools/pid/rules/. */
(function (root) {
  'use strict';
  const BLOCK = ['ball', 'gate', 'butterfly', 'plug', 'globe', 'diaphragm', 'needle'];   // manual valves that can isolate
  const SHUT = BLOCK.concat(['onoff', 'solenoid', 'cv', 'prv', 'check']);   // anything that can close a line
  const AUTO_V = ['cv', 'onoff', 'solenoid'];
  const CLOSED = ['vessel', 'hdrum', 'reactor', 'semibatch', 'cstr', 'autoclave', 'jvessel', 'crystallizer', 'anfd', 'column', 'pcolumn'];
  const TANKS = ['tank'];
  const HOLD = ['tank', 'sump', 'vessel', 'hdrum', 'reactor', 'semibatch', 'cstr', 'autoclave', 'jvessel', 'crystallizer', 'decanter'];
  const REACT = ['reactor', 'semibatch', 'cstr', 'autoclave', 'jvessel'];
  const PROCESS_EQ = ['tank', 'vessel', 'hdrum', 'reactor', 'semibatch', 'cstr', 'autoclave', 'jvessel', 'crystallizer', 'anfd', 'column', 'pcolumn', 'decanter', 'centrifuge', 'rcvd', 'extractor', 'scrubber'];
  const UTIL_IN = ['N2', 'H2', 'IA', 'PA', 'PW', 'DMW', 'RW'];
  const NO_ISO = ['PV', 'VNT', 'SLD'];
  const LEVEL = ['LT', 'LG', 'LI', 'LIC', 'WT'], TEMP = ['TE', 'TT', 'TI', 'TIC', 'TW'], PRESS = ['PI', 'PT', 'PIC'], RELIEF = ['PSV', 'RD'];
  const NOTAG = ['opc', 'junction', 'header', 'user'];
  const HEATED = REACT.concat(['crystallizer', 'anfd', 'rcvd', 'traydryer', 'fbd', 'column', 'pcolumn', 'hxn', 'phe', 'cond', 'reboiler', 'ffe', 'atfe']);   // may appear on a utility sheet only as a heating or cooling user

  const RULES = {
    TG1: 'Every equipment item has a tag', TG2: 'Tags are unique', TG3: 'Every line has a line number', TG4: 'Line sizes are shown',
    TG5: 'Off-page connectors name where the line goes', TG6: 'The title block carries a drawing number and revision', IN1: 'Instrument letters match the instrument',
    IN2: 'Every controller has a final element in its loop', PU1: 'Check valve on the pump discharge', PU2: 'Block valve on the pump discharge', PU3: 'Block valve on the pump suction',
    PU4: 'Strainer on the pump suction', PU5: 'Pressure gauge on the pump discharge', PU6: 'Relief valve on a positive displacement pump', PU7: 'Dry-run protection from the source vessel',
    VA1: 'Block valves either side of a control valve', VA2: 'Fail position on every automatic valve', VA3: 'Check valve and block valve where a utility enters the process',
    VA4: 'Isolation valve on every line to a vessel or reactor', VE1: 'Overpressure protection on every closed vessel', VE2: 'Pressure and vacuum protection on tanks',
    VE3: 'Level indication on every vessel that holds liquid', VE4: 'Temperature measurement on every reactor', VE5: 'Pressure measurement on reactors and closed vessels',
    VE6: 'Independent high level on a tank filled by a pump', RE1: 'Set pressure written beside every relief device', UT1: 'Steam trap on condensate from a steam user'
  };

  function check(doc, ctx) {
    ctx = ctx || {};
    const items = doc.items || [], lines = doc.lines || [], inst = doc.inst || [];
    const I = {}; items.forEach(i => { I[i.id] = i; });
    const out = [], add = (lvl, id, text, ref) => out.push({ lvl, id, title: RULES[id], text, ref });
    const eqName = it => (ctx.EQ && ctx.EQ[it.sym] && ctx.EQ[it.sym].n) || it.sym;
    const nm = it => it ? (it.tag || it.name || (it.sym === 'junction' ? 'a tee' : 'the ' + eqName(it).replace(/ \(.*\)/, '').split(' / ')[0].toLowerCase())) : 'an item';
    const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
    const lnName = ln => 'line ' + (ln.no || '(no number)'), LnName = ln => cap(lnName(ln));
    const vs = ln => (ln.valves || []).slice().sort((a, b) => a.t - b.t);
    const instOnLine = ln => inst.filter(q => q.on === ln.id);
    const instOnItem = it => inst.filter(q => q.on === it.id);
    const linesAt = it => lines.filter(l => l.a === it.id || l.b === it.id);
    const outOf = id => lines.filter(l => l.a === id), into = id => lines.filter(l => l.b === id);
    const isJ = it => it && it.sym === 'junction';
    // walk downstream from position t on line ln: does every path reach `pred` before the next real item?
    function down(ln, t, pred, depth) {
      depth = depth || 0;
      for (const v of vs(ln)) if (v.t > t && pred({ v, ln })) return true;
      for (const q of instOnLine(ln)) if ((q.t == null ? .5 : q.t) > t && pred({ q, ln })) return true;
      const b = I[ln.b]; if (!isJ(b) || depth > 4) return false;
      if (into(b.id).length > 1) return false;   // a header that other lines join: the item must be on this branch
      const nx = outOf(b.id).filter(l => l !== ln); if (!nx.length) return false;
      return nx.every(l => down(l, -1, pred, depth + 1));
    }
    function up(ln, t, pred, depth) {
      depth = depth || 0;
      for (const v of vs(ln)) if (v.t < t && pred({ v, ln })) return true;
      for (const q of instOnLine(ln)) if ((q.t == null ? .5 : q.t) < t && pred({ q, ln })) return true;
      const a = I[ln.a]; if (!isJ(a) || depth > 4) return false;
      if (outOf(a.id).length > 1) return false;   // a header that feeds other lines too: the item must be on this branch
      const pv = into(a.id).filter(l => l !== ln); if (!pv.length) return false;
      return pv.every(l => up(l, 2, pred, depth + 1));
    }
    function source(ln, depth) {   // first real item upstream of a line
      depth = depth || 0; const a = I[ln.a]; if (!isJ(a)) return a; if (depth > 4) return null;
      const pv = into(a.id); return pv.length ? source(pv[0], depth + 1) : null;
    }
    function dest(ln, depth) {
      depth = depth || 0; const b = I[ln.b]; if (!isJ(b)) return b; if (depth > 4) return null;
      const nx = outOf(b.id); return nx.length ? dest(nx[0], depth + 1) : null;
    }
    const vK = ks => x => x.v && ks.includes(x.v.k), qK = ks => x => x.q && ks.includes(x.q.k);

    // ---- tags ----
    items.forEach(it => { if (!NOTAG.includes(it.sym) && !String(it.tag || '').trim()) add('note', 'TG1', cap(it.name || eqName(it)) + ' has no tag.', { k: 'item', id: it.id }); });
    const seen = {};
    const reg = (tag, ref) => { const t = String(tag || '').trim().toUpperCase(); if (!t) return; (seen[t] = seen[t] || []).push(ref); };
    items.forEach(it => { if (!NOTAG.includes(it.sym)) reg(it.tag, { k: 'item', id: it.id }); });
    lines.forEach(l => (l.valves || []).forEach(v => reg(v.tag, { k: 'valve', id: v.id, line: l.id })));
    inst.forEach(q => reg(q.tag, { k: 'inst', id: q.id }));
    Object.keys(seen).forEach(t => { if (seen[t].length > 1) add('warn', 'TG2', 'Tag ' + t + ' is used ' + seen[t].length + ' times.', seen[t][1]); });
    if (!ctx.pfd) {
      lines.forEach(l => { if (!String(l.no || '').trim()) add('warn', 'TG3', 'A line from ' + nm(I[l.a]) + ' to ' + nm(I[l.b]) + ' has no line number.', { k: 'line', id: l.id }); });
      const noSize = lines.filter(l => !l.size && l.svc !== 'SLD');
      if (noSize.length) add('note', 'TG4', noSize.length + ' line' + (noSize.length > 1 ? 's have' : ' has') + ' no size, for example ' + lnName(noSize[0]) + '.', { k: 'line', id: noSize[0].id });
    }
    items.forEach(it => { if (it.sym === 'opc' && (!String(it.name || '').trim() || /^from \/ to$/i.test(it.name.trim()))) add('note', 'TG5', 'An off-page connector has no name. Write the stream and where it goes or comes from.', { k: 'item', id: it.id }); });
    const tb = doc.tb || {};
    if (!String(tb.dwgno || '').trim()) add('note', 'TG6', 'The title block has no drawing number.', null);

    if (ctx.pfd) return sortOut(out);

    // ---- instruments ----
    inst.forEach(q => {
      const m = /^([A-Z]+)-/.exec(String(q.tag || '').toUpperCase());
      const eqv = t => t.replace(/^([A-Z])G$/, '$1I');   // PG = PI, TG = TI, LG = LI
      if (m && m[1] !== q.k && eqv(m[1]) !== eqv(q.k)) add('warn', 'IN1', 'Instrument ' + q.tag + ' is drawn as a ' + (ctx.INST && ctx.INST[q.k] || q.k).toLowerCase() + ' (' + q.k + '), but its letters say ' + m[1] + '.', { k: 'inst', id: q.id });
    });
    const num = t => { const m = /-(\d+)/.exec(String(t || '')); return m ? m[1] : null; };
    inst.filter(q => /IC$/.test(q.k)).forEach(q => {
      const n = num(q.tag); if (!n) return;
      const fe = lines.some(l => (l.valves || []).some(v => ['cv', 'onoff', 'prv', 'solenoid'].includes(v.k) && num(v.tag) === n && String(v.tag || '').toUpperCase()[0] === q.k[0])) || inst.some(o => o !== q && /^[A-Z]V$|^[A-Z]CV$/.test(o.k) && num(o.tag) === n);
      const sigs = doc.sigs || [], finals = new Set(); lines.forEach(l => (l.valves || []).forEach(v => { if (['cv', 'onoff', 'prv', 'solenoid'].includes(v.k)) finals.add('v:' + v.id); })); const viaSig = sigs.some(g => g.a === 'q:' + q.id && (finals.has(g.b) || (g.b[0] === 'q' && inst.some(o => 'q:' + o.id === g.b && /IC$/.test(o.k)))));
      if (!fe && !viaSig) add('note', 'IN2', q.tag + ' has no control valve with loop number ' + n + ' (for example ' + q.k[0] + 'V-' + n + ' or ' + q.k[0] + 'CV-' + n + '). A controller needs a final element.', { k: 'inst', id: q.id });
    });

    // ---- pumps ----
    lines.forEach(ln => vs(ln).forEach(v => {
      if (!['pump', 'gear', 'aodd'].includes(v.k)) return;
      const who = 'Pump ' + (v.tag || 'on ' + lnName(ln)), ref = { k: 'valve', id: v.id, line: ln.id };
      if (v.k === 'pump' && !down(ln, v.t, vK(['check']))) add('warn', 'PU1', who + ' has no check valve on its own discharge line.', ref);
      if (!down(ln, v.t, vK(BLOCK))) add('warn', 'PU2', who + ' has no manual block valve on its own discharge line.', ref);
      if (!up(ln, v.t, vK(BLOCK))) add('warn', 'PU3', who + ' has no manual block valve on its own suction line.', ref);
      if (v.k !== 'aodd' && ln.svc !== 'SLR' && !up(ln, v.t, vK(['strainer', 'filter']))) add('note', 'PU4', who + ' has no strainer on its suction. Leave it out only for clean, filtered liquid. (Lines are read in the flow direction; use Reverse flow direction if a line was drawn the wrong way.)', ref);
      if (!down(ln, v.t, qK(PRESS))) add('warn', 'PU5', who + ' has no pressure gauge or transmitter on its discharge.', ref);
      if (v.k === 'gear' && !down(ln, v.t, qK(RELIEF))) add('warn', 'PU6', who + ' is a positive displacement pump with no relief valve on its discharge.', ref);
      if (v.k === 'aodd') add('note', 'PU6', who + ' is an air-operated diaphragm pump: show the air pressure regulator and confirm its setting is below the design pressure of the delivery side.', ref);
      const src = source(ln);
      if (src && HOLD.includes(src.sym) && !instOnItem(src).some(q => ['LT', 'LIC', 'LSL', 'WT'].includes(q.k))) add('note', 'PU7', who + ' takes liquid from ' + nm(src) + ', which has no low-level measurement to stop the pump running dry.', ref);
    }));

    // ---- valves ----
    lines.forEach(ln => vs(ln).forEach(v => {
      const ref = { k: 'valve', id: v.id, line: ln.id }, who = (v.tag || 'The ' + (v.k === 'cv' ? 'control' : 'automatic') + ' valve') + ' on ' + lnName(ln);
      if (v.k === 'cv' && (!up(ln, v.t, vK(BLOCK)) || !down(ln, v.t, vK(BLOCK)))) add('warn', 'VA1', who + ' has no block valve on ' + (!up(ln, v.t, vK(BLOCK)) ? 'its upstream side' : 'its downstream side') + '.', ref);
      if (AUTO_V.includes(v.k) && !v.fail) add('warn', 'VA2', who + ' has no fail position (FC, FO or FL).', ref);
    }));
    lines.forEach(ln => {
      if (!UTIL_IN.includes(ln.svc)) return; const d = dest(ln); if (!d || !PROCESS_EQ.includes(d.sym)) return;
      const ok = up(ln, 2, vK(['check'])), blk = up(ln, 2, vK(BLOCK));
      if (!ok || !blk) add('warn', 'VA3', 'The ' + ln.svc + ' line into ' + nm(d) + ' has no ' + (!ok ? 'check valve' : 'block valve') + ' on its own branch. Utility connections to process need both, to reduce the chance of process fluid flowing back into the utility header.', { k: 'line', id: ln.id });
    });
    const procLine = ln => !ctx.SVC || !ctx.SVC[ln.svc] || !!ctx.SVC[ln.svc].pfd;
    const va4 = {};
    const utilUser = it => HEATED.includes(it.sym) && linesAt(it).length && !linesAt(it).some(procLine);
    items.filter(it => PROCESS_EQ.includes(it.sym) && !utilUser(it)).forEach(it => linesAt(it).forEach(ln => {
      if (NO_ISO.includes(ln.svc) || va4[ln.id]) return;
      if (instOnLine(ln).some(q => RELIEF.includes(q.k)) && !vs(ln).length) return;   // a relief line: it must not be isolated
      const at = ln.a === it.id ? 'start' : 'end', any = vs(ln).some(v => BLOCK.includes(v.k)) || (at === 'start' ? down(ln, -1, vK(BLOCK)) : up(ln, 2, vK(BLOCK)));
      if (!any) { va4[ln.id] = 1; add('note', 'VA4', LnName(ln) + ' at ' + nm(it) + ' has no isolation valve. That is right only for a free-draining, vent or relief line that must never be closed.', { k: 'line', id: ln.id }); }
    }));

    // ---- vessels ----
    // a vent is open only if no path from the vessel through tees passes anything other than a flame arrester or breather
    const ventClear = (ln, from, seen) => { if (seen.has(ln.id)) return true; seen.add(ln.id);
      if (vs(ln).some(v => !['flamearr', 'breather'].includes(v.k))) return false;
      const far = I[ln.a === from ? ln.b : ln.a]; if (!isJ(far)) return true;
      return lines.filter(l => l !== ln && (l.a === far.id || l.b === far.id)).every(l => ventClear(l, far.id, seen)); };
    const openVent = (ln, it) => ln.svc === 'VNT' && ventClear(ln, it ? it.id : ln.a, new Set());
    // relief on a connected line counts only if nothing that can close sits between the vessel and the device
    const lineRelief = (ln, it, kinds) => instOnLine(ln).some(q => { if (!kinds.includes(q.k)) return false; const t = q.t == null ? .5 : q.t;
      return !vs(ln).some(v => (SHUT.includes(v.k) || ['pump', 'gear', 'aodd'].includes(v.k)) && (ln.a === it.id ? v.t < t : v.t > t)); });
    const breather = it => linesAt(it).some(ln => vs(ln).some(v => v.k === 'breather') && !vs(ln).some(v => SHUT.includes(v.k)));
    const overP = it => instOnItem(it).some(q => RELIEF.includes(q.k)) || linesAt(it).some(ln => openVent(ln, it) || lineRelief(ln, it, RELIEF)) || breather(it);
    const vacP = it => instOnItem(it).some(q => q.k === 'VB') || linesAt(it).some(ln => openVent(ln, it) || lineRelief(ln, it, ['VB']));
    const tankOK = it => breather(it) || linesAt(it).some(ln => openVent(ln, it)) || (overP(it) && vacP(it));
    items.forEach(it => {
      const ref = { k: 'item', id: it.id }, ls = linesAt(it);
      if (utilUser(it)) return;   // drawn only as a heating or cooling user: its process details belong on its own sheet
      if (CLOSED.includes(it.sym) && !overP(it)) add('warn', 'VE1', cap(nm(it)) + ' has no relief device (PSV or rupture disc) and no open vent that cannot be closed.', ref);
      if (TANKS.includes(it.sym) && !tankOK(it)) add('warn', 'VE2', cap(nm(it)) + ' has no breather valve or open vent, and no pressure relief with a vacuum breaker.', ref);
      if (HOLD.includes(it.sym) && !instOnItem(it).some(q => LEVEL.includes(q.k))) add('warn', 'VE3', cap(nm(it)) + ' has no level gauge, level transmitter or load cells. A level switch alone is an alarm or trip, not an indication.', ref);
      if (REACT.includes(it.sym) && !instOnItem(it).some(q => TEMP.includes(q.k))) add('warn', 'VE4', cap(nm(it)) + ' has no temperature measurement.', ref);
      if ((REACT.includes(it.sym) || ['vessel', 'hdrum'].includes(it.sym)) && !instOnItem(it).some(q => PRESS.includes(q.k)) && !linesAt(it).some(ln => instOnLine(ln).some(q => PRESS.includes(q.k)) && !vs(ln).some(v => BLOCK.includes(v.k))))
        add('note', 'VE5', cap(nm(it)) + ' has no pressure measurement.', ref);
      if (TANKS.concat(['vessel', 'hdrum']).includes(it.sym) && into(it.id).some(ln => up(ln, 2, vK(['pump', 'gear', 'aodd']))) && !instOnItem(it).some(q => q.k === 'LSH'))
        add('warn', 'VE6', cap(nm(it)) + ' is filled by a pump but has no independent high-level switch (LSH) to stop overfilling.', ref);
    });

    // ---- relief and utilities ----
    inst.filter(q => RELIEF.includes(q.k)).forEach(q => { if (!String(q.set || '').trim()) add('warn', 'RE1', (q.tag || q.k) + ' has no set pressure written beside it.', { k: 'inst', id: q.id }); });
    items.forEach(it => {
      if (!into(it.id).some(ln => ln.svc === 'STM')) return;
      outOf(it.id).filter(ln => ln.svc === 'CND').forEach(ln => { if (!down(ln, -1, vK(['trap']))) add('warn', 'UT1', 'The condensate line from ' + nm(it) + ' has no steam trap.', { k: 'line', id: ln.id }); });
    });
    return sortOut(out);
  }
  function sortOut(out) { const o = { bad: 0, warn: 1, note: 2 }; return out.sort((a, b) => o[a.lvl] - o[b.lvl] || a.id.localeCompare(b.id)); }
  const api = { check, RULES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PCE_PIDCHECK = api;
})(typeof window !== 'undefined' ? window : this);
