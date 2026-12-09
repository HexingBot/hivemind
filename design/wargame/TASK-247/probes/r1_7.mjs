import { pathToFileURL } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
const imp = (p) => import(pathToFileURL('H:/hivemind/' + p).href);
const { computeUatGateReport, needsUat } = await imp('src/uat-gate.js');
const { computeUatAuditReport } = await imp('src/uat-audit.js');
const ts = await imp('src/task-store.js');
const tasks = readdirSync('H:/hivemind/tasks').filter(f => ts.TASK_FILENAME_RE.test(f)).map(f => JSON.parse(readFileSync('H:/hivemind/tasks/' + f, 'utf8')));
// R1 CU1
const g = computeUatGateReport({ tasks });
console.log('R1 gate actionable', g.actionable.tickets.map(t=>t.key), 'postcut', g.post_cutoff_done_count, 'examined', g.examined_done_count);
const b = computeUatAuditReport({ tasks });
console.log('R1 broad actionable', b.actionable.tickets.map(t=>t.key), 'baseline', b.baseline.count, JSON.stringify(b.baseline.by_tier));
for (const k of ['TASK-238','TASK-242']) { const t = tasks.find(x=>x.key===k); console.log(k, t.status, t.verification_tier, t.requires_uat, needsUat(t)); }
// R1b which needsUat tickets are post-cutoff done
console.log('R1b needsUat done tickets:', tasks.filter(t=>t.status==='done'&&needsUat(t)).map(t=>`${t.key}:${t.updated_at}:${ts.hasRecordedUatVerdict(t)}`));
const d = (o) => ({ key:'TASK-900', status:'done', verification_tier:'tests-after', acceptance_criteria:['a'], comments:[], updated_at:'2026-10-01T00:00:00Z', ...o });
const keys = (arr) => computeUatGateReport({ tasks: arr }).actionable.tickets.map(t=>t.key);
// R2/R3
console.log('R2 req true', keys([d({key:'T-RT', requires_uat:true})]));
console.log('R3 uat-only no flag', keys([d({key:'T-UO', verification_tier:'uat-only'})]), 'uat-only req false', keys([d({key:'T-UOF', verification_tier:'uat-only', requires_uat:false})]), 'no tier req true', keys([d({key:'T-NT', verification_tier:undefined, requires_uat:true})]));
// R4 odd values: needsUat vs guard predicate (guard = tier==='uat-only' || requiresUat)
const guardPred = (t) => t.verification_tier === 'uat-only' || ts.requiresUat(t);
const odd = [ {requires_uat:'true'},{requires_uat:1},{requires_uat:null},{verification_tier:'UAT-only'},{verification_tier:' uat-only'},{verification_tier:'uat-only '},{verification_tier:null, requires_uat:true}];
for (const o of odd) { const t = d(o); console.log('R4', JSON.stringify(o), 'needsUat', needsUat(t), 'guard', guardPred(t), 'sensorKeys', keys([t])); }
// R5 cutoff edges
const cut = (await imp('src/uat-audit.js')).UAT_BASELINE_CUTOFF_DATE; console.log('R5 cutoff', cut);
const edges = ['2026-09-09T23:59:59.999Z','2026-09-10T00:00:00.000Z','2026-09-09T23:00:00-03:00','2026-09-10T01:00:00+05:00','2026-09-10', '2026-10-01 10:00', 'garbage', undefined, 1790000000000, '9/10/2026'];
for (const u of edges) console.log('R5', JSON.stringify(u), keys([d({key:'T-E', requires_uat:true, updated_at:u})]));
// R6 invalid uat comments
const cm = (body, extra={}) => d({key:'T-C', requires_uat:true, acceptance_criteria:['a','b'], comments:[{author:'uat', at:'2026-10-01T00:00:00Z', body}], ...extra});
const bodies = { fail:'1. a\nVerdict: FAIL\n2. b\nVerdict: PASS\nOverall result: FAIL', partial:'1. a\nVerdict: PASS\nOverall result: PASS', empty:'', valid:'1. a\nVerdict: PASS\n2. b\nVerdict: PASS\nOverall result: PASS', deferred:'1. a\nVerdict: PASS\n2. b\nVerdict: PASS\nOverall result: PASS (deferred)', prose:'All good, PASS' };
for (const [n,bd] of Object.entries(bodies)) { const t=cm(bd); console.log('R6', n, 'hasVerdict', ts.hasRecordedUatVerdict(t), 'sensor', keys([t])); }
// later valid then later invalid
const t2 = d({key:'T-C2', requires_uat:true, comments:[{author:'uat',at:'2026-10-01T00:00:00Z',body:'1. a\nVerdict: PASS\nOverall result: PASS'},{author:'uat',at:'2026-10-02T00:00:00Z',body:'1. a\nVerdict: FAIL\nOverall result: FAIL'}]});
console.log('R6 valid-then-fail', ts.hasRecordedUatVerdict(t2), keys([t2]));
const t3 = d({key:'T-C3', requires_uat:true, comments:[{author:'reviewer',at:'2026-10-01T00:00:00Z',body:'1. a\nVerdict: PASS\nOverall result: PASS'}]});
console.log('R6 wrong author', ts.hasRecordedUatVerdict(t3), keys([t3]));
// R7 non-done
for (const s of ['todo','in_progress','in_review','blocked','Done','DONE',' done']) console.log('R7', s, keys([d({key:'T-S', requires_uat:true, status:s})]));
