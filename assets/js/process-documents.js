/* PharmaChemE: process engineering document templates.
   Equipment list, line list, process data sheets, utility summary, effluent and emission summary, tie-in list and technical bid evaluation.
   Everything stays in this browser (localStorage, one key per document). Output is print / save as PDF only. */
(function () {
  'use strict';
  var root = document.getElementById('pd-app');
  if (!root) return;

  var KEY = 'pcme-procdocs-v1-';
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var num = function (v) { if (v == null) return NaN; var s = String(v).replace(/,/g, '').trim(); if (s === '') return NaN; return Number(s); };
  var fmt = function (x, d) {
    if (!isFinite(x)) return '';
    d = d == null ? 1 : d;
    var r = Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
    return r.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  };

  /* ---------- common lists ---------- */
  var L = {
    phase: ['L', 'V', 'G', 'L+V', 'L+S'],
    testmed: ['Hydro', 'Pneumatic', 'Service (in-service leak test)'],
    insul: ['None', 'Hot (H)', 'Personnel protection (PP)', 'Cold (C)', 'Acoustic'],
    tracing: ['None', 'Steam traced', 'Electrical traced', 'Jacketed'],
    moc: ['CS', 'SS304', 'SS316', 'SS316L', 'MSGL (glass-lined CS)', 'Hastelloy C-276', 'PP', 'FRP', 'MSRL (rubber-lined CS)', 'PTFE-lined CS', 'Graphite'],
    etype: ['Liquid effluent', 'Gas emission', 'Solid / residue'],
    eunit: ['m³/batch', 'm³/day', 'kg/batch', 'kg/day', 'kg/h', 'Nm³/h'],
    freq: ['Continuous', 'Batch', 'Intermittent', 'Emergency only'],
    dest: ['ETP', 'Stripper then MEE', 'MEE / ATFD', 'Scrubber', 'Incinerator', 'Stack', 'Solvent recovery', 'TSDF (secured landfill)', 'Co-processing'],
    tietype: ['Hot tap', 'Cold cut', 'Flanged', 'Valve-to-valve'],
    yn: ['Y', 'N'],
    tistat: ['Proposed', 'Surveyed', 'Approved', 'Material ready', 'Completed', 'Cancelled'],
    rating: ['150#', '300#', '600#', 'PN 10', 'PN 16', 'PN 40'],
    etypeq: ['Agitated reactor', 'Vertical vessel', 'Horizontal vessel', 'Storage tank', 'Shell & tube exchanger', 'Plate exchanger', 'Centrifugal pump', 'Dosing pump', 'Packed column', 'Packed scrubber', 'Dry screw vacuum pump', 'Liquid ring vacuum pump', 'Agitated thin film dryer', 'Filter', 'Centrifuge']
  };

  /* ---------- table documents ---------- */
  var EQUIP = {
    id: 'equip', tab: 'Equipment list', title: 'Equipment List', orient: 'landscape', type: 'table',
    cols: [
      { k: 'tag', h: 'Tag no.', w: 90 },
      { k: 'desc', h: 'Description / service', w: 190 },
      { k: 'type', h: 'Type', w: 150, list: 'etypeq' },
      { k: 'qw', h: 'W', g: 'Qty', w: 46 },
      { k: 'qs', h: 'S', g: 'Qty', w: 46 },
      { k: 'cap', h: 'Capacity', w: 120 },
      { k: 'op_p', h: 'P, barg', g: 'Operating', w: 76 },
      { k: 'op_t', h: 'T, °C', g: 'Operating', w: 76 },
      { k: 'de_p', h: 'P, barg', g: 'Design', w: 76 },
      { k: 'de_t', h: 'T, °C', g: 'Design', w: 80 },
      { k: 'moc', h: 'MOC', w: 120, list: 'moc' },
      { k: 'dim', h: 'Dimensions', w: 150 },
      { k: 'kw', h: 'Motor, kW', w: 70 },
      { k: 'rem', h: 'Remarks', w: 190 }
    ],
    example: {
      hdr: { title: 'Equipment List', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-EL-001', rev: 'B', date: '2026-12-10', prep: 'AC', chk: 'RS', appr: 'MK' },
      rows: [
        { tag: 'R-101', desc: 'Reaction vessel', type: 'Agitated reactor', qw: '1', qs: '0', cap: '6.3 m³ gross', op_p: '0.5', op_t: '110', de_p: 'FV / 3.5', de_t: '-10 / 200', moc: 'MSGL (glass-lined CS)', dim: 'ID 1800 x 2200 T/T', kw: '11', rem: 'Jacket design 6 barg; services LP steam, CW, brine' },
        { tag: 'E-102', desc: 'Reaction mass cooler', type: 'Shell & tube exchanger', qw: '1', qs: '0', cap: '90,000 kcal/h; 16.2 m²', op_p: 'S 2.0 / T 3.0', op_t: 'S 80-40 / T 32-37', de_p: '6 / 6', de_t: '120 / 65', moc: 'SS316L', dim: 'Shell ID 305, tubes 3000 L', kw: '', rem: 'TEMA BEM; reaction mass shell side' },
        { tag: 'P-103A/B', desc: 'Recovered solvent transfer pump', type: 'Centrifugal pump', qw: '1', qs: '1', cap: '12 m³/h at 39 m', op_p: '0.2 / 3.5', op_t: '30', de_p: '10', de_t: '80', moc: 'SS316', dim: '', kw: '3.7', rem: 'Single mechanical seal; flameproof motor' },
        { tag: 'V-104', desc: 'Recovered toluene receiver', type: 'Vertical vessel', qw: '1', qs: '0', cap: '5.5 m³ gross', op_p: '0.05 (N₂ blanket)', op_t: '40', de_p: 'FV / 3.5', de_t: '80', moc: 'SS316L', dim: 'ID 1600 x 2200 T/T', kw: '', rem: '2:1 ellipsoidal heads; vent to E-114' },
        { tag: 'C-105', desc: 'Solvent recovery column', type: 'Packed column', qw: '1', qs: '0', cap: '800 kg/h feed', op_p: '0.1', op_t: '114 top / 118 bottom', de_p: 'FV / 3.5', de_t: '150', moc: 'SS316L', dim: 'ID 400 x 10000 H; 8 m structured packing', kw: '', rem: '' },
        { tag: 'E-106', desc: 'Column overhead condenser', type: 'Shell & tube exchanger', qw: '1', qs: '0', cap: '25 m²', op_p: 'S 0.1 / T 3.0', op_t: 'S 114 / T 32-37', de_p: 'FV / 3.5; 6', de_t: '150 / 65', moc: 'SS316L', dim: '', kw: '', rem: 'Vertical, vapour shell side' },
        { tag: 'E-112', desc: 'Column reboiler', type: 'Shell & tube exchanger', qw: '1', qs: '0', cap: '15 m²', op_p: 'S 3.5 / T 0.1', op_t: '148 / 118', de_p: '7 / FV, 3.5', de_t: '185 / 150', moc: 'SS316L', dim: '', kw: '', rem: 'Thermosiphon; LP steam shell side' },
        { tag: 'K-109A/B', desc: 'Vacuum pump for R-101 distillation', type: 'Dry screw vacuum pump', qw: '1', qs: '1', cap: '250 m³/h', op_p: '-0.9', op_t: '40', de_p: 'FV / 3.5', de_t: '200', moc: 'SG iron, PTFE coated', dim: '', kw: '7.5', rem: 'N₂ purge on seals' },
        { tag: 'T-110', desc: 'Vent scrubber', type: 'Packed scrubber', qw: '1', qs: '0', cap: '150 Nm³/h gas', op_p: '0.02', op_t: '35', de_p: 'ATM + 0.1', de_t: '65', moc: 'PP', dim: 'ID 300 x 4000 H', kw: '', rem: 'Dilute caustic, recirculated' },
        { tag: 'P-111A/B', desc: 'Scrubber recirculation pump', type: 'Centrifugal pump', qw: '1', qs: '1', cap: '5 m³/h at 20 m', op_p: '0 / 2.0', op_t: '35', de_p: '6', de_t: '65', moc: 'PP', dim: '', kw: '2.2', rem: '' }
      ],
      notes: 'FV = full vacuum. W = working, S = standby. Design P and T for exchangers given as shell / tube. Operating pressures for pumps given as suction / discharge.'
    }
  };

  var LINE = {
    id: 'line', tab: 'Line list', title: 'Line List', orient: 'landscape', type: 'table',
    cols: [
      { k: 'no', h: 'Line no.', w: 120 },
      { k: 'size', h: 'Size, DN', w: 60 },
      { k: 'from', h: 'From', w: 110 },
      { k: 'to', h: 'To', w: 110 },
      { k: 'fluid', h: 'Fluid', w: 130 },
      { k: 'ph', h: 'Phase', w: 58, list: 'phase' },
      { k: 'op_p', h: 'P, barg', g: 'Operating', w: 64 },
      { k: 'op_t', h: 'T, °C', g: 'Operating', w: 60 },
      { k: 'de_p', h: 'P, barg', g: 'Design', w: 64 },
      { k: 'de_t', h: 'T, °C', g: 'Design', w: 60 },
      { k: 'tp', h: 'P, barg', g: 'Test', w: 64 },
      { k: 'tm', h: 'Medium', g: 'Test', w: 96, list: 'testmed' },
      { k: 'cls', h: 'Piping class', w: 72 },
      { k: 'ins', h: 'Type', g: 'Insulation', w: 120, list: 'insul' },
      { k: 'ith', h: 'mm', g: 'Insulation', w: 50 },
      { k: 'tr', h: 'Tracing', w: 100, list: 'tracing' },
      { k: 'pid', h: 'P&ID no.', w: 100 }
    ],
    example: {
      hdr: { title: 'Line List', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-LL-001', rev: 'A', date: '2026-12-10', prep: 'AC', chk: 'RS', appr: 'MK' },
      rows: [
        { no: '80-PL-1001-A3S', size: '80', from: 'R-101', to: 'E-102 shell', fluid: 'Reaction mass (toluene)', ph: 'L', op_p: '2.0', op_t: '80', de_p: '6', de_t: '120', tp: '9', tm: 'Hydro', cls: 'A3S', ins: 'Personnel protection (PP)', ith: '40', tr: 'None', pid: 'PID-100-01' },
        { no: '100-CWS-1002-A1C', size: '100', from: 'CW header', to: 'E-102 tubes', fluid: 'Cooling water supply', ph: 'L', op_p: '3.0', op_t: '32', de_p: '6', de_t: '65', tp: '9', tm: 'Hydro', cls: 'A1C', ins: 'None', ith: '', tr: 'None', pid: 'PID-100-01' },
        { no: '100-CWR-1003-A1C', size: '100', from: 'E-102 tubes', to: 'CW return header', fluid: 'Cooling water return', ph: 'L', op_p: '2.5', op_t: '37', de_p: '6', de_t: '65', tp: '9', tm: 'Hydro', cls: 'A1C', ins: 'None', ith: '', tr: 'None', pid: 'PID-100-01' },
        { no: '50-LS-1004-B1C', size: '50', from: 'LP steam header', to: 'R-101 jacket', fluid: 'LP steam', ph: 'V', op_p: '3.5', op_t: '148', de_p: '7', de_t: '185', tp: '10.5', tm: 'Hydro', cls: 'B1C', ins: 'Hot (H)', ith: '50', tr: 'None', pid: 'PID-100-01' },
        { no: '50-SL-1005-A3S', size: '50', from: 'P-103A/B', to: 'V-104', fluid: 'Recovered toluene', ph: 'L', op_p: '3.5', op_t: '30', de_p: '10', de_t: '80', tp: '15', tm: 'Hydro', cls: 'A3S', ins: 'None', ith: '', tr: 'None', pid: 'PID-100-02' },
        { no: '25-N-1006-A3S', size: '25', from: 'N₂ header', to: 'V-104 blanketing', fluid: 'Nitrogen', ph: 'G', op_p: '4.0', op_t: '35', de_p: '10', de_t: '65', tp: '11', tm: 'Pneumatic', cls: 'A3S', ins: 'None', ith: '', tr: 'None', pid: 'PID-100-02' },
        { no: '50-VE-1007-A3S', size: '50', from: 'V-104', to: 'E-114 vent condenser', fluid: 'Toluene vapour in N₂', ph: 'G', op_p: '0.05', op_t: '40', de_p: '3.5', de_t: '80', tp: '5.25', tm: 'Hydro', cls: 'A3S', ins: 'None', ith: '', tr: 'None', pid: 'PID-100-02' },
        { no: '40-PL-1008-A3S', size: '40', from: 'C-105 bottom', to: 'Residue drum', fluid: 'Column residue', ph: 'L', op_p: '0.3', op_t: '118', de_p: '3.5', de_t: '150', tp: '5.25', tm: 'Hydro', cls: 'A3S', ins: 'Hot (H)', ith: '40', tr: 'Steam traced', pid: 'PID-100-03' }
      ],
      notes: 'Test pressures: hydro at 1.5 x design pressure, pneumatic at 1.1 x design pressure (ASME B31.3), with no temperature correction needed at these design temperatures for the materials used. Confirm the stress ratio for any line with design temperature in the creep or reduced-allowable range.'
    }
  };

  var UCOLS = [
    { k: 'tag', h: 'Tag', w: 90 },
    { k: 'desc', h: 'Consumer', w: 200 },
    { k: 'ws', h: 'No. W+S', w: 60 }
  ];
  var UG = [
    ['lp', 'LP steam, kg/h'], ['mp', 'MP steam, kg/h'], ['cw', 'Cooling water, m³/h'], ['chw', 'Chilled water, m³/h'],
    ['br', 'Brine, m³/h'], ['pw', 'Power, kW'], ['n2', 'Nitrogen, Nm³/h'], ['ia', 'Instrument air, Nm³/h']
  ];
  UG.forEach(function (g) {
    UCOLS.push({ k: g[0] + '_n', h: 'Normal', g: g[1], w: 62, num: true, sum: true });
    UCOLS.push({ k: g[0] + '_p', h: 'Peak', g: g[1], w: 62, num: true, sum: true });
  });
  UCOLS.push({ k: 'rem', h: 'Remarks', w: 160 });
  function urow(tag, desc, ws, v, rem) {
    var r = { tag: tag, desc: desc, ws: ws, rem: rem || '' };
    UG.forEach(function (g, i) { r[g[0] + '_n'] = v[i * 2] ? String(v[i * 2]) : ''; r[g[0] + '_p'] = v[i * 2 + 1] ? String(v[i * 2 + 1]) : ''; });
    return r;
  }
  var UTIL = {
    id: 'util', tab: 'Utility summary', title: 'Utility Summary', orient: 'landscape', type: 'table', totals: true,
    extra: [
      { k: 'lp_lvl', l: 'LP steam level', u: 'barg' },
      { k: 'mp_lvl', l: 'MP steam level', u: 'barg' },
      { k: 'chw_t', l: 'Chilled water supply', u: '°C' },
      { k: 'br_t', l: 'Brine supply', u: '°C' },
      { k: 'div', l: 'Diversity factor on summed peak', u: '' }
    ],
    cols: UCOLS,
    example: {
      hdr: { title: 'Utility Summary', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-US-001', rev: 'A', date: '2026-12-10', prep: 'AC', chk: 'RS', appr: 'MK', lp_lvl: '3.5', mp_lvl: '10', chw_t: '7', br_t: '-10', div: '0.8' },
      rows: [
        urow('R-101', 'Reactor jacket and agitator', '1+0', [350, 600, 0, 0, 20, 30, 0, 0, 0, 12, 9, 11, 2, 10, 0.5, 1], 'Steam and brine not used together'),
        urow('E-102', 'Reaction mass cooler', '1+0', [0, 0, 0, 0, 18, 22, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], '90,000 kcal/h at 5 °C rise'),
        urow('P-103A/B', 'Solvent transfer pump', '1+1', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2.4, 3.7, 0, 0, 0, 0], 'Peak = motor rating, working pump only'),
        urow('E-112', 'Column reboiler', '1+0', [450, 550, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ''),
        urow('E-106', 'Column overhead condenser', '1+0', [0, 0, 0, 0, 45, 55, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ''),
        urow('E-114', 'Vent condenser', '1+0', [0, 0, 0, 0, 0, 0, 3, 5, 0, 0, 0, 0, 0, 0, 0, 0], ''),
        urow('X-113', 'Thin film dryer for residue', '1+0', [0, 0, 120, 180, 1, 2, 0, 0, 0, 0, 11, 15, 0, 0, 0, 0], 'Campaign use'),
        urow('K-109A/B', 'Dry screw vacuum pump', '1+1', [0, 0, 0, 0, 1, 1.5, 0, 0, 0, 0, 6, 7.5, 3, 5, 0, 0], 'Seal purge N₂'),
        urow('P-111A/B', 'Scrubber recirculation pump', '1+1', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.8, 2.2, 0, 0, 0, 0], ''),
        urow('V-104', 'Receiver N₂ blanketing', '1+0', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 8, 0, 0], 'Peak during pump-out'),
        urow('General', 'Control valves and instruments', '-', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 15, 25], '')
      ],
      notes: 'Normal = average running load. Peak = highest instantaneous demand of that consumer. Only working units are counted; standby units are listed under W+S. Summed peaks overstate the block demand because peaks do not coincide, so a diversity factor is applied for header and plant sizing. Check the factor against the batch occupancy chart.'
    }
  };

  var EFF = {
    id: 'eff', tab: 'Effluent & emissions', title: 'Effluent and Emission Summary', orient: 'landscape', type: 'table',
    cols: [
      { k: 'src', h: 'Source', w: 90 },
      { k: 'stream', h: 'Stream', w: 160 },
      { k: 'type', h: 'Type', w: 120, list: 'etype' },
      { k: 'flow', h: 'Flow', w: 66 },
      { k: 'unit', h: 'Unit', w: 86, list: 'eunit' },
      { k: 'comp', h: 'Composition / key pollutants', w: 210 },
      { k: 'cod', h: 'COD, mg/L', w: 76 },
      { k: 'tds', h: 'TDS, mg/L', w: 76 },
      { k: 'gas', h: 'Gas conc., mg/Nm³', w: 120 },
      { k: 'freq', h: 'Frequency', w: 100, list: 'freq' },
      { k: 'dest', h: 'Destination', w: 130, list: 'dest' },
      { k: 'rem', h: 'Remarks', w: 160 }
    ],
    example: {
      hdr: { title: 'Effluent and Emission Summary', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-EE-001', rev: 'A', date: '2026-12-10', prep: 'AC', chk: 'RS', appr: 'MK' },
      rows: [
        { src: 'R-101', stream: 'Aqueous layer after work-up', type: 'Liquid effluent', flow: '2.2', unit: 'm³/batch', comp: 'NaCl about 5%, dissolved toluene, organics', cod: '18,000', tds: '60,000', gas: '', freq: 'Batch', dest: 'Stripper then MEE', rem: '1 batch/day. High TDS, keep out of biological ETP' },
        { src: 'V-107', stream: 'Water layer from column decanter', type: 'Liquid effluent', flow: '0.3', unit: 'm³/batch', comp: 'Water saturated with toluene', cod: '8,000', tds: '500', gas: '', freq: 'Batch', dest: 'ETP', rem: 'Low TDS' },
        { src: 'C-105', stream: 'Column residue', type: 'Solid / residue', flow: '150', unit: 'kg/batch', comp: 'Tars, high boilers, toluene below 2%', cod: '', tds: '', gas: '', freq: 'Batch', dest: 'Incinerator', rem: 'Via X-113 thin film dryer' },
        { src: 'T-110', stream: 'Scrubber outlet vent', type: 'Gas emission', flow: '150', unit: 'Nm³/h', comp: 'N₂ with toluene vapour, HCl traces', cod: '', tds: '', gas: 'HCl 20; toluene 100 (design outlet)', freq: 'Continuous', dest: 'Stack', rem: 'Stack height and sampling port as per consent' },
        { src: 'T-110', stream: 'Scrubber bleed', type: 'Liquid effluent', flow: '0.5', unit: 'm³/day', comp: 'NaCl in dilute caustic', cod: '1,500', tds: '80,000', gas: '', freq: 'Intermittent', dest: 'MEE / ATFD', rem: 'Bleed when density reaches set point' },
        { src: 'K-109A/B', stream: 'Vacuum pump exhaust', type: 'Gas emission', flow: '20', unit: 'Nm³/h', comp: 'N₂ purge with toluene vapour', cod: '', tds: '', gas: 'Toluene, to be measured', freq: 'Batch', dest: 'Scrubber', rem: 'Through E-114 vent condenser first' }
      ],
      notes: 'Nm³ at 0 °C and 1.01325 bar. Gas concentrations on a dry basis at the scrubber outlet. COD and TDS from lab analysis of pilot batches.'
    }
  };

  var TIE = {
    id: 'tie', tab: 'Tie-in list', title: 'Tie-in List', orient: 'landscape', type: 'table',
    cols: [
      { k: 'no', h: 'Tie-in no.', w: 72 },
      { k: 'loc', h: 'Location', w: 150 },
      { k: 'pid', h: 'P&ID no.', w: 100 },
      { k: 'exist', h: 'Existing line / equipment', w: 160 },
      { k: 'newl', h: 'New line no.', w: 130 },
      { k: 'size', h: 'Size, DN (new on existing)', w: 110 },
      { k: 'rat', h: 'Rating', w: 70, list: 'rating' },
      { k: 'type', h: 'Type', w: 110, list: 'tietype' },
      { k: 'sd', h: 'Shut-down needed', w: 76, list: 'yn' },
      { k: 'st', h: 'Status', w: 110, list: 'tistat' },
      { k: 'rem', h: 'Remarks', w: 200 }
    ],
    example: {
      hdr: { title: 'Tie-in List', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-TL-001', rev: 'A', date: '2026-12-10', prep: 'AC', chk: 'RS', appr: 'MK' },
      rows: [
        { no: 'TI-01', loc: 'Pipe rack PR-2, grid C4', pid: 'PID-100-01', exist: '100 NB LP steam header', newl: '50-LS-1004-B1C', size: '50 on 100', rat: '150#', type: 'Valve-to-valve', sd: 'N', st: 'Surveyed', rem: 'Existing spare valved branch; check valve passing before connecting' },
        { no: 'TI-02', loc: 'Pipe rack PR-2, grid C5', pid: 'PID-100-01', exist: '200 NB CW supply header', newl: '100-CWS-1002-A1C', size: '100 on 200', rat: '150#', type: 'Hot tap', sd: 'N', st: 'Proposed', rem: 'Wall thickness survey needed before hot tap' },
        { no: 'TI-03', loc: 'Pipe rack PR-2, grid C5', pid: 'PID-100-01', exist: '200 NB CW return header', newl: '100-CWR-1003-A1C', size: '100 on 200', rat: '150#', type: 'Cold cut', sd: 'Y', st: 'Approved', rem: 'Take in annual shutdown' },
        { no: 'TI-04', loc: 'Block B ground floor', pid: 'PID-100-02', exist: '50 NB N₂ header, end blind flange', newl: '25-N-1006-A3S', size: '25 on 50', rat: '150#', type: 'Flanged', sd: 'Y', st: 'Approved', rem: 'Local isolation of header, about 2 h' },
        { no: 'TI-05', loc: 'Existing stack base', pid: 'PID-100-04', exist: 'Common vent stack, spare nozzle N4', newl: '150-VE-1010-FRP', size: '150', rat: 'PN 10', type: 'Flanged', sd: 'Y', st: 'Proposed', rem: 'Check stack draught with added flow' },
        { no: 'TI-06', loc: 'MEE feed tank area', pid: 'PID-100-04', exist: 'MEE feed tank, nozzle N3 with valve', newl: '50-EF-1011-A3S', size: '50', rat: '150#', type: 'Valve-to-valve', sd: 'N', st: 'Material ready', rem: '' }
      ],
      notes: 'Each tie-in to be marked on the P&ID with a tie-in flag and on site with a tag before the shutdown plan is frozen.'
    }
  };

  /* ---------- data sheet ---------- */
  var DSK = {
    vessel: {
      name: 'Vessel / tank',
      sections: [
        ['General', [['tag', 'Tag no.'], ['service', 'Service'], ['qty', 'Quantity (W+S)'], ['orient', 'Orientation', '', ['Vertical', 'Horizontal']], ['code', 'Design code', '', ['ASME Sec. VIII Div. 1', 'IS 2825', 'API 650', 'IS 803']], ['haz', 'Hazardous area classification']]],
        ['Process conditions', [['fluid', 'Fluid'], ['rho', 'Density at operating T', 'kg/m³'], ['mu', 'Viscosity', 'cP'], ['pv', 'Vapour pressure at operating T', 'bara'], ['op_p', 'Operating pressure', 'barg'], ['op_t', 'Operating temperature', '°C'], ['de_p', 'Design pressure (internal)', 'barg'], ['fv', 'Full vacuum design', '', ['Yes', 'No']], ['de_t', 'Design temperature (max / min)', '°C']]],
        ['Geometry', [['id', 'Inside diameter', 'mm'], ['tt', 'Height or length tangent to tangent', 'mm'], ['head', 'Heads', '', ['2:1 ellipsoidal', 'Hemispherical', 'Torispherical', 'Flat', 'Cone']], ['vol', 'Total volume', 'm³'], ['wvol', 'Working volume', 'm³'], ['lvl', 'LLL / NLL / HLL from bottom tangent', 'mm']]],
        ['Heating, cooling and agitation', [['jkt', 'Jacket or coil type'], ['med', 'Heating / cooling media'], ['jkt_p', 'Jacket design pressure', 'barg'], ['agit', 'Agitator type'], ['rpm', 'Agitator speed', 'rpm'], ['kw', 'Agitator motor', 'kW']]],
        ['Materials', [['moc', 'MOC shell and heads'], ['moci', 'MOC internals'], ['ca', 'Corrosion allowance', 'mm'], ['ins', 'Insulation']]],
        ['Relief and nozzles', [['rv', 'Relief device'], ['set', 'Set pressure', 'barg'], ['noz', 'Nozzle schedule', '', null, true]]]
      ],
      example: { tag: 'V-104', service: 'Recovered toluene receiver', qty: '1+0', orient: 'Vertical', code: 'ASME Sec. VIII Div. 1', haz: 'Zone 1, IIA T3', fluid: 'Toluene', rho: '860', mu: '0.5', pv: '0.08', op_p: '0.05 (N₂ blanket)', op_t: '40', de_p: '3.5', fv: 'Yes', de_t: '80 / -10', id: '1600', tt: '2200', head: '2:1 ellipsoidal', vol: '5.5', wvol: '4.4', lvl: '300 / 1500 / 1900', jkt: 'None', med: '-', jkt_p: '', agit: 'None', rpm: '', kw: '', moc: 'SS316L', moci: 'SS316L', ca: '1.5', ins: 'None', rv: 'Rupture disc + breather valve', set: '3.5', noz: 'N1 50 inlet (dip pipe), N2 50 outlet, N3 50 vent, N4 25 N₂, N5 80 rupture disc, N6 50 level radar, N7 25 PT, N8 25 TE, M1 450 manway' }
    },
    pump: {
      name: 'Pump',
      sections: [
        ['General', [['tag', 'Tag no.'], ['service', 'Service'], ['qty', 'Quantity (W+S)'], ['type', 'Pump type', '', ['Centrifugal, end suction', 'Centrifugal, magnetic drive', 'Air operated double diaphragm', 'Gear', 'Screw', 'Metering']], ['haz', 'Hazardous area classification']]],
        ['Liquid', [['fluid', 'Fluid'], ['t', 'Pumping temperature', '°C'], ['rho', 'Density at pumping T', 'kg/m³'], ['mu', 'Viscosity at pumping T', 'cP'], ['pv', 'Vapour pressure at pumping T', 'bara'], ['sol', 'Solids', '% w/w']]],
        ['Performance', [['q', 'Rated flow', 'm³/h'], ['qn', 'Normal flow', 'm³/h'], ['qmin', 'Minimum continuous flow', 'm³/h'], ['ps', 'Suction pressure (rated)', 'barg'], ['pd', 'Discharge pressure (rated)', 'barg'], ['npsha', 'NPSH available', 'm'], ['eff', 'Pump efficiency (assumed or vendor)', '%']]],
        ['Construction and driver', [['seal', 'Shaft seal'], ['casing', 'MOC casing'], ['imp', 'MOC impeller'], ['de_p', 'Casing design pressure', 'barg'], ['de_t', 'Design temperature', '°C'], ['mkw', 'Motor rating', 'kW'], ['rpm', 'Speed', 'rpm']]]
      ],
      example: { tag: 'P-103A/B', service: 'Recovered solvent transfer', qty: '1+1', type: 'Centrifugal, end suction', haz: 'Zone 1, IIA T3', fluid: 'Toluene', t: '30', rho: '860', mu: '0.53', pv: '0.05', sol: '0', q: '12', qn: '10', qmin: '3', ps: '0.2', pd: '3.5', npsha: '13.8', eff: '45', seal: 'Single mechanical seal, flush plan 11', casing: 'SS316', imp: 'SS316', de_p: '10', de_t: '80', mkw: '3.7', rpm: '2900' }
    },
    hx: {
      name: 'Heat exchanger (shell & tube)',
      sections: [
        ['General', [['tag', 'Tag no.'], ['service', 'Service'], ['qty', 'Quantity (W+S)'], ['tema', 'TEMA type', '', ['BEM', 'AES', 'BEU', 'AEU', 'NEN', 'AKT']], ['cls', 'TEMA class', '', ['R', 'C', 'B']], ['orient', 'Orientation', '', ['Horizontal', 'Vertical']]]],
        ['Shell side', [['s_fl', 'Fluid'], ['s_m', 'Flow', 'kg/h'], ['s_ti', 'Inlet temperature', '°C'], ['s_to', 'Outlet temperature', '°C'], ['s_cp', 'Specific heat', 'kcal/kg·°C'], ['s_p', 'Inlet pressure', 'barg'], ['s_dp', 'Allowable pressure drop', 'bar'], ['s_rf', 'Fouling resistance', 'm²·h·°C/kcal'], ['s_dep', 'Design pressure', 'barg'], ['s_det', 'Design temperature', '°C'], ['s_moc', 'MOC shell']]],
        ['Tube side', [['t_fl', 'Fluid'], ['t_m', 'Flow', 'kg/h'], ['t_ti', 'Inlet temperature', '°C'], ['t_to', 'Outlet temperature', '°C'], ['t_cp', 'Specific heat', 'kcal/kg·°C'], ['t_p', 'Inlet pressure', 'barg'], ['t_dp', 'Allowable pressure drop', 'bar'], ['t_rf', 'Fouling resistance', 'm²·h·°C/kcal'], ['t_dep', 'Design pressure', 'barg'], ['t_det', 'Design temperature', '°C'], ['t_moc', 'MOC tubes']]],
        ['Thermal and construction', [['q', 'Rated duty', 'kcal/h'], ['u', 'Service overall U (fouled)', 'kcal/h·m²·°C'], ['f', 'LMTD correction factor F', ''], ['npass', 'Shell passes / tube passes', '', ['1 / 1', '1 / 2', '1 / 4', '2 / 4']], ['od', 'Tube OD', 'mm'], ['tl', 'Tube length', 'mm'], ['nt', 'Number of tubes', ''], ['a', 'Area provided', 'm²'], ['code', 'Design code']]]
      ],
      example: { tag: 'E-102', service: 'Reaction mass cooler', qty: '1+0', tema: 'BEM', cls: 'C', orient: 'Horizontal', s_fl: 'Reaction mass (toluene based)', s_m: '5000', s_ti: '80', s_to: '40', s_cp: '0.45', s_p: '2.0', s_dp: '0.5', s_rf: '0.0002', s_dep: '6', s_det: '120', s_moc: 'SS316L', t_fl: 'Cooling water', t_m: '18000', t_ti: '32', t_to: '37', t_cp: '1.0', t_p: '3.0', t_dp: '0.7', t_rf: '0.0002', t_dep: '6', t_det: '65', t_moc: 'SS316L seamless, 16 BWG', q: '90000', u: '350', f: '0.90', npass: '1 / 2', od: '19.05', tl: '3000', nt: '90', a: '16.2', code: 'ASME Sec. VIII Div. 1 + TEMA' }
    }
  };

  /* ---------- TBE ---------- */
  var GROUPS = [['proc', 'Process'], ['mech', 'Mechanical'], ['moc', 'MOC'], ['inst', 'Instrumentation'], ['doc', 'Documentation'], ['dev', 'Commercial-technical deviations']];
  var GNAME = {}; GROUPS.forEach(function (g) { GNAME[g[0]] = g[1]; });
  var ST = [['', '-'], ['C', 'Complies'], ['D', 'Deviation'], ['Q', 'Clarification']];
  function trow(g, req, spec, cs) { return { g: g, req: req, spec: spec, c: cs.map(function (x) { return { s: x[0], n: x[1] || '' }; }) }; }
  var TBE_EX = {
    hdr: { title: 'Technical Bid Evaluation', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-TBE-102', rev: '0', date: '2026-12-11', prep: 'AC', chk: 'RS', appr: 'MK' },
    item: 'E-102 Reaction mass cooler, shell and tube, against data sheet PE-100-DS-102 Rev A',
    nv: 4, vendors: ['Vendor A', 'Vendor B', 'Vendor C', 'Vendor D'], min: '70',
    rows: [
      trow('proc', 'Duty at rated conditions', '90,000 kcal/h', [['C', ''], ['C', ''], ['D', 'Offered on 80,000 kcal/h'], ['C', '']]),
      trow('proc', 'Area provided with fouling', '≥ 13.7 m² required', [['C', '15.0 m²'], ['C', '16.2 m²'], ['D', '12.0 m²'], ['C', '14.5 m²']]),
      trow('proc', 'Tube side pressure drop', '≤ 0.7 bar', [['C', '0.55 bar'], ['C', '0.48 bar'], ['C', '0.60 bar'], ['Q', 'Not stated']]),
      trow('mech', 'TEMA type and class', 'BEM, class C', [['C', ''], ['C', ''], ['C', ''], ['C', '']]),
      trow('mech', 'Design code', 'ASME Sec. VIII Div. 1', [['C', ''], ['C', ''], ['D', 'Offered to IS 2825'], ['C', '']]),
      trow('mech', 'Tube OD and gauge', '19.05 mm, 16 BWG', [['C', ''], ['C', ''], ['C', ''], ['D', '18 BWG offered']]),
      trow('moc', 'Tubes', 'SS316L seamless', [['C', ''], ['C', ''], ['D', 'Welded tubes'], ['C', '']]),
      trow('moc', 'Shell and channels', 'SS316L', [['C', ''], ['C', ''], ['C', ''], ['Q', 'Channel MOC not stated']]),
      trow('inst', 'TI and PI connections on both sides', '1/2" NPT with thermowell bosses', [['D', 'Shell side only'], ['C', ''], ['C', ''], ['C', '']]),
      trow('doc', 'GA drawing and thermal design sheet with bid', 'Required', [['C', ''], ['C', ''], ['Q', 'GA only'], ['C', '']]),
      trow('doc', 'Material test certificates', 'EN 10204 type 3.1', [['C', ''], ['C', ''], ['C', ''], ['C', '']]),
      trow('dev', 'Thermal performance guarantee', 'Required', [['C', ''], ['C', ''], ['D', 'Not offered'], ['C', '']]),
      trow('dev', 'Third-party inspection and hydrotest witness', 'Accepted at vendor works', [['Q', 'TPI excluded from scope'], ['C', ''], ['C', ''], ['C', '']])
    ],
    w: { proc: '30', mech: '20', moc: '15', inst: '10', doc: '10', dev: '15' },
    sc: { proc: ['8', '9', '6', '7'], mech: ['7', '8', '6', '9'], moc: ['9', '8', '7', '6'], inst: ['6', '8', '7', '5'], doc: ['8', '9', '5', '6'], dev: ['7', '8', '4', '9'] },
    notes: 'Price bids remain sealed. Only bidders who are technically qualified (weighted score 70 or more, and no deviation left open) have their price bids opened.'
  };

  var DOCS = [EQUIP, LINE,
    { id: 'ds', tab: 'Process data sheet', title: 'Process Data Sheet', orient: 'portrait', type: 'ds' },
    UTIL, EFF, TIE,
    { id: 'tbe', tab: 'Technical bid evaluation', title: 'Technical Bid Evaluation', orient: 'landscape', type: 'tbe' }];
  var BYID = {}; DOCS.forEach(function (d) { BYID[d.id] = d; });

  var HDR = [['title', 'Document title'], ['project', 'Project'], ['area', 'Plant / area'], ['docno', 'Document no.'], ['rev', 'Revision'], ['date', 'Date'], ['prep', 'Prepared by'], ['chk', 'Checked by'], ['appr', 'Approved by']];

  /* ---------- state ---------- */
  var state = {}, cur = null, saveT = null;
  function blank(d) {
    if (d.type === 'table') { var rows = []; for (var i = 0; i < 3; i++) rows.push({}); return { hdr: { title: d.title }, rows: rows, notes: '' }; }
    if (d.type === 'ds') return { hdr: { title: 'Process Data Sheet' }, kind: 'vessel', v: { vessel: {}, pump: {}, hx: {} }, notes: '' };
    var r = []; GROUPS.forEach(function (g) { r.push({ g: g[0], req: '', spec: '', c: [{ s: '', n: '' }, { s: '', n: '' }, { s: '', n: '' }, { s: '', n: '' }] }); });
    var w = {}, sc = {}; GROUPS.forEach(function (g) { w[g[0]] = ''; sc[g[0]] = ['', '', '', '']; });
    return { hdr: { title: d.title }, item: '', nv: 3, vendors: ['Vendor A', 'Vendor B', 'Vendor C', 'Vendor D'], min: '70', rows: r, w: w, sc: sc, notes: '' };
  }
  function example(d) {
    if (d.type === 'table') return JSON.parse(JSON.stringify(d.example));
    if (d.type === 'ds') {
      var k = (state.ds && state.ds.kind) || 'vessel';
      return { hdr: { title: 'Process Data Sheet', project: 'Toluene recovery and intermediate block', area: 'Block B', docno: 'PE-100-DS-' + { vessel: '104', pump: '103', hx: '102' }[k], rev: 'A', date: '2026-12-10', prep: 'AC', chk: 'RS', appr: 'MK' }, kind: k, v: { vessel: Object.assign({}, DSK.vessel.example), pump: Object.assign({}, DSK.pump.example), hx: Object.assign({}, DSK.hx.example) }, notes: 'Values marked by vendor to be confirmed in the vendor data sheet.' };
    }
    return JSON.parse(JSON.stringify(TBE_EX));
  }
  function load(id) {
    var d = BYID[id], s = null;
    try { s = JSON.parse(localStorage.getItem(KEY + id) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = blank(d);
    var b = blank(d);
    Object.keys(b).forEach(function (k) { if (s[k] == null) s[k] = b[k]; });
    if (d.type === 'ds') ['vessel', 'pump', 'hx'].forEach(function (k) { if (!s.v[k]) s.v[k] = {}; });
    state[id] = s;
  }
  var pending = {};
  function flush() {
    clearTimeout(saveT);
    var ids = Object.keys(pending), ok = true; pending = {};
    ids.forEach(function (id) { try { localStorage.setItem(KEY + id, JSON.stringify(state[id])); } catch (e) { ok = false; } });
    if (ids.length) flash(ok ? 'Saved in this browser' : 'Could not save: browser storage is full or blocked');
  }
  function save(now) {
    pending[cur] = true; clearTimeout(saveT);
    if (now) flush(); else saveT = setTimeout(flush, 300);
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  function flash(t) { var el = root.querySelector('.pd-saved'); if (el) el.textContent = t; }
  DOCS.forEach(function (d) { load(d.id); });

  /* ---------- rendering ---------- */
  function datalists() {
    return Object.keys(L).map(function (k) { return '<datalist id="pd-l-' + k + '">' + L[k].map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>'; }).join('');
  }
  function shell() {
    var h = '<div class="pd-tabs" role="tablist" aria-label="Document">';
    DOCS.forEach(function (d) { h += '<button type="button" role="tab" class="pd-tab" id="pd-tab-' + d.id + '" aria-controls="pd-panel" data-doc="' + d.id + '">' + esc(d.tab) + '</button>'; });
    h += '</div><div id="pd-panel" class="pd-panel" role="tabpanel" tabindex="-1"></div>' + datalists();
    root.innerHTML = h;
  }
  function hdrBlock(d, s) {
    var h = '<fieldset class="pd-hdr"><legend>Document header</legend><div class="pd-hgrid">';
    HDR.forEach(function (f) {
      var t = f[0] === 'date' ? 'date' : 'text';
      h += '<label class="pd-f' + (f[0] === 'title' || f[0] === 'project' ? ' wide' : '') + '"><span>' + f[1] + '</span><input type="' + t + '" data-h="' + f[0] + '" value="' + esc(s.hdr[f[0]] || '') + '"></label>';
    });
    (d.extra || []).forEach(function (f) {
      h += '<label class="pd-f"><span>' + f.l + (f.u ? ' <i>' + f.u + '</i>' : '') + '</span><input type="text" inputmode="decimal" data-h="' + f.k + '" value="' + esc(s.hdr[f.k] || '') + '"></label>';
    });
    return h + '</div></fieldset>';
  }
  function toolbar(d) {
    var h = '<div class="pd-bar" role="toolbar" aria-label="' + esc(d.tab) + ' actions">' +
      '<button type="button" class="pd-btn" data-a="example">Load filled example</button>' +
      '<button type="button" class="pd-btn primary" data-a="print">Print / Save as PDF</button>' +
      '<button type="button" class="pd-btn" data-a="clear">Clear this document</button>' +
      '<span class="pd-saved" aria-live="polite"></span></div>';
    return h;
  }
  function render() {
    var d = BYID[cur], s = state[cur];
    root.querySelectorAll('.pd-tab').forEach(function (b) { var on = b.dataset.doc === cur; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    var p = root.querySelector('#pd-panel');
    p.setAttribute('aria-labelledby', 'pd-tab-' + cur);
    var h = toolbar(d) + hdrBlock(d, s);
    if (d.type === 'table') h += tableUI(d, s);
    else if (d.type === 'ds') h += dsUI(s);
    else h += tbeUI(s);
    h += '<label class="pd-f pd-notes"><span>Notes (printed below the table)</span><textarea rows="3" data-notes="1">' + esc(s.notes || '') + '</textarea></label>';
    p.innerHTML = h;
    if (d.type === 'table' && d.totals) totals();
    if (d.type === 'ds') dsCalc();
    if (d.type === 'tbe') tbeCalc();
  }

  function thead(cols, extraFirst, extraLast) {
    var r1 = '<tr>' + (extraFirst ? '<th rowspan="2" class="pd-rn" scope="col">#</th>' : ''), r2 = '<tr>', i = 0, two = cols.some(function (c) { return c.g; });
    while (i < cols.length) {
      var c = cols[i];
      if (c.g && two) {
        var j = i; while (j < cols.length && cols[j].g === c.g) j++;
        r1 += '<th colspan="' + (j - i) + '" scope="colgroup" class="pd-grp">' + esc(c.g) + '</th>';
        for (var k = i; k < j; k++) r2 += '<th scope="col">' + esc(cols[k].h) + '</th>';
        i = j;
      } else {
        r1 += '<th scope="col"' + (two ? ' rowspan="2"' : '') + '>' + esc(c.h) + '</th>'; i++;
      }
    }
    r1 += (extraLast ? '<th scope="col"' + (two ? ' rowspan="2"' : '') + ' class="pd-act"><span class="pd-sr">Row actions</span></th>' : '') + '</tr>';
    return '<thead>' + r1 + (two ? r2 + '</tr>' : '') + '</thead>';
  }
  function colLabel(c) { return (c.g ? c.g + ' ' : '') + c.h; }
  function tableUI(d, s) {
    var tw = 34 + 64 + d.cols.reduce(function (a, c) { return a + c.w; }, 0);
    var h = '<div class="pd-scroll" role="region" aria-label="' + esc(d.tab) + ' table, scrolls sideways" tabindex="0"><table class="pd-t pd-t-' + d.id + '" style="width:' + tw + 'px">';
    h += '<colgroup><col style="width:34px">' + d.cols.map(function (c) { return '<col style="width:' + c.w + 'px">'; }).join('') + '<col style="width:64px"></colgroup>';
    h += thead(d.cols, true, true) + '<tbody>';
    s.rows.forEach(function (r, ri) {
      h += '<tr><td class="pd-rn">' + (ri + 1) + '</td>';
      d.cols.forEach(function (c, ci) {
        h += '<td><input type="text"' + (c.num ? ' inputmode="decimal" class="num"' : '') + (c.list ? ' list="pd-l-' + c.list + '"' : '') + ' data-r="' + ri + '" data-c="' + ci + '" aria-label="' + esc(colLabel(c)) + ', row ' + (ri + 1) + '" value="' + esc(r[c.k] || '') + '"></td>';
      });
      h += '<td class="pd-act"><button type="button" class="pd-ib" data-a="ins" data-r="' + ri + '" aria-label="Insert row below row ' + (ri + 1) + '" title="Insert row below">+</button><button type="button" class="pd-ib del" data-a="del" data-r="' + ri + '" aria-label="Delete row ' + (ri + 1) + '" title="Delete row">&times;</button></td></tr>';
    });
    h += '</tbody>';
    if (d.totals) {
      h += '<tfoot>';
      [['n', 'Total, sum of consumers'], ['d', 'Design load (summed peak x diversity)']].forEach(function (t) {
        h += '<tr class="pd-tot pd-tot-' + t[0] + '"><td></td>';
        d.cols.forEach(function (c, ci) {
          if (ci === 1) h += '<th scope="row">' + t[1] + '</th>';
          else if (c.sum) h += '<td class="num" data-tot="' + t[0] + '-' + c.k + '"></td>';
          else h += '<td></td>';
        });
        h += '<td></td></tr>';
      });
      h += '</tfoot>';
    }
    h += '</table></div>';
    h += '<div class="pd-bar pd-rowbar"><button type="button" class="pd-btn" data-a="add">Add row</button><button type="button" class="pd-btn" data-a="add5">Add 5 rows</button>' +
      '<details class="pd-paste"><summary>Paste rows from a spreadsheet</summary>' +
      '<p class="pd-small">Copy cells in your spreadsheet and paste here. Columns are filled left to right in this order: ' + d.cols.map(function (c) { return esc(colLabel(c)); }).join(', ') + '. You can also paste straight into any cell: the block is spread across the cells to the right and below, and rows are added as needed.</p>' +
      '<label class="pd-f"><span>Tab-separated rows</span><textarea rows="4" class="pd-pastebox" spellcheck="false"></textarea></label>' +
      '<label class="pd-chk"><input type="checkbox" class="pd-skiphdr"> First line is a heading row, skip it</label>' +
      '<div class="pd-bar"><button type="button" class="pd-btn" data-a="pasterows">Add pasted rows</button><button type="button" class="pd-btn" data-a="replacerows">Replace all rows with pasted rows</button></div></details></div>';
    return h;
  }

  function totals() {
    var d = BYID[cur], s = state[cur];
    var div = num(s.hdr.div); if (!isFinite(div) || div <= 0) div = 1;
    var anyAll = d.cols.some(function (c) { return c.sum && s.rows.some(function (r) { return isFinite(num(r[c.k])); }); });
    d.cols.forEach(function (c) {
      if (!c.sum) return;
      var t = 0, any = anyAll;
      s.rows.forEach(function (r) { var v = num(r[c.k]); if (isFinite(v)) t += v; });
      var a = root.querySelector('[data-tot="n-' + c.k + '"]'), b = root.querySelector('[data-tot="d-' + c.k + '"]');
      if (a) a.textContent = any ? fmt(t, 1) : '';
      if (b) b.textContent = any && /_p$/.test(c.k) ? fmt(t * div, 1) : '';
    });
  }

  /* data sheet */
  function dsUI(s) {
    var k = s.kind, v = s.v[k] || {};
    var h = '<div class="pd-kind" role="radiogroup" aria-label="Item type">';
    Object.keys(DSK).forEach(function (kk) { h += '<label class="pd-radio"><input type="radio" name="pd-kind" value="' + kk + '"' + (kk === k ? ' checked' : '') + '> ' + DSK[kk].name + '</label>'; });
    h += '</div><div class="pd-ds">';
    DSK[k].sections.forEach(function (sec) {
      h += '<fieldset class="pd-sec"><legend>' + sec[0] + '</legend><div class="pd-dgrid">';
      sec[1].forEach(function (f) {
        var lab = '<span>' + f[1] + (f[2] ? ' <i>' + f[2] + '</i>' : '') + '</span>';
        if (f[4]) h += '<label class="pd-f wide">' + lab + '<textarea rows="3" data-ds="' + f[0] + '">' + esc(v[f[0]] || '') + '</textarea></label>';
        else h += '<label class="pd-f">' + lab + '<input type="text"' + (f[3] ? ' list="pd-ds-' + k + '-' + f[0] + '"' : '') + (f[2] && f[2] !== '' ? ' inputmode="text"' : '') + ' data-ds="' + f[0] + '" value="' + esc(v[f[0]] || '') + '"></label>' +
          (f[3] ? '<datalist id="pd-ds-' + k + '-' + f[0] + '">' + f[3].map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>' : '');
      });
      h += '</div></fieldset>';
    });
    h += '</div><div class="pd-calc" aria-live="polite"><h3>Calculated from the entries</h3><div class="pd-calc-body"></div></div>';
    return h;
  }
  function dsResults(k, v) {
    var out = [];
    if (k === 'vessel') {
      var D = num(v.id) / 1000, H = num(v.tt) / 1000, hd = v.head || '';
      if (isFinite(D) && isFinite(H) && D > 0) {
        var cyl = Math.PI / 4 * D * D * H, hv = NaN;
        if (/ellips/i.test(hd)) hv = Math.PI * D * D * D / 24;
        else if (/hemi/i.test(hd)) hv = Math.PI * D * D * D / 12;
        else if (/flat/i.test(hd)) hv = 0;
        out.push(['Cylinder volume', fmt(cyl, 3) + ' m³', 'π/4 × ' + fmt(D, 3) + '² × ' + fmt(H, 3)]);
        if (isFinite(hv)) {
          out.push(['Volume of two heads', fmt(2 * hv, 3) + ' m³', /ellips/i.test(hd) ? '2 × πD³/24 (2:1 ellipsoidal)' : (/hemi/i.test(hd) ? '2 × πD³/12 (hemispherical)' : 'flat heads')]);
          out.push(['Geometric total volume', fmt(cyl + 2 * hv, 2) + ' m³', 'Compare with total volume entered']);
          var wv = num(v.wvol); if (isFinite(wv)) out.push(['Working fill', fmt(wv / (cyl + 2 * hv) * 100, 0) + ' %', 'Working volume / geometric volume']);
        } else out.push(['Head volume', 'not calculated', 'Only for 2:1 ellipsoidal, hemispherical or flat heads']);
      }
      var op = num(v.op_p), dp = num(v.de_p);
      if (isFinite(op) && isFinite(dp) && dp < op) out.push(['Check', 'Design pressure is below operating pressure', 'Correct before issue']);
    } else if (k === 'pump') {
      var ps = num(v.ps), pd = num(v.pd), rho = num(v.rho), q = num(v.q), eff = num(v.eff);
      if (isFinite(ps) && isFinite(pd)) {
        var dP = pd - ps; out.push(['Differential pressure', fmt(dP, 2) + ' bar', 'Discharge − suction']);
        if (isFinite(rho) && rho > 0) out.push(['Differential head', fmt(dP * 1e5 / (rho * 9.80665), 1) + ' m', 'ΔP × 10⁵ / (ρ × 9.80665)']);
        if (isFinite(q)) {
          var hyd = q * dP / 36; out.push(['Hydraulic power', fmt(hyd, 2) + ' kW', 'Q [m³/h] × ΔP [bar] / 36']);
          if (isFinite(eff) && eff > 0) {
            var sh = hyd / (eff / 100); out.push(['Shaft power at rated point', fmt(sh, 2) + ' kW', 'Hydraulic power / efficiency']);
            var mk = num(v.mkw); if (isFinite(mk)) out.push(['Motor margin', fmt((mk / sh - 1) * 100, 0) + ' %', 'Motor rating over rated shaft power; check end of curve power too']);
          }
        }
      }
      var npa = num(v.npsha); if (isFinite(npa)) out.push(['NPSH', 'NPSHa ' + fmt(npa, 1) + ' m', 'Vendor NPSHr plus margin must stay below this']);
    } else if (k === 'hx') {
      var sm = num(v.s_m), scp = num(v.s_cp), sti = num(v.s_ti), sto = num(v.s_to), tm = num(v.t_m), tcp = num(v.t_cp), tti = num(v.t_ti), tto = num(v.t_to);
      var qs = sm * scp * Math.abs(sti - sto), qt = tm * tcp * Math.abs(tto - tti);
      if (isFinite(qs)) out.push(['Shell side sensible duty', fmt(qs, 0) + ' kcal/h', 'm × Cp × ΔT']);
      if (isFinite(qt)) out.push(['Tube side sensible duty', fmt(qt, 0) + ' kcal/h', 'm × Cp × ΔT']);
      if (isFinite(qs) && isFinite(qt) && Math.max(qs, qt) > 0) out.push(['Heat balance gap', fmt(Math.abs(qs - qt) / Math.max(qs, qt) * 100, 1) + ' %', 'Above 2 to 3 % means a flow, Cp or temperature is wrong']);
      var hin, hout, cin, cout;
      if (isFinite(sti) && isFinite(tti)) {
        if (sti >= tti) { hin = sti; hout = sto; cin = tti; cout = tto; } else { hin = tti; hout = tto; cin = sti; cout = sto; }
        var d1 = hin - cout, d2 = hout - cin, lm = NaN;
        if (d1 > 0 && d2 > 0) lm = Math.abs(d1 - d2) < 1e-9 ? d1 : (d1 - d2) / Math.log(d1 / d2);
        if (isFinite(lm)) {
          out.push(['LMTD, counter-current', fmt(lm, 2) + ' °C', 'ΔT1 = ' + fmt(d1, 1) + ', ΔT2 = ' + fmt(d2, 1)]);
          var R = (hin - hout) / (cout - cin), P = (cout - cin) / (hin - cin), F = fOne2(R, P);
          if (isFinite(F)) out.push(['F for 1 shell pass, even tube passes', fmt(F, 3), 'R = ' + fmt(R, 2) + ', P = ' + fmt(P, 3) + (F < 0.75 ? '. Below 0.75: use more shells in series' : '')]);
          var f = num(v.f); if (!isFinite(f) || f <= 0) f = /^1 \/ 1/.test(v.npass || '') ? 1 : F;
          var Q = num(v.q); if (!isFinite(Q)) Q = Math.max(qs || 0, qt || 0);
          var U = num(v.u);
          if (isFinite(U) && U > 0 && isFinite(f) && Q > 0) {
            var Ar = Q / (U * f * lm); out.push(['Area required', fmt(Ar, 2) + ' m²', 'Q / (U × F × LMTD) with F = ' + fmt(f, 3)]);
            var od = num(v.od), tl = num(v.tl), nt = num(v.nt), Ap = num(v.a);
            if (isFinite(od) && isFinite(tl) && isFinite(nt)) { var At = Math.PI * od / 1000 * tl / 1000 * nt; out.push(['Area from tube count', fmt(At, 2) + ' m²', 'π × OD × L × N (outside area)']); if (!isFinite(Ap)) Ap = At; }
            if (isFinite(Ap)) out.push(['Excess area', fmt((Ap / Ar - 1) * 100, 0) + ' %', 'Area provided / required − 1']);
          }
        } else out.push(['LMTD', 'temperature cross', 'Check terminal temperatures']);
      }
    }
    return out;
  }
  function fOne2(R, P) {
    if (!(P > 0 && P < 1) || !(R > 0)) return NaN;
    var S = Math.sqrt(R * R + 1);
    if (Math.abs(R - 1) < 1e-6) { var a = S * P / (1 - P), b = Math.log((2 - P * (2 - S)) / (2 - P * (2 + S))); return a / b; }
    var num1 = S * Math.log((1 - P) / (1 - P * R)), x = (2 - P * (R + 1 - S)) / (2 - P * (R + 1 + S));
    if (!(x > 0) || !((1 - P) / (1 - P * R) > 0)) return NaN;
    var F = num1 / ((R - 1) * Math.log(x));
    return isFinite(F) && F > 0 && F <= 1.0001 ? F : NaN;
  }
  function dsCalc() {
    var s = state.ds, box = root.querySelector('.pd-calc-body'); if (!box) return;
    var r = dsResults(s.kind, s.v[s.kind] || {});
    box.innerHTML = r.length ? '<table class="pd-ct"><tbody>' + r.map(function (x) { return '<tr><th scope="row">' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="pd-small">Fill in the process fields to see the checks.</p>';
  }

  /* TBE */
  function tbeUI(s) {
    var nv = s.nv, h = '<div class="pd-tbe-top"><label class="pd-f wide"><span>Item / enquiry</span><input type="text" data-tb="item" value="' + esc(s.item || '') + '"></label>' +
      '<label class="pd-f"><span>Number of vendors</span><select data-tb="nv">' + [2, 3, 4].map(function (n) { return '<option' + (n === nv ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' +
      '<label class="pd-f"><span>Minimum score to qualify <i>/100</i></span><input type="text" inputmode="decimal" data-tb="min" value="' + esc(s.min || '') + '"></label></div>';
    h += '<div class="pd-vnames">';
    for (var v = 0; v < nv; v++) h += '<label class="pd-f"><span>Vendor ' + (v + 1) + ' name</span><input type="text" data-vn="' + v + '" value="' + esc(s.vendors[v] || '') + '"></label>';
    h += '</div><h3 class="pd-h3">Requirement by requirement</h3><p class="pd-small">For each vendor pick Complies, Deviation or Clarification and add a short note from the offer.</p>';
    h += '<div class="pd-scroll" role="region" aria-label="Requirement comparison, scrolls sideways" tabindex="0"><table class="pd-t pd-tbe" style="width:' + (34 + 150 + 220 + 160 + 180 * nv + 64) + 'px"><colgroup><col style="width:34px"><col style="width:150px"><col style="width:220px"><col style="width:160px">' + new Array(nv + 1).join('<col style="width:180px">') + '<col style="width:64px"></colgroup><thead><tr><th scope="col" class="pd-rn">#</th><th scope="col">Group</th><th scope="col">Requirement</th><th scope="col">Specified</th>';
    for (v = 0; v < nv; v++) h += '<th scope="col" class="vn-' + v + '">' + esc(s.vendors[v] || 'Vendor ' + (v + 1)) + '</th>';
    h += '<th scope="col" class="pd-act"><span class="pd-sr">Row actions</span></th></tr></thead><tbody>';
    s.rows.forEach(function (r, ri) {
      h += '<tr><td class="pd-rn">' + (ri + 1) + '</td><td><select data-tr="' + ri + '" data-f="g" aria-label="Group, row ' + (ri + 1) + '">' + GROUPS.map(function (g) { return '<option value="' + g[0] + '"' + (g[0] === r.g ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('') + '</select></td>' +
        '<td><input type="text" data-tr="' + ri + '" data-f="req" aria-label="Requirement, row ' + (ri + 1) + '" value="' + esc(r.req) + '"></td>' +
        '<td><input type="text" data-tr="' + ri + '" data-f="spec" aria-label="Specified, row ' + (ri + 1) + '" value="' + esc(r.spec) + '"></td>';
      for (var v2 = 0; v2 < nv; v2++) {
        var c = r.c[v2] || { s: '', n: '' };
        h += '<td class="pd-vc st-' + (c.s || 'x') + '"><select data-tr="' + ri + '" data-v="' + v2 + '" data-f="s" aria-label="' + esc(s.vendors[v2] || 'Vendor ' + (v2 + 1)) + ' status, row ' + (ri + 1) + '">' + ST.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === c.s ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
          '<input type="text" data-tr="' + ri + '" data-v="' + v2 + '" data-f="n" placeholder="Note" aria-label="' + esc(s.vendors[v2] || 'Vendor ' + (v2 + 1)) + ' note, row ' + (ri + 1) + '" value="' + esc(c.n) + '"></td>';
      }
      h += '<td class="pd-act"><button type="button" class="pd-ib" data-a="tins" data-r="' + ri + '" aria-label="Insert requirement below row ' + (ri + 1) + '" title="Insert row below">+</button><button type="button" class="pd-ib del" data-a="tdel" data-r="' + ri + '" aria-label="Delete requirement row ' + (ri + 1) + '" title="Delete row">&times;</button></td></tr>';
    });
    h += '</tbody><tfoot><tr class="pd-tot"><td></td><th scope="row" colspan="3">Count: complies / deviations / clarifications</th>';
    for (v = 0; v < nv; v++) h += '<td data-cnt="' + v + '"></td>';
    h += '<td></td></tr></tfoot></table></div><div class="pd-bar pd-rowbar"><button type="button" class="pd-btn" data-a="tadd">Add requirement</button></div>';

    h += '<h3 class="pd-h3">Weighted scoring</h3><p class="pd-small">Weight each group (weights should add up to 100) and score each vendor from 0 to 10 per group. Weighted total = Σ(weight × score) / Σ(weight) × 10, out of 100.</p>';
    h += '<div class="pd-scroll" role="region" aria-label="Weighted scoring, scrolls sideways" tabindex="0"><table class="pd-t pd-score" style="width:' + (200 + 90 + 130 * nv) + 'px"><colgroup><col style="width:200px"><col style="width:90px">' + new Array(nv + 1).join('<col style="width:130px">') + '</colgroup><thead><tr><th scope="col">Group</th><th scope="col">Weight, %</th>';
    for (v = 0; v < nv; v++) h += '<th scope="col" class="vn-' + v + '">' + esc(s.vendors[v] || 'Vendor ' + (v + 1)) + ' <span class="pd-u">score 0-10</span></th>';
    h += '</tr></thead><tbody>';
    GROUPS.forEach(function (g) {
      h += '<tr><th scope="row">' + g[1] + '</th><td><input type="text" inputmode="decimal" class="num" data-w="' + g[0] + '" aria-label="Weight for ' + g[1] + '" value="' + esc(s.w[g[0]] || '') + '"></td>';
      for (var v3 = 0; v3 < nv; v3++) h += '<td><input type="text" inputmode="decimal" class="num" data-sg="' + g[0] + '" data-v="' + v3 + '" aria-label="' + esc(s.vendors[v3] || 'Vendor ' + (v3 + 1)) + ' score for ' + g[1] + '" value="' + esc((s.sc[g[0]] || [])[v3] || '') + '"></td>';
      h += '</tr>';
    });
    h += '</tbody><tfoot><tr class="pd-tot"><th scope="row">Weighted total /100</th><td data-wsum></td>';
    for (v = 0; v < nv; v++) h += '<td class="num" data-wt="' + v + '"></td>';
    h += '</tr><tr class="pd-tot"><th scope="row">Rank</th><td></td>';
    for (v = 0; v < nv; v++) h += '<td class="num" data-rk="' + v + '"></td>';
    h += '</tr><tr class="pd-tot"><th scope="row">Technical result</th><td></td>';
    for (v = 0; v < nv; v++) h += '<td data-q="' + v + '"></td>';
    h += '</tr></tfoot></table></div><p class="pd-warn" data-wwarn hidden></p>' +
      '<p class="pd-note">Price bids are not part of this sheet. In a two-bid system the price bids stay sealed until the technical evaluation is signed. Only vendors who qualify technically, with deviations closed or accepted in writing, have their price bids opened and compared.</p>';
    return h;
  }
  function tbeResults(s) {
    var nv = s.nv, ws = 0, tot = [], cnt = [];
    GROUPS.forEach(function (g) { var w = num(s.w[g[0]]); if (isFinite(w)) ws += w; });
    for (var v = 0; v < nv; v++) {
      var t = 0, any = false;
      GROUPS.forEach(function (g) { var w = num(s.w[g[0]]), sc = num((s.sc[g[0]] || [])[v]); if (isFinite(w) && isFinite(sc)) { t += w * sc; any = true; } });
      tot.push(any && ws > 0 ? t / ws * 10 : NaN);
      var c = { C: 0, D: 0, Q: 0 }; s.rows.forEach(function (r) { var x = r.c[v] && r.c[v].s; if (c[x] != null) c[x]++; }); cnt.push(c);
    }
    var rank = tot.map(function (t) { if (!isFinite(t)) return NaN; var r = 1; tot.forEach(function (o) { if (isFinite(o) && Math.round(o * 100) > Math.round(t * 100)) r++; }); return r; });
    var min = num(s.min);
    var q = tot.map(function (t, i) {
      if (!isFinite(t)) return '';
      if (isFinite(min) && t < min) return 'Not qualified (below ' + fmt(min, 1) + ')';
      if (cnt[i].D || cnt[i].Q) return 'Qualified subject to closing ' + [cnt[i].D ? cnt[i].D + ' deviation' + (cnt[i].D > 1 ? 's' : '') : '', cnt[i].Q ? cnt[i].Q + ' clarification' + (cnt[i].Q > 1 ? 's' : '') : ''].filter(Boolean).join(' and ');
      return 'Qualified';
    });
    return { ws: ws, tot: tot, rank: rank, cnt: cnt, q: q };
  }
  function tbeCalc() {
    var s = state.tbe, r = tbeResults(s);
    var set = function (sel, t) { var el = root.querySelector(sel); if (el) el.textContent = t; };
    set('[data-wsum]', fmt(r.ws, 1));
    for (var v = 0; v < s.nv; v++) {
      set('[data-wt="' + v + '"]', isFinite(r.tot[v]) ? fmt(r.tot[v], 1) : '');
      set('[data-rk="' + v + '"]', isFinite(r.rank[v]) ? String(r.rank[v]) : '');
      set('[data-q="' + v + '"]', r.q[v]);
      set('[data-cnt="' + v + '"]', r.cnt[v].C + ' / ' + r.cnt[v].D + ' / ' + r.cnt[v].Q);
    }
    var w = root.querySelector('[data-wwarn]');
    if (w) { var bad = r.ws > 0 && Math.abs(r.ws - 100) > 0.01; w.hidden = !bad; w.textContent = bad ? 'Weights add up to ' + fmt(r.ws, 1) + ', not 100. Totals are normalised, but fix the weights before issue.' : ''; }
    root.querySelectorAll('.pd-score input[data-sg]').forEach(function (i) { var x = num(i.value); i.classList.toggle('bad', i.value.trim() !== '' && !(x >= 0 && x <= 10)); });
  }

  /* ---------- events ---------- */
  function setDoc(id, focus) {
    flush(); cur = id; try { localStorage.setItem(KEY + 'tab', id); } catch (e) { /* ignore */ }
    render();
    if (focus) { var t = root.querySelector('#pd-tab-' + id); if (t) t.focus(); }
  }
  function parseTSV(text) {
    text = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (!text) return [];
    return text.split('\n').map(function (l) { return l.split('\t').map(function (c) { return c.trim().replace(/^"(.*)"$/, '$1'); }); });
  }
  function focusCell(r, c) { var el = root.querySelector('input[data-r="' + r + '"][data-c="' + c + '"]'); if (el) el.focus(); }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t || !root.contains(t)) return;
    if (t.classList.contains('pd-tab')) { setDoc(t.dataset.doc); return; }
    var a = t.dataset.a, d = BYID[cur], s = state[cur], ri = +t.dataset.r;
    if (a === 'example') {
      var has = JSON.stringify(s) !== JSON.stringify(blank(d)) && JSON.stringify(s) !== JSON.stringify(example(d));
      if (has && !window.confirm('Replace what you have entered in this document with the filled example?')) return;
      state[cur] = example(d); save(true); render(); flash('Example loaded'); return;
    }
    if (a === 'clear') {
      if (!window.confirm('Clear everything in this document? This cannot be undone.')) return;
      var b = blank(d); if (d.type === 'ds') b.kind = s.kind;
      state[cur] = b; save(true); render(); flash('Cleared'); return;
    }
    if (a === 'print') { window.print(); return; }
    if (a === 'add' || a === 'add5') { var n = a === 'add' ? 1 : 5; for (var i = 0; i < n; i++) s.rows.push({}); save(true); render(); focusCell(s.rows.length - n, 0); return; }
    if (a === 'ins') { s.rows.splice(ri + 1, 0, {}); save(true); render(); focusCell(ri + 1, 0); return; }
    if (a === 'del') {
      var row = s.rows[ri], filled = row && Object.keys(row).some(function (k) { return String(row[k]).trim() !== ''; });
      if (filled && !window.confirm('Delete row ' + (ri + 1) + '?')) return;
      s.rows.splice(ri, 1); if (!s.rows.length) s.rows.push({}); save(true); render();
      var nb = root.querySelector('[data-a="del"][data-r="' + Math.min(ri, s.rows.length - 1) + '"]'); if (nb) nb.focus();
      return;
    }
    if (a === 'pasterows' || a === 'replacerows') {
      var box = root.querySelector('.pd-pastebox'), rows = parseTSV(box.value);
      if (root.querySelector('.pd-skiphdr').checked) rows.shift();
      if (!rows.length) { flash('Nothing to paste'); box.focus(); return; }
      var newRows = rows.map(function (cells) { var o = {}; d.cols.forEach(function (c, ci) { if (cells[ci] != null && cells[ci] !== '') o[c.k] = cells[ci]; }); return o; });
      if (a === 'replacerows') { if (!window.confirm('Replace all ' + s.rows.length + ' rows with ' + newRows.length + ' pasted rows?')) return; s.rows = newRows; }
      else { while (s.rows.length && !Object.keys(s.rows[s.rows.length - 1]).some(function (k) { return String(s.rows[s.rows.length - 1][k]).trim() !== ''; })) s.rows.pop(); s.rows = s.rows.concat(newRows); }
      save(true); render(); flash(newRows.length + ' row' + (newRows.length > 1 ? 's' : '') + ' added'); return;
    }
    if (a === 'tadd' || a === 'tins') {
      var g = a === 'tins' ? s.rows[ri].g : (s.rows.length ? s.rows[s.rows.length - 1].g : 'proc');
      var nr = { g: g, req: '', spec: '', c: [{ s: '', n: '' }, { s: '', n: '' }, { s: '', n: '' }, { s: '', n: '' }] };
      var at = a === 'tins' ? ri + 1 : s.rows.length; s.rows.splice(at, 0, nr); save(true); render();
      var f = root.querySelector('input[data-tr="' + at + '"][data-f="req"]'); if (f) f.focus(); return;
    }
    if (a === 'tdel') {
      var tr = s.rows[ri]; if ((tr.req || tr.spec) && !window.confirm('Delete requirement row ' + (ri + 1) + '?')) return;
      s.rows.splice(ri, 1); save(true); render(); return;
    }
  });

  root.addEventListener('keydown', function (e) {
    var t = e.target; if (!t.classList || !t.classList.contains('pd-tab')) return;
    var ids = DOCS.map(function (d) { return d.id; }), i = ids.indexOf(t.dataset.doc), n = null;
    if (e.key === 'ArrowRight') n = ids[(i + 1) % ids.length];
    else if (e.key === 'ArrowLeft') n = ids[(i - 1 + ids.length) % ids.length];
    else if (e.key === 'Home') n = ids[0]; else if (e.key === 'End') n = ids[ids.length - 1];
    if (n) { e.preventDefault(); setDoc(n, true); }
  });

  function onField(e) {
    var t = e.target, s = state[cur], d = BYID[cur];
    if (!s || !root.contains(t)) return;
    if (t.name === 'pd-kind') { s.kind = t.value; if (/^PE-100-DS-10[234]$/.test(s.hdr.docno || '')) s.hdr.docno = 'PE-100-DS-' + { vessel: '104', pump: '103', hx: '102' }[t.value]; save(); render(); var r = root.querySelector('input[name="pd-kind"]:checked'); if (r) r.focus(); return; }
    if (t.dataset.h) { s.hdr[t.dataset.h] = t.value; if (d.totals && t.dataset.h === 'div') totals(); save(); return; }
    if (t.dataset.notes) { s.notes = t.value; save(); return; }
    if (t.dataset.r != null && t.dataset.c != null && d.type === 'table') { var c = d.cols[+t.dataset.c]; s.rows[+t.dataset.r][c.k] = t.value; if (d.totals) totals(); save(); return; }
    if (t.dataset.ds) { s.v[s.kind][t.dataset.ds] = t.value; dsCalc(); save(); return; }
    if (d.type === 'tbe') {
      if (t.dataset.tb === 'item') s.item = t.value;
      else if (t.dataset.tb === 'min') s.min = t.value;
      else if (t.dataset.tb === 'nv') { s.nv = +t.value; save(); render(); var sel = root.querySelector('[data-tb="nv"]'); if (sel) sel.focus(); return; }
      else if (t.dataset.vn != null) { s.vendors[+t.dataset.vn] = t.value; root.querySelectorAll('.vn-' + t.dataset.vn).forEach(function (th) { th.firstChild.nodeValue = (t.value || 'Vendor ' + (+t.dataset.vn + 1)) + (th.closest('.pd-score') ? ' ' : ''); }); }
      else if (t.dataset.tr != null) {
        var row = s.rows[+t.dataset.tr];
        if (t.dataset.v != null) { var cc = row.c[+t.dataset.v] || (row.c[+t.dataset.v] = { s: '', n: '' }); cc[t.dataset.f] = t.value; if (t.dataset.f === 's') t.parentNode.className = 'pd-vc st-' + (t.value || 'x'); }
        else row[t.dataset.f] = t.value;
      }
      else if (t.dataset.w) s.w[t.dataset.w] = t.value;
      else if (t.dataset.sg) { (s.sc[t.dataset.sg] || (s.sc[t.dataset.sg] = ['', '', '', '']))[+t.dataset.v] = t.value; }
      tbeCalc(); save();
    }
  }
  root.addEventListener('input', onField);
  root.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT' || e.target.type === 'radio') onField(e); });

  root.addEventListener('paste', function (e) {
    var t = e.target, d = BYID[cur];
    if (d.type !== 'table' || t.dataset.r == null || t.dataset.c == null) return;
    var text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(String(text).replace(/\r?\n$/, ''))) return;
    e.preventDefault();
    var rows = parseTSV(text), s = state[cur], r0 = +t.dataset.r, c0 = +t.dataset.c;
    rows.forEach(function (cells, i) {
      if (!s.rows[r0 + i]) s.rows[r0 + i] = {};
      cells.forEach(function (v, j) { var c = d.cols[c0 + j]; if (c) s.rows[r0 + i][c.k] = v; });
    });
    save(true); render(); focusCell(r0, c0); flash('Pasted ' + rows.length + ' row' + (rows.length > 1 ? 's' : ''));
  });

  /* ---------- print ---------- */
  function hdrPrint(d, s) {
    var H = s.hdr || {};
    var cell = function (l, v) { return '<td><span>' + l + '</span>' + esc(v || '') + '</td>'; };
    var h = '<table class="pp-hdr"><tbody><tr><td class="pp-title" rowspan="2"><b>' + esc(H.title || d.title) + '</b>' + (d.type === 'ds' ? '<em>' + esc(DSK[s.kind].name) + '</em>' : '') + '</td>' +
      cell('Project', H.project) + cell('Plant / area', H.area) + cell('Document no.', H.docno) + cell('Rev.', H.rev) + '</tr><tr>' +
      cell('Date', H.date) + cell('Prepared', H.prep) + cell('Checked', H.chk) + cell('Approved', H.appr) + '</tr></tbody></table>';
    if (d.extra) {
      var ex = d.extra.filter(function (f) { return H[f.k]; }).map(function (f) { return f.l + ': ' + esc(H[f.k]) + (f.u ? ' ' + f.u : ''); });
      if (ex.length) h += '<p class="pp-extra">' + ex.join(' &nbsp;|&nbsp; ') + '</p>';
    }
    return h;
  }
  function printTable(d, s) {
    var rows = s.rows.filter(function (r) { return Object.keys(r).some(function (k) { return String(r[k]).trim() !== ''; }); });
    var h = '<table class="pp-t">' + thead(d.cols, true, false) + '<tbody>';
    rows.forEach(function (r, i) { h += '<tr><td>' + (i + 1) + '</td>' + d.cols.map(function (c) { return '<td' + (c.num ? ' class="n"' : '') + '>' + esc(r[c.k] || '') + '</td>'; }).join('') + '</tr>'; });
    if (!rows.length) h += '<tr><td colspan="' + (d.cols.length + 1) + '">No rows entered.</td></tr>';
    h += '</tbody>';
    if (d.totals) {
      var div = num(s.hdr.div); if (!isFinite(div) || div <= 0) div = 1;
      h += '<tfoot>';
      [['n', 'Total, sum of consumers'], ['d', 'Design load (summed peak x ' + fmt(div, 2) + ')']].forEach(function (t) {
        h += '<tr class="pp-tot"><td></td>';
        d.cols.forEach(function (c, ci) {
          if (ci === 1) { h += '<th>' + t[1] + '</th>'; return; }
          if (!c.sum) { h += '<td></td>'; return; }
          var tot = 0, any = d.cols.some(function (c2) { return c2.sum && s.rows.some(function (r) { return isFinite(num(r[c2.k])); }); }); s.rows.forEach(function (r) { var v = num(r[c.k]); if (isFinite(v)) tot += v; });
          h += '<td class="n">' + (any ? (t[0] === 'n' ? fmt(tot, 1) : (/_p$/.test(c.k) ? fmt(tot * div, 1) : '')) : '') + '</td>';
        });
        h += '</tr>';
      });
      h += '</tfoot>';
    }
    return h + '</table>';
  }
  function printDS(s) {
    var k = s.kind, v = s.v[k] || {}, h = '<table class="pp-ds"><tbody>';
    DSK[k].sections.forEach(function (sec) {
      h += '<tr><th colspan="4" class="pp-sec">' + sec[0] + '</th></tr>';
      var f = sec[1];
      for (var i = 0; i < f.length; i += 2) {
        var a = f[i], b = f[i + 1];
        if (a[4]) { h += '<tr><td class="pp-l">' + a[1] + '</td><td colspan="3">' + esc(v[a[0]] || '') + '</td></tr>'; i--; continue; }
        h += '<tr><td class="pp-l">' + a[1] + (a[2] ? ', ' + a[2] : '') + '</td><td>' + esc(v[a[0]] || '') + '</td>';
        if (b && !b[4]) h += '<td class="pp-l">' + b[1] + (b[2] ? ', ' + b[2] : '') + '</td><td>' + esc(v[b[0]] || '') + '</td></tr>';
        else { h += '<td></td><td></td></tr>'; if (b) i--; }
      }
    });
    h += '</tbody></table>';
    var r = dsResults(k, v);
    if (r.length) h += '<h3 class="pp-h3">Calculated checks</h3><table class="pp-ds"><tbody>' + r.map(function (x) { return '<tr><td class="pp-l">' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td colspan="2">' + esc(x[2]) + '</td></tr>'; }).join('') + '</tbody></table>';
    return h;
  }
  function printTBE(s) {
    var nv = s.nv, r = tbeResults(s), vn = function (v) { return esc(s.vendors[v] || 'Vendor ' + (v + 1)); };
    var h = s.item ? '<p class="pp-extra"><b>Item:</b> ' + esc(s.item) + '</p>' : '';
    h += '<table class="pp-t"><thead><tr><th>#</th><th>Group</th><th>Requirement</th><th>Specified</th>';
    for (var v = 0; v < nv; v++) h += '<th>' + vn(v) + '</th>';
    h += '</tr></thead><tbody>';
    var code = { C: 'Complies', D: 'Deviation', Q: 'Clarification', '': '-' };
    s.rows.forEach(function (row, i) {
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(GNAME[row.g] || '') + '</td><td>' + esc(row.req) + '</td><td>' + esc(row.spec) + '</td>';
      for (var v2 = 0; v2 < nv; v2++) { var c = row.c[v2] || { s: '', n: '' }; h += '<td class="pp-st-' + (c.s || 'x') + '"><b>' + code[c.s || ''] + '</b>' + (c.n ? '<br>' + esc(c.n) : '') + '</td>'; }
      h += '</tr>';
    });
    h += '<tr class="pp-tot"><td></td><th colspan="3">Count: complies / deviations / clarifications</th>';
    for (v = 0; v < nv; v++) h += '<td>' + r.cnt[v].C + ' / ' + r.cnt[v].D + ' / ' + r.cnt[v].Q + '</td>';
    h += '</tr></tbody></table><h3 class="pp-h3">Weighted scoring</h3><table class="pp-t pp-sc"><thead><tr><th>Group</th><th>Weight, %</th>';
    for (v = 0; v < nv; v++) h += '<th>' + vn(v) + ' (0-10)</th>';
    h += '</tr></thead><tbody>';
    GROUPS.forEach(function (g) { h += '<tr><td>' + g[1] + '</td><td class="n">' + esc(s.w[g[0]] || '') + '</td>'; for (var v3 = 0; v3 < nv; v3++) h += '<td class="n">' + esc((s.sc[g[0]] || [])[v3] || '') + '</td>'; h += '</tr>'; });
    h += '<tr class="pp-tot"><th>Weighted total /100</th><td class="n">' + fmt(r.ws, 1) + '</td>';
    for (v = 0; v < nv; v++) h += '<td class="n"><b>' + (isFinite(r.tot[v]) ? fmt(r.tot[v], 1) : '') + '</b></td>';
    h += '</tr><tr class="pp-tot"><th>Rank</th><td></td>';
    for (v = 0; v < nv; v++) h += '<td class="n">' + (isFinite(r.rank[v]) ? r.rank[v] : '') + '</td>';
    h += '</tr><tr class="pp-tot"><th>Technical result</th><td></td>';
    for (v = 0; v < nv; v++) h += '<td>' + esc(r.q[v]) + '</td>';
    h += '</tr></tbody></table><p class="pp-note">Price bids are opened separately, only for technically qualified vendors, after this evaluation is signed.</p>';
    return h;
  }
  var pageStyle = null, printBox = null;
  function buildPrint() {
    var d = BYID[cur], s = state[cur];
    if (!printBox) { printBox = document.createElement('div'); printBox.id = 'pd-print'; document.body.appendChild(printBox); }
    var h = '<div class="pp pp-' + d.id + '">' + hdrPrint(d, s);
    if (d.type === 'table') h += printTable(d, s); else if (d.type === 'ds') h += printDS(s); else h += printTBE(s);
    if (s.notes) h += '<div class="pp-notes"><b>Notes</b><p>' + esc(s.notes).replace(/\n/g, '<br>') + '</p></div>';
    h += '<p class="pp-foot">Prepared with the free process document templates at pharmacheme.in. Check every entry against the design basis before issue.</p></div>';
    printBox.innerHTML = h;
    if (!pageStyle) { pageStyle = document.createElement('style'); pageStyle.id = 'pd-page'; document.head.appendChild(pageStyle); }
    pageStyle.textContent = '@page { size: A4 ' + d.orient + '; margin: 10mm; }';
    document.documentElement.classList.add('pd-printing');
  }
  function endPrint() { document.documentElement.classList.remove('pd-printing'); }
  window.addEventListener('beforeprint', buildPrint);
  window.addEventListener('afterprint', endPrint);
  if (window.matchMedia) {
    var mq = window.matchMedia('print');
    var onmq = function (m) { if (m.matches) buildPrint(); };
    if (mq.addEventListener) mq.addEventListener('change', onmq); else if (mq.addListener) mq.addListener(onmq);
  }
  window.PDdocs = { buildPrint: buildPrint, state: state, tbeResults: tbeResults, dsResults: dsResults, fOne2: fOne2 };

  /* ---------- start ---------- */
  shell();
  var start = null; try { start = localStorage.getItem(KEY + 'tab'); } catch (e) { /* ignore */ }
  var hash = (location.hash || '').replace('#', '');
  if (BYID[hash]) start = hash;
  setDoc(BYID[start] ? start : 'equip');
})();
