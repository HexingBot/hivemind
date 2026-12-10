// tests/e2e/persist-subagent-hook.spec.js
// TASK-219 — spawns hooks/persist-subagent.mjs as a real child process to
// pin AC5's exit-0 guarantee, which until now was only checked by the
// Reviewer running it by hand (review fix round, LOW-3 follow-up). Complements
// tests/subagent-log.spec.js, which covers the pure logic in-process only.

import { describe, it, expect, afterAll } from 'vitest';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

import { makeTmpDir, cleanupAll } from '../helpers/tmpRepo.js';

afterAll(cleanupAll);

const __thisDir = dirname(fileURLToPath(import.meta.url));
const HOOK_SCRIPT = join(__thisDir, '..', '..', 'hooks', 'persist-subagent.mjs');

function runHook(repoRoot, input) {
  return spawnSync('node', [HOOK_SCRIPT], {
    input,
    encoding: 'utf8',
    timeout: 10_000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: repoRoot },
  });
}

describe('hooks/persist-subagent.mjs (AC5 — always exits 0)', () => {
  it('exits 0 and appends a record for a well-formed payload, with no active session', () => {
    const repoRoot = makeTmpDir('persist-subagent-hook');
    const payload = JSON.stringify({
      session_id: 'sess-1',
      agent_id: 'a1',
      agent_type: 'developer',
      last_assistant_message: 'ok',
      hook_event_name: 'SubagentStop',
    });

    const result = runHook(repoRoot, payload);
    expect(result.status).toBe(0);

    const logPath = join(repoRoot, 'state', 'subagent-log.jsonl');
    const contents = readFileSync(logPath, 'utf8').trim();
    const record = JSON.parse(contents);
    expect(record.agent_id).toBe('a1');
    expect(record.last_assistant_message).toBe('ok');
    expect(record.ticket).toBeNull();
  });

  it('exits 0 on empty stdin (no payload at all)', () => {
    const repoRoot = makeTmpDir('persist-subagent-hook');
    const result = runHook(repoRoot, '');
    expect(result.status).toBe(0);
  });

  it('exits 0 on malformed (non-JSON) stdin', () => {
    const repoRoot = makeTmpDir('persist-subagent-hook');
    const result = runHook(repoRoot, 'not json at all {{{');
    expect(result.status).toBe(0);
  });

  it('exits 0 and still attributes correctly when a real pointer + bundle resolve active_task', () => {
    const repoRoot = makeTmpDir('persist-subagent-hook');
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-abc');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-abc', updated_at: '2026-01-01T00:00:00.000Z' }),
      'utf8',
    );
    writeFileSync(
      join(bundleDir, 'session.json'),
      JSON.stringify({ mode: 'harness', active_task: 'TASK-219' }),
      'utf8',
    );

    const result = runHook(repoRoot, JSON.stringify({ agent_id: 'a1', last_assistant_message: 'done' }));
    expect(result.status).toBe(0);

    const logPath = join(bundleDir, 'subagent-log.jsonl');
    const record = JSON.parse(readFileSync(logPath, 'utf8').trim());
    expect(record.ticket).toBe('TASK-219');
  });
});

describe('hooks/persist-subagent.mjs — SubagentHandback recovery (TASK-241)', () => {
  // Harm: the real hook writing an empty record for a SubagentHandback ending (21/39 real records were empty), or crashing on a bad transcript.
  it('writes the recovered hand-off for a good transcript and an explicit marker for a corrupt one, exiting 0 both times', () => {
    const repoRoot = makeTmpDir('persist-subagent-handback');
    const good = join(repoRoot, 'good.jsonl');
    const bad = join(repoRoot, 'bad.jsonl');
    writeFileSync(good, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'SubagentHandback', input: { message: 'HANDOFF TEXT' } }] } }) + '\n');
    writeFileSync(bad, '{{{ not jsonl\n');
    const mk = (p) => JSON.stringify({ agent_id: 'a', agent_type: 'reviewer', last_assistant_message: '', agent_transcript_path: p });
    expect(runHook(repoRoot, mk(good)).status).toBe(0);
    expect(runHook(repoRoot, mk(bad)).status).toBe(0);
    const [r1, r2] = readFileSync(join(repoRoot, 'state', 'subagent-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(r1).toMatchObject({ handoff_message: 'HANDOFF TEXT', handoff_origin: 'SubagentHandback' });
    expect(r2).toMatchObject({ handoff_origin: 'unrecoverable', handoff_unrecoverable_reason: 'transcript-corrupt' });
  });
});

describe('hooks/persist-subagent.mjs — spawn-time attribution (TASK-228)', () => {
  const INIT = join(__thisDir, '..', '..', 'bin', 'init.js');
  function setup(activeTask) {
    const repoRoot = makeTmpDir('persist-subagent-spawn');
    const bundleDir = join(repoRoot, 'state', 'sessions', 'sess-s');
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(join(repoRoot, 'state', 'session.json'),
      JSON.stringify({ schema_version: 2, active_session_id: 'sess-s', updated_at: '2026-01-01T00:00:00.000Z' }), 'utf8');
    writeFileSync(join(bundleDir, 'session.json'), JSON.stringify({ mode: 'harness', active_task: activeTask }), 'utf8');
    return { repoRoot, bundleDir };
  }
  const recs = (bundleDir) => readFileSync(join(bundleDir, 'subagent-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const stop = (repoRoot, id) => runHook(repoRoot, JSON.stringify({ agent_id: id, last_assistant_message: 'x' }));

  // Harm: a record confidently filed under the ticket the Orchestrator happened to be driving at stop time (6/7 false audit alarms).
  it('CU1+CU2+CU3: a recorded pair wins over active_task, for every turn of the same agent_id', () => {
    const { repoRoot, bundleDir } = setup('TASK-Y');
    const cli = spawnSync('node', [INIT, '--record-spawn', 'agent-1', 'TASK-777'], { encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repoRoot } });
    expect(cli.status).toBe(0);
    expect(stop(repoRoot, 'agent-1').status).toBe(0);
    expect(stop(repoRoot, 'agent-1').status).toBe(0);
    for (const r of recs(bundleDir)) { expect(r.ticket).toBe('TASK-777'); expect(r.ticket_source).toBe('spawn'); }
  });

  // Harm: an unpaired stop silently looking as trustworthy as a spawn-attributed one.
  it('CU4: a stop with no pair falls back to active_task labelled active_task-at-stop', () => {
    const { repoRoot, bundleDir } = setup('TASK-123');
    expect(stop(repoRoot, 'unpaired').status).toBe(0);
    expect(recs(bundleDir)[0]).toMatchObject({ ticket: 'TASK-123', ticket_source: 'active_task-at-stop' });
  });

  // Harm: a corrupt pairs file crashing the hook and losing the subagent's record.
  it('CU5: a corrupt pairs file still writes the record via the fallback and exits 0', () => {
    const { repoRoot, bundleDir } = setup('TASK-123');
    writeFileSync(join(bundleDir, 'spawn-tickets.json'), '{not json', 'utf8');
    expect(stop(repoRoot, 'agent-1').status).toBe(0);
    expect(recs(bundleDir)[0]).toMatchObject({ ticket: 'TASK-123', ticket_source: 'active_task-at-stop' });
  });
});
