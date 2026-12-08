/* node tools/planner/test-core.js : checks the scheduling engine against hand-worked examples */
const P = require('../../assets/js/planner-core.js');
let fail = 0; const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fail++; console.log('FAIL', m, 'got', JSON.stringify(a), 'want', JSON.stringify(b)); } };
const allDays = { work: [1,1,1,1,1,1,1], holidays: [] };
const L = (id, type = 'FS', lag = 0) => ({ id, type, lag });
// 1. textbook CPM network
let p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [
  { id: 'A', name: 'A', dur: 3 }, { id: 'B', name: 'B', dur: 4 }, { id: 'C', name: 'C', dur: 2, pred: [L('A')] },
  { id: 'D', name: 'D', dur: 5, pred: [L('A')] }, { id: 'E', name: 'E', dur: 1, pred: [L('B'), L('C')] }, { id: 'F', name: 'F', dur: 2, pred: [L('D'), L('E')] } ] };
let S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[0,3],[0,4],[3,5],[3,8],[5,6],[8,10]], 'ES/EF');
eq(S.rows.map(r => r.tf), [0,3,2,0,2,0], 'total float');
eq(S.rows.map(r => r.ff), [0,1,0,0,2,0], 'free float');
eq(S.rows.map(r => r.crit), [true,false,false,true,false,true], 'critical');
eq(S.finish, 10, 'finish');
// 2. link types and lags
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [
  { id: 1, dur: 10 }, { id: 2, dur: 4, pred: [L(1, 'SS', 3)] }, { id: 3, dur: 2, pred: [L(1, 'FF', 0)] }, { id: 4, dur: 3, pred: [L(1, 'FS', -2)] }, { id: 5, dur: 5, pred: [L(1, 'SF', 8)] } ] };
S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[0,10],[3,7],[8,10],[8,11],[3,8]], 'link types');
// 3. calendar: Mon-Sat, holiday; start Mon 4 Jan 2027; 8 working days -> Mon 4 .. Tue 12 (Sun 10 off, holiday Wed? none) 
p = { unit: 'd', start: '2027-01-04', cal: { work: [0,1,1,1,1,1,1], holidays: ['2027-01-26'] }, tasks: [ { id: 1, dur: 8 }, { id: 2, dur: 15, pred: [L(1)] } ] };
S = P.schedule(p);
eq([S.cal.startText(S.rows[0].es), S.cal.finishText(S.rows[0].es, S.rows[0].ef)], ['04-Jan-27', '12-Jan-27'], 'calendar task 1');
// task 2: starts Wed 13 Jan, 15 working days: 13,14,15,16,18,19,20,21,22,23,25,27(26 hol),28,29,30 -> finish 30-Jan
eq([S.cal.startText(S.rows[1].es), S.cal.finishText(S.rows[1].es, S.rows[1].ef)], ['13-Jan-27', '30-Jan-27'], 'calendar task 2 skipping Sunday and 26 Jan');
eq(P.parseDur('2w', S.cal), 12, '2 weeks = 12 working days on a 6-day week');
// 4. summary links: group G (tasks 2,3) FS -> task 4; task 1 FS -> group G
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [
  { id: 'a', dur: 2 }, { id: 'G', lvl: 0, pred: [L('a')] }, { id: 'g1', lvl: 1, dur: 3 }, { id: 'g2', lvl: 1, dur: 5 }, { id: 'z', lvl: 0, dur: 1, pred: [L('G')] } ] };
S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[0,2],[2,7],[2,5],[2,7],[7,8]], 'summary links and rollup');
eq(S.rows.map(r => r.sum), [false,true,false,false,false], 'summary detection');
eq(S.rows.map(r => r.wbs), ['1','2','2.1','2.2','3'], 'wbs');
// 5. start-no-earlier-than and cycle detection
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [ { id: 1, dur: 2, snet: '2027-01-10' }, { id: 2, dur: 1, pred: [L(3)] }, { id: 3, dur: 1, pred: [L(2)] } ] };
S = P.schedule(p);
eq(S.rows[0].es, 6, 'SNET'); eq(S.loops, true, 'loop detected');
// 6. hours mode
p = { unit: 'h', start: '2027-02-01T06:00', tasks: [ { id: 1, dur: 30 }, { id: 2, dur: 6, pred: [L(1)] } ] };
S = P.schedule(p);
eq([S.cal.startText(S.rows[1].es), S.cal.finishText(S.rows[1].es, S.rows[1].ef)], ['02-Feb 12:00', '02-Feb 18:00'], 'hours mode');
eq(P.parseDur('2d', S.cal), 48, '2d = 48 h');
// 7. cost and overallocation, then leveling
p = { unit: 'd', start: '2027-01-04', cal: allDays, resources: [{ name: 'Fitter', rate: 1000, max: 2 }, { name: 'Crane', rate: 0, perUse: 5000, max: 1 }], tasks: [
  { id: 1, dur: 4, res: [{ name: 'Fitter', u: 2 }], fixed: 500 }, { id: 2, dur: 3, res: [{ name: 'Fitter', u: 1 }, { name: 'Crane', u: 1 }] }, { id: 3, dur: 2, pred: [L(2)] } ] };
