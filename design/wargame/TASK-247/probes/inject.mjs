import { readFileSync, writeFileSync } from 'node:fs';
const [,, root, mode] = process.argv;
const base = JSON.parse(readFileSync(root + '/tasks/TASK-238.json','utf8'));
const mk = (key, o) => writeFileSync(`${root}/tasks/${key}.json`, JSON.stringify({ ...base, key, comments: [], updated_at: '2026-11-01T00:00:00.000Z', ...o }, null, 2));
if (mode === 'cu2') mk('TASK-990', { requires_uat: true });
if (mode === 'cu3') { const o = { verification_tier: 'uat-only' }; mk('TASK-991', o); const j = JSON.parse(readFileSync(`${root}/tasks/TASK-991.json`)); delete j.requires_uat; writeFileSync(`${root}/tasks/TASK-991.json`, JSON.stringify(j)); }
