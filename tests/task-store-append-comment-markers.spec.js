// tests/task-store-append-comment-markers.spec.js
// TASK-250 — append_comment (appendComment) refuses a finding marker the close guard would later reject
// or silently ignore. Cases CU1-CU8 are the human-approved list of TASK-250.
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { makeRepoSkeleton } from './helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from './helpers/tmpRepo.js';
import { wargamingComment, deliveryBody } from './helpers/deliveryBody.js';
import { appendComment, closeTask, transitionStatus, MalformedFindingMarkerError } from '../src/task-store.js';

afterAll(cleanupAll);

const KEY = 'TASK-950';
const fileOf = (dir) => join(dir, 'tasks', `${KEY}.json`);

function makeRepo(name, comments = [], status = 'in_review') {
  const dir = makeTmpDir(name);
  makeRepoSkeleton(dir, {
    tasks: {
      [KEY]: {
        key: KEY, title: 'Fixture', description: 'TASK-250 fixture', acceptance_criteria: ['x'],
        status, priority: 'medium', labels: [], assignee: null, depends_on: [],
        linked_commits: ['abc1234'], linked_prs: [], comments,
        created_at: '2026-07-01T00:00:00Z', updated_at: '2026-07-01T00:00:00Z', jira_key: null,
        verification_tier: 'tests-after',
      },
    },
  });
  return dir;
}

const append = (dir, body) => appendComment({ repoRoot: dir, key: KEY, author: 'orchestrator', body });

async function rejected(dir, body) {
  const before = readFileSync(fileOf(dir), 'utf8');
  let caught;
  try { await append(dir, body); } catch (e) { caught = e; }
  expect(caught).toBeInstanceOf(MalformedFindingMarkerError);
  expect(caught.code).toBe('E_MALFORMED_FINDING_MARKER');
  expect(readFileSync(fileOf(dir), 'utf8'), 'a rejected comment must leave the ticket byte-identical').toBe(before);
  return caught;
}

// What the close guard says about a ticket whose only marker comment is `body` (seeded directly).
async function closeVerdict(body) {
  const dir = makeRepo('t250-close', [
    { author: 'reviewer', at: '2026-09-17T00:00:00Z', body: 'APPROVE.' },
    wargamingComment(),
    { author: 'orchestrator', at: '2026-09-17T00:01:00Z', body },
  ]);
  try { await transitionStatus({ repoRoot: dir, key: KEY, status: 'done' }); return null; } catch (e) { return e; }
}

const DEGRADED_732 = `[FINDING-DEGRADED: WG-2 — ${'x'.repeat(732)}]`;
const NO_SEP = '[FINDING-DEGRADED: WG-2 falso positivo]';

