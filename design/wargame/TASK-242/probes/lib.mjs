import { pathToFileURL } from 'node:url';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const u = (p) => pathToFileURL('H:/hivemind/' + p).href;
export const TS = await import(u('src/task-store.js'));
export const FM = await import(u('src/finding-markers.js'));
export const WW = await import(u('src/wargame-wrecker.js'));
export const CV = await import(u('src/close-verification.js'));
export const { deliveryBody } = await import(u('tests/helpers/deliveryBody.js'));
export const ROUND_17 = '[WARGAMING] Wrecker no conectado, nada atacado, CU1..CU9 y sus paths pendientes';
export function task(key, comments = [], extra = {}) {
  return { key, title: key, description: 'fixture', acceptance_criteria: ['a'], status: 'in_review',
    priority: 'medium', labels: [], assignee: null, depends_on: [], linked_commits: ['abc1234'], linked_prs: [],
    comments, created_at: '2026-07-01T00:00:00Z', updated_at: '2026-07-01T00:00:00Z', jira_key: null,
    verification_tier: 'tests-after', ...extra };
}
export const review = { author: 'reviewer', at: '2026-12-09T00:00:00Z', body: 'APPROVE.' };
let n = 900;
export function store(t) {
  const dir = mkdtempSync(join(tmpdir(), 'wg242-'));
  mkdirSync(join(dir, 'state'), { recursive: true }); mkdirSync(join(dir, 'tasks'), { recursive: true });
  writeFileSync(join(dir, 'tasks', `${t.key}.json`), JSON.stringify(t, null, 2));
  return dir;
}
export function read(dir, key) { return JSON.parse(readFileSync(join(dir, 'tasks', `${key}.json`), 'utf8')); }
export async function tryIt(label, fn) {
  try { const r = await fn(); console.log('OK      ', label, r === undefined ? '' : JSON.stringify(r).slice(0, 200)); }
  catch (e) { console.log('REJECT  ', label, '->', e.constructor.name, ':', String(e.message).slice(0, 230)); }
}
export async function viaAppend(key, bodies, base = [review], extra = {}) {
  const dir = store(task(key, base, extra));
  for (const b of bodies) await TS.appendComment({ repoRoot: dir, key, author: 'orchestrator', body: b });
  return dir;
}
