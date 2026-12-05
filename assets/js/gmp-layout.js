/* Final API area layout builder with GMP checks (PharmaChemE). Engine: window.PCE_LAYOUT. */
(function () {
  'use strict';
  const GR = { U: 0, CNC: 1, D: 2 };
  const GN = { U: 'Unclassified', CNC: 'Controlled, not classified (CNC)', D: 'Grade D / ISO 8' };
  const GS = { U: 'U', CNC: 'CNC', D: 'D' };
  // role: out = unclassified entry corridor; pal = people airlock / change; mal = material airlock; ral = room airlock (people and material)
  const TYPES = {
    corr_u: { n: 'Unclassified corridor', g: 'U', p: 0, ach: 0, role: 'out' },
    change1: { n: 'Primary change room', g: 'CNC', p: 10, ach: 10, role: 'pal' },
    change2: { n: 'Secondary change room', g: 'D', p: 20, ach: 20, role: 'pal' },
    pal: { n: 'Personnel airlock (PAL)', g: 'D', p: 20, ach: 20, role: 'pal' },
    mal: { n: 'Material airlock (MAL)', g: 'D', p: 20, ach: 20, role: 'mal' },
    ral: { n: 'Room airlock (people and material)', g: 'D', p: 45, ach: 20, role: 'ral' },
    corr_c: { n: 'Clean corridor', g: 'D', p: 30, ach: 20, role: 'corr' },
    process: { n: 'Process room', g: 'D', p: 45, ach: 20, role: 'proc' },
    pack: { n: 'Packing room', g: 'D', p: 45, ach: 20, role: 'proc' },
    wash: { n: 'Equipment wash room', g: 'D', p: 30, ach: 20, role: 'wash' },
    store: { n: 'Quarantine / staging', g: 'D', p: 30, ach: 15, role: 'store' },
    tech: { n: 'Technical area', g: 'U', p: 0, ach: 0, role: 'tech' },
    other: { n: 'Other room', g: 'CNC', p: 15, ach: 10, role: 'other' }
  };
  const TRANSFER = { closed: 'Closed (split valve, contained liner, vacuum transfer)', open: 'Open (scoop, open drum or bag tipping)' };
  const eps = 1e-6;

  // ---------- geometry ----------
  function shared(a, b) {   // shared wall segment between two rooms, or null
    let seg = null;
    if (Math.abs(a.x + a.w - b.x) < eps || Math.abs(b.x + b.w - a.x) < eps) {
      const x = Math.abs(a.x + a.w - b.x) < eps ? b.x : a.x, y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
      if (y1 - y0 >= 1 - eps) seg = { x0: x, y0, x1: x, y1, v: true };
    }
    if (!seg && (Math.abs(a.y + a.h - b.y) < eps || Math.abs(b.y + b.h - a.y) < eps)) {
      const y = Math.abs(a.y + a.h - b.y) < eps ? b.y : a.y, x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w);
      if (x1 - x0 >= 1 - eps) seg = { x0, y0: y, x1, y1: y, v: false };
    }
    return seg;
  }
  const overlap = (a, b) => a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.y < b.y + b.h - eps && b.y < a.y + a.h - eps;
  const doorPt = s => ({ x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2 });

  // ---------- analysis ----------
  function analyse(S) {
    const R = {}; S.rooms.forEach(r => { R[r.id] = r; });
    const role = r => TYPES[r.type].role;
    const air = r => ['pal', 'mal', 'ral'].includes(role(r));
    const doors = [], badDoors = [];
    S.doors.forEach(([a, b]) => { if (!R[a] || !R[b]) return; const s = shared(R[a], R[b]); if (s) doors.push({ a: R[a], b: R[b], s }); else badDoors.push([R[a], R[b]]); });
    const nb = {}; S.rooms.forEach(r => { nb[r.id] = []; }); doors.forEach(d => { nb[d.a.id].push(d); nb[d.b.id].push(d); });
    const other = (d, r) => d.a === r ? d.b : d.a;
    // exposure from the process route: open charging exposes the step's room, and the room it came from (open discharge)
    const exp = {}, closedOnly = {};
    const mark = (id, open) => { exp[id] = exp[id] || open; closedOnly[id] = (closedOnly[id] !== false) && !open; };
    S.steps.forEach((st, i) => { if (!R[st.room]) return; mark(st.room, st.tIn === 'open' || !st.eqClosed); const pv = i ? S.steps[i - 1].room : null; if (pv && R[pv] && pv !== st.room && st.tIn === 'open') mark(pv, true); });
    S.rooms.forEach(r => { if (r.openSample) mark(r.id, true); });
    // routes: people must pass a change room or PAL, materials a MAL, before entering any controlled or classified room
    function bfs(skip, gate) {
      const prev = {}, seen = {}, q = [], key = (r, f) => r.id + (f ? '+' : '-');
      S.rooms.filter(r => role(r) === 'out').forEach(r => { seen[key(r, 0)] = 1; q.push([r, 0]); });
      while (q.length) { const [r, f] = q.shift(); nb[r.id].forEach(d => { const o = other(d, r); if (skip(o)) return; if (o.grade !== 'U' && !f && !gate(o)) return; const nf = f || gate(o) ? 1 : 0, k = key(o, nf); if (seen[k]) return; seen[k] = 1; prev[k] = { k: key(r, f), r, d }; q.push([o, nf]); }); }
      const reach = {}; S.rooms.forEach(r => { if (seen[key(r, 1)]) reach[r.id] = key(r, 1); else if (seen[key(r, 0)] && r.grade === 'U') reach[r.id] = key(r, 0); });
      return { reach, prev };
    }
    const people = bfs(o => role(o) === 'mal', o => role(o) === 'pal'), material = bfs(o => role(o) === 'pal', o => role(o) === 'mal');
    // route drawn door to door along each room's long axis (offset o keeps people and material lines apart)
    function path(G, r, o) {
      let k = G.reach[r.id]; if (!k) return null;
      const chain = []; let c = r; while (G.prev[k]) { const p = G.prev[k]; chain.unshift({ room: c, door: doorPt(p.d.s) }); c = p.r; k = p.k; }
      if (!chain.length) return null;
      const mid = (q, pt) => q.w >= q.h ? { x: Math.min(Math.max(pt.x + o, q.x + 0.3), q.x + q.w - 0.3), y: q.y + q.h / 2 + o } : { x: q.x + q.w / 2 + o, y: Math.min(Math.max(pt.y + o, q.y + 0.3), q.y + q.h - 0.3) };
      const pts = [chain[0].door];
      chain.forEach((kk, i) => { const q = kk.room, nx = chain[i + 1]; pts.push(mid(q, kk.door)); if (nx) { pts.push(mid(q, nx.door)); pts.push(nx.door); } else pts.push({ x: q.x + q.w / 2 + o, y: q.y + q.h / 2 + o }); });
      return pts;
    }
    const issues = [];   // [level, text]  level: bad | warn | ok | info
    const add = (l, t) => issues.push([l, t]);
    const procs = S.rooms.filter(r => role(r) === 'proc');
    if (!S.rooms.some(r => role(r) === 'out')) add('bad', 'Add an unclassified corridor: it is where people and materials enter the block, and the starting point for the flow checks.');
    if (!procs.length) add('bad', 'Add at least one process or packing room.');
    if (!S.rooms.some(r => r.type === 'change1' || r.type === 'change2')) add('warn', 'No change room. People should change into area clothing before entering the controlled area.');
    if (!S.rooms.some(r => role(r) === 'mal')) add('warn', 'No material airlock (MAL). Materials should enter through an airlock, not through the people route.');
    if (procs.length && !S.rooms.some(r => role(r) === 'wash')) add('warn', 'No equipment wash room. Parts of mills, sifters and blender bins need a cleaning area with its own drain inside the block.');
    if (procs.length && !S.rooms.some(r => role(r) === 'store')) add('warn', 'No quarantine or staging room for packed drums awaiting release.');
    badDoors.forEach(([a, b]) => add('warn', 'The door between ' + a.name + ' and ' + b.name + ' is no longer on a shared wall and is ignored.'));
    // airlock type from the pressures of the rooms it opens to
    function lockType(a) { const ps = nb[a.id].map(d => other(d, a).p); if (ps.length < 2) return null; if (a.p >= Math.max(...ps) + 5) return 'bubble'; if (a.p <= Math.min(...ps) - 5) return 'sink'; return 'cascade'; }
    const doneLock = {};
    doors.forEach(d => {
      const [lo, hi] = GR[d.a.grade] <= GR[d.b.grade] ? [d.a, d.b] : [d.b, d.a];
      if (lo.grade === 'U' && hi.grade !== 'U' && !air(hi)) add(hi.grade === 'D' ? 'bad' : 'warn', 'Direct door from ' + lo.name + ' (unclassified) into ' + hi.name + '. Entry into a controlled or classified area should be through a change room or airlock.');
      else if (lo.grade !== hi.grade && !air(lo) && !air(hi)) add('warn', lo.name + ' and ' + hi.name + ' are different grades with no airlock between them.');
      const cont = d.a.contain ? d.a : d.b.contain ? d.b : null;
      if (cont) {
        const o = other(d, cont);
        if (o.contain) return;
        if (air(o)) {
          if (!doneLock[o.id]) { doneLock[o.id] = 1; const t = lockType(o);
            if (t === 'cascade') add('warn', o.name + ' sits between ' + cont.name + ' (potent API) and the rest of the block as a cascade airlock, so air can pass from one side to the other. Make it a bubble (at least 5 Pa above both sides) or a sink (at least 5 Pa below both sides).'); }
        } else {
          add('warn', cont.name + ' (potent API) opens straight onto ' + o.name + '. Put a bubble or sink airlock between them, so air cannot pass directly between the potent room and the corridor.');
          if (!(o.p - cont.p >= 5)) add('warn', cont.name + ' is not at lower pressure than ' + o.name + ' (' + cont.p + ' vs ' + o.p + ' Pa), so dust can leave the potent room.');
        }
        return;
      }
      if (lo.grade !== hi.grade) {
        const dp = hi.p - lo.p;
        if (dp < 10) add(dp < 0 ? 'bad' : 'warn', 'Pressure across the door from ' + hi.name + ' to ' + lo.name + ' is ' + dp + ' Pa. Between different grades aim for 10 to 15 Pa, with the cleaner room higher.');
        else if (dp > 30) add('info', 'The pressure difference between ' + hi.name + ' and ' + lo.name + ' is ' + dp + ' Pa. Above about 30 Pa doors become hard to open and whistle; check the cascade.');
      } else {
        const ea = exp[d.a.id] && !exp[d.b.id] ? d.a : exp[d.b.id] && !exp[d.a.id] ? d.b : null;
        if (ea) { const o = other(d, ea), dp = ea.p - o.p;
          if (Math.abs(dp) < 5) add('warn', 'There is less than 5 Pa between ' + ea.name + ', where the API is open, and ' + o.name + ', so air can flow either way. Keep the room at least 5 Pa above (product protection) or below with an airlock (dust containment), chosen by risk assessment.');
          else if (dp < 0 && !air(o)) add('warn', ea.name + ' is below ' + o.name + ' to hold dust in, but there is no airlock between them, so corridor air flows into the room where the API is open.'); }
      }
    });
    // room rules
    S.rooms.forEach(r => {
      if (role(r) === 'out' || role(r) === 'tech') return;
      if (!nb[r.id].length) add('warn', r.name + ' has no door.');
      if (r.grade === 'D' && r.ach < 15) add('warn', r.name + ': ' + r.ach + ' air changes per hour is low for Grade D / ISO 8. Designs usually start from 15 to 25 and are proven by a recovery test.');
      if (r.grade !== 'U' && r.p <= 0) add('warn', r.name + ' is a controlled room but not above the unclassified area pressure.');
      if (exp[r.id]) {
        if (r.grade === 'U') add('bad', 'The API is open to the air in ' + r.name + ', which is unclassified. Exposed final API needs a controlled room with filtered air.');
        else if (r.grade === 'CNC') add('warn', 'The API is open to the air in ' + r.name + ' (CNC). Most sites use Grade D / ISO 8 where the final API is exposed.');
        if (r.contain) add('warn', 'Potent API handled open in ' + r.name + '. Open handling relies on protective equipment; use isolators or closed transfer where the exposure band calls for it.');
      }
    });
    procs.forEach(r => {
      if (!exp[r.id] && closedOnly[r.id] && r.grade === 'D') add('info', 'Every transfer and item of equipment in ' + r.name + ' is closed. A justified risk assessment may allow a lower grade for this room.');
      if (!people.reach[r.id]) add('bad', 'People cannot reach ' + r.name + ' from the unclassified corridor by a route that passes a change room or personnel airlock.');
      if (!material.reach[r.id]) add('bad', 'Materials cannot reach ' + r.name + ' from the unclassified corridor by a route that passes a material airlock.');
    });
    // route rules
    S.steps.forEach((st, i) => {
      const r = R[st.room];
      if (!r) { add('warn', 'Step ' + (i + 1) + ' (' + st.name + ') is not assigned to a room.'); return; }
      if (role(r) !== 'proc') add('warn', 'Step ' + (i + 1) + ' (' + st.name + ') is in ' + r.name + ', which is not a process or packing room.');
      const prev = i ? R[S.steps[i - 1].room] : null;
      if (prev && prev !== r && st.tIn === 'open') add('info', 'The API is discharged from ' + prev.name + ' and charged open in ' + r.name + ' (step ' + (i + 1) + '). Both rooms count as open, and the API should travel between them in closed containers.');
    });
    const counts = { bad: 0, warn: 0 }; issues.forEach(x => { if (counts[x[0]] != null) counts[x[0]]++; });
    if (!counts.bad && !counts.warn) add('ok', 'No problems found by the checks. Review the layout with QA, engineering and HVAC before it is fixed.');
    return { issues, counts, doors, badDoors, exp, people: procs.map(r => path(people, r, -0.3)).filter(Boolean), material: procs.map(r => path(material, r, 0.3)).filter(Boolean) };
  }

  // ---------- templates ----------
  function tpl(kind) {
    let n = 0; const rm = (type, name, x, y, w, h, o) => Object.assign({ id: 'r' + (++n), type, name, x, y, w, h, grade: TYPES[type].g, p: TYPES[type].p, ach: TYPES[type].ach, ht: 3, contain: false, openSample: false }, o || {});
    const rooms = [rm('corr_u', 'Unclassified corridor', 0, 0, 32, 3), rm('change1', 'Primary change', 0, 3, 4, 3), rm('change2', 'Secondary change', 0, 6, 4, 3), rm('mal', 'MAL', 4, 3, 3, 6),
      rm('wash', 'Equipment wash', 7, 3, 5, 6), rm('store', 'Quarantine / staging', 12, 3, 6, 6), rm('tech', 'Technical area (AHUs)', 18, 3, 14, 6), rm('corr_c', 'Clean corridor', 0, 9, 32, 3)];
    const potent = kind === 'potent';
    const py = potent ? 14 : 12, ph = potent ? 6 : 8;
    const P = [rm('process', 'Dryer discharge', 0, py, 8, ph), rm('process', 'Milling and sifting', 8, py, 8, ph), rm('process', 'Blending', 16, py, 7, ph), rm('pack', 'Packing', 23, py, 9, ph, { openSample: kind !== 'potent' })];
    rooms.push(...P);
    const doors = [['r1', 'r2'], ['r2', 'r3'], ['r3', 'r8'], ['r1', 'r4'], ['r4', 'r8'], ['r8', 'r5'], ['r8', 'r6']];
    if (potent) {
      P.forEach(p => { p.contain = true; p.p = 15; });
      const A = [rm('ral', 'Airlock 1', 2, 12, 3, 2), rm('ral', 'Airlock 2', 10, 12, 3, 2), rm('ral', 'Airlock 3', 18, 12, 3, 2), rm('ral', 'Airlock 4', 26, 12, 3, 2)];
      rooms.push(...A); A.forEach((a, i) => { doors.push(['r8', a.id], [a.id, P[i].id]); });
    } else P.forEach(p => doors.push(['r8', p.id]));
    const cl = kind !== 'open';
    const steps = [{ name: 'Filtration and drying (filter-dryer discharge)', room: P[0].id, eqClosed: cl, tIn: 'closed' }, { name: 'Milling', room: P[1].id, eqClosed: cl, tIn: cl ? 'closed' : 'open' },
      { name: 'Sifting', room: P[1].id, eqClosed: cl, tIn: cl ? 'closed' : 'open' }, { name: 'Blending', room: P[2].id, eqClosed: cl, tIn: cl ? 'closed' : 'open' }, { name: 'Packing', room: P[3].id, eqClosed: cl, tIn: cl ? 'closed' : 'open' }];
    return { W: 32, H: 21, rooms, doors, steps, next: n + 1 };
  }
  window.PCE_LAYOUT = { TYPES, shared, overlap, analyse, tpl };
  if (typeof document === 'undefined') return;
  const root = document.getElementById('lay'); if (!root) return;

  // ---------- state ----------
  const KEY = 'pcme-final-api-layout';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, lo, hi) => { v = +v; if (!Number.isFinite(v)) throw new Error('number'); return Math.min(hi, Math.max(lo, v)); };
  function clean(o) {   // rebuilds a layout from untrusted data (file or storage); throws if it is not a layout
    if (!o || !Array.isArray(o.rooms) || !Array.isArray(o.doors) || !Array.isArray(o.steps)) throw new Error('shape');
    const ids = {}, rooms = o.rooms.map(r => {
      if (!r || !/^r\d{1,6}$/.test(r.id) || ids[r.id] || !TYPES[r.type] || GR[r.grade] == null) throw new Error('room');
      ids[r.id] = 1;
      return { id: r.id, type: r.type, name: String(r.name == null ? TYPES[r.type].n : r.name).slice(0, 40) || TYPES[r.type].n, x: num(r.x, 0, 200), y: num(r.y, 0, 200), w: num(r.w, 1, 200), h: num(r.h, 1, 200),
        grade: r.grade, p: num(r.p, -200, 200), ach: num(r.ach, 0, 200), ht: num(r.ht == null ? 3 : r.ht, 2, 12), contain: !!r.contain, openSample: !!r.openSample };
    });
    const doors = o.doors.filter(d => Array.isArray(d) && ids[d[0]] && ids[d[1]] && d[0] !== d[1]).map(d => [d[0], d[1]]);
    const steps = o.steps.slice(0, 30).map(t => ({ name: String(t && t.name || 'Step').slice(0, 60), room: t && ids[t.room] ? t.room : '', tIn: t && t.tIn === 'open' ? 'open' : 'closed', eqClosed: !(t && t.eqClosed === false) }));
    const maxId = rooms.reduce((m, r) => Math.max(m, +r.id.slice(1)), 0);
    const W = Math.round(num(o.W, 10, 80)), H = Math.round(num(o.H, 8, 60));
    rooms.forEach(r => { if (r.x + r.w > W || r.y + r.h > H) throw new Error('outside'); });
    return { W, H, rooms, doors, steps, next: maxId + 1 };
  }
  let S; try { S = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { S = tpl('closed'); }
  let sel = null, mode = 'select', newType = 'process', show = { people: true, material: true, grid: true }, hist = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage off */ } };
  const snap = v => Math.round(v * 2) / 2;
  const byId = id => S.rooms.find(r => r.id === id);
  const push = () => { hist.push(JSON.stringify(S)); if (hist.length > 40) hist.shift(); };

  root.innerHTML =
    '<div class="gm-card"><div class="gm-row">' +
    '<label class="gm-f">Start from<select id="ly-tpl"><option value="">Choose a template…</option><option value="closed">Closed handling block</option><option value="open">Open handling block</option><option value="potent">Potent API block (containment)</option><option value="blank">Blank sheet</option></select></label>' +
    '<label class="gm-f">Area width, m<input type="number" id="ly-W" min="10" max="80" step="1"></label><label class="gm-f">Area depth, m<input type="number" id="ly-H" min="8" max="60" step="1"></label>' +
    '</div></div>' +
    '<div class="ly-wrap"><div class="ly-main">' +
    '<div class="ly-bar" role="toolbar" aria-label="Drawing tools"><button type="button" class="gm-btn" data-mode="select" aria-pressed="true">Select and move</button><button type="button" class="gm-btn" data-mode="room" aria-pressed="false">Draw a room</button><button type="button" class="gm-btn" data-mode="door" aria-pressed="false">Add or remove a door</button>' +
    '<label class="gm-f ly-nt">New room<select id="ly-nt">' + Object.keys(TYPES).map(k => '<option value="' + k + '"' + (k === 'process' ? ' selected' : '') + '>' + TYPES[k].n + '</option>').join('') + '</select></label>' +
    '<button type="button" class="gm-btn" id="ly-add">Add a room</button><button type="button" class="gm-btn" id="ly-undo">Undo</button></div>' +
    '<p class="gm-hint" id="ly-help" aria-live="polite"></p>' +
    '<div class="ly-svgbox"><svg id="ly-svg" role="img" aria-labelledby="ly-svg-t" xmlns="http://www.w3.org/2000/svg"><title id="ly-svg-t">Layout of the final API area</title></svg></div>' +
    '<div class="ly-legend"><label><input type="checkbox" data-show="people" checked> People route</label><label><input type="checkbox" data-show="material" checked> Material route</label><label><input type="checkbox" data-show="grid" checked> Grid</label>' +
    '<span><i class="lg lg-U"></i>Unclassified</span><span><i class="lg lg-CNC"></i>CNC</span><span><i class="lg lg-D"></i>Grade D / ISO 8</span><span><i class="lg lg-exp"></i>API open to room</span></div>' +
    '</div><aside class="ly-side"><div class="gm-card" id="ly-prop"></div><div class="gm-card"><h2>Rooms</h2><ul class="ly-list" id="ly-list"></ul></div></aside></div>' +
    '<div class="gm-card"><h2>Process route</h2><p class="gm-hint">The steps the API goes through after the last purification, the room for each, and whether the API is charged into the step and handled there in closed equipment. Open handling anywhere in a room makes the API “open to the room”.</p><div class="gm-scroll"><table class="gm-t" id="ly-steps"></table></div><div class="gm-act"><button type="button" class="gm-btn" id="ly-addstep">Add a step</button></div></div>' +
    '<div class="gm-card"><h2>GMP checks</h2><div id="ly-sum" class="gq-sum ly-sum" aria-live="polite"></div><ul class="ly-iss" id="ly-iss"></ul></div>' +
    '<div class="gm-card"><h2>Room schedule</h2><div class="gm-scroll"><table class="gm-t" id="ly-sched"></table></div>' +
    '<div class="gm-act"><button type="button" class="btn btn-outline" id="ly-png">Download the drawing (.png)</button><button type="button" class="btn btn-outline" id="ly-svgdl">Download (.svg)</button><button type="button" class="btn btn-outline" id="ly-csv">Room schedule (.csv)</button><button type="button" class="btn btn-outline" id="ly-json">Save layout file (.json)</button><label class="btn btn-outline ly-file">Open layout file<input type="file" id="ly-open" accept=".json,application/json"></label><button type="button" class="btn btn-outline" id="ly-print">Print</button></div></div>';
  const $ = s => root.querySelector(s), svg = $('#ly-svg');
  const HELP = { select: 'Click a room to edit it, drag it to move it, or drag the corner handle to resize. Rooms snap to a 0.5 m grid and cannot overlap. On a phone, set position and size in the room panel.', room: 'Drag on an empty part of the grid to draw a room of the chosen type.', door: 'Click a wall shared by two rooms to add a door, or click an existing door to remove it.' };

  // ---------- drawing ----------
  const NS = 'http://www.w3.org/2000/svg';
  function draw(keep) {
    const A = analyse(S); root._A = A;
    svg.setAttribute('viewBox', '-0.6 -0.6 ' + (S.W + 1.2) + ' ' + (S.H + 1.2));
    let h = '<title id="ly-svg-t">Layout of the final API area</title><defs><marker id="ly-ap" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6FB7FF"/></marker><marker id="ly-am" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#F0A44B"/></marker>' +
      '<pattern id="ly-hatch" width="0.6" height="0.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.6" stroke="#E8C468" stroke-width="0.12" opacity="0.45"/></pattern></defs>';
    h += '<rect x="0" y="0" width="' + S.W + '" height="' + S.H + '" fill="#0E1A26" stroke="#3A5470" stroke-width="0.06"/>';
    if (show.grid) { let g = ''; for (let x = 1; x < S.W; x++) g += 'M' + x + ' 0V' + S.H; for (let y = 1; y < S.H; y++) g += 'M0 ' + y + 'H' + S.W; h += '<path d="' + g + '" stroke="#1E3044" stroke-width="0.03"/>'; }
    S.rooms.forEach(r => {
      const on = sel === r.id, fs = Math.max(0.22, Math.min(0.55, r.w * 0.9 / (Math.max(r.name.length, 6) * 0.56), r.h / 3.2));
      h += '<g class="ly-room" data-id="' + esc(r.id) + '"><rect class="g-' + r.grade + '" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" stroke="' + (on ? '#E8C468' : '#5E7A96') + '" stroke-width="' + (on ? 0.14 : 0.07) + '"/>' +
        (A.exp[r.id] ? '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" fill="url(#ly-hatch)" pointer-events="none"/>' : '') +
        '<text x="' + (r.x + r.w / 2) + '" y="' + (r.y + r.h / 2 - fs * 0.35) + '" font-size="' + fs + '" text-anchor="middle" fill="#F2EBDD" font-weight="600" pointer-events="none">' + esc(r.name) + '</text>' +
        '<text x="' + (r.x + r.w / 2) + '" y="' + (r.y + r.h / 2 + fs * 0.95) + '" font-size="' + (fs * 0.8) + '" text-anchor="middle" fill="#B9C8D6" pointer-events="none">' + GS[r.grade] + ' · ' + esc(r.p) + ' Pa' + (r.contain ? ' · potent' : '') + '</text></g>';
    });
    A.doors.forEach(d => { const s = d.s, m = doorPt(s), L = 0.45; h += s.v ? '<line class="ly-door" x1="' + m.x + '" y1="' + (m.y - L) + '" x2="' + m.x + '" y2="' + (m.y + L) + '" stroke="#E8C468" stroke-width="0.32" stroke-linecap="butt"/>' : '<line class="ly-door" x1="' + (m.x - L) + '" y1="' + m.y + '" x2="' + (m.x + L) + '" y2="' + m.y + '" stroke="#E8C468" stroke-width="0.32"/>'; });
    const line = (pts, c, mk) => '<polyline points="' + pts.map(p => p.x + ',' + p.y).join(' ') + '" fill="none" stroke="' + c + '" stroke-width="0.09" stroke-dasharray="0.35 0.2" marker-end="url(#' + mk + ')" pointer-events="none" opacity="0.9"/>';
    if (show.people) A.people.forEach(p => { h += line(p, '#6FB7FF', 'ly-ap'); });
    if (show.material) A.material.forEach(p => { h += line(p, '#F0A44B', 'ly-am'); });
    const r = byId(sel); if (r && mode === 'select') h += '<rect class="ly-handle" x="' + (r.x + r.w - 0.35) + '" y="' + (r.y + r.h - 0.35) + '" width="0.7" height="0.7" fill="#E8C468"/>';
    svg.innerHTML = h;
    $('#ly-W').value = S.W; $('#ly-H').value = S.H;
    side(keep === 'prop'); if (keep !== 'steps') steps(); checks(A); sched(A); save();
  }
  function side(keepProp) {
    const r = byId(sel), P = $('#ly-prop');
    $('#ly-list').innerHTML = S.rooms.map(x => '<li><button type="button" data-pick="' + esc(x.id) + '"' + (x.id === sel ? ' aria-current="true"' : '') + '><i class="lg lg-' + x.grade + '"></i>' + esc(x.name) + '</button></li>').join('');
    if (!r) { P.innerHTML = '<h2>Room</h2><p class="gm-hint">Select a room on the drawing or in the list to edit its name, type, grade, pressure, air changes and doors. Without a mouse, use “Add a room” and set its position here.</p>'; return; }
    if (keepProp && P.querySelector('[data-k]')) { P.querySelectorAll('[data-k]').forEach(f => { if (f === document.activeElement) return; const v = r[f.dataset.k]; if (f.type === 'checkbox') f.checked = !!v; else f.value = v; }); return; }
    const adj = S.rooms.filter(o => o !== r && shared(r, o));
    const has = o => S.doors.some(d => (d[0] === r.id && d[1] === o.id) || (d[1] === r.id && d[0] === o.id));
    P.innerHTML = '<h2>Room</h2><div class="ly-pf">' +
      '<label class="gm-f wide">Name<input type="text" data-k="name" maxlength="40" value="' + esc(r.name) + '"></label>' +
      '<label class="gm-f wide">Type<select data-k="type">' + Object.keys(TYPES).map(k => '<option value="' + k + '"' + (k === r.type ? ' selected' : '') + '>' + TYPES[k].n + '</option>').join('') + '</select></label>' +
      '<label class="gm-f wide">Grade<select data-k="grade">' + Object.keys(GN).map(k => '<option value="' + k + '"' + (k === r.grade ? ' selected' : '') + '>' + GN[k] + '</option>').join('') + '</select></label>' +
      '<label class="gm-f">Pressure, Pa (vs outside)<input type="number" step="1" data-k="p" value="' + esc(r.p) + '"></label><label class="gm-f">Air changes per hour<input type="number" min="0" step="1" data-k="ach" value="' + esc(r.ach) + '"></label>' +
      '<label class="gm-f">Height, m<input type="number" min="2" max="12" step="0.1" data-k="ht" value="' + esc(r.ht) + '"></label>' +
      '<label class="gm-f">X, m<input type="number" step="0.5" data-k="x" value="' + esc(r.x) + '"></label><label class="gm-f">Y, m<input type="number" step="0.5" data-k="y" value="' + esc(r.y) + '"></label><label class="gm-f">Width, m<input type="number" min="1" step="0.5" data-k="w" value="' + esc(r.w) + '"></label><label class="gm-f">Depth, m<input type="number" min="1" step="0.5" data-k="h" value="' + esc(r.h) + '"></label>' +
      '</div><div class="gq-a ly-chk"><label><input type="checkbox" data-k="openSample"' + (r.openSample ? ' checked' : '') + '> API also open here (sampling, charging, inspection)</label><label><input type="checkbox" data-k="contain"' + (r.contain ? ' checked' : '') + '> Potent API: containment room</label></div>' +
      '<h3>Doors</h3>' + (adj.length ? '<div class="gq-a ly-chk">' + adj.map(o => '<label><input type="checkbox" data-door="' + esc(o.id) + '"' + (has(o) ? ' checked' : '') + '> to ' + esc(o.name) + '</label>').join('') + '</div>' : '<p class="gm-hint">No room shares a wall at least 1 m long with this one.</p>') +
      (function () { const bad = (root._A && root._A.badDoors || []).filter(d => d[0] === r || d[1] === r); return bad.length ? '<p class="gm-hint">Doors no longer on a shared wall:</p><div class="gm-act">' + bad.map(d => { const o = d[0] === r ? d[1] : d[0]; return '<button type="button" class="gm-x" data-unlink="' + esc(o.id) + '">Remove door to ' + esc(o.name) + '</button>'; }).join('') + '</div>' : ''; })() +
      '<div class="gm-act"><button type="button" class="gm-x" id="ly-del">Delete room</button></div>';
  }
  function steps() {
    $('#ly-steps').innerHTML = '<thead><tr><th>#</th><th>Step</th><th>Room</th><th>How the API is charged in</th><th>Equipment</th><th></th></tr></thead><tbody>' + S.steps.map((s, i) =>
      '<tr><td>' + (i + 1) + '</td><td><input type="text" data-st="' + i + '|name" value="' + esc(s.name) + '" aria-label="Step ' + (i + 1) + ' name"></td>' +
      '<td><select data-st="' + i + '|room" aria-label="Room for step ' + (i + 1) + '"><option value="">Not set</option>' + S.rooms.filter(r => !['out', 'tech'].includes(TYPES[r.type].role)).map(r => '<option value="' + esc(r.id) + '"' + (r.id === s.room ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></td>' +
      '<td><select data-st="' + i + '|tIn" aria-label="Transfer into step ' + (i + 1) + '">' + Object.keys(TRANSFER).map(k => '<option value="' + k + '"' + (k === s.tIn ? ' selected' : '') + '>' + TRANSFER[k] + '</option>').join('') + '</select></td>' +
      '<td><select data-st="' + i + '|eqClosed" aria-label="Equipment for step ' + (i + 1) + '"><option value="1"' + (s.eqClosed ? ' selected' : '') + '>Closed or in an isolator</option><option value="0"' + (s.eqClosed ? '' : ' selected') + '>Open to the room</option></select></td>' +
      '<td><button type="button" class="gm-x" data-delstep="' + i + '">Remove</button></td></tr>').join('') + '</tbody>';
  }
  function checks(A) {
    const ic = { bad: 'Problem', warn: 'Check', info: 'Note', ok: 'OK' }, ord = { bad: 0, warn: 1, info: 2, ok: 3 };
    $('#ly-sum').innerHTML = '<div><b class="' + (A.counts.bad ? 'gm-bad' : '') + '">' + A.counts.bad + '</b> <span>problems</span></div><div><b>' + A.counts.warn + '</b> <span>points to check</span></div><div><b>' + S.rooms.filter(r => A.exp[r.id]).length + '</b> <span>rooms with API open to the room</span></div>';
    $('#ly-iss').innerHTML = A.issues.slice().sort((a, b) => ord[a[0]] - ord[b[0]]).map(x => '<li class="ly-' + x[0] + '"><b>' + ic[x[0]] + ':</b> ' + esc(x[1]) + '</li>').join('');
  }
  function schedRows(A) {
    return S.rooms.map(r => { const area = r.w * r.h, vol = area * r.ht; return [r.name, TYPES[r.type].n, GN[r.grade], area, vol, r.ach, Math.round(vol * r.ach), r.p, A.exp[r.id] ? 'Yes' : 'No', r.contain ? 'Yes' : 'No']; });
  }
  function sched(A) {
    const f = v => (+v).toLocaleString('en-IN', { maximumFractionDigits: 1 });
    const rows = schedRows(A), tot = rows.reduce((t, r) => t + (r[2] === GN.U ? 0 : r[6]), 0);
    $('#ly-sched').innerHTML = '<thead><tr><th>Room</th><th>Type</th><th>Grade</th><th>Area, m²</th><th>Volume, m³</th><th>Air changes per hour</th><th>Supply air, m³/h</th><th>Pressure, Pa</th><th>API open</th><th>Potent</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + f(r[3]) + '</td><td>' + f(r[4]) + '</td><td>' + esc(r[5]) + '</td><td>' + f(r[6]) + '</td><td>' + esc(r[7]) + '</td><td>' + r[8] + '</td><td>' + r[9] + '</td></tr>').join('') +
      '</tbody><tfoot><tr><td colspan="6"><b>Supply air to classified and controlled rooms</b></td><td><b>' + f(tot) + '</b></td><td colspan="3"></td></tr></tfoot>';
  }

  // ---------- pointer ----------
  function pt(e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; }
  const at = (p) => S.rooms.slice().reverse().find(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  const fits = (r, ignore) => r.x >= 0 && r.y >= 0 && r.x + r.w <= S.W + eps && r.y + r.h <= S.H + eps && r.w >= 1 && r.h >= 1 && !S.rooms.some(o => o !== ignore && o.id !== r.id && overlap(r, o));
  let drag = null;
  svg.addEventListener('pointerdown', e => {
    const p = pt(e);
    if (mode === 'door') { toggleDoorAt(p); return; }
    if (mode === 'room') { if (at(p)) { help('That point is inside a room. Start on an empty part of the grid.'); return; } drag = { k: 'new', x0: snap(p.x), y0: snap(p.y) }; svg.setPointerCapture(e.pointerId); return; }
    const r = byId(sel);
    if (r && e.target.classList.contains('ly-handle')) { drag = { k: 'size', r, w0: r.w, h0: r.h, p0: p }; push(); svg.setPointerCapture(e.pointerId); return; }
    const hit = at(p);
    sel = hit ? hit.id : null;
    if (hit) { drag = { k: 'move', r: hit, x0: hit.x, y0: hit.y, p0: p, moved: false }; push(); svg.setPointerCapture(e.pointerId); }
    draw();
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return; const p = pt(e);
    if (drag.k === 'new') { let g = svg.querySelector('#ly-ghost'); if (!g) { g = document.createElementNS(NS, 'rect'); g.id = 'ly-ghost'; g.setAttribute('fill', 'rgba(232,196,104,.18)'); g.setAttribute('stroke', '#E8C468'); g.setAttribute('stroke-width', '0.08'); svg.appendChild(g); }
      const x1 = snap(p.x), y1 = snap(p.y); g.setAttribute('x', Math.min(drag.x0, x1)); g.setAttribute('y', Math.min(drag.y0, y1)); g.setAttribute('width', Math.abs(x1 - drag.x0)); g.setAttribute('height', Math.abs(y1 - drag.y0)); return; }
    if (drag.k === 'move') { const nx = snap(drag.x0 + p.x - drag.p0.x), ny = snap(drag.y0 + p.y - drag.p0.y), t = Object.assign({}, drag.r, { x: nx, y: ny }); if ((nx !== drag.r.x || ny !== drag.r.y) && fits(t, drag.r)) { drag.r.x = nx; drag.r.y = ny; drag.moved = true; draw(); } return; }
    if (drag.k === 'size') { const nw = Math.max(1, snap(drag.w0 + p.x - drag.p0.x)), nh = Math.max(1, snap(drag.h0 + p.y - drag.p0.y)), t = Object.assign({}, drag.r, { w: nw, h: nh }); if ((nw !== drag.r.w || nh !== drag.r.h) && fits(t, drag.r)) { drag.r.w = nw; drag.r.h = nh; draw(); } }
  });
  svg.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null;
    if (d.k === 'new') {
      const p = pt(e), x1 = snap(p.x), y1 = snap(p.y), T = TYPES[newType];
      const r = { id: 'r' + (S.next++), type: newType, name: T.n, x: Math.min(d.x0, x1), y: Math.min(d.y0, y1), w: Math.abs(x1 - d.x0), h: Math.abs(y1 - d.y0), grade: T.g, p: T.p, ach: T.ach, ht: 3, contain: false, openSample: false };
      if (!fits(r)) { help('A room must be at least 1 m × 1 m, inside the area and not overlap another room.'); draw(); return; }
      push(); S.rooms.push(r); sel = r.id; setMode('select'); help('Room added. Add doors in the room panel, or with the door tool.');
    } else if ((d.k === 'move' && !d.moved) || (d.k === 'size' && d.r.w === d.w0 && d.r.h === d.h0)) hist.pop();
    draw();
  });
  function toggleDoorAt(p) {
    let best = null, bd = 0.5;
    for (let i = 0; i < S.rooms.length; i++) for (let j = i + 1; j < S.rooms.length; j++) {
      const s = shared(S.rooms[i], S.rooms[j]); if (!s) continue;
      const dist = s.v ? (p.y >= s.y0 && p.y <= s.y1 ? Math.abs(p.x - s.x0) : 9) : (p.x >= s.x0 && p.x <= s.x1 ? Math.abs(p.y - s.y0) : 9);
      if (dist < bd) { bd = dist; best = [S.rooms[i], S.rooms[j]]; }
    }
    if (!best) { help('No shared wall there. Click on the line between two rooms that touch.'); return; }
    push(); setDoor(best[0], best[1]); draw();
  }
  function setDoor(a, b, on) {
    const i = S.doors.findIndex(d => (d[0] === a.id && d[1] === b.id) || (d[1] === a.id && d[0] === b.id));
    if (on === undefined) on = i < 0;
    if (on && i < 0) S.doors.push([a.id, b.id]); if (!on && i >= 0) S.doors.splice(i, 1);
    help((on ? 'Door added between ' : 'Door removed between ') + a.name + ' and ' + b.name + '.');
  }
  function help(t) { $('#ly-help').textContent = t; }
  function setMode(m) { mode = m; root.querySelectorAll('button[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m)); svg.dataset.mode = m; help(HELP[m]); }

  // ---------- forms ----------
  root.addEventListener('change', e => {
    const t = e.target, r = byId(sel);
    if (t.id === 'ly-tpl') { if (!t.value) return; if (!window.confirm('Replace the current layout with this template?')) { t.value = ''; return; } push(); S = t.value === 'blank' ? { W: 32, H: 21, rooms: [], doors: [], steps: tpl('closed').steps.map(s => Object.assign(s, { room: '' })), next: 1 } : tpl(t.value); sel = null; t.value = ''; draw(); return; }
    if (t.id === 'ly-W' || t.id === 'ly-H') { const v = Math.round(+t.value), k = t.id === 'ly-W' ? 'W' : 'H', lim = k === 'W' ? [10, 80] : [8, 60]; const need = Math.max(0, ...S.rooms.map(r => k === 'W' ? r.x + r.w : r.y + r.h));
      if (!(v >= lim[0] && v <= lim[1]) || v < need) { help('The ' + (k === 'W' ? 'width' : 'depth') + ' must be ' + lim[0] + ' to ' + lim[1] + ' m and not cut through a room (at least ' + need + ' m).'); t.value = S[k]; return; } push(); S[k] = v; draw(); return; }
    if (t.id === 'ly-nt') { newType = t.value; setMode('room'); return; }
    if (t.dataset.show) { show[t.dataset.show] = t.checked; draw(); return; }
    if (t.dataset.st) { const [i, k] = t.dataset.st.split('|'); push(); S.steps[+i][k] = k === 'eqClosed' ? t.value === '1' : t.value; draw('steps'); return; }
    if (t.id === 'ly-open') { const f = t.files[0]; if (!f) return; f.text().then(txt => { try { const o = JSON.parse(txt); const c = clean(o); push(); S = c; sel = null; draw(); help('Layout opened.'); } catch (x) { help('That file is not a layout saved from this tool.'); } t.value = ''; }); return; }
    if (!r) return;
    if (t.dataset.door) { push(); setDoor(r, byId(t.dataset.door), t.checked); draw('prop'); return; }
    const k = t.dataset.k; if (!k) return;
    if (['x', 'y', 'w', 'h'].includes(k)) { const v = snap(+t.value), c = Object.assign({}, r, { [k]: v }); if (!isFinite(v) || !fits(c, r)) { help('That position or size would put the room outside the area or over another room.'); t.value = r[k]; return; } push(); r[k] = v; t.value = v; draw('prop'); return; }
    push();
    if (k === 'type') { setTimeout(() => { const f = root.querySelector('#ly-prop [data-k="type"]'); if (f) f.focus(); }, 0); const T = TYPES[t.value]; if (r.name === TYPES[r.type].n) r.name = T.n; r.type = t.value; r.grade = T.g; r.p = T.p; r.ach = T.ach; }
    else if (k === 'openSample' || k === 'contain') r[k] = t.checked;
    else if (k === 'name') r.name = t.value.trim() || TYPES[r.type].n;
    else if (k === 'grade') r.grade = t.value;
    else { const v = +t.value; if (!isFinite(v) || (k !== 'p' && v < 0) || (k === 'ht' && v < 2) || Math.abs(v) > 200) { help('Enter a valid number.'); hist.pop(); t.value = r[k]; return; } r[k] = v; }
    draw(k === 'type' ? null : 'prop');
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) return setMode(b.dataset.mode);
    if (b.dataset.pick) { sel = b.dataset.pick; draw(); const f = root.querySelector('#ly-prop [data-k="name"]'); if (f) f.focus(); return; }
    if (b.id === 'ly-undo') { if (!hist.length) { help('Nothing to undo.'); return; } S = clean(JSON.parse(hist.pop())); if (!byId(sel)) sel = null; draw(); help('Undone.'); return; }
    if (b.id === 'ly-del') { const r = byId(sel); if (!r) return; push(); S.rooms = S.rooms.filter(x => x !== r); S.doors = S.doors.filter(d => d[0] !== r.id && d[1] !== r.id); S.steps.forEach(s => { if (s.room === r.id) s.room = ''; }); sel = null; help(r.name + ' deleted.'); draw(); return; }
    if (b.dataset.unlink) { const r = byId(sel), o = byId(b.dataset.unlink); if (r && o) { push(); setDoor(r, o, false); draw(); } return; }
    if (b.id === 'ly-add') { const T = TYPES[newType]; let spot = null;
      for (let y = 0; y + 3 <= S.H && !spot; y += 0.5) for (let x = 0; x + 3 <= S.W && !spot; x += 0.5) { const c = { id: 'tmp', x, y, w: 3, h: 3 }; if (fits(c)) spot = c; }
      if (!spot) { help('There is no free 3 m × 3 m space. Make the area larger or move rooms.'); return; }
      push(); const r = { id: 'r' + (S.next++), type: newType, name: T.n, x: spot.x, y: spot.y, w: 3, h: 3, grade: T.g, p: T.p, ach: T.ach, ht: 3, contain: false, openSample: false };
      S.rooms.push(r); sel = r.id; draw(); help(T.n + ' added at x ' + r.x + ' m, y ' + r.y + ' m. Set its size, position and doors in the room panel.'); const f = root.querySelector('#ly-prop [data-k="name"]'); if (f) f.focus(); return; }
    if (b.id === 'ly-addstep') { push(); S.steps.push({ name: 'New step', room: '', eqClosed: true, tIn: 'closed' }); draw(); return; }
    if (b.dataset.delstep) { push(); S.steps.splice(+b.dataset.delstep, 1); draw(); return; }
    if (b.id === 'ly-print') return window.print();
    if (b.id === 'ly-csv') { const q = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t) && typeof v === 'string') t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }; const rows = [['Room', 'Type', 'Grade', 'Area (m²)', 'Volume (m³)', 'Air changes per hour', 'Supply air (m³/h)', 'Pressure (Pa)', 'API open to room', 'Potent containment']].concat(schedRows(root._A).map(r => r.map((v, i) => i === 3 || i === 4 ? +(+v).toFixed(1) : v)));
      rows.push([], ['GMP checks']); const LV = { bad: 'Problem', warn: 'Check', info: 'Note', ok: 'OK' }; root._A.issues.forEach(x => rows.push([LV[x[0]], x[1]])); dl(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }), 'final-api-room-schedule.csv'); return; }
    if (b.id === 'ly-json') { dl(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }), 'final-api-layout.json'); return; }
    if (b.id === 'ly-svgdl' || b.id === 'ly-png') {
      const src = svgText();
      if (b.id === 'ly-svgdl') { dl(new Blob([src], { type: 'image/svg+xml' }), 'final-api-layout.svg'); return; }
      const img = new Image(), vb = svg.viewBox.baseVal, sc = 60, cv = document.createElement('canvas'); cv.width = Math.round(vb.width * sc); cv.height = Math.round((vb.height + 0.6) * sc);
      img.onload = () => { const c = cv.getContext('2d'); c.fillStyle = '#0E1A26'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(img, 0, 0, cv.width, cv.height); cv.toBlob(bl => dl(bl, 'final-api-layout.png')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
    }
  });
  function svgText() {
    const c = svg.cloneNode(true); c.querySelectorAll('.ly-handle').forEach(x => x.remove());
    const vb = svg.viewBox.baseVal; c.setAttribute('width', Math.round(vb.width * 30)); c.setAttribute('height', Math.round((vb.height + 0.6) * 30)); c.setAttribute('font-family', 'Arial, sans-serif');
    const vb0 = svg.viewBox.baseVal, tb = document.createElementNS(NS, 'text'); tb.setAttribute('x', vb0.x + 0.2); tb.setAttribute('y', vb0.y + vb0.height - 0.12); tb.setAttribute('font-size', '0.4'); tb.setAttribute('fill', '#B9C8D6');
    tb.textContent = 'Final API area layout · blue dashed: people route · orange dashed: material route · hatched: API open to room · PharmaChemE'; c.appendChild(tb); c.setAttribute('viewBox', vb0.x + ' ' + vb0.y + ' ' + vb0.width + ' ' + (vb0.height + 0.6));
    c.querySelectorAll('rect.g-U').forEach(x => x.setAttribute('fill', '#22313F')); c.querySelectorAll('rect.g-CNC').forEach(x => x.setAttribute('fill', '#1E4466')); c.querySelectorAll('rect.g-D').forEach(x => x.setAttribute('fill', '#1C5C4C'));
    return new XMLSerializer().serializeToString(c);
  }
  function dl(blob, name) { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1500); }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); $('#ly-undo').click(); }
  });
  setMode('select');
  try { draw(); } catch (e) { S = tpl('closed'); sel = null; draw(); }
})();
