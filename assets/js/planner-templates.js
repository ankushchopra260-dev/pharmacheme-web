/* Project planner templates. Rows: [level, name, duration, predecessors (row numbers), resources]. Rates are illustrative. */
(function (root) {
  'use strict';
  var T = [
    { key: 'plant', title: 'New plant or block', desc: 'URS to handover: engineering, approvals, procurement, construction, commissioning and qualification.', unit: 'd', work: [0, 1, 1, 1, 1, 1, 1],
      res: [['Process engineer', 4000, 1], ['Project engineer', 4500, 1], ['Design consultant', 15000, 2], ['Civil crew', 30000, 1], ['Mechanical crew', 35000, 1], ['Piping crew', 30000, 1], ['Insulation crew', 15000, 1], ['E&I crew', 25000, 1], ['QA and validation', 4000, 1]],
      rows: [
        [0, 'Project approved: kick-off', 0, '', ''],
        [0, 'Basic engineering', '', '', ''],
        [1, 'URS and design basis', 10, '1', 'Process engineer'],
        [1, 'Process flow diagram, heat and mass balance', 15, '3', 'Process engineer'],
        [1, 'Equipment list and plant layout', 10, '4SS+5', 'Project engineer'],
        [1, 'P&IDs', 15, '4', 'Process engineer'],
        [1, 'HAZOP study', 5, '6', 'Process engineer, Project engineer'],
        [1, 'Basic engineering approved', 0, '5, 7', ''],
        [0, 'Detail engineering and approvals', '', '', ''],
        [1, 'Statutory approvals (factory plan approval, consent to establish)', 60, '8', 'Project engineer[0.2]'],
        [1, 'Civil and structural design', 20, '8', 'Design consultant'],
        [1, 'Equipment datasheets and enquiries', 15, '8', 'Process engineer'],
        [1, 'Piping, electrical and instrument design', 30, '11SS+10', 'Design consultant'],
        [0, 'Procurement', '', '', ''],
        [1, 'Technical and commercial evaluation', 10, '12', 'Process engineer, Project engineer[0.5]'],
        [1, 'Purchase orders placed', 0, '15', ''],
        [1, 'Reactors and vessels: fabrication and FAT', 90, '16', ''],
        [1, 'Pumps, heat exchangers and packaged units', 60, '16', ''],
        [1, 'Pipes, valves, cables and instruments', 45, '13, 16', ''],
        [0, 'Construction', '', '', ''],
        [1, 'Site preparation and piling', 20, '10, 11', 'Civil crew'],
        [1, 'Foundations and building structure', 45, '21', 'Civil crew'],
        [1, 'Equipment erection', 20, '17, 18, 22', 'Mechanical crew'],
        [1, 'Piping fabrication and erection', 40, '23SS+5, 19', 'Piping crew'],
        [1, 'Electrical and instrumentation installation', 30, '24SS+10', 'E&I crew'],
        [1, 'Insulation and painting', 15, '24FF+5', 'Insulation crew'],
        [1, 'Mechanical completion', 0, '25, 26', ''],
        [0, 'Commissioning and qualification', '', '', ''],
        [1, 'Installation qualification (IQ)', 10, '27', 'QA and validation'],
        [1, 'Loop checks and pre-commissioning', 10, '27', 'E&I crew, Process engineer'],
        [1, 'Water trials', 7, '30', 'Process engineer'],
        [1, 'Operational qualification (OQ)', 10, '29, 31', 'QA and validation'],
        [1, 'Operator training', 5, '31SS', 'Project engineer'],
        [1, 'Consent to operate and factory licence', 30, '27', ''],
        [1, 'Trial batches', 15, '32, 33, 34', 'Process engineer'],
        [0, 'Handover to production', 0, '35', '']
      ] },
    { key: 'equip', title: 'Equipment installation', desc: 'Buy, install and qualify one major item, such as a reactor: DQ, FAT, erection, hook-up, IQ and OQ.', unit: 'd', work: [0, 1, 1, 1, 1, 1, 1],
      res: [['Project engineer', 4500, 1], ['QA and validation', 4000, 1], ['Process engineer', 4000, 1], ['Civil crew', 15000, 1], ['Mechanical crew', 20000, 1], ['E&I crew', 15000, 1], ['Crane', 0, 1, 25000]],
      rows: [
        [0, 'URS approved', 0, '', ''],
        [0, 'Purchase', '', '', ''],
        [1, 'Enquiry, offers and technical comparison', 10, '1', 'Project engineer'],
        [1, 'Design qualification (DQ)', 5, '3', 'QA and validation, Project engineer'],
        [1, 'Purchase order', 3, '4', 'Project engineer'],
        [1, 'Vendor drawing approval', 7, '5', 'Project engineer'],
        [1, 'Fabrication at the vendor', 60, '6', ''],
        [1, 'Factory acceptance test (FAT)', 2, '7', 'Project engineer, QA and validation'],
        [1, 'Dispatch and transport', 5, '8', ''],
        [0, 'Site work', '', '', ''],
        [1, 'Foundation or structure modification', 15, '6', 'Civil crew'],
        [1, 'Remove the old equipment', 3, '11SS', 'Mechanical crew'],
        [1, 'Equipment received and inspected', 0, '9', ''],
        [1, 'Erection and alignment', 3, '11, 12, 13', 'Mechanical crew, Crane'],
        [1, 'Piping hook-up', 10, '14', 'Mechanical crew'],
        [1, 'Electrical and instrument hook-up', 7, '14SS+3', 'E&I crew'],
        [1, 'Insulation', 4, '15', 'Mechanical crew'],
        [0, 'Qualification', '', '', ''],
        [1, 'Site acceptance test (SAT)', 2, '15, 16', 'Project engineer, QA and validation'],
        [1, 'Installation qualification (IQ)', 3, '19', 'QA and validation'],
        [1, 'Operational qualification (OQ)', 4, '17, 20', 'QA and validation, Process engineer'],
        [1, 'Water trial run', 2, '21', 'Process engineer'],
        [0, 'Released for production', 0, '22', '']
      ] },
    { key: 'shutdown', title: 'Plant shutdown', desc: 'Hour-by-hour shutdown, round the clock: empty, purge, isolate, maintain, box up, leak test and restart.', unit: 'h',
      res: [['Operators', 150, 4], ['Fitters', 150, 10], ['Welders', 200, 2], ['Riggers', 120, 4], ['Safety officer', 300, 1], ['Inspector', 500, 1], ['Crane', 0, 1, 30000]],
      rows: [
        [0, 'Feed stopped: shutdown starts', 0, '', ''],
        [0, 'Shutdown and handover to maintenance', '', '', ''],
        [1, 'Empty and cool down reactors and columns', 6, '1', 'Operators[2]'],
        [1, 'Drain and flush lines', 4, '3', 'Operators[2]'],
        [1, 'Nitrogen purge and gas test', 3, '4', 'Operators, Safety officer'],
        [1, 'Positive isolation: blinds and lockout', 4, '5', 'Fitters[2], Safety officer'],
        [1, 'Work permits issued', 0, '6', ''],
        [0, 'Maintenance jobs', '', '', ''],
        [1, 'Open manholes and vessel entry checks', 3, '7', 'Fitters[2], Safety officer'],
        [1, 'Clean and inspect reactor internals', 12, '9', 'Fitters[2], Inspector'],
        [1, 'Pull and clean exchanger bundle', 16, '7', 'Fitters[2], Riggers[2], Crane'],
        [1, 'Replace pump mechanical seals', 8, '7', 'Fitters[2]'],
        [1, 'Column tray inspection and repair', 20, '9', 'Fitters[2], Welders'],
        [1, 'Weld repairs and NDT', 8, '13FF', 'Welders'],
        [1, 'Safety valves: remove, test and refit', 10, '7', 'Fitters'],
        [0, 'Box-up', '', '', ''],
        [1, 'Close manholes with new gaskets', 4, '10, 13, 14', 'Fitters[2]'],
        [1, 'Box up the exchanger', 6, '11', 'Fitters[2], Riggers[2], Crane'],
        [1, 'Remove blinds', 4, '12, 15, 17, 18', 'Fitters[2], Safety officer'],
        [1, 'Nitrogen pressure and leak test', 4, '19', 'Operators[2], Inspector'],
        [0, 'Start-up', '', '', ''],
        [1, 'Purge, line up and start utilities', 4, '20', 'Operators[2]'],
        [1, 'Restart and bring the plant to steady state', 8, '22', 'Operators[3]'],
        [0, 'Plant back in production', 0, '23', '']
      ] },
    { key: 'tt', title: 'Technology transfer', desc: 'Lab to plant: data review, thermal safety, risk assessment, batch record, trial and validation batches.', unit: 'd', work: [0, 1, 1, 1, 1, 1, 1],
      res: [['Technology transfer team', 6000, 2], ['Production', 8000, 1], ['QC', 5000, 2], ['Process safety lab', 7000, 1], ['Purchase', 3000, 1]],
      rows: [
        [0, 'Technology package received from R&D', 0, '', ''],
        [0, 'Review', '', '', ''],
        [1, 'Process and analytical data review', 5, '1', 'Technology transfer team'],
        [1, 'Gap assessment against plant equipment', 5, '3SS+2', 'Technology transfer team, Production'],
        [1, 'Reaction calorimetry and thermal safety studies', 10, '3', 'Process safety lab'],
        [1, 'Process risk assessment (HAZOP or what-if)', 3, '4, 5', 'Technology transfer team, Production, Process safety lab'],
        [0, 'Preparation', '', '', ''],
        [1, 'Master batch record and SOPs', 7, '6', 'Technology transfer team'],
        [1, 'Raw material sourcing and testing', 15, '3', 'Purchase, QC'],
        [1, 'Analytical method transfer', 10, '3', 'QC'],
        [1, 'Equipment cleaning and readiness', 4, '6', 'Production'],
        [1, 'Operator training', 2, '8', 'Technology transfer team, Production'],
        [0, 'Batches', '', '', ''],
        [1, 'Engineering (trial) batch', 4, '9, 10, 11, 12', 'Production, Technology transfer team'],
        [1, 'Trial batch review and batch record update', 3, '14', 'Technology transfer team, QC'],
        [1, 'Validation batch 1', 4, '15', 'Production, QC'],
        [1, 'Validation batch 2', 4, '16', 'Production, QC'],
        [1, 'Validation batch 3', 4, '17', 'Production, QC'],
        [1, 'Validation report', 7, '18', 'Technology transfer team, QC'],
        [0, 'Commercial production released', 0, '19', '']
      ] }
  ];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* next Monday (days) or next Saturday 06:00 (hours), from today */
  function startFor(unit, now) {
    var d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    var want = unit === 'h' ? 6 : 1; do { d = new Date(d.getTime() + 86400000); } while (d.getUTCDay() !== want);
    var s = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    return unit === 'h' ? s + 'T06:00' : s;
  }
  function build(key, core, now) {
    var t = T.filter(function (x) { return x.key === key; })[0]; if (!t) return null;
    var p = { v: 1, name: t.title, unit: t.unit, start: startFor(t.unit, now || new Date()), cal: { work: t.work || [1, 1, 1, 1, 1, 1, 1], holidays: [] }, currency: '₹',
      resources: t.res.map(function (r) { return { name: r[0], rate: r[1], max: r[2], perUse: r[3] || 0 }; }), tasks: [] };
    var cal = new core.Calendar(p);
    p.tasks = t.rows.map(function (r, i) { return { id: 't' + (i + 1), lvl: r[0], name: r[1], dur: r[2] === '' ? 1 : r[2], pc: 0 }; });
    t.rows.forEach(function (r, i) {
      p.tasks[i].pred = core.parsePred(r[3], cal).links.map(function (l) { return { id: 't' + l.row, type: l.type, lag: l.lag }; });
      p.tasks[i].res = core.parseRes(r[4]).list;
    });
    return p;
  }
  var api = { list: T.map(function (t) { return { key: t.key, title: t.title, desc: t.desc }; }), build: build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlannerTemplates = api;
})(this);
