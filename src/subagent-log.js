// src/subagent-log.js
// TASK-219 — pure, testable core for the SubagentStop persistence hook.
//
// WHY: the SubagentStop payload (see hooks/persist-subagent.mjs) carries
// last_assistant_message VERBATIM — the subagent's final answer, served in
// full, no transcript parsing required. Today that value only survives if
// the ORCHESTRATOR is alive to relay it into the session bundle's
// subagent_results (capped at 15 entries, ~1000 chars each — a curated
// index, not a durable record; see state/README.md's "Compaction" section
// and this file's AC7 note below). This module builds a full, uncapped,
// append-only record of every subagent's result, independent of whether
// the orchestrator ever reads the hook payload back.
//
// AC7 (how the two logs coexist): this log is the RAW, machine-written,
// append-only source of truth for "what did each subagent return" — every
// entry, full last_assistant_message, no cap, no curation. The bundle's
// subagent_results stays the orchestrator's CURATED summary (bounded,
// human-authored gist) for quick session recall. Neither replaces the
// other; a missing/rotated bundle entry can be recovered from this log by
// session_id + agent_id — though not "always": agent_id itself normalizes
// to null (see str() below) when the payload didn't carry one, in which
// case that entry isn't correlatable this way.
//
// Never throws: every exported function is designed to degrade to a safe
// default (null / best-effort record) rather than propagate an exception,
// because the hook that calls this module must always exit 0 (AC5 — see
// hooks/persist-subagent.mjs's header for the exit-2-vs-persist decision).

import {
  existsSync, readFileSync, openSync, readSync, fstatSync, closeSync, statSync,
  writeFileSync, renameSync, mkdirSync,
} from 'node:fs';
import { join, dirname } from 'node:path';

// Shared "is this a real, usable string" test — a value that is a string
// but empty or whitespace-only is treated the same as absent everywhere in
// this module (buildSubagentRecord's fields, resolveActiveTicket's
// active_task/current_ticket reads). One criterion, one place, so the two
// don't drift the way active_task's check once did (LOW-2, fix round: it
// checked `.length > 0` without trimming, unlike every other string field
// here — a whitespace-only active_task would have been recorded verbatim).
function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

/**
 * Build the durable log record for one SubagentStop event.
 *
 * Tolerates a malformed/partial payload (missing fields, wrong types) — a
 * field that isn't present or isn't a string is recorded as null rather
 * than throwing or omitting the record entirely. Losing the record because
 * one field was odd would defeat the ticket's whole point (AC2).
 *
 * @param {*} payload - parsed SubagentStop hook JSON (may be malformed/partial)
 * @param {{ activeTicket?: string|null }} [opts]
 * @returns {object} the JSONL record to append
 */
export function buildSubagentRecord(payload, { activeTicket = null, ticketSource = null } = {}) {
  const p = (payload && typeof payload === 'object') ? payload : {};
  // Empty-result contract (fix round, TASK-219 — same argument as the ticket
  // attribution fix): an empty or whitespace-only string is not a value, it
  // is the ABSENCE of one — treating it as one would let e.g. agent_type: ""
  // (confirmed to occur in real payloads: a subagent that emitted a
  // SubagentStop with no matching SubagentStart) read back as if "" were a
  // real, distinct agent type instead of "unknown". Normalize to null so a
  // reader can't mistake absence for a value.
  const str = (v) => (isNonEmptyString(v) ? v : null);

  const lastMessage = str(p.last_assistant_message);
  const agentType = str(p.agent_type);
  const transcriptPath = str(p.agent_transcript_path);
  // TASK-241 CU4: an event with neither agent_type nor a subagent transcript
  // is not a subagent's result (e.g. the human's chat message) — label it so
  // no reader counts it as one.
  // Real payloads with agent_type null carry a path STRING whose file does not
  // exist (R-1), so "no transcript" means string absent OR file absent.
  const hasTranscript = transcriptPath !== null && existsSync(transcriptPath);
  const kind = agentType === null && !hasTranscript ? 'non-subagent' : 'subagent';

  return {
    captured_at: new Date().toISOString(),
    session_id: str(p.session_id),
    agent_id: str(p.agent_id),
    agent_type: agentType,
    ticket: activeTicket ?? null,
    // TASK-228: 'spawn' (trusted pair) | 'active_task-at-stop' (untrusted) | null.
    ticket_source: ticketSource ?? null,
    kind,
    last_assistant_message: lastMessage,
    ...resolveHandoff({ kind, lastMessage, transcriptPath }),
    agent_transcript_path: transcriptPath,
    cwd: str(p.cwd),
    hook_event_name: str(p.hook_event_name),
  };
}

