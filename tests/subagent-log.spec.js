// tests/subagent-log.spec.js
// TASK-219 — regression locks for src/subagent-log.js, the pure core behind
// the SubagentStop persistence hook (hooks/persist-subagent.mjs).
//
// Tier: tests-after (implement first, then plant these as minimal regression
// locks). Each spec below encodes a named AC or a real regression risk called
// out in the ticket brief — no decorative coverage.

import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildSubagentRecord, resolveActiveTicket, resolveLogPath } from '../src/subagent-log.js';

// ---------------------------------------------------------------------------
// buildSubagentRecord — must never lose the result, even on malformed input.
// ---------------------------------------------------------------------------

describe('buildSubagentRecord (AC2/AC7 — the record must never be lost)', () => {
  it('carries last_assistant_message through VERBATIM (the whole point of the ticket)', () => {
    const payload = {
      session_id: 'sess-1',
      agent_id: 'adev-1-abc',
      agent_type: 'developer',
      last_assistant_message: 'multi\nline\nresult with "quotes" and unicode: café',
      agent_transcript_path: 'C:\\some\\path\\agent-adev-1-abc.jsonl',
      cwd: 'D:\\hivemind',
      hook_event_name: 'SubagentStop',
    };
    const record = buildSubagentRecord(payload, { activeTicket: 'TASK-219' });
    expect(record.last_assistant_message).toBe(payload.last_assistant_message);
    expect(record.session_id).toBe('sess-1');
    expect(record.agent_id).toBe('adev-1-abc');
    expect(record.agent_type).toBe('developer');
    expect(record.ticket).toBe('TASK-219');
    expect(record.agent_transcript_path).toBe(payload.agent_transcript_path);
    expect(record.cwd).toBe(payload.cwd);
    expect(record.hook_event_name).toBe('SubagentStop');
    expect(typeof record.captured_at).toBe('string');
    expect(() => new Date(record.captured_at).toISOString()).not.toThrow();
  });

  it('tolerates a completely empty payload ({}) without throwing, filling absent fields with null', () => {
    expect(() => buildSubagentRecord({}, {})).not.toThrow();
    const record = buildSubagentRecord({}, {});
    expect(record.session_id).toBeNull();
    expect(record.agent_id).toBeNull();
    expect(record.agent_type).toBeNull();
    expect(record.last_assistant_message).toBeNull();
    expect(record.ticket).toBeNull();
  });

  it('tolerates null/undefined payload (simulating empty/invalid stdin) without throwing', () => {
    expect(() => buildSubagentRecord(null, {})).not.toThrow();
    expect(() => buildSubagentRecord(undefined, {})).not.toThrow();
    expect(buildSubagentRecord(null, {}).last_assistant_message).toBeNull();
  });

  it('tolerates wrong-typed fields (e.g. a payload that is an array, or fields that are numbers) without throwing', () => {
    expect(() => buildSubagentRecord([], {})).not.toThrow();
    expect(() => buildSubagentRecord('not an object', {})).not.toThrow();
    const record = buildSubagentRecord({ agent_id: 12345, last_assistant_message: { nope: true } }, {});
    // Non-string fields degrade to null rather than being coerced or thrown on.
    expect(record.agent_id).toBeNull();
    expect(record.last_assistant_message).toBeNull();
  });

  it('defaults ticket to null when no activeTicket is supplied (AC3 — unattributable is still recorded)', () => {
    const record = buildSubagentRecord({ agent_id: 'a1' }, {});
    expect(record.ticket).toBeNull();
  });

  it('normalizes an empty-string agent_type to null (real fixture: a SubagentStop with no matching SubagentStart)', () => {
    // Real payload captured live during TASK-219's own investigation:
    // agent_id present and non-empty, agent_type "" — a subagent that
    // emitted SubagentStop with zero prior SubagentStart events. Reading ""
    // back as a distinct, real agent_type would be wrong; it must read null.
    const payload = {
      session_id: 'e80d409a-62cb-481c-9d6b-d1b4a3fe41d5',
      agent_id: 'a946acc6df5a7dc3a',
      agent_type: '',
      hook_event_name: 'SubagentStop',
    };
    const record = buildSubagentRecord(payload, {});
    expect(record.agent_id).toBe('a946acc6df5a7dc3a');
    expect(record.agent_type).toBeNull();
  });

  it('normalizes a whitespace-only string field to null, for any string field, not just agent_type', () => {
    const record = buildSubagentRecord({ agent_type: '   ', last_assistant_message: '\t\n' }, {});
    expect(record.agent_type).toBeNull();
    expect(record.last_assistant_message).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// resolveActiveTicket — must never throw; must degrade to null.
// ---------------------------------------------------------------------------

describe('resolveActiveTicket (AC3 — attribution never blocks persistence)', () => {
  let dir;

  function makeRepo() {
    dir = mkdtempSync(join(tmpdir(), 'subagent-log-'));
    return dir;
  }

  it('returns null when state/session.json does not exist', () => {
    const repoRoot = makeRepo();
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('returns null when state/session.json is corrupt JSON (never throws)', () => {
    const repoRoot = makeRepo();
    mkdirSync(join(repoRoot, 'state'), { recursive: true });
    writeFileSync(join(repoRoot, 'state', 'session.json'), '{ not valid json', 'utf8');
    expect(() => resolveActiveTicket(repoRoot)).not.toThrow();
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('returns null when the pointer has no active_session_id (idle orchestrator)', () => {
    const repoRoot = makeRepo();
    mkdirSync(join(repoRoot, 'state'), { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: null, updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('returns null when the bundle directory referenced by the pointer does not exist', () => {
    const repoRoot = makeRepo();
    mkdirSync(join(repoRoot, 'state'), { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'missing-bundle', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('returns active_task when the pointer + bundle resolve correctly (harness mode, the default)', () => {
    const repoRoot = makeRepo();
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    writeFileSync(
      join(bundleDir, 'session.json'),
      JSON.stringify({ active_task: 'TASK-219' }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBe('TASK-219');
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('returns null when the bundle exists but has neither active_task nor a live loop_state.current_ticket', () => {
    const repoRoot = makeRepo();
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    writeFileSync(join(bundleDir, 'session.json'), JSON.stringify({ active_task: null }), 'utf8');
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });

  // -------------------------------------------------------------------------
  // Precedence fix round: active_task vs. loop_state.current_ticket.
  //
  // Bug this reproduces (found in live review, TASK-219 fix round): the
  // original implementation read loop_state.current_ticket unconditionally.
  // loop_state is only ever refreshed by the autonomous drive loop
  // (src/loop-checkpoint.js) — in harness mode (the default, and what was
  // actually running) nothing updates it, so on a real repo it sat frozen
  // on a ticket (TASK-197) that had since been closed, silently attributing
  // fresh subagent results to a stale, already-done ticket. That is worse
  // than ticket: null, which honestly says "unknown".
  // -------------------------------------------------------------------------

  it('active_task wins over loop_state.current_ticket when both are present and differ (reproduces the live defect)', () => {
    const repoRoot = makeRepo();
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    // Exact real-world fixture: active_task is the live ticket, loop_state
    // still carries a NINE-DAY-STALE, already-closed ticket from a past loop run.
    writeFileSync(
      join(bundleDir, 'session.json'),
      JSON.stringify({
        mode: 'harness',
        active_task: 'TASK-219',
        loop_state: { current_ticket: 'TASK-197', run_started_at: '2026-08-06T00:00:00.000Z' },
      }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBe('TASK-219');
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('in harness mode, with active_task null, returns null even when loop_state.current_ticket is present (does NOT fall back to the stale value)', () => {
    const repoRoot = makeRepo();
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    writeFileSync(
      join(bundleDir, 'session.json'),
      JSON.stringify({ mode: 'harness', active_task: null, loop_state: { current_ticket: 'TASK-197' } }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('in loop mode, with active_task null, falls back to loop_state.current_ticket (the field is live in this mode)', () => {
    const repoRoot = makeRepo();
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    writeFileSync(
      join(bundleDir, 'session.json'),
      JSON.stringify({ mode: 'loop', active_task: null, loop_state: { current_ticket: 'TASK-219' } }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBe('TASK-219');
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('treats a whitespace-only active_task as absent, not as a real ticket key (LOW-2, review fix round)', () => {
    // resolveActiveTicket tolerates schema-invalid bundle state on purpose
    // (that IS its job); its non-empty-string criterion must match
    // buildSubagentRecord's str() exactly, or a whitespace-only active_task
    // (schema-invalid, but still something this function must not choke on)
    // would be recorded verbatim as if it were a real ticket key.
    const repoRoot = makeRepo();
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    writeFileSync(
      join(bundleDir, 'session.json'),
      JSON.stringify({ mode: 'harness', active_task: '   ' }),
      'utf8',
    );
    expect(resolveActiveTicket(repoRoot)).toBeNull();
    rmSync(repoRoot, { recursive: true, force: true });
  });
});

// ---------------------------------------------------------------------------
// resolveLogPath — prefers the active bundle dir, falls back to state/ root.
// ---------------------------------------------------------------------------

describe('resolveLogPath', () => {
  it('resolves alongside the active session bundle when the pointer resolves', () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'subagent-log-'));
    mkdirSync(join(repoRoot, 'state'), { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    const logPath = resolveLogPath(repoRoot);
    expect(logPath).toBe(join(repoRoot, 'state', 'sessions', 'sess-abc', 'subagent-log.jsonl'));
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('falls back to state/subagent-log.jsonl when there is no pointer file', () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'subagent-log-'));
    const logPath = resolveLogPath(repoRoot);
    expect(logPath).toBe(join(repoRoot, 'state', 'subagent-log.jsonl'));
    rmSync(repoRoot, { recursive: true, force: true });
  });

  it('falls back to state/subagent-log.jsonl when the pointer is corrupt (never throws)', () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'subagent-log-'));
    mkdirSync(join(repoRoot, 'state'), { recursive: true });
    writeFileSync(join(repoRoot, 'state', 'session.json'), 'not json', 'utf8');
    expect(() => resolveLogPath(repoRoot)).not.toThrow();
    expect(resolveLogPath(repoRoot)).toBe(join(repoRoot, 'state', 'subagent-log.jsonl'));
    rmSync(repoRoot, { recursive: true, force: true });
  });
});

// ---------------------------------------------------------------------------
// TASK-241 — SubagentHandback hand-offs live only in the agent transcript.
// ---------------------------------------------------------------------------
describe('buildSubagentRecord — hand-off recovery (TASK-241)', () => {
  const handbackLine = (message) => JSON.stringify({
    type: 'assistant',
    message: { content: [{ type: 'tool_use', name: 'SubagentHandback', input: { message } }] },
  });
  function transcript(lines) {
    const d = mkdtempSync(join(tmpdir(), 'subagent-log-tx-'));
    const p = join(d, 'agent-x.jsonl');
    writeFileSync(p, lines.join('\n') + '\n', 'utf8');
    return { p, d };
  }

  // Harm: a reviewer verdict recorded as empty leaves the audit nothing to corroborate (CU1).
  it('CU1: recovers the LAST SubagentHandback input.message from the transcript, with its origin', () => {
    const { p, d } = transcript([handbackLine('first draft'), 'not json', handbackLine('## Verdict\nPASS')]);
    try {
      const r = buildSubagentRecord({ agent_type: 'reviewer', last_assistant_message: '', agent_transcript_path: p });
      expect(r.handoff_message).toBe('## Verdict\nPASS');
      expect(r.handoff_origin).toBe('SubagentHandback');
      expect(r.kind).toBe('subagent');
    } finally { rmSync(d, { recursive: true, force: true }); }
  });

  // Harm: a silent empty string reads as "nothing returned" when the hand-off merely could not be read (CU3).
  it('CU3: marks an unrecoverable hand-off with an explicit reason (missing / corrupt / no tool_use), never throws', () => {
    const corrupt = transcript(['{{{', 'also bad']);
    const noTool = transcript([JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'hi' }] } })]);
    try {
      const mk = (agent_transcript_path) => buildSubagentRecord({ agent_type: 'developer', agent_transcript_path });
      expect(mk(join(corrupt.d, 'nope.jsonl'))).toMatchObject({ handoff_origin: 'unrecoverable', handoff_unrecoverable_reason: 'transcript-missing', handoff_message: null });
      expect(mk(corrupt.p).handoff_unrecoverable_reason).toBe('transcript-corrupt');
      expect(mk(noTool.p).handoff_unrecoverable_reason).toBe('no-handback-tool-use');
    } finally { rmSync(corrupt.d, { recursive: true, force: true }); rmSync(noTool.d, { recursive: true, force: true }); }
  });

  // Harm (M-2): an unbounded read of a huge transcript could exhaust memory in the hook and lose the hand-off record entirely.
  it('M-2: a transcript larger than the read cap still yields the handback found in its tail', () => {
    const filler = JSON.stringify({ type: 'user', message: { content: 'x'.repeat(1000) } });
    const last = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'SubagentHandback', input: { message: 'TAIL-OK' } }] } });
    const lines = [];
    for (let i = 0; i < 9 * 1024; i++) lines.push(filler); // ~9 MiB > 8 MiB cap
    lines.push(last);
    const t = transcript(lines);
    const head = transcript([last, ...lines.slice(0, 9 * 1024)]);
    try {
      // proves the cap is real: a handback only in the unread head is not seen.
      expect(buildSubagentRecord({ agent_type: 'developer', agent_transcript_path: head.p }).handoff_unrecoverable_reason).toBe('handoff-outside-read-window');
      expect(buildSubagentRecord({ agent_type: 'developer', agent_transcript_path: t.p })).toMatchObject({ handoff_message: 'TAIL-OK', handoff_origin: 'SubagentHandback' });
    } finally { rmSync(t.d, { recursive: true, force: true }); rmSync(head.d, { recursive: true, force: true }); }
  });

  // Harm (TASK-256 CU3): dropping a complete first line when the 8 MiB cut lands exactly on a line boundary loses the real hand-off, so the audit would call a recoverable record "empty".
  it('TASK-256 CU3: a cut exactly on a line boundary keeps the first line; a cut mid-line discards it', () => {
    const CAP = 8 * 1024 * 1024;
    const H = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'SubagentHandback', input: { message: 'BOUNDARY-OK' } }] } });
    const pad = 'x'.repeat(CAP - H.length - 1 - 1) + '\n'; // H + '\n' + pad === CAP bytes
    const mk = (prefix) => {
      const d = mkdtempSync(join(tmpdir(), 'subagent-log-cut-'));
      const p = join(d, 'agent-x.jsonl');
      writeFileSync(p, `${prefix}${H}\n${pad}`, 'utf8');
      return { p, d };
    };
    const onBoundary = mk('prefix-line\n');
    const midLine = mk('Q');
    try {
      expect(buildSubagentRecord({ agent_type: 'developer', agent_transcript_path: onBoundary.p })).toMatchObject({ handoff_message: 'BOUNDARY-OK' });
      expect(buildSubagentRecord({ agent_type: 'developer', agent_transcript_path: midLine.p }).handoff_unrecoverable_reason).toBe('handoff-outside-read-window');
    } finally { rmSync(onBoundary.d, { recursive: true, force: true }); rmSync(midLine.d, { recursive: true, force: true }); }
  });

  // Harm (TASK-256 CU4): one generic reason for four different failures sends the human debugging the wrong thing (a missing file vs an oversized line).
  it('TASK-256 CU4: unreadable transcripts give distinct reasons (empty, directory, line over cap)', () => {
    const d = mkdtempSync(join(tmpdir(), 'subagent-log-reasons-'));
    try {
      const empty = join(d, 'empty.jsonl'); writeFileSync(empty, '');
      const dir = join(d, 'adir'); mkdirSync(dir);
      const huge = join(d, 'huge.jsonl'); writeFileSync(huge, 'x'.repeat(9 * 1024 * 1024));
      const hugeNl = join(d, 'huge-nl.jsonl'); writeFileSync(hugeNl, 'x'.repeat(9 * 1024 * 1024) + '\n');
      const why = (p) => buildSubagentRecord({ agent_type: 'developer', agent_transcript_path: p }).handoff_unrecoverable_reason;
      expect(why(empty)).toBe('transcript-empty');
      expect(why(dir)).toBe('transcript-is-directory');
      expect(why(huge)).toBe('transcript-line-exceeds-cap');
      expect(why(hugeNl)).toBe('transcript-line-exceeds-cap'); // normal JSONL shape: oversized line ending in a newline
    } finally { rmSync(d, { recursive: true, force: true }); }
  });

  // Harm: a human chat message counted as a subagent result would skew every audit of "what subagents returned" (CU4).
  it('CU4: an event with no agent_type and no transcript is kind "non-subagent"; plain text stays as-is (CU2)', () => {
    expect(buildSubagentRecord({ last_assistant_message: 'hola' }).kind).toBe('non-subagent');
    // R-1 harm: prevents a non-subagent message (e.g. a prompt-suggestion string) being recorded as a subagent hand-off.
    // Real payload shape: agent_type null, transcript path STRING present, file missing.
    const ghost = join(tmpdir(), 'no-such-dir-241', 'agent-ghost.jsonl');
    expect(buildSubagentRecord({ agent_type: null, agent_transcript_path: ghost, last_assistant_message: 'suggestion' }).kind).toBe('non-subagent');
    expect(buildSubagentRecord({ agent_type: '', agent_transcript_path: ghost }).kind).toBe('non-subagent');
    // agent_type null but transcript file present -> still subagent (orchestrator decision).
    const t = transcript([JSON.stringify({ type: 'user' })]);
    try { expect(buildSubagentRecord({ agent_type: null, agent_transcript_path: t.p }).kind).toBe('subagent'); } finally { rmSync(t.d, { recursive: true, force: true }); }
    const plain = buildSubagentRecord({ agent_type: 'developer', last_assistant_message: 'done' });
    expect(plain).toMatchObject({ kind: 'subagent', last_assistant_message: 'done', handoff_origin: 'last_assistant_message' });
  });
});