S = P.schedule(p);
eq(S.rows.map(r => r.cost), [8500, 8000, 0], 'costs'); eq(S.cost, 16500, 'total cost'); eq(S.rows.map(r => r.over), [true, true, false], 'overallocation');
const lv = P.level(p); S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[3,7],[0,3],[3,5]], 'leveled: the critical task keeps the fitters, task 1 waits'); eq(S.rows.map(r => r.over), [false,false,false], 'no overload after leveling'); eq(lv.moved, 1, 'one task moved');
// 8. parsing
const cal = new P.Calendar({ unit: 'd', start: '2027-01-04' });
eq(P.parsePred('3, 4SS+2, 7ff-1d', cal), { links: [{ row: 3, type: 'FS', lag: 0 }, { row: 4, type: 'SS', lag: 2 }, { row: 7, type: 'FF', lag: -1 }], bad: [] }, 'parse predecessors');
eq(P.parsePred('x2', cal).bad, ['x2'], 'bad predecessor');
eq(P.parseRes('Fitter[2], Welder').list, [{ name: 'Fitter', u: 2 }, { name: 'Welder', u: 1 }], 'parse resources');
// 9. baseline and variance, status
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [{ id: 1, dur: 10, pc: 30 }, { id: 2, dur: 4, pred: [L(1)] }], status: '2027-01-09' };
P.setBaseline(p); p.tasks[0].dur = 12; S = P.schedule(p);
eq([S.rows[0].varF, S.rows[1].varF], [2, 2], 'finish variance'); eq(Math.round(S.rows[0].planned), 42, 'planned % at status date (5 of 12 days)');
// 10. constraint types (all days working, start Mon 4 Jan 2027 = index 0)
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [
  { id: 1, dur: 4 }, { id: 2, dur: 3, pred: [L(1)], ct: 'FNET', cd: '2027-01-12' }, { id: 3, dur: 2, pred: [L(1)], ct: 'MSO', cd: '2027-01-06' },
  { id: 4, dur: 5, pred: [L(1)], ct: 'FNLT', cd: '2027-01-08' }, { id: 5, dur: 2, ct: 'MFO', cd: '2027-01-15' }, { id: 6, dur: 1, pred: [L(1)], ct: 'SNLT', cd: '2027-01-20' } ] };
S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[0,4],[6,9],[2,4],[4,9],[10,12],[4,5]], 'constraint forward pass');
eq(S.rows[2].warn.length, 1, 'must-start-on earlier than links gives a warning');
eq(S.rows[3].tf, -4, 'finish no later than: negative float'); eq(S.rows[3].warn.length, 1, 'FNLT miss warning');
eq(S.rows[5].tf, 7, 'SNLT limits late start (LS 11 - ES 4 = 7)');
// 11. actual dates
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [ { id: 1, dur: 5, as: '2027-01-05', af: '2027-01-11' }, { id: 2, dur: 3, pred: [L(1)], as: '2027-01-13' }, { id: 3, dur: 2, pred: [L(2)] } ] };
S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[1,8],[9,12],[12,14]], 'actual start and finish override the plan');
eq([S.rows[0].pc, S.rows[0].done, S.rows[0].crit], [100, true, false], 'finished task: 100 %, not critical');
// 12. milestones with actual dates and finish constraints stay 0 days
p = { unit: 'd', start: '2027-01-04', cal: allDays, tasks: [ { id: 1, dur: 4 }, { id: 2, dur: 0, pred: [L(1)], as: '2027-01-08', af: '2027-01-08' }, { id: 3, dur: 2, pred: [L(2)] },
  { id: 4, dur: 0, pred: [L(1)], ct: 'MFO', cd: '2027-01-08' } ] };
S = P.schedule(p);
eq(S.rows.map(r => [r.es, r.ef]), [[0,4],[4,4],[4,6],[4,4]], 'milestone actuals and must-finish-on');
eq(S.rows[0].tf, 0, 'no false float before a constrained milestone');
eq(P.parsePred('3FS+2 days', S.cal).links, [{ row: 3, type: 'FS', lag: 2 }], 'lag written as days');
console.log(fail ? fail + ' FAILED' : 'all core tests passed');
process.exit(fail ? 1 : 0);