// The tool a subagent ends with (a Claude Code internal — TASK-241 open
// risk: if the name or transcript shape changes, hand-offs degrade to the
// explicit `unrecoverable` marker below, never to a silent empty string).
const HANDBACK_TOOL = 'SubagentHandback';

/**
 * TASK-241 CU1/CU2/CU3: derive the hand-off text and where it came from.
 * - plain-text ending (last_assistant_message present) -> that text, origin
 *   'last_assistant_message' (unchanged from before).
 * - SubagentHandback ending (last_assistant_message empty) -> input.message
 *   of the LAST SubagentHandback tool_use in the agent transcript, origin
 *   'SubagentHandback'.
 * - neither recoverable -> origin 'unrecoverable' + explicit reason.
 * - non-subagent events -> origin null (nothing to recover).
 * Never throws.
 */
function resolveHandoff({ kind, lastMessage, transcriptPath }) {
  if (lastMessage !== null) {
    return { handoff_message: lastMessage, handoff_origin: 'last_assistant_message', handoff_unrecoverable_reason: null };
  }
  if (kind === 'non-subagent') {
    return { handoff_message: null, handoff_origin: null, handoff_unrecoverable_reason: null };
  }
  const r = readHandbackFromTranscript(transcriptPath);
  if (r.text !== null) {
    return { handoff_message: r.text, handoff_origin: HANDBACK_TOOL, handoff_unrecoverable_reason: null };
  }
  return { handoff_message: null, handoff_origin: 'unrecoverable', handoff_unrecoverable_reason: r.reason };
}

// M-2: cap the transcript read; the hand-off is the LAST tool_use so the tail
// is enough. A partial first line (cut mid-line) is dropped.
export const MAX_TRANSCRIPT_BYTES = 8 * 1024 * 1024;

function readTail(path) {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    const len = Math.min(size, MAX_TRANSCRIPT_BYTES);
    const buf = Buffer.alloc(len);
    let off = 0;
    while (off < len) {
      const n = readSync(fd, buf, off, len - off, size - len + off);
      if (n <= 0) break;
      off += n;
    }
    let text = buf.subarray(0, off).toString('utf8');
    const truncated = size > len;
    let lineOverCap = false;
    if (truncated) {
      // TASK-256 CU3: if the cut lands exactly on a line boundary (the byte
      // just before the window is a newline), the first line is complete: keep it.
      const prev = Buffer.alloc(1);
      const got = readSync(fd, prev, 0, 1, size - len - 1);
      if (!(got === 1 && prev[0] === 0x0a)) {
        const nl = text.indexOf('\n');
        text = nl === -1 ? '' : text.slice(nl + 1);
        // No newline at all, or only the partial line plus its trailing newline:
        // the whole window is one oversized line.
        if (text.trim() === '') lineOverCap = true;
      }
    }
    return { text, size, truncated, lineOverCap };
  } finally {
    closeSync(fd);
  }
}

/**
 * Read the last SubagentHandback tool_use's input.message from a subagent
 * transcript (JSONL). Corrupt lines are skipped; never throws.
 * @returns {{text: string|null, reason: string|null}}
 */
