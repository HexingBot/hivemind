import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
const root = process.argv[2];
const ts = await import(pathToFileURL(root + '/src/task-store.js').href);
const before = JSON.parse(readFileSync(root + '/tasks/TASK-055.json','utf8'));
console.log('before', before.updated_at, before.verification_tier, ts.hasRecordedUatVerdict(before));
try { await ts.appendComment({ repoRoot: root, key: 'TASK-055', author: 'orchestrator', body: 'note: audit follow-up' }); } catch (e) { console.log('appendComment threw', e.message); }
const after = JSON.parse(readFileSync(root + '/tasks/TASK-055.json','utf8'));
console.log('after', after.updated_at);
const { computeUatGateReport } = await import(pathToFileURL(root + '/src/uat-gate.js').href);
const { readBoardTasks } = await import(pathToFileURL(root + '/bin/audit-uat.js').href);
console.log('gate actionable', computeUatGateReport({ tasks: readBoardTasks(root) }).actionable.tickets.map(t=>t.key));
// schema check for odd values
const Ajv = (await import(pathToFileURL('H:/hivemind/node_modules/ajv/dist/2020.js').href).catch(()=>import(pathToFileURL('H:/hivemind/node_modules/ajv/dist/ajv.js').href))).default;
const schema = JSON.parse(readFileSync('H:/hivemind/tasks/schema.json','utf8'));
let addFormats; try { addFormats = (await import(pathToFileURL('H:/hivemind/node_modules/ajv-formats/dist/index.js').href)).default; } catch {}
const ajv = new Ajv({ strict: false }); if (addFormats) addFormats(ajv);
const v = ajv.compile(schema);
const b = JSON.parse(readFileSync('H:/hivemind/tasks/TASK-238.json','utf8'));
for (const o of [{requires_uat:'true'},{requires_uat:1},{requires_uat:null},{verification_tier:'UAT-only'},{verification_tier:' uat-only'},{updated_at:'garbage'},{updated_at:'2026-09-10'}]) console.log('schema', JSON.stringify(o), v({...b, ...o}));
