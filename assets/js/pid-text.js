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
  const NOT_TAG_BEFORE = /\b(hastelloy|alloy|api|astm|is|en|din|iso|class|sch|schedule|asme|ansi|pn|grade)\s*$/i;

  /* things that are not equipment but can be a line end */
  const PLACE_RX = /\b(atmosphere|safe location|safe place|header|battery limit|etp|effluent treatment|drain|vacuum system|vacuum line|recovery|solvent recovery|packing|drum filling|tanker|cylinder bank|cylinders?|incinerator|flare|stores|warehouse|next stage|next step|hazardous waste|waste)\b/i;

  /* ---------- materials, sizes, streams ---------- */
  const MOC_RX = /\b(glr|msgl|ssr|ss\s?-?\s?316\s?l|ss\s?-?\s?316|ss\s?-?\s?304\s?l|ss\s?-?\s?304|msrl|ms\s?-?\s?rl|ms|cs|pp|frp|pvdf|ptfe[- ]lined|ptfe|hdpe|hastelloy(?:\s?c-?\s?\d+)?|alloy\s?20|titanium|glass)\b/gi;
  function mocName(m) { const u = m.toUpperCase().replace(/\s+/g, ' ').replace(/^SS\s?-?\s?/, 'SS').replace(/^MS\s?-?\s?RL$/, 'MSRL');
    if (/^HASTELLOY/.test(u)) return 'Hastelloy' + (u.replace(/^HASTELLOY\s?/, '') ? ' ' + u.replace(/^HASTELLOY\s?/, '').replace(/\s/g, '') : '');
    if (u === 'GLASS') return 'Glass'; if (u === 'TITANIUM') return 'Titanium'; if (/^ALLOY/.test(u)) return 'Alloy 20'; if (/^PTFE[- ]LINED/.test(u)) return 'PTFE-lined'; return u.replace(/\s/g, ''); }
  const CAP_RX = /(?<![\w.-])(\d{1,6}(?:\.\d{1,3})?)\s?(kl|kilolit(?:re|er)s?|m3\/h|m³\/h|m3\/hr|m³\/hr|kg\/h|kg\/hr|tph|m3|m³|cum|m2|m²|sq\.?\s?m|mm\s?id|mm|kw|tr|litres?|liters?|ltrs?|l|"|inch(?:es)?)(?![a-z0-9])/gi;
  function capName(n, u) { u = u.toLowerCase().replace(/\s/g, '');
    const map = { kl: 'KL', m3: 'm³', 'm³': 'm³', cum: 'm³', m2: 'm²', 'm²': 'm²', sqm: 'm²', 'sq.m': 'm²', mmid: 'mm ID', mm: 'mm', kw: 'kW', tr: 'TR', tph: 'TPH', '"': '"', inch: '"', inches: '"', in: '"', 'kg/h': 'kg/h', 'kg/hr': 'kg/h', 'm3/h': 'm³/h', 'm³/h': 'm³/h', 'm3/hr': 'm³/h', 'm³/hr': 'm³/h' };
    if (/^kilolit/.test(u)) u = 'kl'; if (/^(litres?|liters?|ltrs?|l)$/.test(u)) return n + ' L'; const s = map[u] || u; return s === '"' ? n + '"' : n + ' ' + s; }
  const SOLVENTS = 'toluene|methanol|ethanol|acetone|ipa|isopropanol|isopropyl alcohol|mdc|dichloromethane|methylene chloride|thf|dmf|dmso|hexane|heptane|cyclohexane|xylene|ethyl acetate|etoac|acetonitrile|mibk|mek|chloroform|edc|1,2-dichloroethane|dioxane|2-methf|mtbe|dipe|n-butanol|butanol|solvent|solvents';
  const STREAMS = [
    [/\b(vent|vents|off-?gas|off gases|exhaust|non-?condensables?)\b/i, 'VNT'],
    [/\bvacuum\b/i, 'VAC'],
    [/\b(nitrogen|n2|n₂)\b/i, 'N2'],
    [/\b(hydrogen|h2|h₂)\b/i, 'H2'],
    [/\b(vapou?rs?|overheads?|overhead vapou?r)\b/i, 'PV'],
    [/\b(wet cake|cake|solids?|powder|dry product|crystals)\b/i, 'SLD'],
    [/\b(mother liquors?|ml(?!\s+(?:tank|receiver|vessel))|filtrate|centrate)\b/i, 'ML'],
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
    { rx: /\b(cooling water|cooling tower water|ct water|cw|ctw|tower water)\b/i, s: 'CWS', r: 'CWR', n: 'Cooling water' },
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

  const svcName = c => ({ PRC: 'process', SOL: 'solvent', ML: 'mother liquor', SLR: 'slurry', PV: 'vapour', SLD: 'solids', VNT: 'vent', VAC: 'vacuum', N2: 'nitrogen', H2: 'hydrogen', EFF: 'effluent', PW: 'water', DMW: 'DM water', CND: 'condensate' })[c] || c;
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
  const normTag = (p, n, s) => (p.toUpperCase() + '-' + n + (s || '').toUpperCase());

  /* ---------- sentences and clauses ---------- */
  const ABBR = /(?:^|\s)(no|nos|approx|e\.g|i\.e|max|min|dia|ref|fig|vs|sr|qty|wt|vol|temp|cap|appx|abt|op)$/i;
  const MAXC = 20000;
  function sentences(text) { const out = []; let t = String(text || '').replace(/\r/g, ''); if (t.length > MAXC) { const cut = t.lastIndexOf('\n', MAXC); t = t.slice(0, cut > 0 ? cut : MAXC); out.cut = true; } t.split('\n').forEach((raw, li) => {
      raw = raw.replace(/^\s*(?:[-*•]|\(?\d{1,3}[.)]|step\s*\d+\s*[:.)-]?)\s+/i, '');
      let start = 0; const re = /[.;](?=\s|$)/g; let m;
      const push = t => { t = t.trim(); if (t && /[A-Za-z0-9]/.test(t)) out.push({ s: t, line: li + 1 }); };
      while ((m = re.exec(raw))) { const before = raw.slice(start, m.index);
        if (m[0] === '.' && (ABBR.test(before) || /\d$/.test(before) && /^\s*\d/.test(raw.slice(m.index + 1)))) continue;
        push(before); start = m.index + 1; }
      push(raw.slice(start)); });
    return out; }
  /* a sentence holds several flows when commas or "and" separate parts that each have their own "to" */
  const TO_RX = /\b(back\s+to|to|into|collects?\s+in|collected\s+in|enters?|goes\s+to)\b/i;
  function clauses(s) { const parts = s.split(/\s*,\s*|\s+and then\s+|\s+then\s+|\s+and\s+(?=(?:the\s+)?(?:[\w-]+\s+){0,4}(?:to|into|back)\b)/i).filter(Boolean); const out = [];
    parts.forEach(p => { if (out.length && !(TO_RX.test(p) || /→|->/.test(p))) out[out.length - 1] += ', ' + p; else out.push(p); }); return out; }
  /* "heat to 80 °C", "cool to 0 °C", "in 2 hours": numbers after "to" are not destinations */
  const cleanTo = c => c.replace(/\b(to|upto|up to)\s+[-−]?\d+(?:\.\d+)?\s*(?:°\s?c|°|deg\w*|c\b|bar\w*|kg\w*|%|mbar|torr|mm\s?hg|rpm|hours?|hrs?|h\b|min\w*|ppm)/gi, ' ');
  /* how a line is driven: these words must not decide what the line carries */
  const DRIVE_RX = /\b(by|using|under|with|via|through)\s+(?:the\s+)?(?:vacuum|nitrogen(?:\s+pressure)?|n2(?:\s+pressure)?|n₂(?:\s+pressure)?|pressure|gravity|[\w-]*\s*pump(?:\s+[A-Za-z]{1,3}-?\d+[A-Za-z]?)?|aodd|transfer pump)/gi;

  /* ---------- parse ---------- */
  function parse(text, opts) {
    opts = opts || {}; const sents = sentences(text), report = [], eqs = [], byTag = {}, lines = [];
    if (sents.cut) report.push({ line: 0, ok: false, msg: 'The text is longer than ' + MAXC.toLocaleString('en-IN') + ' characters, so only the first part was read. Split the process into two drawings.' });
    let title = '', lastEq = null;
    const say = (line, ok, msg) => report.push({ line, ok, msg });

    function newEq(sym, tag, name, guessed) { const e = { id: 'Q' + eqs.length, sym, tag: tag || '', name: name || NAMEOF[sym] || 'Equipment', cap: '', moc: '', util: [], guessed: !!guessed, seen: 0 }; eqs.push(e); if (tag) byTag[tag] = e; return e; }
    const UNITW = /^(kl|l|ltr|litres?|m3|m³|m2|m²|mm|kw|tph|tr|nos?|x)$/i;
    function nameBefore(s, idx, noun) { const words = s.slice(0, idx).trim().split(/\s+/), keep = [];
      for (let i = words.length - 1; i >= 0 && keep.length < 2; i--) { const raw = words[i], w = raw.replace(/[^A-Za-z-]/g, ''); MOC_RX.lastIndex = 0;
        if (!w || /\d/.test(raw) || /[,:;(]$/.test(raw) || STOP.has(w.toLowerCase()) || UNITW.test(w) || MOC_RX.test(w) || typeOf(w)) break;
        keep.unshift(/^[A-Z0-9]{2,4}$/.test(w) ? w : w.toLowerCase()); }
      MOC_RX.lastIndex = 0; return cap1((keep.join(' ') + ' ' + noun).trim()); }
    /* gap between a tag and its type word: "R-101 reactor", "R-101: reactor", "R-101 is a 5 KL reactor" */
    const okGap = g => /^[\s:(,=-]{0,3}$/.test(g) || /^\s*(?:,|:|-|=)?\s*(?:is|was)?\s*(?:an?\s+)?(?:[\w.″"³²]+\s+){0,3}$/i.test(g) && !/\b(to|into|from|by|via|and|then|with|on|in|under|of|for|back)\b/i.test(g) && !TAG_SCAN.test(g);
    const TAG_SCAN = /[A-Za-z]{1,3}-\d/;

    /* every equipment mention in a sentence, with its tag, type and position */
    function mentions(s) { const tags = [], types = [], out = []; let m;
      TAG_RX.lastIndex = 0; while ((m = TAG_RX.exec(s))) { const pre = (m[1] || m[4]), num = m[2] || m[5], sfx = m[3] || m[6] || '';
        if (NOT_TAG_BEFORE.test(s.slice(0, m.index))) continue; if (!m[1] && !PREFIX[pre.toUpperCase()]) continue; if (/^(ss|ms|cs|sch|api|is|pn|dn|nb|en|no)$/i.test(pre)) continue;
        tags.push({ i: m.index, j: m.index + m[0].length, tag: normTag(pre, num, sfx), pre: pre.toUpperCase() }); }
      const plc = []; const PG = new RegExp(PLACE_RX.source, 'gi'); while ((m = PG.exec(s))) plc.push([m.index, m.index + m[0].length]);
      TYPE_RX.lastIndex = 0; while ((m = TYPE_RX.exec(s))) { if (plc.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
        const t = typeOf(m[0]); types.push({ i: m.index, j: m.index + m[0].length, word: m[0], t }); }
      const used = new Set();
      types.forEach(ty => { let near = tags.find(tg => !used.has(tg) && tg.i >= ty.j && /^[\s:(]{0,3}$/.test(s.slice(ty.j, tg.i)));
        if (!near) near = [...tags].reverse().find(tg => !used.has(tg) && tg.j <= ty.i && okGap(s.slice(tg.j, ty.i)));
        if (!near && ty.t[1] === 'reactor' && /^still$/i.test(ty.word) && !/\bthe\s+$/i.test(s.slice(0, ty.i))) return; /* "the mass is still hot" */
        if (near) used.add(near); out.push({ i: Math.min(ty.i, near ? near.i : ty.i), j: Math.max(ty.j, near ? near.j : ty.j), type: ty, tag: near ? near.tag : '', pre: near ? near.pre : '' }); });
      tags.filter(tg => !used.has(tg)).forEach(tg => out.push({ i: tg.i, j: tg.j, type: null, tag: tg.tag, pre: tg.pre }));
      return out.sort((a, b) => a.i - b.i); }

    sents.forEach(({ s }) => { const t = /^\s*(title|drawing|name)\s*[:\-]\s*(.+)$/i.exec(s); if (t && !title) title = t[2].trim().slice(0, 80); });
    /* definitions first, so "R-101" used before "Reactor R-101" still gets the right symbol */
    sents.forEach(({ s }) => mentions(s).forEach(mn => { if (!mn.tag || !mn.type || mn.type.t[1] === '@pump') return;
      if (!byTag[mn.tag] || byTag[mn.tag].guessed) { const e = byTag[mn.tag] || newEq(mn.type.t[1], mn.tag); e.sym = mn.type.t[1]; e.name = nameBefore(s, mn.type.i, mn.type.word.toLowerCase()); e.guessed = false; } }));
    /* then bare tags with a known letter: R-101 is a reactor, V-101 a receiver */
    sents.forEach(({ s }) => mentions(s).forEach(mn => { if (!mn.tag || mn.type || byTag[mn.tag]) return; const sym = PREFIX[mn.pre]; if (sym && sym !== '@pump') newEq(sym, mn.tag, NAMEOF[sym], true); }));

    function resolve(mn, s, ctx) { /* -> equipment, or {pump} */
      if (mn.type && mn.type.t[1] === '@pump' || !mn.type && mn.pre === 'P') return { pump: mn.tag || true };
      if (mn.tag && byTag[mn.tag]) return byTag[mn.tag];
      if (mn.tag) { ctx.bad.push('I do not know what ' + mn.tag + ' is. Write its type too, for example "receiver ' + mn.tag + '".'); return null; }
      const sym = mn.type.t[1], same = eqs.filter(e => e.sym === sym);
      const nm = nameBefore(s, mn.i, mn.type.word.toLowerCase());
      const named = same.find(e => e.name.toLowerCase() === nm.toLowerCase()); if (named) return named;
      if (same.length && (/\b(the|same|this|that)\s*$|\bback\s+to\s*$/i.test(s.slice(0, mn.i)) || nm.toLowerCase() === mn.type.word.toLowerCase())) return same[same.length - 1];
      return newEq(sym, '', nm); }

    const places = {};
    function place(words, dir) { let w = words.replace(/\s+/g, ' ').trim().replace(/^(the|a|an)\s+/i, ''); w = w.replace(/\b(by|via|through|using|with|under|on|for)\b.*$/i, '').replace(/[,.;:]+$/, '').trim();
      if (!w || w.length > 40 || /^\d/.test(w)) return null; let name = (dir === 'to' ? 'To ' : 'From ') + w; if (/^(atmosphere|safe location|safe place)$/i.test(w)) name = dir === 'to' ? 'Vent to ' + w : 'From ' + w;
      name = cap1(name.replace(/\betp\b/i, 'ETP')); const key = name.toLowerCase(); if (!places[key]) { places[key] = { id: 'X' + Object.keys(places).length, opc: true, name, sym: 'opc', util: [] }; } return places[key]; }
    const lastOf = (syms, not) => [...eqs].reverse().find(q => syms.includes(q.sym) && q !== not && q.seen);

    let prev = null; /* previous flow, for "condensate to V-101", "then to SC-101" */
    sents.forEach(({ s, line }, si) => {
      if (/^\s*(title|drawing|name)\s*[:\-]/i.test(s)) { say(line, true, 'Title: ' + title); return; }
      const ctx = { bad: [] }, got = [], touched = new Set();
      const ms = mentions(s), ents = ms.map(mn => ({ mn, e: resolve(mn, s, ctx) })), real = ents.filter(x => x.e && !x.e.pump);
      real.forEach(x => { x.e.seen = 1; });
      const hasFlow = TO_RX.test(cleanTo(s)) || /→|->/.test(s);

      /* sizes and materials: next to the equipment they describe */
      const mask = s.replace(TAG_RX, t => ' '.repeat(t.length)).replace(MOC_RX, t => ' '.repeat(t.length)); TAG_RX.lastIndex = 0; MOC_RX.lastIndex = 0;
      const owner = (i, j) => { const after = real.find(x => x.mn.i >= j && /^[\s\w.″"³²-]{0,14}$/.test(s.slice(j, x.mn.i)) && !/\b(to|into|from|by|of)\b/i.test(s.slice(j, x.mn.i)));
        const before = [...real].reverse().find(x => x.mn.j <= i && /^[\s:,(=-]*(?:is|was)?\s*(?:an?\s+)?(?:of\s+)?(?:[\w.]+\s*){0,2}$/i.test(s.slice(x.mn.j, i)) && !/\b(to|into|from|by|via|with)\b/i.test(s.slice(x.mn.j, i)));
        if (before && (!after || i - before.mn.j <= after.mn.i - j)) return before.e; if (after) return after.e;
        if (!hasFlow) { let b = null; real.forEach(x => { if (x.mn.i <= i) b = x.e; }); return b || (real[0] && real[0].e) || null; } return null; };
      let m; const CR = new RegExp(CAP_RX.source, 'gi');
      while ((m = CR.exec(mask))) { const tail = mask.slice(m.index + m[0].length, m.index + m[0].length + 8); if (/^\s*(line|pipe|nb|dia|nozzle|hose|barg?|°|deg|kg\/cm)/i.test(tail)) continue;
        if (/^\s*each\b/i.test(tail)) { real.forEach(x => { if (!x.e.cap) { x.e.cap = capName(m[1], m[2]); touched.add(x.e); } }); continue; }
        const e = owner(m.index, m.index + m[0].length); if (e && !e.cap) { e.cap = capName(m[1], m[2]); touched.add(e); } }
      const MR = new RegExp(MOC_RX.source, 'gi');
      while ((m = MR.exec(s))) { if (/^[\s-]*\d/.test(s.slice(m.index + m[0].length)) && /^(ss|ms|cs|pp)$/i.test(m[1])) continue; const e = owner(m.index, m.index + m[0].length); if (!e) continue; const mo = mocName(m[1]);
        if (/^(GLR|MSGL)$/.test(mo) && e.sym === 'reactor') e.moc = 'GLR'; else if (mo === 'SSR' && e.sym === 'reactor') e.moc = e.moc || 'SS316'; else if (!e.moc) e.moc = mo; touched.add(e); }

      /* clause by clause: utilities on jackets and shells, then flows */
      const cls = clauses(s); let off = 0;
      cls.forEach(c0 => { const ci = Math.max(0, s.indexOf(c0.split(', ')[0], off)); off = ci; const cEnd = ci + c0.length; const c = cleanTo(c0);
        const inC = ents.filter(x => x.mn.i >= ci && x.mn.i < cEnd), eqIn = inC.filter(x => x.e && !x.e.pump);
        const toM = TO_RX.exec(c), arrows = /→|->/.test(c), flowy = !!toM || arrows;
        /* utilities */
        const utilHere = [];
        UTIL.forEach(u => { const ug = new RegExp(u.rx.source, 'gi'); let um; while ((um = ug.exec(c))) { const at = ci + um.index;
          const before = c.slice(Math.max(0, um.index - 28), um.index), after = c.slice(um.index + um[0].length, um.index + um[0].length + 30);
          const subject = /^\s*(?:the\s+)?(?:lp\s+|mp\s+|hp\s+|chilled\s+)?$/i.test(c.slice(0, um.index));
          const ctxOk = /\b(jacket|jacketed|coil|limpet|heated|cooled|heating|cooling|on|with|using|by|via|circulat\w*|shell|service)\s+(?:\w+\s+){0,2}$/i.test(before) || /^\s*(heating|cooling|on|in|jacket|circulation|side|supply|service)\b/i.test(after);
          let e = null;
          if (subject && flowy) { const d = eqIn.find(x => x.mn.i > ci + toM.index); e = d ? d.e : null; if (!e) continue; }
          else if (!flowy || ctxOk) { eqIn.forEach(x => { if (x.mn.i < at) e = x.e; }); if (!e) { const nx = eqIn.find(x => x.mn.i > at); e = nx ? nx.e : null; }
            if (!e && /jacket|coil|limpet/i.test(s)) e = [...eqs].reverse().find(q => JACKETED.has(q.sym) && q.seen) || null; if (!e) e = lastEq; }
          else continue;
          if (!e || e.opc) { ctx.bad.push(u.n + ' is mentioned, but not which equipment it serves.'); continue; }
          utilHere.push({ u, i: um.index, j: um.index + um[0].length, subject });
          if (!e.util.includes(u)) { e.util.push(u); got.push((e.tag || e.name) + ': ' + u.n.toLowerCase() + (SHELL.has(e.sym) ? '' : ' on the jacket')); } } });
        /* vacuum on R-101 by vacuum pump VP-101 / R-101 under vacuum from VP-101 */
        const vacEq = eqIn.find(x => ['lrvp', 'dryvac', 'ejector'].includes(x.e.sym)), vacOn = eqIn.find(x => !['lrvp', 'dryvac', 'ejector'].includes(x.e.sym));
        if (/\bvacuum\b/i.test(c) && vacEq && vacOn && (!toM || /\bvacuum\s+(on|in|for)\b|\bunder\s+vacuum\b/i.test(c))) { addFlow(vacOn.e, vacEq.e, 'VAC', null, c, line, got, 'pump', {}); prev = { e: vacEq.e, sent: si, svc: 'VAC' }; return; }
        if (!flowy) return;
        if (utilHere.some(x => x.subject)) return; /* "steam to R-101 jacket", "cooling water to E-101" */
        /* what the line carries: from the words, without tags, utilities, and how it is driven */
        let cs = c.replace(TAG_RX, ' ').replace(DRIVE_RX, ' '); TAG_RX.lastIndex = 0; utilHere.forEach(x => { cs = cs.slice(0, x.i) + ' '.repeat(x.j - x.i) + cs.slice(x.j); });
        let svc = null; for (const [rx, code] of STREAMS) if (rx.test(cs)) { svc = code; break; }
        const drive = (c.match(DRIVE_RX) || []).join(' ');
        const pumpX = inC.find(x => x.e && x.e.pump), pumpWord = /\b(pump(ed|ing|s)?|aodd)\b/i.test(c.replace(/vacuum pumps?/gi, ' ')) || !!pumpX;
        const pk = /\baodd\b|diaphragm pump/i.test(c) ? 'aodd' : /\bgear pump\b/i.test(c) ? 'gear' : 'pump';
        const pumpTag = pumpWord ? (pumpX ? pumpX.e.pump : true) : null, how = { drive, gravity: /\bgravity\b/i.test(c), pressure: /\b(nitrogen|n2|n₂)\s+pressure|\bpressure\s+transfer|\bby\s+(nitrogen|n2|n₂)\b/i.test(c), vacT: /\b(by|using)\s+vacuum\b|\bvacuum\s+transfer/i.test(c) && !['VAC', 'PV', 'VNT'].includes(svc) };
        if (how.pressure && svc === 'N2') svc = null;
        if (arrows) { const seq = eqIn.map(x => x.e); if (seq.length >= 2) { for (let k = 0; k + 1 < seq.length; k++) addFlow(seq[k], seq[k + 1], svc, k === 0 ? pumpTag : null, c, line, got, pk, how); prev = { e: seq[seq.length - 1], sent: si, svc: lastSvc() }; } else ctx.bad.push('An arrow needs equipment on both sides.'); return; }
        const toAt = ci + toM.index, fromM = /\bfrom\b/i.exec(c), fromAt = fromM ? ci + fromM.index : -1;
        const after = eqIn.filter(x => x.mn.i > toAt), before = eqIn.filter(x => x.mn.i < toAt);
        let src = null, dsts = [];
        /* "to X and Y" sends to both; "to X to Y" (or "to X, then to Y") goes through X */
        if (after.length) { dsts.push([after[0].e]); for (let k = 1; k < after.length; k++) { const gap = s.slice(after[k - 1].mn.j, after[k].mn.i);
            if (/\b(to|into|through|via)\b/i.test(gap)) dsts.push([after[k].e]); else if (/^\s*(,|and|&|or|\/)\s*(the\s+)?$/i.test(gap) || /^\s*(,\s*)?and\s+(the\s+)?$/i.test(gap)) dsts[dsts.length - 1].push(after[k].e); } }
        if (fromAt >= 0) { const f = eqIn.find(x => x.mn.i > fromAt && (x.mn.i < toAt || fromAt > toAt)); src = f ? f.e : null; }
        if (!src && before.length) src = before[before.length - 1].e;
        if (!dsts.length) { const tail = c.slice(toM.index + toM[0].length); const pm = PLACE_RX.exec(tail); const words = pm ? tail.slice(0, pm.index + pm[0].length) : tail.split(/\b(by|via|through|using|with|under|for|at)\b/i)[0];
          const p = words && words.trim() ? place(words, 'to') : null; if (p) dsts.push([p]); }
        if (!src && fromM && fromM.index < toM.index) { const tail = c.slice(fromM.index + 4, toM.index); if (tail.trim()) src = place(tail, 'from'); }
        const dst0 = dsts.length ? dsts[0][0] : null;
        if (!src) { /* implicit source from the stream and what came before */
          const chained = prev && (prev.sent === si || /^\s*(then|and|back)\b/i.test(c));
          if (/\b(condensate|distillate)\b/i.test(cs)) src = prev && prev.e.sym === 'cond' && prev.e !== dst0 ? prev.e : lastOf(['cond', 'hxn'], dst0);
          else if (/\breflux\b/i.test(cs)) src = chained && prev.e !== dst0 ? prev.e : lastOf(['hdrum', 'vessel'], dst0);
          else if (svc === 'ML') src = lastOf(['centrifuge', 'cfilter', 'fpress', 'anfd'], dst0);
          else if (svc === 'N2') src = place('nitrogen header', 'from');
          else if (svc === 'SLD') src = lastOf(['centrifuge', 'fpress', 'anfd', 'rcvd', 'traydryer', 'fbd'], dst0);
          else if (/\bbottoms?\b/i.test(cs)) src = lastOf(['column', 'pcolumn', 'reactor', 'semibatch', 'cstr'], dst0);
          else if (chained && prev.e !== dst0) src = prev.e;
          else if (['VNT', 'VAC'].includes(svc) && lastEq && lastEq !== dst0) src = lastEq;
          else if (/^\s*(charge|charged|add|added|feed|fed|dose|dosed)\b/i.test(c) || ['SOL', 'PW'].includes(svc)) { const mat = new RegExp('\\b(' + SOLVENTS + '|dm water|process water|hot water|water|acid|caustic|alkali|lye|catalyst|reagent|raw material|ethylene glycol|glycol)\\b', 'i').exec(c); src = place((mat ? mat[1].toLowerCase() : 'feed') + ' supply', 'from'); }
          if (!svc && chained) svc = prev.svc; }
        if (!src || !dsts.length) { ctx.bad.push('In "' + c0.trim() + '" I could not find ' + (!src ? 'where the flow starts' : 'where it goes') + '.'); return; }
        let a = src;
        dsts.forEach((group, gi) => { group.forEach(d => { if (d === a) { ctx.bad.push('A flow cannot start and end at ' + (d.tag || d.name) + '.'); return; }
            let sv = svc; if (a && !a.opc && a.sym === 'cond' && sv === 'PV' && !(d.sym === 'cond')) sv = 'PRC';
            addFlow(a, d, sv, gi === 0 ? pumpTag : null, c, line, got, pk, how); });
          a = group[group.length - 1]; });
        prev = { e: a, sent: si, svc: lastSvc() }; });

      /* control loops: "with level control", "temperature controlled", "LIC" */
      [[/\blevel\s+(?:control|controlled|controller|controls)\b|\blic\b/i, 'L', 'level'], [/\b(?:temperature|temp)\s+(?:control|controlled|controller|controls)\b|\btic\b/i, 'T', 'temperature'], [/\bpressure\s+(?:control|controlled|controller|controls)\b|\bpic\b/i, 'P', 'pressure']].forEach(([rx, k, word]) => {
        const m2 = rx.exec(s); if (!m2) return; if (opts.pfd) { const msg = 'Control loops are drawn on the P&ID, not on the PFD.'; if (!report.some(x => x.msg === msg)) say(line, true, msg); return; }
        const before = real.filter(x => x.mn.i < m2.index && !x.e.opc), flowSent = /\b(from|to|into)\b/i.test(s.slice(0, m2.index));
        /* "R-101 and R-102 with temperature control" puts a loop on each; in a flow sentence it goes on the last equipment named */
        let targ = before.length > 1 && !flowSent ? before.map(x => x.e) : before.length ? [before[before.length - 1].e] : [];
        if (!targ.length) { const nx = real.find(x => !x.e.opc), e0 = nx ? nx.e : lastEq; if (e0) targ = [e0]; }
        if (!targ.length || targ.some(e => e.opc)) { ctx.bad.push('Say which equipment the ' + word + ' control is on.'); return; }
        targ.forEach(e => { e.loops = e.loops || []; if (!e.loops.some(q => q.k === k)) { e.loops.push({ k, out: /\b(outlet|draw-?off|discharge|bottom)\b/i.test(s.slice(m2.index, m2.index + 60)), line, alts: targ.length > 1 ? [] : real.map(x => x.e).filter(q => !q.opc && q !== e) }); got.push((e.tag || e.name) + ': ' + word + ' control loop'); } }); });
      if (/\b(nitrogen|n2|n₂)\b/i.test(s) && /\b(blanket|blanketing|purg|inert)/i.test(s) && !hasFlow) real.forEach(x => addFlow(place('nitrogen header', 'from'), x.e, 'N2', null, s, line, got, 'pump', {}));
      if (real.length) lastEq = real[real.length - 1].e;
      ctx.bad.forEach(b => say(line, false, b));
      if (!ctx.bad.length && !got.length && !touched.size && !ents.length) say(line, false, 'Nothing I could draw in "' + s + '". Name the equipment (with a tag such as R-101) or say where a stream goes ("… to V-101").');
      else if (got.length || touched.size) say(line, true, [...touched].map(describe).concat(got).join('; '));
      else if (real.length && !ctx.bad.length) say(line, true, real.map(x => describe(x.e)).join('; ')); });

    function lastSvc() { return lines.length ? lines[lines.length - 1].s : null; }
    function describe(e) { return e.opc ? e.name : (e.tag ? e.tag + ' ' : '') + e.name + (e.cap ? ', ' + e.cap : '') + (e.moc ? ', ' + e.moc : ''); }
    function addFlow(src, dst, svc, pump, c, line, got, pk, how) { how = how || {};
      if (!svc) svc = guessSvc(src, dst);
      if (svc === 'VNT' && dst.opc && /vacuum/i.test(dst.name)) svc = 'VAC';
      if (svc === 'ML' && ['cfilter', 'carbon'].includes(src.sym)) svc = 'PRC';
      if (svc === 'PW' && /\bdm water\b/i.test(c)) svc = 'DMW';
      if (svc === 'PRC' && /\bcondensate\b/i.test(c) && src.util && src.util.some(u => u.s === 'STM') && src.sym !== 'cond') svc = 'CND';
      const l = { a: src, b: dst, s: svc, pump: how.gravity || how.pressure || how.vacT ? null : pump, pk: pk || 'pump', cv: /\b(flow control|controlled|fcv|control valve)\b/i.test(c), fm: /\b(flow ?meter|flowmeter|mag ?meter|rotameter)\b/i.test(c) ? (/rotameter/i.test(c) ? 'rotameter' : 'fm') : '',
        line, how };
      if (!lines.some(q => q.a === src && q.b === dst && q.s === svc)) lines.push(l);
      got.push((src.tag || src.name) + ' → ' + (dst.tag || dst.name) + ' (' + svcName(svc) + (l.pump ? ', pump' + (l.pump !== true ? ' ' + l.pump : '') : how.pressure ? ', pressure transfer' : how.vacT ? ', vacuum transfer' : how.gravity ? ', by gravity' : '') + ')'); }
    function guessSvc(a, b) { const as = a.sym || '', bs = b.sym || '';
      if (b.opc && /vacuum/i.test(b.name)) return 'VAC'; if (b.opc && /vent|atmosphere|safe/i.test(b.name)) return 'VNT'; if (b.opc && /etp|effluent|waste/i.test(b.name)) return 'EFF';
      if (['cond', 'scrubber', 'lrvp', 'dryvac', 'ejector'].includes(bs) && ['reactor', 'semibatch', 'cstr', 'autoclave', 'column', 'pcolumn', 'rcvd', 'anfd', 'traydryer', 'ffe', 'atfe', 'mee', 'crystallizer', 'reboiler'].includes(as)) return bs === 'cond' ? 'PV' : bs === 'scrubber' ? 'VNT' : 'VAC';
      if (['centrifuge', 'fpress', 'anfd'].includes(as) && ['rcvd', 'traydryer', 'fbd', 'spray', 'mill', 'sifter', 'blender'].includes(bs)) return 'SLD';
      if (['rcvd', 'traydryer', 'fbd', 'spray', 'mill', 'sifter', 'blender'].includes(as)) return 'SLD';
      if (['reactor', 'semibatch', 'cstr', 'crystallizer'].includes(as) && ['centrifuge', 'fpress', 'anfd', 'cfilter'].includes(bs)) return 'SLR';
      return 'PRC'; }

    /* an exchanger that only gets vapour and gives liquid is a condenser */
    eqs.forEach(e => { if (e.sym === 'hxn' && e.guessed && lines.some(l => l.b === e && l.s === 'PV') && !lines.some(l => l.b === e && l.s !== 'PV' && l.s !== 'N2')) { e.sym = 'cond'; e.name = 'Condenser'; } });
    lines.forEach(l => { if (l.s === 'PV' && l.a.sym === 'cond' && !(l.b.sym === 'cond')) l.s = 'PRC'; });
    /* anything mentioned but never connected */
    if (lines.length) eqs.forEach(e => { if (!lines.some(l => l.a === e || l.b === e) && !e.util.length) say(0, false, (e.tag || e.name) + ' is not connected to anything. Say where its streams come from or go to.'); });

    if (!eqs.length && !lines.length) return { ok: false, report, T: null, summary: 'No equipment found.' };
    return build(eqs, lines, Object.values(places), title, report, opts); }

  /* ---------- layout and template ---------- */
  const VERT = new Set('tank vessel hdrum sump reactor semibatch cstr autoclave pbr jvessel cond ct ffe atfe mee crystallizer centrifuge anfd cfilter carbon traydryer fbd rcvd spray mill sifter blender clarifier aeration'.split(' '));
  const COLS = new Set(['column', 'pcolumn', 'scrubber', 'extractor']), GASIN = new Set(['cond', 'scrubber', 'lrvp', 'dryvac', 'ejector', 'compressor']);
  const LIQ = new Set(['PRC', 'SOL', 'ML', 'SLR', 'EFF', 'PW', 'DMW', 'CND']);
  function build(eqs, lines, places, title, report, opts) {
    const S = (root.LNS && root.LNS.EQUIP) || {}; const size = e => e.opc ? [120, 22] : S[e.sym] ? [S[e.sym].w, S[e.sym].h] : [60, 80];
    /* PFD: vents and vacuum between two pieces of equipment are process gas; effluent and water lines are process lines; connectors for vents, vacuum and N₂ are left off */
    const dropped = [];
    if (opts.pfd) { lines = lines.filter(l => { if (['VNT', 'VAC'].includes(l.s) && !l.a.opc && !l.b.opc) { l.s = 'PV'; return true; } if (['EFF', 'PW', 'DMW', 'CND'].includes(l.s)) { l.s = 'PRC'; return true; }
        if (['VNT', 'VAC', 'N2'].includes(l.s)) { dropped.push(l); return false; } return true; });
      const used = new Set(); lines.forEach(l => { used.add(l.a); used.add(l.b); }); places = places.filter(p => used.has(p)); }
    /* tags for equipment and pumps written without one: next free number for that letter */
    const usedN = {}; const note = t => { const m = /^([A-Z]+)-(\d+)/.exec(t || ''); if (m) (usedN[m[1]] = usedN[m[1]] || new Set()).add(+m[2]); };
    eqs.forEach(e => note(e.tag)); lines.forEach(l => { if (typeof l.pump === 'string') note(l.pump); });
    const nextN = pre => { const u = usedN[pre] = usedN[pre] || new Set(); let n = u.size ? Math.max(...u) + 1 : 101; while (u.has(n)) n++; u.add(n); return pre + '-' + n; };
    eqs.forEach(e => { if (!e.tag && S[e.sym]) e.tag = nextN(S[e.sym].pre); }); lines.forEach(l => { if (l.pump === true) l.pump = nextN('P'); });

    const nodes = eqs.concat(places), proc = lines.filter(l => !['VNT', 'VAC', 'N2'].includes(l.s)), flow = lines.filter(l => l.s !== 'N2');
    /* rank along every flow; a line back to an earlier item (reflux, recycle) is ignored */
    const order = new Map(nodes.map((n, i) => [n, i])), rank = new Map(), back = new Set();
    const outs = n => flow.filter(l => l.a === n), seen = new Set(), stack = new Set();
    function dfs(n) { seen.add(n); stack.add(n); outs(n).forEach(l => { if (stack.has(l.b)) back.add(l); else if (!seen.has(l.b)) dfs(l.b); }); stack.delete(n); }
    const starts = nodes.filter(n => n.sym === 'tank' && outs(n).length).concat(nodes.filter(n => !flow.some(l => l.b === n)), nodes.filter(n => outs(n).length), nodes);
    starts.forEach(n => { if (!seen.has(n)) dfs(n); });
    const fwd = flow.filter(l => !back.has(l));
    nodes.forEach(n => rank.set(n, 0)); for (let it = 0; it < nodes.length; it++) fwd.forEach(l => { if (rank.get(l.b) < rank.get(l.a) + 1) rank.set(l.b, rank.get(l.a) + 1); });
    const UP = new Set(['cond', 'scrubber', 'lrvp', 'dryvac', 'ejector', 'carbon']), upper = n => !n.opc && UP.has(n.sym);
    let maxR = 0; nodes.forEach(n => { maxR = Math.max(maxR, rank.get(n)); });
    const X0 = 160, YM = 470, YU = 190, slot = {}, colW = [], colX = [0];
    nodes.forEach(n => { const r = rank.get(n); colW[r] = Math.max(colW[r] || 250, 250 + 60 * ((n.util || []).length) + 70 * ((n.loops || []).length)); });
    for (let r = 1; r <= maxR + 2; r++) colX[r] = colX[r - 1] + (colW[r - 1] || 250);
    nodes.filter(n => !n.opc || proc.some(l => l.a === n || l.b === n)).sort((a, b) => rank.get(a) - rank.get(b) || (flow.some(l => l.a === b) ? 1 : 0) - (flow.some(l => l.a === a) ? 1 : 0) || order.get(a) - order.get(b)).forEach(n => {
      const r = rank.get(n), band = upper(n) ? 'u' : 'm', k = r + band; slot[k] = (slot[k] || 0) + 1; const [, h] = size(n);
      n.x = X0 + colX[r] + (slot[k] - 1) * (band === 'u' ? 150 : 0); n.y = band === 'u' ? YU : YM + (slot[k] - 1) * 220; if (band === 'm' && h > 120) n.y -= (h - 100) / 2; n.fixed = true; });
    const T = { short: title || (opts.pfd ? 'PFD from description' : 'P&ID from description'), eq: [], ex: [], j: [], nz: [], ln: [], in: [] };
    eqs.forEach(e => { if (e.x == null) { e.x = X0 + colX[maxR + 1]; e.y = YM; } T.eq.push({ id: e.id, sym: e.sym, x: Math.round(e.x), y: Math.round(e.y), name: e.name, cap: e.cap, moc: e.moc, tag: e.tag || undefined }); });
    /* connectors that hang off one item (vents, N₂, utilities): stack them above or below it */
    const stackUp = {}, stackDn = {}, hung = [];
    function hang(e, up, dx) { const [, h] = size(e), m = up ? stackUp : stackDn, i = m[e.id] = (m[e.id] || 0) + 1;
      return { x: Math.round(e.x + (dx || 0)), y: Math.round(up ? e.y - h / 2 - 105 - (i - 1) * 40 : e.y + h / 2 + 80 + (i - 1) * 40), dir: up ? -1 : 1 }; }
    const addEx = (o, pos) => { o.x = pos.x; o.y = pos.y; o.dir = pos.dir || 1; T.ex.push(o); hung.push(o); return o; };
    places.forEach(p => { if (p.fixed) { T.ex.push({ id: p.id, sym: 'opc', x: Math.round(p.x), y: Math.round(p.y), name: p.name }); return; }
      const l = lines.find(q => q.a === p || q.b === p), other = l ? (l.a === p ? l.b : l.a) : null;
      const pos = other ? hang(other, !LIQ.has(l.s) && l.s !== 'SLD' || /^From/.test(p.name), l.a === p ? -110 : 120) : { x: X0, y: YM + 300 };
      addEx({ id: p.id, sym: 'opc', name: p.name }, pos); });
    let nzN = 0; const topN = {}, TOPF = [-.36, -.2, -.42, -.1, -.28];
    const nz = (on, side, f) => { const id = 'n' + (nzN++); if (f === 'auto') { const i = topN[on.id + side] = (topN[on.id + side] || 0) + 1; f = TOPF[(i - 1) % TOPF.length]; } T.nz.push({ id, on: on.id, side, f }); return id; };
    const end = (n, other, out, s) => { if (n.opc) return n.id;
      const gas = ['PV', 'VNT', 'VAC', 'N2', 'H2'].includes(s);
      if (!out && n.sym === 'scrubber' && gas) return nz(n, 'l', .3);                       /* gas enters a scrubber low */
      if (!out && n.sym === 'scrubber' && LIQ.has(s)) return nz(n, 'r', -.3);               /* scrubbing liquor goes in at the top */
      if (!out && COLS.has(n.sym) && s === 'PV' && other.sym === 'reboiler') return nz(n, 'r', .3);   /* reboiler return, low on the column */
      if (!out && COLS.has(n.sym) && s === 'PV') return nz(n, 'l', .32);                               /* vapour from a still enters low */
      if (!out && COLS.has(n.sym) && LIQ.has(s) && ['hdrum', 'vessel', 'cond'].includes(other.sym) && rank.get(other) > rank.get(n)) return nz(n, 'r', -.38); /* reflux near the top */
      if (out && COLS.has(n.sym) && s === 'PV') return nz(n, 't', 0);
      if (['VNT', 'VAC', 'N2', 'H2'].includes(s) && !(out ? ['lrvp', 'dryvac', 'scrubber', 'ejector'] : ['lrvp', 'dryvac', 'ejector', 'cond']).includes(n.sym)) return nz(n, 't', 'auto');
      if (s === 'PV' && out && !['cond', 'hxn'].includes(n.sym)) return nz(n, 't', 'auto');
      if (out && LIQ.has(s) && VERT.has(n.sym) && n.sym !== 'cond' && GASIN.has(other.sym)) return nz(n, 'b', .25); /* liquid leaves from the bottom */
      return nz(n, 'auto', 0); };
    const pumpSet = (p, k) => [{ k: 'ball', t: .1 }, { k: 'strainer', t: .2 }, Object.assign({ k: k || 'pump', t: .32, pre: 'P' }, typeof p === 'string' ? { tag: p } : {}), { k: 'check', t: .44 }, { k: 'ball', t: .56 }];
    const lineIdx = [];
    lines.forEach(l => { let items = [];
      const bottomOut = LIQ.has(l.s) || l.s === 'SLR';
      if (l.pump) items = pumpSet(l.pump, l.pk);
      else if (l.s === 'N2') items = [{ k: 'ball', t: .2 }, { k: 'prv', t: .4, pre: 'PCV' }, { k: 'check', t: .6 }];
      else if (l.s === 'H2') items = [{ k: 'ball', t: .2 }, { k: 'prv', t: .4, pre: 'PCV' }, { k: 'check', t: .6 }];
      else if (l.s === 'VNT' && l.b.opc && /atmosphere|safe/i.test(l.b.name)) items = [{ k: 'flamearr', t: .5 }];
      else if (l.s === 'PRC' && l.a.sym === 'cond') items = [{ k: 'sg', t: .4 }, { k: 'ball', t: .7 }];
      else if (['PV', 'VNT', 'SLD'].includes(l.s)) items = [];
      else if (bottomOut && ['reactor', 'semibatch', 'cstr', 'autoclave', 'crystallizer', 'anfd'].includes(l.a.sym)) items = [{ k: 'ball', t: .2, tag: 'FBV' }];
      else items = [{ k: 'ball', t: .5 }];
      if (l.s === 'CND') items.unshift({ k: 'trap', t: .3, pre: 'ST' });
      if (l.fm && !(l.cv && !opts.pfd && l.fm === 'fm')) items.push({ k: l.fm, t: items.length ? Math.min(.78, items[items.length - 1].t + .12) : .5, pre: l.fm === 'fm' ? 'FT' : 'FI' });
      if (l.cv && opts.pfd) { const t0 = Math.min(.8, (items.length ? items[items.length - 1].t : .5) + .1); items.push({ k: 'cv', t: t0, pre: 'FCV', fail: 'FC' }); }
      lineIdx.push(T.ln.length); T.ln.push({ f: end(l.a, l.b, true, l.s), t: end(l.b, l.a, false, l.s), s: l.s, route: 'auto', items: items.map(x => { const o = { k: x.k, t: +x.t.toFixed(2) }; if (x.pre && !x.tag) o.pre = x.pre; if (x.tag) o.tag = x.tag; if (x.fail) o.fail = x.fail; return o; }) }); });
    /* utilities. Heating media go in high and leave low (steam in at the top, condensate out at the bottom through a trap); cooling media go in low and leave high */
    eqs.forEach(e => e.util.forEach((u, k) => { const [w, h] = size(e), steam = u.s === 'STM', heat = steam || ['HWS', 'TF'].includes(u.s) && e.sym === 'reboiler';
      const sup = { id: 'U' + e.id + k + 's', sym: 'opc', name: u.n + (steam ? ' from header' : ' supply') }, ret = { id: 'U' + e.id + k + 'r', sym: 'opc', name: steam ? 'Condensate return' : u.n + ' return' };
      let inN, outN;
      if (e.sym === 'reboiler') { inN = nz(e, 't', .3); outN = nz(e, 'b', .3); addEx(sup, hang(e, true, 60)); addEx(ret, hang(e, false, 60)); }
      else if (e.sym === 'hxn') { const hi = nz(e, 't', heat ? -.3 + k * .12 : .3 - k * .12), lo = nz(e, 'b', heat ? .3 - k * .12 : -.3 + k * .12);
        inN = heat ? hi : lo; outN = heat ? lo : hi; addEx(sup, hang(e, heat, heat ? -70 : -70)); addEx(ret, hang(e, !heat, 70)); }
      else if (SHELL.has(e.sym)) { const fHi = -.35 + k * .12, fLo = .35 - k * .12; inN = nz(e, 'r', heat ? fHi : fLo); outN = nz(e, 'r', heat ? fLo : fHi);
        const x = Math.round(e.x + w / 2 + 150); addEx(sup, { x, y: Math.round(e.y + (heat ? -1 : 1) * (h / 4 + k * 70)), dir: heat ? -1 : 1 }); addEx(ret, { x, y: Math.round(e.y + (heat ? 1 : -1) * (h / 4 + k * 70)), dir: heat ? 1 : -1 }); }
      else { const fHi = -.15 - k * .13, fLo = .34 - k * .13; inN = nz(e, 'l', heat ? fHi : fLo); outN = nz(e, 'r', heat ? Math.min(.42, fLo + .04) : -.18 - k * .13);
        addEx(sup, hang(e, heat, -w / 2 - (e.loops && e.loops.length ? 170 : 110))); addEx(ret, hang(e, !heat, w / 2 + 110)); }
      (e.supIdx = e.supIdx || []).push({ u, i: T.ln.length }); T.ln.push({ f: sup.id, t: inN, s: u.s, route: 'auto', items: [{ k: 'ball', t: .3 }] });
      const ri = T.ln.length; T.ln.push({ f: outN, t: ret.id, s: u.r, route: 'auto', items: steam ? [{ k: 'ball', t: .25 }, { k: 'trap', t: .5, pre: 'ST' }] : [{ k: 'ball', t: .5 }] });
      if (!steam) T.in.push({ k: 'TI', on: 'line:' + ri, t: .25, dy: -36 }); }));
    /* tanks and receivers with nowhere to breathe get a vent: a breather valve under N₂, else a flame arrester */
    if (!opts.pfd) eqs.forEach(e => { if (!['tank', 'vessel', 'hdrum'].includes(e.sym) || lines.some(l => l.a === e && ['VNT', 'VAC'].includes(l.s))) return;
      const blanket = lines.some(l => l.b === e && l.s === 'N2'), id = 'V' + e.id; addEx({ id, sym: 'opc', name: blanket ? 'Vent to safe location (via PVRV)' : 'Vent to safe location' }, hang(e, true, 50));
      T.ln.push({ f: nz(e, 't', 'auto'), t: id, s: 'VNT', route: 'auto', items: [{ k: blanket ? 'breather' : 'flamearr', t: .5 }] }); e.vented = true; });
    /* suggested instruments, ISA letters, by equipment type */
    const IN = { reactor: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['WT', -24, 'dcs'], ['RD', 22, 'field']], semibatch: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['WT', -24, 'dcs'], ['RD', 22, 'field']], cstr: [['TT', -12, 'dcs'], ['LT', 12, 'dcs'], ['PSV', 22, 'field']],
      autoclave: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['WT', -24, 'dcs'], ['PSV', 22, 'field']], jvessel: [['TT', -10, 'dcs'], ['PT', 10, 'dcs'], ['LT', -20, 'dcs']], crystallizer: [['TT', -12, 'dcs'], ['PT', 12, 'dcs'], ['WT', -24, 'dcs'], ['RD', 22, 'field']],
      vessel: [['LG', -12, 'field'], ['PI', 12, 'field']], hdrum: [['LT', -20, 'dcs'], ['PI', 20, 'field']], tank: [['LT', -20, 'dcs']], column: [['TT', -10, 'dcs'], ['PDT', 10, 'dcs'], ['PSV', 14, 'field']], pcolumn: [['TT', -10, 'dcs'], ['PDT', 10, 'dcs'], ['PSV', 14, 'field']],
      centrifuge: [['SI', 24, 'panel'], ['IT', -24, 'panel']], anfd: [['TT', -12, 'dcs'], ['PT', 12, 'dcs']], rcvd: [['TT', -20, 'dcs'], ['PT', 20, 'dcs']], traydryer: [['TT', -20, 'dcs']], fbd: [['TT', -20, 'dcs'], ['PDT', 20, 'dcs']],
      scrubber: [['PDT', -10, 'dcs'], ['AT', 10, 'dcs']], cfilter: [['PDI', 8, 'field']], decanter: [['LT', -20, 'dcs']], ffe: [['TT', -10, 'dcs'], ['PT', 10, 'dcs']], atfe: [['TT', -10, 'dcs'], ['PT', 10, 'dcs']] };
    eqs.forEach(e => { const list = (IN[e.sym] || []).slice();
      if (['vessel', 'hdrum'].includes(e.sym) && !e.vented) list.push(['PSV', 20, 'field']);                       /* closed receiver: relief */
      if (e.sym === 'tank' && lines.some(l => l.b === e && l.pump)) list.push(['LSH', 22, 'dcs']);                    /* pumped in: independent high level */
      if (['vessel', 'hdrum', 'tank'].includes(e.sym) && lines.some(l => l.a === e && l.pump)) list.push(['LSL', -52, 'dcs']); /* pump suction: dry-run protection */
      const [, h] = size(e); list.forEach(([k, ax, mount], i) => T.in.push({ k, on: e.id, ax, dx: ax < 0 ? -42 - i * 8 : 42 + i * 8, dy: -h / 2 - 34 - (k === 'RD' || k === 'PSV' ? 0 : 10), mount })); });
    /* control loops: transmitter, controller (DCS) and control valve, joined by dashed signal lines */
    T.sig = [];
    if (!opts.pfd) {
      const usedLoop = {}, numOf = (L, e) => { const m = /(\d+)/.exec((e && e.tag) || ''); let n = m ? +m[1] : 101; while (usedLoop[L + n]) n++; usedLoop[L + n] = 1; return n; };
      let uid = 0; const newId = p => p + (uid++);
      const addCv = (li, tag, near) => { const ln = T.ln[li], ts = ln.items.map(x => x.t); let t = near != null ? near : (ts.length ? Math.min(.86, Math.max(...ts) + .14) : .55);
        if (ts.some(x => Math.abs(x - t) < .08)) t = Math.min(.9, Math.max(...ts) + .1); const id = newId('cv'); ln.items.push({ k: 'cv', t: +t.toFixed(2), tag, fail: (tag[0] === 'T' && /^(CWS|CHS|BRS)$/.test(ln.s)) || (tag[0] === 'P' && /^(VNT)$/.test(ln.s)) ? 'FO' : 'FC', id }); /* fail closed, except cooling and vent pressure */
        if (!ln.items.some(x => x.k === 'ball' && x.t > t)) ln.items.push({ k: 'ball', t: +Math.min(.95, t + .08).toFixed(2) });
        if (!ln.items.some(x => x.t < t && x.k !== 'cv')) ln.items.push({ k: 'ball', t: +Math.max(.05, t - .08).toFixed(2) }); return id; };
      const drop = (e, k) => { T.in = T.in.filter(q => !(q.on === e.id && q.k === k)); }, fic = {};
      lines.forEach((l, i) => { if (!l.cv) return; const li = lineIdx[i], src = l.a.opc ? null : l.a, n = numOf('F', src), ln = T.ln[li];
        ln.items.forEach(x => { x.t = +(x.t * .72).toFixed(2); }); /* pull the pump set back so the loop sits on the run before the line turns */
        const ts = ln.items.map(x => x.t), t0 = ts.length ? Math.min(.6, Math.max(...ts) + .09) : .4;
        const ftId = newId('ft'), fcId = newId('q'); ln.items.push({ k: 'fm', t: +t0.toFixed(2), tag: 'FT-' + n, id: ftId }); const cv = addCv(li, 'FV-' + n, Math.min(.8, t0 + .11));
        T.in.push({ id: fcId, k: 'FIC', tag: 'FIC-' + n, on: 'line:' + li, t: +Math.min(.85, t0 + .055).toFixed(3), dy: -62, mount: 'dcs' }); T.sig.push({ a: 'v:' + ftId, b: 'q:' + fcId }, { a: 'q:' + fcId, b: 'v:' + cv }); fic[li] = { id: fcId, tag: 'FIC-' + n }; });

      const findTargets = (e, L) => { let targets = [];
        if (L.k === 'L') { const ins = lines.filter(l => l.b === e && LIQ.has(l.s)), outs = lines.filter(l => l.a === e && LIQ.has(l.s)), pick = (L.out ? outs : ins)[0] || (L.out ? ins : outs)[0];
          if (pick) targets.push(lineIdx[lines.indexOf(pick)]); }
        if (L.k === 'T') targets = (e.supIdx || []).slice(0, 2).map(x => x.i);
        if (L.k === 'P') { const pick = lines.find(l => l.a === e && l.s === 'VNT') || lines.find(l => l.a === e && l.s === 'VAC') || lines.find(l => l.b === e && l.s === 'N2') || lines.find(l => l.a === e && l.s === 'PV'); if (pick) targets.push(lineIdx[lines.indexOf(pick)]); }
        return targets; };
      eqs.forEach(e0 => (e0.loops || []).forEach(L => { let e = e0, targets = findTargets(e, L);
        if (!targets.length) for (const alt of L.alts || []) { const t2 = findTargets(alt, L); if (t2.length && !(alt.loops || []).some(q => q.k === L.k)) { e = alt; targets = t2; break; } }
        const [w, h] = size(e), n = numOf(L.k, e), tagT = L.k + 'T-' + n, tagC = L.k + 'IC-' + n;
        if (!targets.length) { report.push({ line: L.line, ok: false, msg: (e.tag || e.name) + ': no line to put the ' + ({ L: 'level', T: 'temperature', P: 'pressure' })[L.k] + ' control valve on. ' + ({ L: 'Add a feed or outlet line.', T: 'Give it a heating or cooling medium, for example "jacketed with steam".', P: 'Add a vent, vacuum or nitrogen line.' })[L.k] }); return; }
        drop(e, L.k + 'T'); if (L.k === 'L') drop(e, 'LG');
        if (L.k === 'T') (e.supIdx || []).forEach(x => { T.in = T.in.filter(q => !(q.k === 'TI' && q.on === 'line:' + (x.i + 1))); }); /* the loop's TT replaces the return-line gauge */
        /* each kind of loop has its own place round the vessel: level on the left, temperature on the right, pressure above */
        const POS = { L: [-w / 2, -54, 14, -46], T: [w / 2, 58, 30, -48], P: [w / 4, 26, -h / 2 - 44, -60] }[L.k], tId = newId('q'), cId = newId('q');
        T.in.push({ id: tId, k: L.k + 'T', tag: tagT, on: e.id, ax: Math.round(POS[0]), dx: POS[1], dy: Math.round(POS[2]), mount: 'field' }, { id: cId, k: L.k + 'IC', tag: tagC, on: e.id, ax: Math.round(POS[0]), dx: POS[1], dy: Math.round(POS[2] + POS[3]), mount: 'dcs' });
        T.sig.push({ a: 'q:' + tId, b: 'q:' + cId });
        targets.forEach((li, j) => { if (fic[li]) { T.sig.push({ a: 'q:' + cId, b: 'q:' + fic[li].id }); report.push({ line: L.line, ok: true, msg: tagC + ' sets the flow controller ' + fic[li].tag + ' on the same line (cascade), so no second control valve.' }); return; }
          const cv = addCv(li, L.k + 'V-' + n + (targets.length > 1 ? 'AB'[j] : ''), L.k === 'T' ? (/^(CWS|CHS|BRS)$/.test(T.ln[li].s) ? .64 : .45) : null); T.sig.push({ a: 'q:' + cId, b: 'v:' + cv }); });
        if (e !== e0) report.push({ line: L.line, ok: true, msg: 'Pressure control put on ' + (e.tag || e.name) + ', which has the vent line.'.replace('Pressure', ({ L: 'Level', T: 'Temperature', P: 'Pressure' })[L.k]) });
        if (L.k === 'L' && lines.some(l => l.b === e && l.pump) && !T.in.some(q => q.on === e.id && q.k === 'LSH')) T.in.push({ k: 'LSH', on: e.id, ax: Math.round(w / 2), dx: 44, dy: -20, mount: 'dcs' }); }));
    }
    /* move connectors that land on each other or on equipment */
    const byId = {}; T.eq.forEach(e => byId[e.id] = e);
    const instB = T.in.filter(q => byId[q.on]).map(q => { const e = byId[q.on], x = e.x + (q.ax || 0) + (q.dx || 0), y = e.y + (q.dy || 0); return [x - 18, y - 18, x + 18, y + 18]; });
    const boxes = () => T.eq.map(e => { const [w, h] = size(e); return [e.x - w / 2 - 14, e.y - h / 2 - 14, e.x + w / 2 + 14, e.y + h / 2 + 14]; }).concat(instB), hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const exBox = o => [o.x - 66, o.y - 15, o.x + 66, o.y + 15];
    hung.forEach((o, i) => { for (let tries = 0; tries < 14; tries++) { const b = exBox(o); if (!boxes().some(q => hit(b, q)) && !T.ex.some(p => p !== o && hit(b, exBox(p)))) break; o.y += 36 * (o.dir || 1); } });
    T.ex.forEach(o => { o.x = Math.round(o.x); o.y = Math.round(o.y); delete o.dir; });
    lineIdx.forEach(li => { const ln = T.ln[li], p = ln.items.find(x => ['pump', 'aodd', 'gear'].includes(x.k)); if (p) T.in.push({ k: 'PI', on: 'line:' + li, t: Math.min(.9, p.t + .17), dy: 40 }); });
    if (dropped.length) report.push({ line: 0, ok: true, msg: 'Left off the PFD (they belong on the P&ID): ' + dropped.map(l => (l.a.tag || l.a.name) + ' → ' + (l.b.tag || l.b.name) + ' (' + svcName(l.s) + ')').join('; ') + '.' });
    if (opts.pfd && eqs.some(e => e.util.length)) report.push({ line: 0, ok: true, msg: 'Utilities (steam, cooling water and the like) are drawn on the P&ID, not on the PFD.' });
    const nPump = lines.filter(l => l.pump).length, nUt = opts.pfd ? 0 : eqs.reduce((a, e) => a + e.util.length, 0);
    T.note = opts.pfd ? 'Drawn from a written process description: check it against your process.' : 'Drawn from a written description. Valves and instruments added by the tool are suggestions: check them.';
    const summary = eqs.length + ' equipment, ' + lines.length + ' line' + (lines.length === 1 ? '' : 's') + (nPump ? ', ' + nPump + ' pump' + (nPump === 1 ? '' : 's') : '') + (nUt ? ', ' + nUt + ' utility connection' + (nUt === 1 ? '' : 's') : '');
    return { ok: true, T, report, summary }; }

  /* ---------- examples ---------- */
  const EXAMPLES = [
    { k: 'reactor', n: 'Reactor with condenser and receiver', t: 'Title: Reaction block\nReactor R-101: 5 KL GLR, jacketed, with agitator.\nCharge toluene from storage tank T-101 to R-101 by pump P-101.\nVapour from R-101 to condenser E-101 on cooling water, condensate to receiver V-101, reflux back to R-101.\nR-101 jacket: steam heating and chilled brine cooling.\nNitrogen to R-101.\nVent from V-101 to scrubber SC-101.\nReaction mass from R-101 to centrifuge CF-101, mother liquor to ML tank T-102.' },
    { k: 'distill', n: 'Distillation column', t: 'Title: Solvent distillation\nFeed tank T-201, 10 KL, SS316.\nFeed from T-201 to distillation column C-201 by pump P-201 with flow control.\nOverhead vapour from C-201 to condenser E-201 on cooling water.\nCondensate to reflux drum V-201.\nReflux from V-201 back to C-201 by pump P-202.\nDistillate from V-201 to product tank T-202 by pump P-203.\nC-201 bottom to reboiler E-202 heated by steam, vapour from E-202 back to C-201.\nBottoms from C-201 to residue tank T-203 by pump P-204.\nVent from V-201 to vacuum system.' },
    { k: 'hydro', n: 'Hydrogenation', t: 'Title: Hydrogenation\nHydrogenator R-301: 2 KL, SS316, jacketed with cooling water.\nNitrogen to R-301 for purging.\nHydrogen from cylinder bank to R-301.\nVent from R-301 to safe location.\nReaction mass from R-301 to sparkler filter F-301 to remove catalyst.\nFiltrate from F-301 to hold tank V-301.' },
    { k: 'recovery', n: 'Solvent recovery under vacuum', t: 'Title: Solvent recovery\nCrude solvent from ML tank T-401 to still R-401 by pump P-401.\nR-401: 6 KL, SS316, jacketed with steam.\nVapour from R-401 to packed column C-401, then to condenser E-401 on chilled water.\nCondensate to receiver V-401.\nVacuum from V-401 to vacuum pump VP-401.\nRecovered solvent from V-401 to solvent tank T-402 by pump P-402.\nResidue from R-401 to drum filling.' },
    { k: 'cfd', n: 'Centrifuge and dryer', t: 'Title: Isolation and drying\nCrystallizer CR-501: 4 KL, SS316, jacketed with brine.\nSlurry from CR-501 to centrifuge CF-501.\nMother liquor to ML tank T-501.\nWet cake from CF-501 to rotocone dryer D-501 heated by hot water.\nVapour from D-501 to condenser E-501 on chilled water, condensate to receiver V-501.\nVacuum from V-501 to vacuum pump VP-501.\nDry product from D-501 to packing.' },
    { k: 'ctrl', n: 'Tank and reactor with control loops', t: 'Title: Controlled feed and heating\nFeed tank T-201, 10 KL, SS316, with level control.\nMethanol from tanker bay to T-201 by pump P-200.\nCharge methanol from T-201 to R-201 by pump P-201 with flow control.\nReactor R-201: 6 KL, SS316, jacketed with steam and chilled water, with temperature control.\nVent from R-201 to scrubber SC-201 with pressure control.\nReaction mass from R-201 to hold tank V-201 by pump P-202.\nV-201 with level control on the outlet.\nFrom V-201 to centrifuge CF-201 by pump P-203.' },
    { k: 'scrub', n: 'Vent condenser and scrubber', t: 'Title: Vent treatment\nVent from reactor R-601 to vent condenser E-601 on brine, then to scrubber SC-601.\nScrubber liquor from tank T-601 to SC-601 by pump P-601.\nSC-601 bottom back to T-601.\nVent from SC-601 to atmosphere.\nSpent liquor from T-601 to ETP.' }
  ];

  const api = { parse, EXAMPLES, _sentences: sentences, _clauses: clauses };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; root.PCE_PIDTEXT = api;
})(typeof window !== 'undefined' ? window : globalThis);