export function readHandbackFromTranscript(transcriptPath) {
  if (!isNonEmptyString(transcriptPath)) return { text: null, reason: 'no-transcript-path' };
  let tail;
  try {
    if (!existsSync(transcriptPath)) return { text: null, reason: 'transcript-missing' };
    if (statSync(transcriptPath).isDirectory()) return { text: null, reason: 'transcript-is-directory' };
    tail = readTail(transcriptPath);
  } catch {
    return { text: null, reason: 'transcript-unreadable' };
  }
  // TASK-256 CU4: distinguish why nothing could be read.
  if (tail.size === 0) return { text: null, reason: 'transcript-empty' };
  if (tail.lineOverCap) return { text: null, reason: 'transcript-line-exceeds-cap' };
  const raw = tail.text;
  let text = null;
  let parsedAny = false;
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    parsedAny = true;
    const content = entry && entry.message && entry.message.content;
    if (!entry || entry.type !== 'assistant' || !Array.isArray(content)) continue;
    for (const block of content) {
      if (block && block.type === 'tool_use' && block.name === HANDBACK_TOOL
        && block.input && isNonEmptyString(block.input.message)) {
        text = block.input.message;
      }
    }
  }
  if (text !== null) return { text, reason: null };
  if (tail.truncated) return { text: null, reason: 'handoff-outside-read-window' };
  return { text: null, reason: parsedAny ? 'no-handback-tool-use' : 'transcript-corrupt' };
}

/**
 * Resolve the ticket the orchestrator is currently driving (AC3): follow the
 * pointer -> bundle, then apply this precedence:
 *
 *   1. bundle.active_task, if it is a non-empty string -> use it.
 *   2. else, only when bundle.mode === 'loop', bundle.loop_state.current_ticket,
 *      if it is a non-empty string -> use it.
 *   3. else -> null.
 *
 * WHY this order and WHY the mode guard on step 2 (fix round, post hand-off):
 * `active_task` is a REQUIRED bundle field (state/bundle.schema.json) and is
 * the field the RESUME-FIRST contract itself treats as authoritative (see
 * state/README.md step 3 of the bundle resume path) — it is kept current in
 * BOTH harness mode (the default, human-gated, one-step-at-a-time operating
 * mode) and loop mode. `loop_state.current_ticket`, by contrast, is only
 * ever written by the autonomous drive loop (src/loop-checkpoint.js) — in
 * harness mode (today's default) nothing updates it, so it can sit frozen on
 * whatever ticket a PAST loop run last touched, including one that has since
 * been closed. Reading it unconditionally when active_task is null (the
 * normal state of a session at rest) would silently attribute fresh
 * subagent results to a stale, possibly-closed ticket — worse than `ticket:
 * null`, because null honestly says "unknown" while a stale ticket key
 * confidently asserts something false. That is exactly the failure class
 * CLAUDE.md's "Empty-result contract" section warns against: absence of
 * evidence rendered as evidence of absence (here, a wrong-but-confident
 * answer standing in for "don't know"). Gating step 2 on `mode === 'loop'`
 * confines loop_state reads to the one operating mode where the field is
 * actually kept live.
 *
 * Never throws — any failure (missing pointer, corrupt JSON, missing
 * bundle) resolves to null. A resolution failure is NEVER a reason to drop
 * the subagent record itself; it only means the record is filed with
 * ticket: null.
 *
 * @param {string} repoRoot
 * @returns {string|null}
 */
