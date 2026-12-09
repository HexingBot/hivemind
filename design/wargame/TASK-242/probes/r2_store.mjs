import { TS, deliveryBody, ROUND_17, tryIt, viaAppend, read, review } from './lib.mjs';
const K = 'TASK-901';
const trans = (dir) => TS.transitionStatus({ repoRoot: dir, key: K, status: 'done' });
const close = (dir, body, exception) => TS.closeTask({ repoRoot: dir, key: K, comment: { author: 'orchestrator', body }, linked_commits: ['abc1234'], ...(exception ? { exception } : {}) });
const goodBody = deliveryBody({ ticket: K });
const nothingB3 = deliveryBody({ ticket: K, wargaming: '   - Wrecker no conectado, nada atacado, CU1..CU9 y sus paths pendientes' });
const ningunoB3 = deliveryBody({ ticket: K, wargaming: '   - Atacado: ninguno' });

await tryIt('CU1 transition: valid record', async () => trans(await viaAppend(K, ['[WARGAMING] engine: hivemind.\nAtacado: CU1 (principal, fallo)'])));
await tryIt('CU1 close: valid record + full body', async () => close(await viaAppend(K, ['[WARGAMING] engine: hivemind.\nAtacado: CU1 (principal, fallo)']), goodBody));
await tryIt('CU1 close: same-line "[WARGAMING] Atacado: CU1 (x)"', async () => close(await viaAppend(K, ['[WARGAMING] Atacado: CU1 (principal)']), nothingB3));
await tryIt('CU1 close: one-line "[WARGAMING] engine: hivemind. Atacado: CU1 (x)" + nothing b3', async () => close(await viaAppend(K, ['[WARGAMING] engine: hivemind. Atacado: CU1 (principal)']), nothingB3));
await tryIt('CU3 transition: round17', async () => trans(await viaAppend(K, [ROUND_17])));
await tryIt('CU3 transition: round17 + "Atacado:"', async () => trans(await viaAppend(K, [ROUND_17 + '\nAtacado:'])));
await tryIt('CU3 transition: round17 + "Atacado: ninguno"', async () => trans(await viaAppend(K, [ROUND_17 + '\nAtacado: ninguno'])));
await tryIt('CU3 close: round17 comment + nothing-b3', async () => close(await viaAppend(K, [ROUND_17]), nothingB3));
await tryIt('CU4 close: no [WARGAMING], b3 nothing', async () => close(await viaAppend(K, []), nothingB3));
await tryIt('CU4 close: no [WARGAMING], b3 Atacado: ninguno', async () => close(await viaAppend(K, []), ningunoB3));
// interplay
await tryIt('X close: round17 [WARGAMING] (latest) + VALID b3', async () => close(await viaAppend(K, [ROUND_17]), goodBody));
await tryIt('X transition: same ticket round17 latest', async () => trans(await viaAppend(K, [ROUND_17])));
await tryIt('X close: VALID [WARGAMING] + b3 "Atacado: ninguno"', async () => close(await viaAppend(K, ['[WARGAMING] Atacado: CU1 (x)']), ningunoB3));
await tryIt('X close: valid older + round17 newer + nothing b3', async () => close(await viaAppend(K, ['[WARGAMING] Atacado: CU1 (x)', ROUND_17]), nothingB3));
await tryIt('X transition: valid older + round17 newer', async () => trans(await viaAppend(K, ['[WARGAMING] Atacado: CU1 (x)', ROUND_17])));
await tryIt('X transition: round17 older + valid newer', async () => trans(await viaAppend(K, [ROUND_17, '[WARGAMING] Atacado: CU1 (x)'])));
await tryIt('X transition: valid then reviewer-ish mention "[WARGAMING] record ok"', async () => trans(await viaAppend(K, ['[WARGAMING] Atacado: CU1 (x)', '[WARGAMING] record reviewed; see above'])));
// CU5
await tryIt('CU5 close with exception, no record, nothing body', async () => close(await viaAppend(K, []), 'won\'t do', { reason: 'won\'t-do: superseded by TASK-999' }));
await tryIt('CU5 close with exception + round17 comment', async () => close(await viaAppend(K, [ROUND_17]), 'wontdo', { reason: 'superseded' }));
await tryIt('CU5 transition with exception', async () => TS.transitionStatus({ repoRoot: await viaAppend(K, []), key: K, status: 'done', exception: { reason: 'superseded' } }));
// CU6
await tryIt('CU6 re-close done ticket with round17', async () => { const d = await viaAppend(K, [ROUND_17], [review], { status: 'done' }); const before = read(d, K).updated_at; await close(d, nothingB3); return { same: read(d, K).updated_at === before, comments: read(d, K).comments.length }; });
await tryIt('CU6 transition done->done round17', async () => { const d = await viaAppend(K, [ROUND_17], [review], { status: 'done' }); await trans(d); return read(d, K).status; });