describe('TASK-250 — appendComment judges finding markers at write time', () => {
  it('CU1 — valid HIGH then valid DEGRADED are accepted and the close guard counts it closed', async () => {
    // HARM: over-eager rejection would block legitimate triage and make findings impossible to close.
    const dir = makeRepo('t250-cu1');
    await append(dir, '[FINDING-HIGH: WG-1] x');
    await append(dir, '[FINDING-DEGRADED: WG-1 — falso positivo medido]');
    expect(JSON.parse(readFileSync(fileOf(dir), 'utf8')).comments).toHaveLength(2);
    const err = await closeVerdict('[FINDING-HIGH: WG-1] x\n[FINDING-DEGRADED: WG-1 — falso positivo medido]');
    expect(err, 'a HIGH closed by a justified DEGRADED must let the ticket close').toBeNull();
  });

  it('CU2 — a DEGRADED whose "]" is past the 500 cap is rejected, ticket untouched, message names cap and max justification', async () => {
    // HARM: prevents a comment the close guard will later reject from being persisted (TASK-248 became uncloseable without a hand edit).
    const dir = makeRepo('t250-cu2');
    const err = await rejected(dir, DEGRADED_732);
    expect(err.message).toContain('500');
    expect(err.message).toMatch(/justificación admite como máximo ~49\d/);
    expect(err.message).not.toContain('id inválido');
  });

  it('CU3 — a DEGRADED with no separator is rejected with cause "falta el separador"', async () => {
    // HARM: a separator-less DEGRADED is silently ignored at close, so the HIGH stays open while the writer believes it was downgraded.
    const err = await rejected(makeRepo('t250-cu3'), NO_SEP);
    expect(err.message).toContain('falta el separador');
  });

  it('CU4 — a 250-char id, or an id with spaces (HIGH and RESOLVED), is rejected with cause "id inválido"', async () => {
    // HARM: an unparseable id can never be matched by a resolution, leaving the ticket permanently blocked.
    for (const body of [`[FINDING-HIGH: ${'a'.repeat(250)}]`, '[FINDING-HIGH: id con espacios] x', '[FINDING-RESOLVED: id con espacios]']) {
      const err = await rejected(makeRepo('t250-cu4'), body);
      expect(err.message).toContain('id inválido');
    }
  });

  it('CU5 — markers quoted in backticks, double quotes or a fenced block are accepted silently', async () => {
    // HARM: rejecting a mere MENTION of the convention would stop agents documenting it (the close guard ignores mentions too).
    const dir = makeRepo('t250-cu5');
    for (const body of [`usá \`${NO_SEP}\``, `escribí "${DEGRADED_732}" así no`, `\`\`\`\n${NO_SEP}\n[FINDING-HIGH: a b]\n\`\`\``]) {
      await append(dir, body);
    }
    expect(JSON.parse(readFileSync(fileOf(dir), 'utf8')).comments).toHaveLength(3);
  });

  it('CU6 — an old malformed marker already on the ticket does not block a marker-free new comment', async () => {
    // HARM: judging the whole history would make a ticket with one old bad marker refuse every further comment, even the fix.
    const dir = makeRepo('t250-cu6', [{ author: 'orchestrator', at: '2026-09-17T00:01:00Z', body: DEGRADED_732 }]);
    await append(dir, 'comentario limpio, sin marcadores');
    expect(JSON.parse(readFileSync(fileOf(dir), 'utf8')).comments).toHaveLength(2);
  });

  it('CU7 — for CU2-CU4 the write-time verdict matches the close guard (same parser, same malformed verdict)', async () => {
    // HARM: two diverging detectors would let write accept what close rejects (the TASK-248 failure) or the reverse.
    for (const body of [DEGRADED_732, `[FINDING-HIGH: ${'a'.repeat(250)}]`, '[FINDING-RESOLVED: id con espacios]']) {
      await rejected(makeRepo('t250-cu7'), body);
      expect(await closeVerdict(body)).toBeInstanceOf(MalformedFindingMarkerError);
    }
  });

  it('CU9 — a DEGRADED with separator but empty / whitespace / invisible-only justification is rejected naming "justificación vacía"; a real one is accepted', async () => {
    // HARM: prevents a DEGRADED marker that the close guard will ignore from being written as if it closed the HIGH.
    for (const just of ['', '   ', '\u200B\u200D\uFEFF\u00A0', '⠀']) {
      const body = `[FINDING-HIGH: WG-1] x\n[FINDING-DEGRADED: WG-1 — ${just}]`;
      const err = await rejected(makeRepo('t250-cu9'), body);
      expect(err.message).toContain('justificación vacía');
      expect(await closeVerdict(body), 'close guard must also not treat it as closed').not.toBeNull();
    }
    const dir = makeRepo('t250-cu9-ok');
    await append(dir, '[FINDING-DEGRADED: WG-1 — falso positivo medido]');
    expect(JSON.parse(readFileSync(fileOf(dir), 'utf8')).comments).toHaveLength(1);
  });

  it('CU10 — two comments that are each fine never combine into a broken marker: the ticket stays closable', async () => {
    // HARM: a regex crossing the comment join left a ticket uncloseable (or opened a phantom HIGH) although every comment was accepted.
    const bodyA = '[FINDING-HIGH: aparece en prosa sin cerrar';
    const bodyB = 'ver detalle en [nota]';
    const dir = makeRepo('t250-cu10');
    await append(dir, bodyA);
    await append(dir, bodyB);
    const dir2 = makeRepo('t250-cu10-close', [
      { author: 'reviewer', at: '2026-09-17T00:00:00Z', body: 'APPROVE.' },
      wargamingComment(),
      { author: 'orchestrator', at: '2026-09-17T00:01:00Z', body: bodyA },
      { author: 'orchestrator', at: '2026-09-17T00:02:00Z', body: bodyB },
    ]);
    await expect(transitionStatus({ repoRoot: dir2, key: KEY, status: 'done' })).resolves.not.toThrow();
    // R-2: a HIGH split across two comments whose join would read `id con espacios` (a phantom malformed/HIGH), and a RESOLVED split the same way.
    const split = async (a, b, extra = []) => {
      const d = makeRepo('t250-cu10-split', [
        { author: 'reviewer', at: '2026-09-17T00:00:00Z', body: 'APPROVE.' }, wargamingComment(), ...extra,
        { author: 'orchestrator', at: '2026-09-17T00:01:00Z', body: a }, { author: 'orchestrator', at: '2026-09-17T00:02:00Z', body: b },
      ]);
      try { await transitionStatus({ repoRoot: d, key: KEY, status: 'done' }); return null; } catch (e) { return e; }
    };
    expect(await split('[FINDING-HIGH: aparece en prosa', 'fin del texto] y más')).toBeNull();
    const still = await split('[FINDING-RESOLVED: aparece en prosa', 'WG-1] y más', [{ author: 'reviewer', at: '2026-09-17T00:00:30Z', body: '[FINDING-HIGH: WG-1] real' }]);
    expect(still, 'a split RESOLVED must not close the real HIGH').not.toBeNull();
    expect(still).not.toBeInstanceOf(MalformedFindingMarkerError);
  });

  it('CU11 — an id without internal separator (H1) whose "]" is missing is rejected at write and malformed at close', async () => {
    // HARM: an unclosed `H1` marker was accepted, ignored at close, and its HIGH never opened — a real blocking finding silently lost.
    const body = '[FINDING-HIGH: H1 bug real sin cerrar el corchete';
    await rejected(makeRepo('t250-cu11'), body);
    expect(await closeVerdict(body)).toBeInstanceOf(MalformedFindingMarkerError);
    // R-2 (HARM: the same lost HIGH through the neighbouring shapes): id past the cap, DEGRADED variant, trailing punctuation, all-letters id + separator.
    const long = 'x'.repeat(300);
    // TASK-257 CU6: DEGRADED rows use a justification WITH spaces (an unbroken 600-char run was already rejected by the old code as an over-long id).
    const spaced = 'palabra '.repeat(80);
    for (const b of [
      `[FINDING-HIGH: H1 ${long}]`, `[FINDING-DEGRADED: H1 — ${spaced}${spaced}]`, `[FINDING-HIGH: H1, bug real sin cerrar`, '[FINDING-HIGH: H1: bug real sin cerrar',
      `[FINDING-HIGH: ABC — ${long}]`, '[FINDING-HIGH: ABC — texto sin cerrar el corchete', `[FINDING-DEGRADED: ABC - ${spaced}${spaced}]`,
      // R-3 (HARM: an em-dash attached to the id hid a real unclosed HIGH / over-cap DEGRADED from write and close alike): every id shape, plus H1. / H1; and RESOLVED
      '[FINDING-HIGH: H2—texto largo sin cerrar el corchete', '[FINDING-HIGH: WG-1—texto sin cerrar', '[FINDING-HIGH: ABC—texto sin cerrar',
      `[FINDING-DEGRADED: H1—${spaced}${spaced}]`, `[FINDING-DEGRADED: WG-1—${spaced}${spaced}]`, `[FINDING-DEGRADED: H1,—${spaced}${spaced}]`,
      // TASK-257 CU6 (HARM: a RESOLVED with a glued em-dash and no "]" was accepted, so the finding it meant to close stayed open): RESOLVED rows with attached dash
      '[FINDING-RESOLVED: H2—texto sin cerrar el corchete', '[FINDING-RESOLVED: WG-1—texto sin cerrar',
      '[FINDING-HIGH: H1. bug real sin cerrar', '[FINDING-HIGH: H1; bug real sin cerrar', '[FINDING-RESOLVED: H1 sin cerrar el corchete',
    ]) {
      await rejected(makeRepo('t250-cu11b'), b);
      expect(await closeVerdict(b), b.slice(0, 40)).toBeInstanceOf(MalformedFindingMarkerError);
    }
    // WG250-R2-H1 (HARM: an attached `,` `:` `;` tail kept the token whole, so a real unclosed / over-cap HIGH, RESOLVED or DEGRADED was accepted and silently lost): every id shape x every tail
    for (const id of ['H1', 'h1', '1', 'WG-1', 'WG250-H1', 'R-2', 'WG_1', 'H1.2']) {
      for (const tail of [',x', ':x', ';x']) {
        for (const b of [
          `[FINDING-HIGH: ${id}${tail} bug sin cerrar`, `[FINDING-RESOLVED: ${id}${tail} sin cerrar`, `[FINDING-DEGRADED: ${id}${tail} sin cerrar`,
          `[FINDING-DEGRADED: ${id}${tail} ${spaced}]`, `[FINDING-HIGH: ${id}${tail} ${spaced}]`, `[FINDING-RESOLVED: ${id}${tail} ${spaced}]`,
        ]) {
          await rejected(makeRepo('t250-cu11e'), b);
          expect(await closeVerdict(b), b.slice(0, 40)).toBeInstanceOf(MalformedFindingMarkerError);
        }
      }
    }
    // the closing body and the exception reason inherit it
    const dirE = makeRepo('t250-cu11f', [{ author: 'reviewer', at: '2026-09-17T00:00:00Z', body: 'APPROVE.' }, wargamingComment()]);
    await expect(closeTask({
      repoRoot: dirE, key: KEY, linked_commits: ['abc1234'], exception: { reason: 'excepción [FINDING-HIGH: WG-1;x sin cerrar' },
      comment: { author: 'orchestrator', body: deliveryBody({ ticket: KEY }) },
    })).rejects.toBeInstanceOf(MalformedFindingMarkerError);
    // accepted residual stays silent: all-letters id, prose/comma, no separator
    await append(makeRepo('t250-cu11g'), '[FINDING-HIGH: ABC,bug real sin cerrar');
    await append(makeRepo('t250-cu11h'), '[FINDING-HIGH: aparece, en prosa');
    await append(makeRepo('t250-cu11i'), '[FINDING-HIGH: APARECE: en prosa');
    // L-2: the cap message previews the id without the attached dash/punctuation
    const capErr = await closeVerdict(`[FINDING-DEGRADED: H1,—${spaced}${spaced}]`);
    expect(capErr.message).toContain('"H1"');
    await append(makeRepo('t250-cu11d'), '[FINDING-HIGH: APARECE en prosa y nada más');
    // the approved silent-prose case (TASK-238 CU2) stays silent: an all-letters word with plain prose and no separator
    await append(makeRepo('t250-cu11c'), '[FINDING-HIGH: aparece en prosa y nada más');
  });

  it('TASK-257 CU1/CU2/CU8 — look-alike headers and ids with a loose character are rejected at write and malformed at close; plain prose stays silent', async () => {
    // HARM: a marker the writer believes opened or closed a finding was accepted at write and ignored at close, so a real HIGH was silently lost.
    const bad = [
      '[FINDING-HIGH : A-1] x', '[FINDING_HIGH: A-1] x', '[FINDING–HIGH: A-1] x', '[FINDING−HIGH: A-1] x', '［FINDING-HIGH: A-1］ x', '[FINDING-HIGH： A-1] x',
      '[FINDING-RESOLVED :A-1]', '[FINDING-DEGRADED : A-1 — falso positivo]', '[F\u0406NDING-HIGH: A-1] x', '[\uFF26\uFF29NDING-HIGH: A-1] x', '[FINDING-HIGH: A-1] x\n[FINDING-RESOLVED\u0301: A-1]',
      '[FINDING-HIGH: H1) bug sin cerrar', '[FINDING-HIGH: H1! bug sin cerrar', '[FINDING-HIGH: H1? bug sin cerrar', '[FINDING-HIGH: (WG-1) bug sin cerrar',
      '[FINDING-HIGH: WG-1- bug sin cerrar', '[FINDING-HIGH: WG-1 -bug sin cerrar', '[FINDING-HIGH: H\u0661 bug sin cerrar', '[FINDING-HIGH: \uFF28\uFF11 bug sin cerrar',
      '[FINDING-HIGH: H1\u2013texto sin cerrar', '[FINDING-RESOLVED: H1) sin cerrar',
      // review round: dash maps applied after NFKD (U+207B), more dashes / colons / letters, no colon, markdown emphasis, wider id wrappers
      '[FINDING\u207BHIGH: A-1] x', '[FINDING\u2796HIGH: A-1] x', '[FINDING\u02D7HIGH: A-1] x', '[FINDING\u2010HIGH: A-1] x', '[FINDING-HIGH\u0589 A-1] x', '[FINDING-HIGH\u05C3 A-1] x',
      '[FINDING-HIGH\u205A A-1] x', '[FINDING-HIGH\u02F8 A-1] x', '[F\u04C0NDING-HIGH: A-1] x', '[FINDING-HIGH A-1] x', '[FINDING-RESOLVED A-1]', '[**FINDING-HIGH**: A-1] x',
      '[FINDING-HIGH: **H1** bug sin cerrar', "[FINDING-HIGH: 'H1' bug sin cerrar", '[FINDING-HIGH: <H1> bug sin cerrar', '[FINDING-HIGH: {H1} bug sin cerrar', '[FINDING-HIGH: -H1 bug sin cerrar',
      '[FINDING-HIGH: H1* bug sin cerrar', '[FINDING-HIGH: H1} bug sin cerrar', '[FINDING-HIGH: H1\u2010x bug sin cerrar', '[FINDING-HIGH: ABC\u2015texto sin cerrar',
      // r3: a glued dash or letters between the keyword and the colon were accepted and ignored
      '[FINDING-HIGH-: X1]', '[FINDING-HIGH\u2010: X1]', '[FINDING-HIGH\u2212: X1]', '[FINDING-RESOLVED\u2212: X1]', '[FINDING-DEGRADED\u2212: X1 \u2014 razon]', '[FINDING-HIGHx: X1]',
    ];
    for (const b of bad) {
      const err = await rejected(makeRepo('t257-cu1'), b);
      expect(err.message, b).toMatch(/variante parecida|scan cap/);
      expect(await closeVerdict(b), b).toBeInstanceOf(MalformedFindingMarkerError);
    }
    // the message shows the correct form
    expect((await rejected(makeRepo('t257-cu1m'), '[FINDING-HIGH : A-1] x')).message).toContain('[FINDING-HIGH: <id>]');
    // CU8: ordinary prose and the TASK-250 accepted residual pass as before
    for (const ok of ['El hallazgo (finding) high se ve en 5" pantallas', 'ver el [FINDING-HIGH] y el [FINDING-RESOLVED] de la convencion', '[FINDING-HIGH: aparece en prosa', '[FINDING-HIGH: ABC! prosa', '[Finding-High: A-1] x']) {
      await append(makeRepo('t257-cu8'), ok);
    }
  });

  it('TASK-257 CU3/CU5 — an inch mark no longer hides a live marker; at close an ignored separator-less DEGRADED is named', async () => {
    // HARM: a stray inch quote turned a real HIGH into a "mention" (it never blocked the close); and an unnamed ignored DEGRADED left the fixer guessing why the HIGH stayed open.
    const inch = await closeVerdict('pantalla de 5" mala [FINDING-HIGH: A-1] x y 6" otra');
    expect(inch?.name, 'the HIGH must be live and block the close').toBe('OpenHighFindingError');
    expect(await closeVerdict('dijo "[FINDING-HIGH: A-1]" como ejemplo'), 'a real quoted pair is still a mention').toBeNull();
    const old = await closeVerdict('[FINDING-HIGH: A-1] x\n[FINDING-DEGRADED: A-1 falso positivo]');
    expect(old?.name).toBe('OpenHighFindingError');
    expect(old.message).toContain('falta el separador');
    const empty = await closeVerdict('[FINDING-HIGH: A-1] x\n[FINDING-DEGRADED: A-1 — ]');
    expect(empty?.name).toBe('OpenHighFindingError');
    expect(empty.message).toContain('justificación vacía');
  });

  it('CU12 — close_task rejects a malformed marker in the closing body and writes nothing', async () => {
    // HARM: the closing body bypassed the marker check, so a marker the guard cannot parse landed on a done ticket.
    const dir = makeRepo('t250-cu12', [{ author: 'reviewer', at: '2026-09-17T00:00:00Z', body: 'APPROVE.' }, wargamingComment()]);
    const before = readFileSync(fileOf(dir), 'utf8');
    await expect(closeTask({
      repoRoot: dir, key: KEY, linked_commits: ['abc1234'],
      comment: { author: 'orchestrator', body: `${deliveryBody({ ticket: KEY })}\n[FINDING-HIGH: ${'a'.repeat(250)}]` },
      commitVerifier: (_r, shas) => ({ checked: true, reason: null, commits: shas.map((sha) => ({ sha, state: 'verified', reason: null })) }),
    })).rejects.toBeInstanceOf(MalformedFindingMarkerError);
    expect(readFileSync(fileOf(dir), 'utf8')).toBe(before);
  });

  it('CU12b — a malformed marker in the close-exception reason is rejected before any write (close_task and transition_status)', async () => {
    // HARM: the [CLOSE-EXCEPTION] comment is persisted from free text and bypassed the marker check, landing an unparseable marker on a done ticket.
    const dir = makeRepo('t250-cu12b', [{ author: 'reviewer', at: '2026-09-17T00:00:00Z', body: 'APPROVE.' }, wargamingComment()]);
    const before = readFileSync(fileOf(dir), 'utf8');
    const exception = { reason: `excepción [FINDING-HIGH: ${'a'.repeat(250)}]` };
    await expect(closeTask({
      repoRoot: dir, key: KEY, linked_commits: ['abc1234'], exception,
      comment: { author: 'orchestrator', body: deliveryBody({ ticket: KEY }) },
    })).rejects.toBeInstanceOf(MalformedFindingMarkerError);
    await expect(transitionStatus({ repoRoot: dir, key: KEY, status: 'done', exception })).rejects.toBeInstanceOf(MalformedFindingMarkerError);
    expect(readFileSync(fileOf(dir), 'utf8')).toBe(before);
  });

  it('CU8 — close_task names the cap, not an invalid id, for a cap-overflow marker', async () => {
    // HARM: a false cause ("id inválido / máx 40" for a valid 4-char id) sends the fixer to the wrong place.
    const err = await closeVerdict(DEGRADED_732);
    expect(err).toBeInstanceOf(MalformedFindingMarkerError);
    expect(err.message).toContain('scan cap de 500');
    expect(err.message).not.toContain('id inválido');
  });
});