export function resolveActiveTicket(repoRoot) {
  try {
    const pointerPath = join(repoRoot, 'state', 'session.json');
    if (!existsSync(pointerPath)) return null;
    const pointer = JSON.parse(readFileSync(pointerPath, 'utf8'));
    const sessionId = pointer && pointer.active_session_id;
    if (!sessionId || typeof sessionId !== 'string') return null;

    const bundlePath = join(repoRoot, 'state', 'sessions', sessionId, 'session.json');
    if (!existsSync(bundlePath)) return null;
    const bundle = JSON.parse(readFileSync(bundlePath, 'utf8'));

    if (bundle && isNonEmptyString(bundle.active_task)) {
      return bundle.active_task;
    }

    if (bundle && bundle.mode === 'loop') {
      const ticket = bundle.loop_state && bundle.loop_state.current_ticket;
      if (isNonEmptyString(ticket)) return ticket;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Resolve the destination JSONL log path (AC3 / hook plumbing).
 * Preferred: alongside the active session bundle, so the raw record lives
 * next to the session state it belongs to. Falls back to a repo-root-level
 * log when there is no resolvable active bundle (no pointer, corrupt
 * pointer, pointer with no active_session_id). Never throws.
 *
 * @param {string} repoRoot
 * @returns {string} absolute path to the target .jsonl file
 */
export function resolveLogPath(repoRoot) {
  try {
    const pointerPath = join(repoRoot, 'state', 'session.json');
    if (existsSync(pointerPath)) {
      const pointer = JSON.parse(readFileSync(pointerPath, 'utf8'));
      const sessionId = pointer && pointer.active_session_id;
      if (sessionId && typeof sessionId === 'string') {
        return join(repoRoot, 'state', 'sessions', sessionId, 'subagent-log.jsonl');
      }
    }
  } catch {
    // fall through to the repo-root fallback
  }
  return join(repoRoot, 'state', 'subagent-log.jsonl');
}

// ---------------------------------------------------------------------------
// TASK-228 — attribute a record to the ticket that MOTIVATED the spawn.
//
// Measured (2026-12-09): the agentId the Agent tool returns at spawn equals
// the agent_id in the SubagentStop payload (15/15 typed records). The
// Orchestrator records the pair right after each spawn
// (`node bin/init.js --record-spawn <agentId> <ticket>`); the hook resolves
// the stop's agent_id against that file. No pair -> active_task, labelled
// 'active_task-at-stop' (untrusted, see reviewer-verdict-provenance.js).
// Never inferred by time. File: state/sessions/<id>/spawn-tickets.json
// (git-ignored telemetry, like subagent-log.jsonl).
// ---------------------------------------------------------------------------

export const TICKET_SOURCE_SPAWN = 'spawn';
export const TICKET_SOURCE_ACTIVE_TASK = 'active_task-at-stop';

function activeSessionId(repoRoot) {
  const pointer = JSON.parse(readFileSync(join(repoRoot, 'state', 'session.json'), 'utf8'));
  const id = pointer && pointer.active_session_id;
  return isNonEmptyString(id) ? id : null;
}

function spawnPairsPath(repoRoot) {
  const id = activeSessionId(repoRoot);
  return id ? join(repoRoot, 'state', 'sessions', id, 'spawn-tickets.json') : null;
}

function readPairs(path) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('spawn-tickets.json is not an object');
  return data;
}

/**
 * Record agentId -> ticket in the active session bundle (atomic tmp+rename).
 * THROWS on bad input / no active session / corrupt existing file: the CLI
 * must fail loudly (a silent no-op would leave the Orchestrator believing a
 * pair exists). Re-recording an agentId overwrites it.
 */
export function recordSpawnTicket(repoRoot, agentId, ticket) {
  if (!isNonEmptyString(agentId)) throw new Error('--record-spawn requires a non-empty agentId');
  if (!isNonEmptyString(ticket) || !/^TASK-\d{3,}$/.test(ticket.trim())) {
    throw new Error('--record-spawn requires a ticket key like TASK-228');
  }
  let path;
  try { path = spawnPairsPath(repoRoot); } catch (e) { throw new Error(`no readable state/session.json: ${e.message}`); }
  if (!path) throw new Error('no active session (state/session.json has no active_session_id)');
  let pairs = {};
  if (existsSync(path)) pairs = readPairs(path); // corrupt -> throws, never silently discards pairs
  pairs[agentId.trim()] = { ticket: ticket.trim(), recorded_at: new Date().toISOString() };
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify(pairs, null, 2) + '\n', 'utf8');
  renameSync(tmp, path);
  return { agent_id: agentId.trim(), ticket: ticket.trim(), path };
}

/**
 * Resolve the ticket for a stop event: spawn pair first, else active_task.
 * Never throws (a missing/corrupt pairs file falls back, CU5).
 * @returns {{ticket: string|null, source: string|null}}
 */
export function resolveTicketForStop(repoRoot, agentId) {
  if (isNonEmptyString(agentId)) {
    try {
      const path = spawnPairsPath(repoRoot);
      if (path && existsSync(path)) {
        const entry = readPairs(path)[agentId.trim()];
        if (entry && isNonEmptyString(entry.ticket)) return { ticket: entry.ticket, source: TICKET_SOURCE_SPAWN };
      }
    } catch {
      // corrupt/unreadable pairs file -> fall through to the fallback
    }
  }
  const ticket = resolveActiveTicket(repoRoot);
  return { ticket, source: ticket === null ? null : TICKET_SOURCE_ACTIVE_TASK };
}
