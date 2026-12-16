/* PharmaChemE: draw a P&ID or PFD from a written process description.
   Reads plain sentences ("Charge toluene from T-101 to R-101 by pump P-101") with fixed rules, no AI and nothing sent anywhere,
   and returns a template in the same shape as LNS.TEMPLATES, which sheet-draw.js turns into a drawing.
   Exposes window.PCE_PIDTEXT = { parse(text, opts), EXAMPLES }. Also loads in Node for tests. */
(function (root) {
  'use strict';

  /* ---------- equipment words -> symbol ---------- */
  /* longest phrases first; [pattern, symbol, default name] */
  const TYPES = [
    ['agitated nutsche filter dryer|nutsche filter dryer|anfd|nutsche filter|nutsche', 'anfd', 'ANFD'],
    ['rotocone vacuum dryer|rotocone dryer|rotocone|rcvd', 'rcvd', 'Rotocone vacuum dryer'],
    ['fluid bed dryer|fluidised bed dryer|fluidized bed dryer|fbd', 'fbd', 'Fluid bed dryer'],
    ['spray dryer', 'spray', 'Spray dryer'],
    ['vacuum tray dryer|tray dryer|vtd', 'traydryer', 'Tray dryer'],
    ['paddle dryer|vacuum dryer|dryer|drier', 'rcvd', 'Dryer'],
    ['hydrogenation reactor|hydrogenator|autoclave', 'autoclave', 'Hydrogenator'],
    ['cstr', 'cstr', 'CSTR'],
    ['semi-batch reactor|semibatch reactor|semi batch reactor', 'semibatch', 'Semi-batch reactor'],
    ['jacketed vessel|limpet vessel', 'jvessel', 'Jacketed vessel'],
    ['reactor|still|kettle reactor', 'reactor', 'Reactor'],
    ['plate heat exchanger|plate exchanger|phe', 'phe', 'Plate heat exchanger'],
    ['reboiler|calandria', 'reboiler', 'Reboiler'],
    ['vent condenser|overhead condenser|primary condenser|secondary condenser|condenser', 'cond', 'Condenser'],
    ['shell and tube heat exchanger|shell & tube heat exchanger|heat exchanger|exchanger|preheater|pre-heater|product cooler|cooler', 'hxn', 'Heat exchanger'],
    ['falling film evaporator|ffe', 'ffe', 'Falling-film evaporator'],
    ['agitated thin film evaporator|thin film evaporator|wiped film evaporator|atfe', 'atfe', 'ATFE'],
    ['multiple effect evaporator|multiple-effect evaporator|multi-effect evaporator|mee', 'mee', 'Multiple-effect evaporator'],
    ['evaporator', 'ffe', 'Evaporator'],
    ['packed column|packed tower', 'pcolumn', 'Packed column'],
    ['liquid-liquid extraction column|extraction column|extractor', 'extractor', 'Extraction column'],
    ['distillation column|fractionating column|fractionation column|rectification column|column', 'column', 'Distillation column'],
    ['scrubber|absorber', 'scrubber', 'Scrubber'],
    ['decanter|layer separator|phase separator|settler', 'decanter', 'Decanter'],
    ['crystalliser|crystallizer', 'crystallizer', 'Crystallizer'],
    ['centrifuge', 'centrifuge', 'Centrifuge'],
    ['filter press', 'fpress', 'Filter press'],
    ['cartridge filter|bag filter|sparkler filter|micron filter|candle filter|filter', 'cfilter', 'Filter'],
    ['carbon adsorber|carbon filter|adsorber', 'carbon', 'Carbon adsorber'],
    ['multi-mill|multimill|multi mill|pulveriser|pulverizer|jet mill|mill', 'mill', 'Mill'],
    ['vibro sifter|sifter', 'sifter', 'Sifter'],
    ['blender', 'blender', 'Blender'],
    ['dry screw vacuum pump|dry vacuum pump|screw vacuum pump', 'dryvac', 'Dry vacuum pump'],
    ['liquid ring vacuum pump|vacuum pump|lrvp', 'lrvp', 'Vacuum pump'],
    ['steam ejector|ejector', 'ejector', 'Steam ejector'],
    ['air compressor|compressor', 'compressor', 'Compressor'],
    ['nitrogen generator|n2 generator|psa', 'n2gen', 'Nitrogen generator'],
    ['boiler', 'boiler', 'Boiler'],
    ['thermic fluid heater|thermopac', 'tfh', 'Thermic fluid heater'],
    ['chiller', 'chiller', 'Chiller'],
    ['cooling tower', 'ct', 'Cooling tower'],
    ['clarifier', 'clarifier', 'Clarifier'],
    ['aeration tank', 'aeration', 'Aeration tank'],
    ['reflux drum|horizontal drum|knock-out drum|knock out drum|knockout drum|ko drum', 'hdrum', 'Reflux drum'],
    ['receiver|pressure vessel|catchpot|catch pot|vessel|drum|hold tank|holding tank', 'vessel', 'Receiver'],
    ['day tank|storage tank|tank', 'tank', 'Tank'],
    ['pump', '@pump', 'Pump']
  ];
  const TYPE_RX = new RegExp('\\b(' + TYPES.map(t => t[0]).join('|') + ')\\b', 'gi');
  function typeOf(word) { const w = word.toLowerCase(); for (const t of TYPES) if (new RegExp('^(' + t[0] + ')$', 'i').test(w)) return t; return null; }

  /* tag prefix -> symbol, used when a tag appears without a type word */
  const PREFIX = { R: 'reactor', E: 'hxn', HE: 'hxn', HX: 'hxn', V: 'vessel', RV: 'vessel', T: 'tank', TK: 'tank', ST: 'tank', MT: 'tank', C: 'column', SC: 'scrubber',
    CF: 'centrifuge', NF: 'anfd', D: 'rcvd', DR: 'rcvd', VP: 'lrvp', F: 'cfilter', FP: 'fpress', CR: 'crystallizer', K: 'compressor', EJ: 'ejector', B: 'boiler',
    CT: 'ct', CH: 'chiller', EV: 'ffe', ML: 'mill', BL: 'blender', SF: 'sifter', AD: 'carbon', P: '@pump', NG: 'n2gen', CL: 'clarifier' };
  const NAMEOF = {}; TYPES.forEach(t => { if (!NAMEOF[t[1]]) NAMEOF[t[1]] = t[2]; });
  NAMEOF.vessel = 'Receiver'; NAMEOF.tank = 'Tank'; NAMEOF.hxn = 'Heat exchanger'; NAMEOF.rcvd = 'Dryer'; NAMEOF.column = 'Distillation column';
  /* tags: R-101, CF-101A, E101 (no dash only for known prefixes) */
  const TAG_RX = /\b([A-Za-z]{1,3})-(\d{1,4})([A-Za-z]?)\b|\b([A-Z]{1,3})(\d{3,4})([A-Z]?)\b/g;
  const NOT_TAG_BEFORE = /(hastelloy|alloy|api|astm|is|en|din|iso|class|sch|schedule|asme|ansi|pn|grade)\s*$/i;

  /* things that are not equipment but can be a line end */
  const PLACE_RX = /\b(atmosphere|safe location|safe place|header|battery limit|etp|effluent treatment|drain|vacuum system|vacuum line|recovery|solvent recovery|packing|drum filling|tanker|cylinder bank|cylinders?|incinerator|flare|stores|warehouse|next stage|next step|hazardous waste|waste)\b/i;

  /* ---------- materials, sizes, streams ---------- */
  const MOC_RX = /\b(glr|msgl|ssr|ss\s?-?\s?316\s?l|ss\s?-?\s?316|ss\s?-?\s?304\s?l|ss\s?-?\s?304|msrl|ms\s?-?\s?rl|ms|cs|pp|frp|pvdf|ptfe[- ]lined|ptfe|hdpe|hastelloy(?:\s?c-?\s?\d+)?|alloy\s?20|titanium|glass)\b/gi;
  function mocName(m) { const u = m.toUpperCase().replace(/\s+/g, ' ').replace(/^SS\s?-?\s?/, 'SS').replace(/^MS\s?-?\s?RL$/, 'MSRL');
    if (/^HASTELLOY/.test(u)) return 'Hastelloy' + (u.replace(/^HASTELLOY\s?/, '') ? ' ' + u.replace(/^HASTELLOY\s?/, '').replace(/\s/g, '') : '');
    if (u === 'GLASS') return 'Glass'; if (u === 'TITANIUM') return 'Titanium'; if (/^ALLOY/.test(u)) return 'Alloy 20'; if (/^PTFE[- ]LINED/.test(u)) return 'PTFE-lined'; return u.replace(/\s/g, ''); }
  const CAP_RX = /(\d+(?:\.\d+)?)\s*(kl|kilolit(?:re|er)s?|m3\/h|m³\/h|m3\/hr|m³\/hr|kg\/h|kg\/hr|tph|m3|m³|cum|m2|m²|sq\.?\s?m|mm\s?id|mm|kw|tr|litres?|liters?|ltrs?|l|"|inch(?:es)?|in)(?![a-z0-9])/gi;
  function capName(n, u) { u = u.toLowerCase().replace(/\s/g, '');
    const map = { kl: 'KL', m3: 'm³', 'm³': 'm³', cum: 'm³', m2: 'm²', 'm²': 'm²', sqm: 'm²', 'sq.m': 'm²', mmid: 'mm ID', mm: 'mm', kw: 'kW', tr: 'TR', tph: 'TPH', '"': '"', inch: '"', inches: '"', in: '"', 'kg/h': 'kg/h', 'kg/hr': 'kg/h', 'm3/h': 'm³/h', 'm³/h': 'm³/h', 'm3/hr': 'm³/h', 'm³/hr': 'm³/h' };
    if (/^kilolit/.test(u)) u = 'kl'; if (/^(litres?|liters?|ltrs?|l)$/.test(u)) return n + ' L'; const s = map[u] || u; return s === '"' ? n + '"' : n + ' ' + s; }
  const SOLVENTS = 'toluene|methanol|ethanol|acetone|ipa|isopropanol|isopropyl alcohol|mdc|dichloromethane|methylene chloride|thf|dmf|dmso|hexane|heptane|cyclohexane|xylene|ethyl acetate|etoac|acetonitrile|mibk|mek|chloroform|edc|1,2-dichloroethane|dioxane|2-methf|mtbe|dipe|n-butanol|butanol|solvent|solvents';
  const STREAMS = [
    [/\b(vent|vents|off-?gas|off gases|exhaust|non-?condensables?)\b/i, 'VNT'],
    [/\bvacuum\b/i, 'VAC'],
    [/\b(nitrogen|n2|n₂)\b/i, 'N2'],
    [/\b(hydrogen|h2|h₂)\b/i, 'PV'],
    [/\b(vapou?rs?|overheads?|overhead vapou?r)\b/i, 'PV'],
    [/\b(mother liquors?|ml(?!\s+(?:tank|receiver|vessel))|filtrate|centrate)\b/i, 'ML'],
    [/\b(wet cake|cake|solids?|powder|dry product|crystals)\b/i, 'SLD'],
    [/\b(slurry|reaction mass|mass|batch)\b/i, 'SLR'],
    [/\b(effluent|waste ?water|aqueous waste|aqueous layer)\b/i, 'EFF'],
    [/\b(reflux|condensate|distillate|recovered)\b/i, 'PRC'],
    [new RegExp('\\b(' + SOLVENTS + ')\\b', 'i'), 'SOL'],
    [/\b(dm water|process water|soft water|water)\b/i, 'PW']
  ];
  /* utilities on a jacket, coil or exchanger shell: supply / return codes and connector names */
  const UTIL = [
    { rx: /\b(chilled brine|brine|glycol)\b/i, s: 'BRS', r: 'BRR', n: 'Brine' },
    { rx: /\b(chilled water|chw)\b/i, s: 'CHS', r: 'CHR', n: 'Chilled water' },
    { rx: /\b(cooling water|cooling tower water|cw|ctw|tower water)\b/i, s: 'CWS', r: 'CWR', n: 'Cooling water' },
    { rx: /\b(hot water)\b/i, s: 'HWS', r: 'HWR', n: 'Hot water' },
    { rx: /\b(thermic fluid|thermal oil|hot oil)\b/i, s: 'TF', r: 'TF', n: 'Thermic fluid' },
    { rx: /\b(steam|lp steam|mp steam|hp steam)\b(?!\s+(ejector|trap|tables?|distillation|stripping))/i, s: 'STM', r: 'CND', n: 'Steam' }
  ];
  const JACKETED = new Set('reactor semibatch cstr autoclave jvessel crystallizer anfd rcvd traydryer fbd vessel hdrum tank'.split(' '));
  const SHELL = new Set('hxn cond phe reboiler ffe atfe mee'.split(' '));
  const STOP = new Set(('from to into in the a an by via and with of on then charge charged charging transfer transferred transfers pump pumped pumping send sent feed fed goes go going flows flow ' +
    'through thru using is are at under new its their each which where collect collected collects top bottom bottoms outlet inlet drain back also first next after before it this that these those ' +
    'add added adding take taken vapour vapours vapor vapors condensate vent vents reflux distillate mother liquor filtrate slurry wet cake mass reaction gravity line lines one two three both ' +
    'heated cooled heating cooling jacket jacketed agitated agitator fitted provided connected having has have for as or no not small large big main common').split(' '));

const svcName = c => ({ PRC: 'process', SOL: 'solvent', ML: 'mother liquor', SLR: 'slurry', PV: 'vapour', SLD: 'solids', VNT: 'vent', VAC: 'vacuum', N2: 'nitrogen', EFF: 'effluent', PW: 'water' })[c] || c;
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
  const normTag = (p, n, s) => (p.toUpperCase() + '-' + n + (s || '').toUpperCase());

  /* ---------- sentences and clauses ---------- */
  function sentences(text) { const out = []; String(text || '').replace(/\r/g, '').split('\n').forEach((raw, li) => {
      raw.split(/(?<=[a-z0-9)\]"'%³²₂])\.(?=\s|$)|;/i).forEach(s => { s = s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim(); if (s) out.push({ s, line: li + 1 }); }); });
    return out; }
  /* a sentence holds several flows when commas or "and" separate parts that each have their own "to" */
  function clauses(s) { const parts = s.split(/\s*,\s*|\s+and then\s+|\s+then\s+|\s+and\s+(?=(?:the\s+)?(?:\w+\s+){0,3}(?:to|into|back)\b)/i).filter(Boolean); const out = [];
    parts.forEach(p => { if (out.length && !/\b(to|into|back|→|->)\b|→|->/i.test(p)) out[out.length - 1] += ', ' + p; else out.push(p); }); return out; }

  /* ---------- parse ---------- */
  function parse(text, opts) {
    opts = opts || {}; const sents = sentences(text), report = [], eqs = [], byTag = {}, lines = [], utils = [], notes = [];
    let title = '', autoN = {}, lastEq = null;
    const say = (line, ok, msg) => report.push({ line, ok, msg });

    function newEq(sym, tag, name, at) { const e = { id: 'Q' + eqs.length, sym, tag: tag || '', name: name || NAMEOF[sym] || 'Equipment', cap: '', moc: '', at, util: [], flags: {} }; eqs.push(e); if (tag) byTag[tag] = e; return e; }
    function autoTag(sym) { return ''; }
    function nameBefore(s, idx, noun) { const words = s.slice(0, idx).trim().split(/\s+/), keep = [];
      for (let i = words.length - 1; i >= 0 && keep.length < 2; i--) { const w = words[i].replace(/[^A-Za-z-]/g, ''); if (!w || /\d/.test(words[i]) || STOP.has(w.toLowerCase()) || /[,:;(]$/.test(words[i]) || TYPE_RX.test(w)) { TYPE_RX.lastIndex = 0; break; } TYPE_RX.lastIndex = 0; keep.unshift(/^[A-Z0-9]{2,4}$/.test(w) ? w : w.toLowerCase()); }
      const n = (keep.join(' ') + ' ' + noun).trim(); return cap1(n); }

    /* pass 1: find every equipment mention, with its tag, type and position */
    function mentions(s) { const tags = [], types = [], out = []; let m;
      TAG_RX.lastIndex = 0; while ((m = TAG_RX.exec(s))) { const pre = (m[1] || m[4]), num = m[2] || m[5], sfx = m[3] || m[6] || '';
        if (NOT_TAG_BEFORE.test(s.slice(0, m.index))) continue; if (!m[1] && !PREFIX[pre]) continue; if (/^(ss|ms|cs|sch|api|is|pn|dn|nb)$/i.test(pre)) continue;
        tags.push({ i: m.index, j: m.index + m[0].length, tag: normTag(pre, num, sfx), pre: pre.toUpperCase() }); }
      const plc = []; const PG = new RegExp(PLACE_RX.source, 'gi'); while ((m = PG.exec(s))) plc.push([m.index, m.index + m[0].length]);
      TYPE_RX.lastIndex = 0; while ((m = TYPE_RX.exec(s))) if (!plc.some(([a, b]) => m.index < b && m.index + m[0].length > a)) types.push({ i: m.index, j: m.index + m[0].length, word: m[0], t: typeOf(m[0]) });
      /* "vacuum pump" contains "pump": keep the longest */
      const used = new Set();
      types.forEach(ty => { const near = tags.find(tg => !used.has(tg) && (tg.i >= ty.j && /^[\s:(]{0,3}$/.test(s.slice(ty.j, tg.i)) || tg.j <= ty.i && /^[\s:(]{0,3}$/.test(s.slice(tg.j, ty.i))));
        if (near) used.add(near); out.push({ i: Math.min(ty.i, near ? near.i : ty.i), j: Math.max(ty.j, near ? near.j : ty.j), type: ty, tag: near ? near.tag : '', pre: near ? near.pre : '' }); });
      tags.filter(tg => !used.has(tg)).forEach(tg => out.push({ i: tg.i, j: tg.j, type: null, tag: tg.tag, pre: tg.pre }));
      return out.sort((a, b) => a.i - b.i); }

    sents.forEach(({ s }) => { const t = /^\s*(title|drawing|name)\s*[:\-]\s*(.+)$/i.exec(s); if (t && !title) title = t[2].trim(); });
    /* definitions first, so "R-101" used before "Reactor R-101" still gets the right symbol */
    sents.forEach(({ s }) => mentions(s).forEach(mn => { if (!mn.tag || !mn.type || mn.type.t[1] === '@pump') return;
      if (!byTag[mn.tag]) newEq(mn.type.t[1], mn.tag, nameBefore(s, s.indexOf(mn.type.word), mn.type.word.toLowerCase()), 0); }));

    function resolve(mn, s, ctx) { /* -> equipment, or {pump} */
      if (mn.type && mn.type.t[1] === '@pump' || !mn.type && mn.pre === 'P') return { pump: mn.tag || true };
      if (mn.tag && byTag[mn.tag]) return byTag[mn.tag];
      if (mn.tag) { const sym = mn.type ? mn.type.t[1] : PREFIX[mn.pre]; if (!sym) { ctx.bad.push('I do not know what ' + mn.tag + ' is. Write its type too, for example "receiver ' + mn.tag + '".'); return null; }
        return newEq(sym, mn.tag, mn.type ? nameBefore(s, mn.i, mn.type.word.toLowerCase()) : NAMEOF[sym], 1); }
      const sym = mn.type.t[1], same = eqs.filter(e => e.sym === sym);
      const nm = nameBefore(s, mn.i, mn.type.word.toLowerCase());
      const named = same.find(e => e.name.toLowerCase() === nm.toLowerCase()); if (named) return named;
      if (same.length && (/\bthe\s*$|\bsame\s*$|\bback\s+to\s*$/i.test(s.slice(0, mn.i)) || nm.toLowerCase() === mn.type.word.toLowerCase())) return same[same.length - 1];
      return newEq(sym, '', nm, 1); }

    const places = {};
    function place(words, dir) { let w = words.replace(/\s+/g, ' ').trim().replace(/^(the|a|an)\s+/i, ''); w = w.replace(/\b(by|via|through|using|with|under|on)\b.*$/i, '').trim();
      if (!w) return null; let name = (dir === 'to' ? 'To ' : 'From ') + w; if (/^(atmosphere|safe location|safe place)$/i.test(w)) name = dir === 'to' ? 'Vent to ' + w : 'From ' + w;
      name = cap1(name.replace(/\betp\b/i, 'ETP')); const key = name.toLowerCase(); if (!places[key]) { places[key] = { id: 'X' + Object.keys(places).length, opc: true, name, sym: 'opc', util: [] }; } return places[key]; }

    let prev = null; /* previous flow in the text, for "condensate to V-101", "then to SC-101" */
    sents.forEach(({ s, line }, si) => {
      if (/^\s*(title|drawing|name)\s*[:\-]/i.test(s)) { say(line, true, 'Title: ' + title); return; }
      const ctx = { bad: [] }, got = [], touched = new Set();
      const ms = mentions(s), ents = ms.map(mn => ({ mn, e: resolve(mn, s, ctx) }));
      /* sizes and materials go to the nearest equipment on their left */
      const eqAt = i => { let best = null; ents.forEach(x => { if (x.e && !x.e.pump && x.mn.i <= i) best = x.e; }); if (!best) { const nx = ents.find(x => x.e && !x.e.pump); best = nx ? nx.e : null; } return best; };
      let m; CAP_RX.lastIndex = 0; while ((m = CAP_RX.exec(s))) { const e = eqAt(m.index); if (e && !e.cap && !/\b(barg?|bar|°c|deg|kg\/cm)/i.test(s.slice(m.index + m[0].length, m.index + m[0].length + 4))) { e.cap = capName(m[1], m[2]); touched.add(e); } }
      MOC_RX.lastIndex = 0; while ((m = MOC_RX.exec(s))) { const e = eqAt(m.index); if (!e) continue; const mo = mocName(m[1]);
        if (/^(GLR|MSGL)$/.test(mo) && e.sym === 'reactor') { e.moc = 'GLR'; } else if (mo === 'SSR' && e.sym === 'reactor') { e.moc = e.moc || 'SS316'; } else if (!e.moc) e.moc = mo; touched.add(e); }
      if (/\bjacket(ed)?\b|\blimpet\b|\bhalf[- ]pipe\b|\bcoil\b/i.test(s)) { const e = eqAt(s.search(/jacket|limpet|half[- ]pipe|coil/i)) || [...eqs].reverse().find(q => JACKETED.has(q.sym)); if (e) e.flags.jacket = true; }
      /* utilities */
      UTIL.forEach(u => { const um = u.rx.exec(s); if (!um) return; if (/\b(to|into)\s+(the\s+)?(steam|cooling water|brine|chilled water|hot water)\s+(header|return)/i.test(s) && !/jacket|cooled|heated|on\b/i.test(s)) return;
        let e = null; ents.forEach(x => { if (x.e && !x.e.pump && !x.e.opc && x.mn.i < um.index) e = x.e; });
        if (!e) { const nx = ents.find(x => x.e && !x.e.pump && !x.e.opc); e = nx ? nx.e : null; }
        if (!e && /jacket|coil|limpet/i.test(s)) e = [...eqs].reverse().find(q => JACKETED.has(q.sym)) || null;
        if (!e) e = lastEq;
        if (!e) { ctx.bad.push(u.n + ' is mentioned, but not which equipment it serves.'); return; }
        if (!e.util.includes(u)) { e.util.push(u); utils.push({ e, u }); got.push((e.tag || e.name) + ': ' + u.n.toLowerCase() + (SHELL.has(e.sym) ? '' : ' on the jacket')); } });

      /* flows: each clause with "to / into / back / →" */
      const cls = clauses(s); let off = 0;
      cls.forEach(c => { const ci = s.indexOf(c.split(', ')[0], off); off = Math.max(off, ci); const cEnd = ci + c.length;
        const arrows = /→|->/.test(c), toM = /\b(back\s+to|to|into)\b/i.exec(c);
        if (!toM && !arrows) return;
        const inC = ents.filter(x => x.mn.i >= ci && x.mn.i < cEnd);
        const cs = UTIL.reduce((t, u) => t.replace(new RegExp(u.rx.source, 'gi'), ' '), c);
        let svc = null; for (const [rx, code] of STREAMS) if (rx.test(cs)) { svc = code; break; }
        const pumpX = inC.find(x => x.e && x.e.pump), pumpWord = /\bpump(ed|ing|s)?\b/i.test(c) && !/vacuum pump/i.test(c) || !!pumpX, pk = /\baodd\b|diaphragm pump/i.test(c) ? 'aodd' : /\bgear pump\b/i.test(c) ? 'gear' : 'pump';
        if (UTIL.some(u => u.rx.test(c)) && !inC.some(x => x.e && !x.e.pump) && /\b(jacket|coil|limpet)\b/i.test(c)) return;
        const eqIn = inC.filter(x => x.e && !x.e.pump);
        let src = null, dst = null;
        if (arrows) { const seq = eqIn.map(x => x.e); if (seq.length >= 2) { for (let k = 0; k + 1 < seq.length; k++) addFlow(seq[k], seq[k + 1], svc, k === 0 && pumpWord ? (pumpX ? pumpX.e.pump : true) : null, c, line, got, pk); prev = { e: seq[seq.length - 1], sent: si, svc }; } else ctx.bad.push('An arrow needs equipment on both sides.'); return; }
        const toAt = ci + toM.index, fromM = /\bfrom\b/i.exec(c), fromAt = fromM ? ci + fromM.index : -1;
        const after = eqIn.filter(x => x.mn.i > toAt), before = eqIn.filter(x => x.mn.i < toAt);
        dst = after.length ? after[0].e : null;
        if (fromAt >= 0) { const f = eqIn.find(x => x.mn.i > fromAt && (x.mn.i < toAt || fromAt > toAt)); src = f ? f.e : null; }
        if (!src && before.length) src = before[before.length - 1].e;
        if (!dst) { const tail = c.slice(toM.index + toM[0].length); const pm = PLACE_RX.exec(tail); const words = pm ? tail.slice(0, pm.index + pm[0].length) : tail.split(/\b(by|via|through|using|with|under|for)\b/i)[0];
          if (words && words.trim()) dst = place(words, 'to'); }
        if (!src && fromM) { const tail = c.slice(fromM.index + 4, toAt > ci + fromM.index ? toM.index : undefined); if (tail.trim() && !eqIn.length) src = place(tail, 'from'); else if (tail.trim()) src = place(tail, 'from'); }
        if (!src) { /* implicit source from the stream and what came before */
          const last = sym => [...eqs].reverse().find(q => sym.includes(q.sym) && q !== dst);
          const chained = prev && (prev.sent === si || /^\s*(then|and|back)\b/i.test(c));
          if (svc === 'PRC' && /condensate|distillate/i.test(c)) src = prev && prev.e.sym === 'cond' ? prev.e : last(['cond', 'hxn']);
          else if (svc === 'PRC' && /reflux/i.test(c)) src = chained ? prev.e : last(['hdrum', 'vessel']);
          else if (svc === 'ML') src = last(['centrifuge', 'cfilter', 'fpress', 'anfd']);
          else if (svc === 'N2') src = place('nitrogen header', 'from');
          else if (svc === 'SLD') src = last(['centrifuge', 'fpress', 'anfd', 'rcvd', 'traydryer', 'fbd']);
          else if (chained) src = prev.e;
          else if (['VNT', 'VAC'].includes(svc) && lastEq && lastEq !== dst) src = lastEq;
          else if (/^\s*(charge|charged|add|added|feed|fed|dose|dosed)\b/i.test(c) || ['SOL', 'PW'].includes(svc)) { const mat = new RegExp('\\b(' + SOLVENTS + '|dm water|process water|water|acid|caustic|alkali|lye|catalyst|reagent|raw material)\\b', 'i').exec(c); src = place((mat ? mat[1].toLowerCase() : 'feed') + ' supply', 'from'); }
          if (!svc && chained) svc = prev.svc; }
        if (src && !src.opc && src.sym === 'cond' && svc === 'PV' && dst && dst.sym !== 'cond') svc = 'PRC';
        if (src && dst && src === dst) { ctx.bad.push('A flow cannot start and end at ' + (src.tag || src.name) + '.'); return; }
        if (!src || !dst) { ctx.bad.push('In "' + c.trim() + '" I could not find ' + (!src ? 'where the flow starts' : 'where it goes') + '.'); return; }
        addFlow(src, dst, svc, pumpWord ? (pumpX ? pumpX.e.pump : true) : null, c, line, got, pk);
        prev = { e: dst, sent: si, svc: lines.length ? lines[lines.length - 1].s : svc }; });

      if (/\b(nitrogen|n2|n₂)\b/i.test(s) && /\b(blanket|blanketing|purg|inert)/i.test(s) && !/\b(to|into)\b/i.test(s)) ents.filter(x => x.e && !x.e.pump && !x.e.opc).forEach(x => addFlow(place('nitrogen header', 'from'), x.e, 'N2', null, s, line, got, 'pump'));
      const eqHere = ents.filter(x => x.e && !x.e.pump && !x.e.opc); if (eqHere.length) lastEq = eqHere[eqHere.length - 1].e;
      if (ctx.bad.length) ctx.bad.forEach(b => say(line, false, b));
      if (!ctx.bad.length && !got.length && !ents.length) say(line, false, 'Nothing I could draw in "' + s + '". Name the equipment (with a tag such as R-101) or say where a stream goes ("… to V-101").');
      else if (got.length || touched.size) say(line, true, [...touched].map(describe).concat(got).join('; '));
      else if (ents.length && !ctx.bad.length) say(line, true, ents.filter(x => x.e && !x.e.pump).map(x => describe(x.e)).join('; ')); });

    function describe(e) { return e.opc ? e.name : (e.tag ? e.tag + ' ' : '') + e.name + (e.cap ? ', ' + e.cap : '') + (e.moc ? ', ' + e.moc : ''); }
    function addFlow(src, dst, svc, pump, c, line, got, pk) {
      if (!svc) svc = guessSvc(src, dst);
      const l = { a: src, b: dst, s: svc, pump, pk: pk || 'pump', cv: /\b(flow control|controlled|fcv|control valve)\b/i.test(c), fm: /\b(flow ?meter|flowmeter|mag ?meter|rotameter)\b/i.test(c) ? (/rotameter/i.test(c) ? 'rotameter' : 'fm') : '',
        gravity: /\bgravity\b/i.test(c), h2: /\bhydrogen\b|\bh2\b|h₂/i.test(c), line };
      if (!lines.some(q => q.a === src && q.b === dst && q.s === svc)) lines.push(l);
      got.push((src.tag || src.name) + ' → ' + (dst.tag || dst.name) + ' (' + (l.h2 && svc === 'PV' ? 'hydrogen' : svcName(svc)) + (pump ? ', pump' + (pump !== true ? ' ' + pump : '') : '') + ')'); }
    function guessSvc(a, b) { const as = a.sym || '', bs = b.sym || '';
      if (b.opc && /vent/i.test(b.name)) return 'VNT'; if (b.opc && /vacuum/i.test(b.name)) return 'VAC'; if (b.opc && /etp|effluent|waste/i.test(b.name)) return 'EFF';
      if (['cond', 'scrubber', 'lrvp', 'dryvac', 'ejector'].includes(bs) && ['reactor', 'semibatch', 'cstr', 'autoclave', 'column', 'pcolumn', 'rcvd', 'anfd', 'traydryer', 'ffe', 'atfe', 'mee', 'crystallizer'].includes(as)) return bs === 'cond' ? 'PV' : bs === 'scrubber' ? 'VNT' : 'VAC';
      if (['centrifuge', 'fpress', 'anfd'].includes(as) && ['rcvd', 'traydryer', 'fbd', 'spray', 'mill', 'sifter', 'blender'].includes(bs)) return 'SLD';
      if (['rcvd', 'traydryer', 'fbd', 'mill', 'sifter'].includes(as)) return 'SLD';
      if (['reactor', 'semibatch', 'cstr', 'crystallizer'].includes(as) && ['centrifuge', 'fpress', 'anfd', 'cfilter'].includes(bs)) return 'SLR';
      if (as === 'cond') return 'PRC'; return 'PRC'; }

    if (!eqs.length && !lines.length) return { ok: false, report, T: null, summary: 'No equipment found.' };
    return build(eqs, lines, Object.values(places), title, report, opts); }

  /* ---------- layout and template ---------- */
  function build(eqs, lines, places, title, report, opts) {
    const S = (root.LNS && root.LNS.EQUIP) || {}; const size = e => S[e.sym] ? [S[e.sym].w, S[e.sym].h] : e.opc ? [120, 22] : [60, 80];
    const nodes = eqs.concat(places), proc = lines.filter(l => !['VNT', 'VAC', 'N2'].includes(l.s)), flow = lines.filter(l => l.s !== 'N2');
    /* rank along every flow (vapour and vents too); a line back to an earlier item (reflux, recycle) is ignored */
    const order = new Map(nodes.map((n, i) => [n, i])), rank = new Map(), back = new Set();
    const outs = n => flow.filter(l => l.a === n), seen = new Set(), stack = new Set();
    function dfs(n) { seen.add(n); stack.add(n); outs(n).forEach(l => { if (stack.has(l.b)) back.add(l); else if (!seen.has(l.b)) dfs(l.b); }); stack.delete(n); }
    nodes.filter(n => !flow.some(l => l.b === n)).concat(nodes.filter(n => n.sym === 'tank'), nodes).forEach(n => { if (!seen.has(n)) dfs(n); });
    const fwd = flow.filter(l => !back.has(l));
    nodes.forEach(n => rank.set(n, 0)); for (let it = 0; it < nodes.length; it++) fwd.forEach(l => { if (rank.get(l.b) < rank.get(l.a) + 1) rank.set(l.b, rank.get(l.a) + 1); });
    /* upper band: condensers, scrubbers, vacuum equipment */
    const UP = new Set(['cond', 'scrubber', 'lrvp', 'dryvac', 'ejector', 'carbon']), upper = n => !n.opc && UP.has(n.sym);
    let maxR = 0; nodes.forEach(n => { maxR = Math.max(maxR, rank.get(n)); });
    const X0 = 160, YM = 470, YU = 190, slot = {}, colW = [], colX = [0];
    /* a column is wider when its equipment carries utility connectors */
    nodes.forEach(n => { const r = rank.get(n); colW[r] = Math.max(colW[r] || 250, 250 + 60 * ((n.util || []).length)); });
    for (let r = 1; r <= maxR + 2; r++) colX[r] = colX[r - 1] + (colW[r - 1] || 250);
    nodes.filter(n => !n.opc || proc.some(l => l.a === n || l.b === n)).sort((a, b) => rank.get(a) - rank.get(b) || (flow.some(l => l.a === b) ? 1 : 0) - (flow.some(l => l.a === a) ? 1 : 0) || order.get(a) - order.get(b)).forEach(n => {
      const r = rank.get(n), band = upper(n) ? 'u' : 'm', k = r + band; slot[k] = (slot[k] || 0) + 1; const [, h] = size(n);
      n.x = X0 + colX[r] + (slot[k] - 1) * (band === 'u' ? 150 : 0); n.y = band === 'u' ? YU : YM + (slot[k] - 1) * 240; if (band === 'm' && h > 120) n.y -= (h - 100) / 2; });
    /* receivers right after a condenser sit a little lower, like a real layout */
    const T = { short: title || (opts.pfd ? 'PFD from description' : 'P&ID from description'), eq: [], ex: [], j: [], nz: [], ln: [], in: [] };
    eqs.forEach(e => { if (e.x == null) { e.x = X0 + colX[maxR + 1]; e.y = YM; } T.eq.push({ id: e.id, sym: e.sym, x: Math.round(e.x), y: Math.round(e.y), name: e.name, cap: e.cap, moc: e.moc, tag: e.tag || undefined }); });
    /* connectors that hang off one item (vents, N₂, utilities): stack them above or below it */
    const stackUp = {}, stackDn = {};
    function hang(e, up, dx) { const [w, h] = size(e), m = up ? stackUp : stackDn, i = m[e.id] = (m[e.id] || 0) + 1;
      return { x: Math.round(e.x + (dx || 0)), y: Math.round(up ? e.y - h / 2 - 105 - (i - 1) * 40 : e.y + h / 2 + 80 + (i - 1) * 40) }; }
    places.forEach(p => { if (p.x == null) { const l = lines.find(q => q.a === p || q.b === p), other = l ? (l.a === p ? l.b : l.a) : null;
        const pos = other ? hang(other, !['EFF', 'SLR', 'ML', 'PRC', 'SOL', 'SLD', 'PW'].includes(l.s) || /^From/.test(p.name), l.a === p ? -110 : 120) : { x: X0, y: YM + 300 }; p.x = pos.x; p.y = pos.y; }
      T.ex.push({ id: p.id, sym: 'opc', x: p.x, y: p.y, name: p.name }); });
    let nzN = 0; const topN = {}, TOPF = [-.36, -.2, -.42, -.1, -.28];
    const nz = (on, side, f) => { const id = 'n' + (nzN++); if (f === 'auto') { const i = topN[on.id + side] = (topN[on.id + side] || 0) + 1; f = TOPF[(i - 1) % TOPF.length]; } T.nz.push({ id, on: on.id, side, f }); return id; };
    const end = (n, other, out, s) => { if (n.opc) return n.id;
      if (['VNT', 'VAC', 'N2'].includes(s) && !(out ? ['lrvp', 'dryvac', 'scrubber', 'ejector'] : ['scrubber', 'lrvp', 'dryvac', 'ejector', 'cond']).includes(n.sym)) return nz(n, 't', 'auto');
      if (s === 'PV' && out && !['cond', 'hxn'].includes(n.sym)) return nz(n, 't', 'auto');
      return nz(n, 'auto', 0); };
    const pumpSet = (p, k) => [{ k: 'ball', t: .1 }, { k: 'strainer', t: .2 }, Object.assign({ k: k || 'pump', t: .32, pre: 'P' }, p !== true ? { tag: p } : {}), { k: 'check', t: .44 }, { k: 'ball', t: .56 }];
    const lineIdx = [];
    lines.forEach(l => { let items = [];
      if (l.pump && !l.gravity) items = pumpSet(l.pump, l.pk);
      else if (l.s === 'N2') items = [{ k: 'ball', t: .2 }, { k: 'prv', t: .4, pre: 'PCV' }, { k: 'check', t: .6 }];
      else if (l.s === 'PV' && l.h2) items = [{ k: 'ball', t: .2 }, { k: 'prv', t: .4, pre: 'PCV' }, { k: 'check', t: .6 }];
      else if (l.s === 'VNT' && l.b.opc && /atmosphere|safe/i.test(l.b.name)) items = [{ k: 'flamearr', t: .5 }];
      else if (l.s === 'PRC' && l.a.sym === 'cond') items = [{ k: 'sg', t: .4 }, { k: 'ball', t: .7 }];
      else if (['PV', 'VNT'].includes(l.s)) items = [];
      else if (['reactor', 'semibatch', 'cstr', 'autoclave', 'crystallizer', 'anfd'].includes(l.a.sym)) items = [{ k: 'ball', t: .2, tag: 'FBV' }];
      else if (l.s === 'SLD') items = [];
      else items = [{ k: 'ball', t: .5 }];
      if (l.fm) items.push({ k: l.fm, t: items.length ? Math.min(.8, items[items.length - 1].t + .12) : .5, pre: l.fm === 'fm' ? 'FT' : 'FI' });
      if (l.cv) items.push({ k: 'cv', t: Math.min(.86, (items.length ? items[items.length - 1].t : .5) + .12), pre: 'FCV', fail: 'FC' });
      items.forEach(x => { if (x.tag === 'FBV') { delete x.pre; } });
      lineIdx.push(T.ln.length); T.ln.push({ f: end(l.a, l.b, true, l.s), t: end(l.b, l.a, false, l.s), s: l.s, route: 'auto', items: items.map(x => { const o = { k: x.k, t: +x.t.toFixed(2) }; if (x.pre) o.pre = x.pre; if (x.tag) o.tag = x.tag; if (x.fail) o.fail = x.fail; return o; }) }); });
    /* utilities: supply into the lower side of a jacket or the shell, return from the upper side */
    eqs.forEach(e => e.util.forEach((u, k) => { const shell = SHELL.has(e.sym), [w, h] = size(e);
      const sup = { id: 'U' + e.id + k + 's', sym: 'opc', name: u.n + (u.s === 'STM' ? ' from header' : ' supply'), x: 0, y: 0 }, ret = { id: 'U' + e.id + k + 'r', sym: 'opc', name: u.s === 'STM' ? 'Condensate return' : u.n + ' return', x: 0, y: 0 };
      if (shell && (e.sym === 'reboiler' || e.sym === 'hxn')) { const a = hang(e, e.sym === 'reboiler', -60), c2 = hang(e, e.sym !== 'reboiler', 60); sup.x = a.x; sup.y = a.y; ret.x = c2.x; ret.y = c2.y; }
      else if (shell) { sup.x = Math.round(e.x + w / 2 + 150); sup.y = Math.round(e.y + h / 4 + k * 70); ret.x = sup.x; ret.y = Math.round(e.y - h / 4 - k * 70); }
      else { const a = hang(e, false, -w / 2 - 110), b = hang(e, true, w / 2 + 110); sup.x = a.x; sup.y = a.y; ret.x = b.x; ret.y = b.y; }
      T.ex.push(sup, ret);
      const steam = u.s === 'STM', fIn = Math.max(-.42, Math.min(.42, (steam ? -.15 : .32) - k * .13)), fOut = Math.max(-.42, Math.min(.42, (steam ? .36 : -.18) - k * .13));
      const inN = shell ? nz(e, e.sym === 'reboiler' ? 't' : e.sym === 'hxn' ? 'b' : 'r', e.sym === 'hxn' ? -.3 + k * .1 : e.sym === 'reboiler' ? .3 : .35 - k * .12) : nz(e, 'l', fIn);
      const outN = shell ? nz(e, e.sym === 'reboiler' ? 'b' : e.sym === 'hxn' ? 't' : 'r', e.sym === 'hxn' ? .3 - k * .1 : e.sym === 'reboiler' ? .3 : -.35 + k * .12) : nz(e, 'r', fOut);
      T.ln.push({ f: sup.id, t: inN, s: u.s, route: 'auto', items: [{ k: 'ball', t: .5 }] });
      const ri = T.ln.length; T.ln.push({ f: outN, t: ret.id, s: u.r, route: 'auto', items: steam ? [{ k: 'trap', t: .5, pre: 'ST' }] : [{ k: 'ball', t: .5 }] });
      if (!steam) T.in.push({ k: 'TI', on: 'line:' + ri, t: .25, dy: -36 }); }));
    /* tanks and receivers vented somewhere? if not, add a vent with a flame arrester */
    eqs.forEach(e => { if (e.sym !== 'tank' || lines.some(l => l.a === e && ['VNT', 'VAC'].includes(l.s))) return;
      const p = hang(e, true, 50), id = 'V' + e.id; T.ex.push({ id, sym: 'opc', x: p.x, y: p.y, name: 'Vent to safe location' }); T.ln.push({ f: nz(e, 't', 'auto'), t: id, s: 'VNT', route: 'auto', items: [{ k: 'flamearr', t: .5 }] }); });
    /* suggested instruments, ISA letters, by equipment type */
    const IN = { reactor: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['RD', 22, 'field']], semibatch: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['RD', 22, 'field']], cstr: [['TT', -12, 'dcs'], ['LT', 12, 'dcs'], ['PSV', 22, 'field']],
      autoclave: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['PSV', 22, 'field']], jvessel: [['TT', -10, 'dcs'], ['PT', 10, 'dcs']], crystallizer: [['TT', -12, 'dcs'], ['PT', 12, 'dcs']],
      vessel: [['LG', -12, 'field'], ['PI', 12, 'field']], hdrum: [['LT', -20, 'dcs'], ['PI', 20, 'field']], tank: [['LT', -20, 'dcs']], column: [['TT', -10, 'dcs'], ['PDT', 10, 'dcs'], ['PSV', 14, 'field']], pcolumn: [['TT', -10, 'dcs'], ['PDT', 10, 'dcs'], ['PSV', 14, 'field']],
      centrifuge: [['SI', 24, 'panel'], ['IT', -24, 'panel']], anfd: [['TT', -12, 'dcs'], ['PT', 12, 'dcs']], rcvd: [['TT', -20, 'dcs'], ['PT', 20, 'dcs']], traydryer: [['TT', -20, 'dcs']], fbd: [['TT', -20, 'dcs'], ['PDT', 20, 'dcs']],
      scrubber: [['PDT', -10, 'dcs'], ['AT', 10, 'dcs']], cfilter: [['PDI', 8, 'field']], decanter: [['LT', -20, 'dcs']], ffe: [['TT', -10, 'dcs'], ['PT', 10, 'dcs']], atfe: [['TT', -10, 'dcs'], ['PT', 10, 'dcs']] };
    eqs.forEach(e => { (IN[e.sym] || []).forEach(([k, ax, mount], i) => { const [w, h] = size(e); T.in.push({ k, on: e.id, ax, dx: ax < 0 ? -42 - i * 6 : 42 + i * 6, dy: -h / 2 - 34 - (k === 'RD' || k === 'PSV' ? 0 : 10), mount }); }); });
    lineIdx.forEach((li, i) => { const ln = T.ln[li], p = ln.items.find(x => ['pump', 'aodd', 'gear'].includes(x.k)); if (p) T.in.push({ k: 'PI', on: 'line:' + li, t: Math.min(.9, p.t + .17), dy: 40 }); });
    const nPump = lines.filter(l => l.pump && !l.gravity).length;
    T.note = opts.pfd ? 'Drawn from a written process description: check it against your process.' : 'Drawn from a written process description. Valves and instruments added by the tool are suggestions: check them against your process.';
    const summary = eqs.length + ' equipment, ' + lines.length + ' process line' + (lines.length === 1 ? '' : 's') + (nPump ? ', ' + nPump + ' pump' + (nPump === 1 ? '' : 's') : '') + (eqs.some(e => e.util.length) ? ', ' + eqs.reduce((a, e) => a + e.util.length, 0) + ' utility connection' + (eqs.reduce((a, e) => a + e.util.length, 0) === 1 ? '' : 's') : '');
    return { ok: true, T, report, summary }; }

  /* ---------- examples ---------- */
  const EXAMPLES = [
    { k: 'reactor', n: 'Reactor with condenser and receiver', t: 'Title: Reaction block\nReactor R-101: 5 KL GLR, jacketed, with agitator.\nCharge toluene from storage tank T-101 to R-101 by pump P-101.\nVapour from R-101 to condenser E-101 on cooling water, condensate to receiver V-101, reflux back to R-101.\nR-101 jacket: steam heating and chilled brine cooling.\nNitrogen to R-101.\nVent from V-101 to scrubber SC-101.\nReaction mass from R-101 to centrifuge CF-101, mother liquor to ML tank T-102.' },
    { k: 'distill', n: 'Distillation column', t: 'Title: Solvent distillation\nFeed tank T-201, 10 KL, SS316.\nFeed from T-201 to distillation column C-201 by pump P-201 with flow control.\nOverhead vapour from C-201 to condenser E-201 on cooling water.\nCondensate to reflux drum V-201.\nReflux from V-201 back to C-201 by pump P-202.\nDistillate from V-201 to product tank T-202 by pump P-203.\nC-201 bottom to reboiler E-202 heated by steam, vapour from E-202 back to C-201.\nBottoms from C-201 to residue tank T-203 by pump P-204.\nVent from V-201 to vacuum system.' },
    { k: 'hydro', n: 'Hydrogenation', t: 'Title: Hydrogenation\nHydrogenator R-301: 2 KL, SS316, jacketed with cooling water.\nNitrogen to R-301 for purging.\nHydrogen from cylinder bank to R-301.\nVent from R-301 to safe location.\nReaction mass from R-301 to sparkler filter F-301 to remove catalyst.\nFiltrate from F-301 to hold tank V-301.' },
    { k: 'recovery', n: 'Solvent recovery under vacuum', t: 'Title: Solvent recovery\nCrude solvent from ML tank T-401 to still R-401 by pump P-401.\nR-401: 6 KL, SS316, jacketed with steam.\nVapour from R-401 to packed column C-401, then to condenser E-401 on chilled water.\nCondensate to receiver V-401.\nVacuum from V-401 to vacuum pump VP-401.\nRecovered solvent from V-401 to solvent tank T-402 by pump P-402.\nResidue from R-401 to drum filling.' },
    { k: 'cfd', n: 'Centrifuge and dryer', t: 'Title: Isolation and drying\nCrystallizer CR-501: 4 KL, SS316, jacketed with brine.\nSlurry from CR-501 to centrifuge CF-501.\nMother liquor to ML tank T-501.\nWet cake from CF-501 to rotocone dryer D-501 heated by hot water.\nVapour from D-501 to condenser E-501 on chilled water, condensate to receiver V-501.\nVacuum from V-501 to vacuum pump VP-501.\nDry product from D-501 to packing.' },
    { k: 'scrub', n: 'Vent condenser and scrubber', t: 'Title: Vent treatment\nVent from reactor R-601 to vent condenser E-601 on brine, then to scrubber SC-601.\nScrubber liquor from tank T-601 to SC-601 by pump P-601.\nSC-601 bottom back to T-601.\nVent from SC-601 to atmosphere.\nSpent liquor from T-601 to ETP.' }
  ];

  const api = { parse, EXAMPLES, _sentences: sentences, _clauses: clauses };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; root.PCE_PIDTEXT = api;
})(typeof window !== 'undefined' ? window : globalThis);
