#!/usr/bin/env node
// bin/init.js
// TASK-012 — project-intake wizard entrypoint. Four-branch state machine:
//   1. already_initialized — PROJECT.md present, no --force: print summary, exit.
//   2. forced               — --force passed: fresh bundle, overwrite PROJECT.md.
//   3. resumed              — pointer + bundle + intake.json present: reuse the
//                             active session, runQuestionnaire resumes from the
//                             persisted answers via persistTo.
//   4. created              — fresh repo: startSession spins up a new bundle.
//
// Design notes:
//   * `runInit` is testable in isolation — argv, prompter, repoRoot, and `now`
//     are injected. Tests pass `hostname: 'test-host'` but the parameter is
//     intentionally ignored (extra keys are silently dropped). startSession()
//     owns host identification through its manifest; carrying a duplicate
//     hostname channel through runInit would invite drift.
//   * Branch order matters: --force is checked BEFORE the PROJECT.md guard so
//     "force re-init on an initialized repo" works. The PROJECT.md guard runs
//     BEFORE the resume guard so a completed init never re-prompts even if a
//     pointer happens to still be on disk. Resume runs BEFORE create so a
//     half-finished wizard does not get clobbered by a fresh bundle.
//   * The engine-shape prompter `({prompt, type, enum?, error?}) => string` is
//     forwarded directly (no adaptation) — runInit's contract IS the engine
//     contract, unlike bin/new-task.js which wraps a legacy (text)=>string.

import { existsSync, readFileSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import { startSession } from '../src/lifecycle.js';
import { readPointer } from '../src/pointer.js';
import { runQuestionnaire } from '../src/question-engine.js';
import { buildIntakeQuestions, parseAgentModelsAnswer } from '../src/question-library.js';
import { writeProjectMd, readProjectMd } from '../src/project-md.js';
import { readWargameEngine, saveWargameEngine, normalizeWargameEngine } from '../src/wargame-engine.js';
import { buildWreckerRecord, approvedFromAcceptanceCriteria } from '../src/wargame-wrecker.js';
import { collectPackQuestions, applyProjectMdContributions } from '../src/pack-hooks.js';
import { loadActivePacks } from '../src/pack-loader.js';
import { BUILTIN_PACK_DESCRIPTORS, BUILTIN_PACK_MODULES } from '../src/builtin-packs.js';
import { generateProjectContext, applyAgentModels, applyDeveloperPermissions } from '../src/agent-generator.js';
import { seedBacklog } from '../src/backlog-seeder.js';
import { generateUseCaseSuite } from '../src/use-case-specs.js';
import { archiveFrameworkHistory } from '../src/framework-history.js';
import { resolveRepoRoot } from '../src/repo-root.js';
import { recordSpawnTicket } from '../src/subagent-log.js';
import {
  writeOrchestratorRouting,
  hasRoutingBlock,
  readProjectClaudeMd,
} from '../src/claude-md.js';
import { writeClaudeSettings } from '../src/claude-settings.js';

// ---------------------------------------------------------------------------
// Workflow materializer
// ---------------------------------------------------------------------------
//
// Source-dir resolution strategy (dual execution path):
//
//   Dev repo path:   `node bin/init.js`
//     import.meta.url is set to the ESM file:// URL of bin/init.js.
//     Source workflows are at <repoRoot>/workflows/ i.e. one level UP from bin/.
//
//   Bundled path:    `node dist/init.cjs`
//     esbuild emits a CJS bundle; import.meta.url is empty string in CJS.
//     __filename (the CJS global) resolves to dist/init.cjs.
//     Source workflows are at <pluginRoot>/workflows/ i.e. one level UP from dist/.
//
// In both cases the workflows/ dir sits one directory above the entrypoint file.
// We derive the entrypoint's directory first:
//   - ESM (import.meta.url truthy): use fileURLToPath(import.meta.url).
//   - CJS bundle (import.meta.url falsy): use __dirname (available in esbuild CJS).
// Then join '../workflows' relative to that dir.
//
// This is intentionally NOT relative to process.cwd() or repoRoot — the source
// lives inside the plugin/framework installation, not inside the target project.
const __initDir = import.meta.url
  ? dirname(fileURLToPath(import.meta.url))
  : (typeof __dirname !== 'undefined' ? __dirname : process.cwd());

const PLUGIN_WORKFLOWS_SRC = join(__initDir, '..', 'workflows');

/**
 * Copy every file from plugin-root workflows/ into the project's .claude/workflows/.
 * Contract (mirrors AC2):
 *   - Creates the destination directory if it doesn't exist.
 *   - NEVER overwrites an existing destination file (idempotent re-run is a no-op).
 *   - If the source directory does not exist (e.g. a stripped install), silently no-ops.
 *
 * @param {string} repoRoot - absolute path to the target project root
 * @returns {{ added: string[], skipped: string[] }} lists of file names added and skipped
 */
function materializeWorkflows(repoRoot) {
  const srcDir = PLUGIN_WORKFLOWS_SRC;
  if (!existsSync(srcDir)) return { added: [], skipped: [] }; // source absent — no-op (stripped install)

  const destDir = join(repoRoot, '.claude', 'workflows');
  mkdirSync(destDir, { recursive: true });

  const added = [];
  const skipped = [];

  // L1: use withFileTypes so we skip subdirectories (a future subdir would
  // crash copyFileSync with EISDIR; flat-only is the documented contract here).
  const entries = readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue; // skip dirs, symlinks, etc.
    const srcPath = join(srcDir, entry.name);
    const destPath = join(destDir, entry.name);
    if (!existsSync(destPath)) {
      copyFileSync(srcPath, destPath);
      added.push(entry.name);
    } else {
      // If dest already exists: skip silently (idempotent, never-overwrite contract).
      skipped.push(entry.name);
    }
  }
  return { added, skipped };
}

const KNOWN_FLAGS = new Set([
  '--force',
  '--help',
  '--no-archive',
  '--answers-file',
  '--claude-md-consent',
  '--apply-models',
  '--apply-workflows',
  '--apply-settings',
  '--apply-permissions',
  '--get-wargame-engine',
  '--set-wargame-engine',
  '--wrecker-record',
  '--ticket',
  '--record-spawn',
  '--yes',
]);
// Flags that consume the FOLLOWING argv token as their value (so the value
// token is not treated as an unknown positional by the strict parser).
const VALUE_FLAGS = new Set(['--answers-file', '--set-wargame-engine', '--wrecker-record', '--ticket']);
const TASK_FILE_RE = /^TASK-\d{3,}\.json$/;

/**
 * Parse argv. Every token must be a recognized long flag; positional tokens
 * (anything not in KNOWN_FLAGS) throw with the offending token in the message,
 * matching bin/new-task.js's strictness so typos and stray args surface fast.
 *
 * Value-taking flags (VALUE_FLAGS, e.g. --answers-file <path>) consume the next
 * token as their value; that consumed token is therefore NOT subjected to the
 * unknown-argument check (TASK-024 item 3).
 */
function parseArgs(argv) {
  const out = {
    force: false,
    help: false,
    noArchive: false,
    answersFile: null,
    claudeMdConsent: false,
    applyModels: false,
    applyWorkflows: false,
    applySettings: false,
    applyPermissions: false,
    getWargameEngine: false,
    setWargameEngine: null,
    wreckerRecord: null,
    ticket: null,
    recordSpawn: null,
    yes: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (!KNOWN_FLAGS.has(tok)) {
      throw new Error(`unknown argument: ${tok}`);
    }
    if (tok === '--force') out.force = true;
    if (tok === '--help') out.help = true;
    if (tok === '--no-archive') out.noArchive = true;
    if (tok === '--claude-md-consent') out.claudeMdConsent = true;
    if (tok === '--apply-models') out.applyModels = true;
    if (tok === '--apply-workflows') out.applyWorkflows = true;
    if (tok === '--apply-settings') out.applySettings = true;
    if (tok === '--apply-permissions') out.applyPermissions = true;
    if (tok === '--yes') out.yes = true;
    if (tok === '--get-wargame-engine') out.getWargameEngine = true;
    if (tok === '--set-wargame-engine') {
      const value = argv[i + 1];
      // A missing value is a parse error (skipping = call nothing); this also
      // removes the `--set-wargame-engine --yes` ambiguity (TASK-240 LOW-1).
      if (value === undefined || KNOWN_FLAGS.has(value)) {
        throw new Error('--set-wargame-engine requires a value (wrecker|hivemind)');
      }
      out.setWargameEngine = value;
      i += 1;
    }
    if (tok === '--record-spawn') {
      // TASK-228: consumes TWO values, <agentId> <ticket>.
      const [a, t] = [argv[i + 1], argv[i + 2]];
      if (a === undefined || t === undefined || KNOWN_FLAGS.has(a) || KNOWN_FLAGS.has(t)) {
        throw new Error('--record-spawn requires <agentId> <ticket> (e.g. --record-spawn a1b2c3 TASK-228)');
      }
      out.recordSpawn = { agentId: a, ticket: t };
      i += 2;
      continue;
    }
    if (tok === '--ticket') {
      const value = argv[i + 1];
      if (value === undefined || KNOWN_FLAGS.has(value) || !/^TASK-\d{3,}$/.test(value)) {
        throw new Error('--ticket requires a ticket key like TASK-240 (read-only, used with --wrecker-record)');
      }
      out.ticket = value;
      i += 1;
    }
    if (tok === '--wrecker-record') {
      const value = argv[i + 1];
      if (value === undefined || KNOWN_FLAGS.has(value)) {
        throw new Error('--wrecker-record requires a JSON file path (Wrecker findings per case)');
      }
      out.wreckerRecord = value;
      i += 1;
    }
    if (tok === '--answers-file') {
      const value = argv[i + 1];
      if (value === undefined || VALUE_FLAGS.has(value) || KNOWN_FLAGS.has(value)) {
        throw new Error('--answers-file requires a file path argument');
      }
      out.answersFile = value;
      i += 1; // consume the path token
    }
  }
  // TASK-036 — strict argv discipline: --apply-models is a standalone mode
  // (read PROJECT.md, patch frontmatter, exit); combining it with the wizard
  // mutators is a contradiction and must fail loudly rather than guess.
  if (out.applyModels && (out.force || out.answersFile !== null)) {
    throw new Error('--apply-models cannot be combined with --force or --answers-file');
  }
  // TASK-040 — strict argv discipline: --apply-workflows is a standalone mode
  // (run materializeWorkflows, exit); combining it with the wizard mutators is a
  // contradiction and must fail loudly before any filesystem write.
  if (out.applyWorkflows && (out.force || out.answersFile !== null)) {
    throw new Error('--apply-workflows cannot be combined with --force or --answers-file');
  }
  // TASK-009 — strict argv discipline: --apply-settings is a standalone mode
  // (run writeClaudeSettings, exit); combining it with the wizard mutators is a
  // contradiction and must fail loudly before any filesystem write.
  if (out.applySettings && (out.force || out.answersFile !== null)) {
    throw new Error('--apply-settings cannot be combined with --force or --answers-file');
  }
  // TASK-091 — strict argv discipline: --apply-permissions is a standalone
  // mode (read PROJECT.md, patch the developer.md Bash allowlist, exit);
  // combining it with the wizard mutators is a contradiction and must fail
  // loudly before any filesystem write.
  if (out.applyPermissions && (out.force || out.answersFile !== null)) {
    throw new Error('--apply-permissions cannot be combined with --force or --answers-file');
  }
  // TASK-240 — the wargame-engine get/set flags are standalone modes too.
  if ((out.getWargameEngine || out.setWargameEngine !== null) &&
      (out.force || out.answersFile !== null)) {
    throw new Error('--get-wargame-engine/--set-wargame-engine cannot be combined with --force or --answers-file');
  }
  if (out.getWargameEngine && out.setWargameEngine !== null) {
    throw new Error('--get-wargame-engine and --set-wargame-engine cannot be combined');
  }
  if (out.recordSpawn !== null && (out.force || out.answersFile !== null || out.wreckerRecord !== null || out.ticket !== null)) {
    throw new Error('--record-spawn is a standalone mode: it cannot be combined with other flags');
  }
  if (out.ticket !== null && out.wreckerRecord === null) {
    throw new Error('--ticket is only meaningful with --wrecker-record');
  }
  if (out.wreckerRecord !== null && out.ticket === null) {
    throw new Error('--wrecker-record requires --ticket <KEY> (the ticket supplies the approved cases and the finding history)');
  }
  if (out.wreckerRecord !== null && (out.force || out.answersFile !== null)) {
    throw new Error('--wrecker-record cannot be combined with --force or --answers-file');
  }
  return out;
}

/**
 * Lightweight peek at <repoRoot>/tasks/ for the archive prompt. Returns the
 * count of TASK-NNN.json files that look like framework history (i.e. none
 * carry the `seed` label). Returns 0 when:
 *   - tasks/ is absent, OR
 *   - no TASK-NNN.json files exist, OR
 *   - any existing TASK-NNN.json carries the `seed` label.
 * Mirrors archiveFrameworkHistory's detection so the user is never prompted
 * for an archive that would no-op.
 *
 * TASK-018 — JSON.parse failures propagate with the offending filename,
 * aligning this peek with src/backlog-seeder.js#readAllTasksSync's AC3
 * behavior. Surfacing corruption here (before the archive prompt fires) keeps
 * the user out of the half-archived-repo trap the old silent swallow created.
 */
function countFrameworkHistory(repoRoot) {
  const tasksDir = join(repoRoot, 'tasks');
  if (!existsSync(tasksDir)) return 0;
  const taskFiles = readdirSync(tasksDir).filter((n) => TASK_FILE_RE.test(n));
  if (taskFiles.length === 0) return 0;
  for (const name of taskFiles) {
    let t;
    try {
      t = JSON.parse(readFileSync(join(tasksDir, name), 'utf8'));
    } catch (err) {
      throw new Error(
        `bin/init.js: failed to parse task file ${name}: ${err.message}`,
      );
    }
    if (Array.isArray(t.labels) && t.labels.includes('seed')) {
      return 0;
    }
  }
  return taskFiles.length;
}

/**
 * Ask the user whether to archive pre-existing framework-history tickets, then
 * invoke archiveFrameworkHistory on consent. Skipped entirely when:
 *   - the caller passed --no-archive, OR
 *   - the peek finds nothing to archive.
 *
 * Decision rule: empty input OR a Y/y prefix → archive; anything else → skip.
 */
async function maybeArchiveFrameworkHistory({ repoRoot, prompter, noArchive, now }) {
  if (noArchive) return;
  const count = countFrameworkHistory(repoRoot);
  if (count === 0) return;
  const answer = await prompter({
    prompt:
      `Detected ${count} pre-existing tickets that look like framework history. ` +
      'Archive them so this project starts fresh? [Y/n]',
    type: 'string',
  });
  const trimmed = typeof answer === 'string' ? answer.trim() : '';
  const consent = trimmed === '' || /^y/i.test(trimmed);
  if (!consent) return;
  await archiveFrameworkHistory({ repoRoot, now });
}

/**
 * Path to the in-bundle intake persistence file.
 */
function intakePath(repoRoot, sessionId) {
  return join(repoRoot, 'state', 'sessions', sessionId, 'intake.json');
}

/**
 * Try to read `{answers, lastAnsweredId}` from an intake.json file. Returns
 * the parsed payload on success, or null if the file is missing or unparseable.
 */
function tryReadIntake(path) {
  if (!existsSync(path)) return null;
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    if (raw && typeof raw === 'object' && raw.answers && typeof raw.answers === 'object') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Required intake keys for the non-interactive answers path. The wizard always
 * collects these (they map to PROJECT.md's frontmatter); a hand-supplied answers
 * object MUST carry them or we refuse to materialize anything (TASK-024 item 2).
 * writeProjectMd also throws on these, but validating up front guarantees we
 * never half-materialize (PROJECT.md before backlog, etc.) on bad input.
 */
const REQUIRED_ANSWER_KEYS = ['project_name', 'project_type'];

function validateSuppliedAnswers(answers) {
  if (!answers || typeof answers !== 'object') {
    throw new Error('init: supplied answers must be a non-empty object');
  }
  const missing = REQUIRED_ANSWER_KEYS.filter((k) => {
    const v = answers[k];
    return v === undefined || v === null || v === '';
  });
  if (missing.length > 0) {
    throw new Error(
      `init: supplied answers are missing required key(s): ${missing.join(', ')}`,
    );
  }
}

/**
 * TASK-046 — normalize the comma-separated free-text answers for the
 * three list-typed definition fields (goals, scope_in, scope_out) into
 * the string[] that writeProjectMd's bullet-section renderer expects.
 *
 * Transformation rules (non-mutating — returns a new object or the same
 * object when no relevant keys are present):
 *   - If the value is already an array: trim each item and remove empties,
 *     pass through. This lets TASK-047's answers-mode supply arrays directly
 *     without re-splitting on commas inside items.
 *   - If the value is a non-empty string: split on ',' → trim → filter(Boolean).
 *     "ship fast, iterate, learn" → ['ship fast', 'iterate', 'learn'].
 *     An empty or whitespace-only string → [] (writeProjectMd's empty-omission
 *     guard then emits no heading — AC6a "stray `- ` bullet" bug is fixed here).
 *   - null (TASK-174): the runQuestionnaire engine's Enter-skip sentinel for
 *     an optional question — normalize to [] exactly like an empty string, so
 *     the SAME empty-omission guard fires. Leaving null untouched (the
 *     pre-TASK-174 behavior) let it survive into writeProjectMd's bullet
 *     renderer, which treats a non-array value as a one-item `[null]` array
 *     (`items.length === 1`, so the empty-omission guard never fires) and
 *     renders the literal text "null" as a stray bullet under a heading that
 *     should not exist at all.
 *   - undefined: leave as-is (the field stays absent from the output object;
 *     writeProjectMd's hasOwnProperty guard skips it entirely).
 *
 * problem_statement is left as a string (prose, not split).
 */
const DEFINITION_LIST_IDS = ['goals', 'scope_in', 'scope_out'];

function normalizeDefinitionAnswers(answers) {
  if (!answers || typeof answers !== 'object') return answers;

  // Check whether any of the list ids are actually present before allocating
  // a new object — avoids unnecessary copies for the common answers-mode case
  // where arrays are already correct. TASK-174: null now ALSO needs
  // normalization (to []), so it counts toward needsNorm same as any other
  // present value — only a truly absent (undefined) key skips normalization.
  const needsNorm = DEFINITION_LIST_IDS.some(
    (id) => Object.prototype.hasOwnProperty.call(answers, id) &&
            answers[id] !== undefined,
  );
  if (!needsNorm) return answers;

  const out = { ...answers };
  for (const id of DEFINITION_LIST_IDS) {
    if (!Object.prototype.hasOwnProperty.call(out, id)) continue;
    const v = out[id];
    if (v === undefined) continue;
    // TASK-174 — the engine's Enter-skip sentinel; normalize the same as an
    // empty string so writeProjectMd's empty-omission guard fires.
    if (v === null) {
      out[id] = [];
      continue;
    }
    if (Array.isArray(v)) {
      // Already an array (e.g. from --answers-file / TASK-047 path).
      // Trim each item and drop empties, but never re-split on commas
      // (a comma inside an array item is intentional).
      out[id] = v.map((s) => (typeof s === 'string' ? s.trim() : String(s))).filter(Boolean);
    } else {
      // Free-text wizard answer: split on comma, trim, drop empties.
      const str = typeof v === 'string' ? v : String(v);
      out[id] = str.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return out;
}

/**
 * TASK-166 — human-readable labels for the three definition-list fields,
 * shared by buildUnderspecifiedWarning below. Mirrors project-md.js's
 * BODY_SECTIONS headings so the warning names sections the way the operator
 * will see them in PROJECT.md.
 */
const DEFINITION_SECTION_LABELS = {
  goals: 'Goals',
  scope_in: 'Scope (in)',
  scope_out: 'Scope (out)',
};

/**
 * TASK-166 — true when a definition-list field (goals/scope_in/scope_out) has
 * no content: absent, null/undefined (the engine's skipped-optional-question
 * sentinel), an empty array, or an empty/whitespace-only string.
 */
function isDefinitionFieldEmpty(v) {
  if (v === null || v === undefined) return true;
  if (Array.isArray(v)) return v.length === 0;
  return String(v).trim().length === 0;
}

/**
 * TASK-166 — pure predicate: true when problem_statement is non-empty/
 * non-trivial AND goals, scope_in, and scope_out are ALL empty. This is the
 * warn-and-reconfirm trigger — it NEVER hard-blocks (goals/scope_in/scope_out
 * stay `required: false`, TASK-048 preserved); callers only use this to decide
 * whether to surface a notice. No I/O — safe to unit-test directly.
 */
export function isDefinitionUnderspecified(answers) {
  if (!answers || typeof answers !== 'object') return false;
  const problem = typeof answers.problem_statement === 'string'
    ? answers.problem_statement
    : (answers.problem_statement == null ? '' : String(answers.problem_statement));
  if (problem.trim().length === 0) return false;
  return DEFINITION_LIST_IDS.every((id) => isDefinitionFieldEmpty(answers[id]));
}

/**
 * TASK-166 — build the warn-and-reconfirm message naming the empty sections.
 * Pure string builder (no I/O); only meaningful when
 * isDefinitionUnderspecified(answers) is true, but does not assume it — it
 * lists whichever of the three fields are actually empty.
 */
export function buildUnderspecifiedWarning(answers) {
  const emptyLabels = DEFINITION_LIST_IDS
    .filter((id) => isDefinitionFieldEmpty(answers[id]))
    .map((id) => DEFINITION_SECTION_LABELS[id]);
  const verb = emptyLabels.length === 1 ? 'is' : 'are all';
  return (
    `Warning: a problem statement is defined, but ${emptyLabels.join(', ')} ` +
    `${verb} empty. Goals/scope stay optional — confirm to proceed anyway, ` +
    'or go back and fill them in.'
  );
}

/**
 * TASK-167 — normalize a single scope-list entry for overlap comparison:
 * trim whitespace and lowercase. Mirrors the comma-split/trim convention
 * normalizeDefinitionAnswers already applies (and question-library.js's
 * agent_models pair parser), plus case-folding per this ticket's AC3.
 */
function normalizeScopeToken(s) {
  return String(s).trim().toLowerCase();
}

/**
 * TASK-167 — coerce a scope_in/scope_out answer into a string[] for overlap
 * comparison. Supports both shapes: an already-normalized array (the
 * post-normalizeDefinitionAnswers seam this is wired at) and a raw
 * comma-separated string (defensive — pre-normalization callers), split on
 * ',' and trimmed the same way normalizeDefinitionAnswers does. null/
 * undefined/absent yields [].
 */
function toScopeList(v) {
  if (v === null || v === undefined) return [];
  if (Array.isArray(v)) return v.map((s) => String(s));
  const str = typeof v === 'string' ? v : String(v);
  return str.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * TASK-167 — shared core: find the scope_out entries that overlap scope_in
 * (case- and whitespace-insensitive), returning both the normalized token
 * (for comparison/dedup) and the ORIGINAL scope_out casing (for display).
 * Returns [] when either list is empty/absent or when the lists are disjoint
 * (AC2). No I/O — pure. Order follows scope_out's first occurrence, deduped
 * on the normalized token.
 *
 * TASK-175 item 3 — single source of truth so callers compute the overlap
 * ONCE per warning emission (guard + message) instead of twice.
 */
function computeScopeOverlapConflicts(answers) {
  if (!answers || typeof answers !== 'object') return [];
  const scopeIn = toScopeList(answers.scope_in);
  const scopeOut = toScopeList(answers.scope_out);
  if (scopeIn.length === 0 || scopeOut.length === 0) return [];

  const inSet = new Set(scopeIn.map(normalizeScopeToken));
  const seen = new Set();
  const conflicts = [];
  for (const raw of scopeOut) {
    const norm = normalizeScopeToken(raw);
    if (norm.length > 0 && inSet.has(norm) && !seen.has(norm)) {
      seen.add(norm);
      conflicts.push({ normalized: norm, original: String(raw).trim() });
    }
  }
  return conflicts;
}

/**
 * TASK-167 — pure predicate: return the normalized tokens that appear in
 * BOTH scope_in and scope_out (case- and whitespace-insensitive). Returns []
 * when either list is empty/absent or when the lists are disjoint (AC2). No
 * I/O — safe to unit-test directly. Order follows scope_out's first
 * occurrence, deduped.
 */
export function findScopeOverlap(answers) {
  return computeScopeOverlapConflicts(answers).map((c) => c.normalized);
}

/**
 * TASK-167 — build the warn-and-reconfirm message naming the conflicting
 * scope item(s), using the user's ORIGINAL scope_out casing rather than the
 * normalized lowercase comparison token (TASK-175 item 2). Pure string
 * builder (no I/O); only meaningful when findScopeOverlap(answers) returns a
 * non-empty array, but does not assume it — it names whichever conflicts are
 * actually present.
 *
 * `conflicts` is an optional precomputed result of
 * computeScopeOverlapConflicts(answers) — callers that already computed it
 * for the guard check pass it through to avoid a second computation
 * (TASK-175 item 3). When omitted, it is computed internally so this stays a
 * drop-in single-arg call for existing/direct callers and tests.
 */
export function buildScopeOverlapWarning(answers, conflicts) {
  const pairs = conflicts !== undefined ? conflicts : computeScopeOverlapConflicts(answers);
  const originals = pairs.map((c) => c.original);
  const verb = originals.length === 1 ? 'appears' : 'appear';
  return (
    `Warning: "${originals.join('", "')}" ${verb} in both Scope (in) and ` +
    'Scope (out). Confirm to proceed anyway, or go back and resolve the conflict.'
  );
}

/**
 * TASK-046 — build a compact captured-definition summary to show the operator
 * before asking for confirmation. Each defined field gets one line; undefined /
 * empty fields are omitted so the summary stays terse.
 */
function buildDefinitionSummary(answers) {
  const lines = [];
  const add = (label, value) => {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) {
      if (value.length === 0) return;
      lines.push(`  ${label}: ${value.join(', ')}`);
    } else {
      const s = String(value).trim();
      if (s.length === 0) return;
      lines.push(`  ${label}: ${s}`);
    }
  };
  add('Problem', answers.problem_statement);
  add('Goals', answers.goals);
  add('Scope in', answers.scope_in);
  add('Scope out', answers.scope_out);
  add('Project', answers.project_name);
  add('Type', answers.project_type);
  // TASK-232 — block 4 of the pedido: say plainly what will be saved.
  const ep = answers.expected_paths;
  if (ep === 'skipped') {
    lines.push('  Expected paths: skipped (recorded as skipped in PROJECT.md; none invented)');
  } else if (ep && typeof ep === 'object') {
    add('Expected path (main)', ep.main);
    // '; ' (the input separator), not ', ': an item may itself contain a comma (L-8).
    for (const [label, list] of [['Expected paths (alternatives)', ep.alternatives], ['Expected paths (failures)', ep.failures]]) {
      if (Array.isArray(list) && list.length > 0) lines.push(`  ${label}: ${list.join('; ')}`);
    }
  }
  // Compact stack summary: any key not in the well-known set
  const KNOWN_SUMMARY_IDS = new Set([
    'problem_statement', 'goals', 'scope_in', 'scope_out',
    'project_name', 'project_description', 'project_type',
    'target_users', 'primary_use_cases', 'success_criteria',
    'agent_models', 'expected_paths',
  ]);
  const stackKeys = Object.keys(answers).filter(
    (k) => !KNOWN_SUMMARY_IDS.has(k) && answers[k] !== null && answers[k] !== undefined,
  );
  if (stackKeys.length > 0) {
    const stackStr = stackKeys.map((k) => {
      const v = answers[k];
      return Array.isArray(v) ? `${k}: ${v.join(', ')}` : `${k}: ${v}`;
    }).join('; ');
    lines.push(`  Stack: ${stackStr}`);
  }
  return lines.join('\n');
}

/**
 * TASK-046 — Ask the operator to confirm the captured definition before any
 * artifacts are written. Fires only in the interactive path (prompter present,
 * not answers-mode, not --yes). Returns true to proceed, false to abort.
 *
 * Decision rule: empty input OR a Y/y prefix → confirm (proceed).
 * Anything else → abort. The prompt text must be recognizable by the
 * scripted-prompter helper (matches on 'confirm' in the prompt text).
 *
 * TASK-166 — when the captured definition is underspecified (a substantive
 * problem_statement but goals/scope_in/scope_out ALL empty), this SAME gate
 * doubles as the warn-and-reconfirm step: the warning is printed above the
 * summary and the existing "Confirm and create project?" question serves as
 * the reconfirmation. No new prompt/question is introduced — proceeding on
 * empty/Y stays allowed exactly as before (warn-but-allow, never a hard block).
 *
 * TASK-167 — same seam, same warn-but-allow posture: when a normalized token
 * appears in both scope_in and scope_out, that warning is ALSO printed above
 * the summary (independent of the TASK-166 check — both may fire on the same
 * gate; neither suppresses the other).
 */
async function askConfirm({ answers, prompter }) {
  if (isDefinitionUnderspecified(answers)) {
    // eslint-disable-next-line no-console
    console.log(buildUnderspecifiedWarning(answers));
  }
  const scopeOverlapConflicts = computeScopeOverlapConflicts(answers);
  if (scopeOverlapConflicts.length > 0) {
    // eslint-disable-next-line no-console
    console.log(buildScopeOverlapWarning(answers, scopeOverlapConflicts));
  }
  const summary = buildDefinitionSummary(answers);
  // eslint-disable-next-line no-console
  console.log('\n--- Captured definition ---');
  // eslint-disable-next-line no-console
  if (summary.length > 0) console.log(summary);
  // eslint-disable-next-line no-console
  console.log('---------------------------\n');

  const answer = await prompter({
    prompt: 'Confirm and create project? [Y/n]',
    type: 'string',
  });
  const trimmed = typeof answer === 'string' ? answer.trim() : '';
  // Empty (Enter) or anything starting with Y/y → confirm.
  return trimmed === '' || /^y/i.test(trimmed);
}

/**
 * TASK-232 — ask block 4 of the pedido (main path, alternatives, failures).
 * Alternatives/failures are semicolon-separated. All three empty -> 'skipped'.
 */
async function askExpectedPaths(prompter) {
  const ask = async (prompt) => {
    const v = await prompter({ prompt, type: 'string' });
    return typeof v === 'string' ? v.trim() : '';
  };
  const main = await ask('Expected paths (optional) — main path: what does the user do and what do they expect? [Enter to skip]');
  const split = (v) => v.split(';').map((x) => x.trim()).filter(Boolean);
  const alternatives = split(await ask('Expected paths — alternative paths (separate with ";", Enter for none)'));
  const failures = split(await ask('Expected paths — failure paths (separate with ";", Enter for none)'));
  if (main === '' && alternatives.length === 0 && failures.length === 0) return 'skipped';
  return { main, alternatives, failures };
}

/**
 * TASK-036 — normalize the agent_models intake answer to the shape
 * writeProjectMd expects:
 *   - null / undefined / empty string (question skipped) → key removed
 *     entirely, so no agent_models frontmatter line is ever written.
 *   - pair-syntax string ("reviewer=opus, developer=haiku") → parsed into an
 *     object map (parseAgentModelsAnswer throws on malformed input, which the
 *     wizard's validate hook has already screened on the interactive path;
 *     the --answers-file path surfaces the same loud error here).
 *   - object → passed through untouched (writeProjectMd validates it).
 * Never mutates the caller's object.
 */
function normalizeAgentModelsAnswer(answers) {
  if (!answers || !Object.prototype.hasOwnProperty.call(answers, 'agent_models')) {
    return answers;
  }
  const v = answers.agent_models;
  if (v === null || v === undefined || (typeof v === 'string' && v.trim().length === 0)) {
    const out = { ...answers };
    delete out.agent_models;
    return out;
  }
  if (typeof v === 'string') {
    return { ...answers, agent_models: parseAgentModelsAnswer(v) };
  }
  return answers;
}

/**
 * Materialize PROJECT.md (+ project-context + seeded backlog) from a set of
 * intake answers. Answers come from one of two sources:
 *   - interactive: runQuestionnaire drives `prompter`, persisting into the
 *     bundle's intake.json as it goes (the direct `node bin/init.js` path).
 *   - non-interactive: a pre-supplied `answers` object (the --answers-file /
 *     programmatic runInit({answers}) path) — the prompter is NEVER called and
 *     runQuestionnaire is bypassed entirely, because a slash command runs
 *     through the Bash tool with no interactive TTY (TASK-024 item 1).
 *
 * The artifact sequence (writeProjectMd -> generateProjectContext ->
 * seedBacklog, with the seedBacklog try/catch) is identical for both sources.
 */
async function runWizardAndWriteProjectMd({
  repoRoot, sessionId, prompter, now, suppliedAnswers, skipConfirm,
  packDescriptors = BUILTIN_PACK_DESCRIPTORS, packModules = BUILTIN_PACK_MODULES,
}) {
  // TASK-128 — minimal pack-loading seam (src/pack-loader.js): bind admitted
  // descriptors (src/pack-registry.js's resolveActivePacks) to their pack
  // modules. TASK-129 — the default (no packDescriptors/packModules supplied
  // by the caller) is no longer a no-op: it is the built-in design-power
  // candidate (src/builtin-packs.js), so its single unconditional
  // `design_heavy` gate question is injected into every intake by default. A
  // caller that explicitly passes packDescriptors:[]/packModules:{} still
  // gets the strict no-op (activePacks === []), in which case both TASK-127
  // collectors below stay additive/off-by-default exactly as before (AC2).
  const { activePacks } = loadActivePacks({ descriptors: packDescriptors, moduleRegistry: packModules });

  let answers;
  if (suppliedAnswers) {
    // Non-interactive: use the supplied answers verbatim. Validated by the
    // caller (runInit) before we get here, so this is a straight pass-through.
    answers = suppliedAnswers;
  } else {
    const persistTo = intakePath(repoRoot, sessionId);
    // TASK-128 — seam 1: append active-pack questions after core questions
    // (src/pack-hooks.js#collectPackQuestions). Zero active packs returns
    // coreQuestions unchanged.
    ({ answers } = await runQuestionnaire({
      questions: collectPackQuestions(buildIntakeQuestions(), activePacks),
      prompter,
      persistTo,
      now,
    }));
    // TASK-232 — block 4 of the pedido (optional): ask it in the wizard so the
    // paths survive the session. Enter on all three records "skipped".
    answers = { ...answers, expected_paths: await askExpectedPaths(prompter) };
    if (answers.expected_paths === 'skipped') {
      // Future tense: the confirm gate may still abort (TASK-232 review L-7).
      // eslint-disable-next-line no-console
      console.log('expected_paths: skipped — will be recorded as skipped in PROJECT.md; no paths were invented.');
    }
  }
  // TASK-036 — the wizard's agent_models answer arrives as a pair-syntax
  // string ("reviewer=opus, developer=haiku") or null (skipped). Normalize to
  // the object map writeProjectMd expects BEFORE any artifact is written, so
  // the frontmatter carries a real map and --apply-models can consume it.
  answers = normalizeAgentModelsAnswer(answers);
  // TASK-046 — normalize goals/scope_in/scope_out from free-text comma strings
  // into string[] arrays so writeProjectMd renders them as bullet lists. An
  // empty string normalizes to [] which triggers the TASK-045 empty-omission
  // guard (no heading emitted). Arrays passed directly (answers-mode / TASK-047)
  // are trimmed+filtered but never re-split on commas inside items.
  answers = normalizeDefinitionAnswers(answers);
  // TASK-046 — confirmation gate (interactive path only). Fires AFTER the
  // questionnaire collects all answers and BEFORE any artifact is written, so
  // the operator can review the captured definition. Suppressed when:
  //   (a) suppliedAnswers is truthy (answers-mode / --answers-file), or
  //   (b) skipConfirm is true (--yes flag), or
  //   (c) prompter is not a function (no-TTY fallback).
  // On abort, return {aborted:true} without touching the filesystem.
  if (!skipConfirm && typeof prompter === 'function') {
    const confirmed = await askConfirm({ answers, prompter });
    if (!confirmed) {
      return { aborted: true };
    }
    // TASK-240 CU1 (Main A) / TASK-259 — ask which wargaming engine to use.
    // Enter (empty) or an invalid answer is not saved as typed; the fallback
    // below writes wrecker, the default.
    if (answers.wargame_engine === undefined) {
      const prevEng = await readWargameEngine({ repoRoot });
      const fallback = prevEng.status === 'set' ? `keep ${prevEng.engine}` : 'wrecker, the default';
      const raw = await prompter({
        prompt: `Wargaming engine: wrecker or hivemind? [Enter = ${fallback}]`,
        type: 'string',
      });
      const engine = normalizeWargameEngine(raw);
      if (engine !== null) {
        answers = { ...answers, wargame_engine: engine };
      } else if (typeof raw === 'string' && raw.trim() !== '') {
        // eslint-disable-next-line no-console
        console.warn(`wargame_engine: "${raw.trim()}" is not a valid engine; ${fallback.startsWith('keep ') ? fallback.replace('keep ', 'keeping ') : 'using ' + fallback}.`);
      }
    }
  } else {
    // TASK-166/TASK-167 AC3 — non-interactive path (answers-mode / --yes /
    // no-TTY): the warn-and-reconfirm gate above never fires here, so each
    // check degrades independently to a non-blocking console notice instead
    // of a new blocking prompt. Never throws, never aborts — warn-but-allow.
    // Both checks are independent ifs (not else-if) so neither suppresses
    // the other when both would apply.
    if (isDefinitionUnderspecified(answers)) {
      // eslint-disable-next-line no-console
      console.warn(buildUnderspecifiedWarning(answers));
    }
    const scopeOverlapConflicts = computeScopeOverlapConflicts(answers);
    if (scopeOverlapConflicts.length > 0) {
      // eslint-disable-next-line no-console
      console.warn(buildScopeOverlapWarning(answers, scopeOverlapConflicts));
    }
    // TASK-232 CU5 — the intake says so when block 4 was skipped.
    if (answers.expected_paths === 'skipped') {
      // eslint-disable-next-line no-console
      console.log('expected_paths: skipped — recorded as skipped in PROJECT.md; no paths were invented.');
    }
  }
  // TASK-259 — a new project always gets wargame_engine: wrecker unless one was chosen.
  if (answers.wargame_engine === undefined || answers.wargame_engine === null || answers.wargame_engine === '') {
    // --force re-init keeps an existing explicit choice (L-4).
    const prev = await readWargameEngine({ repoRoot });
    if (prev.status === 'invalid') {
      // eslint-disable-next-line no-console
      console.warn(`wargame_engine: existing value "${prev.raw}" is invalid; writing wrecker (the default).`);
    }
    answers = { ...answers, wargame_engine: prev.status === 'set' ? prev.engine : 'wrecker' };
  }
  // TASK-128 — seam 2: merge active-pack PROJECT.md contributions
  // (src/pack-hooks.js#applyProjectMdContributions) before the write. Zero
  // active packs returns a shallow copy of `answers`, deep-equal to the input.
  answers = applyProjectMdContributions(activePacks, answers);
  await writeProjectMd({ repoRoot, answers, now });
  // TASK-013 — emit the per-project agent briefing alongside PROJECT.md.
  // The in-memory `answers` are passed through so the generator doesn't have
  // to read back from disk; this keeps init's "write once, read never"
  // semantics intact during the wizard run.
  await generateProjectContext({ repoRoot, answers, now });
  // TASK-014 — mint the day-one starter backlog from the intake's
  // primary_use_cases. seedBacklog is idempotent via the `seed` label: a
  // --force re-run will not duplicate tickets the user has already touched.
  //
  // TASK-017 AC5 — wrap in try/catch that surfaces a user-visible warning
  // BEFORE re-throwing. PROJECT.md and project-context.md are already on disk
  // by this point; the user must learn about a half-minted backlog
  // immediately, because a partial seed corrupts the idempotency guard for
  // any future --force re-run. Silent-continue is NOT acceptable.
  try {
    await seedBacklog({ repoRoot, answers, now });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `backlog seeder failed mid-mint: ${err && err.message ? err.message : err}`,
    );
    throw err;
  }
  // TASK-029 — generate the use-case regression suite from primary_use_cases.
  // Runs after seedBacklog (both always-write artifacts land together).
  // generateUseCaseSuite is idempotent: a --force re-run never clobbers existing
  // manifest or spec files.
  //
  // Review ruling (TASK-029 fix loop) — align with seedBacklog: surface a
  // user-visible warning BEFORE re-throwing. A partially-written suite must
  // surface immediately, not after the wizard reports success.
  // Silent-continue is NOT acceptable.
  try {
    await generateUseCaseSuite({ repoRoot, answers, now });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `use-case suite generator failed: ${err && err.message ? err.message : err}`,
    );
    throw err;
  }
  // TASK-037 — materialize workflow scripts from plugin-root workflows/ into
  // the target project's .claude/workflows/. Called on created/forced/resumed
  // branches (wherever runWizardAndWriteProjectMd runs). Idempotent: existing
  // destination files are never overwritten; already_initialized is never reached
  // here because that branch short-circuits before calling this function.
  //
  // L2 (TASK-039) — wrap in warn-before-rethrow contract (TASK-017 AC5 pattern).
  // PROJECT.md, project-context, backlog, and use-case suite are already on disk
  // by this point; the user must learn about a failed workflow materialization
  // immediately so they can inspect/recover. Silent-continue is NOT acceptable.
  try {
    materializeWorkflows(repoRoot);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `workflow materializer failed: ${err && err.message ? err.message : err}`,
    );
    throw err;
  }

  // TASK-074 AC — discoverability: tell the user how to open the task board.
  // eslint-disable-next-line no-console
  console.log(
    'Task board: use the /hivemind:task-status slash command in Claude Code to open the kanban board.',
  );

  // TASK-008 — write/merge .claude/settings.json with context-monitor hooks
  // and statusLine so newly-scaffolded projects are auto-wired. Deep-merge
  // preserves any pre-existing settings. Warn-before-rethrow (TASK-017 AC5
  // pattern): PROJECT.md, project-context, backlog, use-case suite, and
  // workflows are already on disk; the user must learn about a failed
  // settings write immediately. Silent-continue is NOT acceptable.
  try {
    writeClaudeSettings({ repoRoot });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `context-monitor settings scaffold failed: ${err && err.message ? err.message : err}`,
    );
    throw err;
  }

  return { projectMdPath: join(repoRoot, 'PROJECT.md') };
}

/**
 * Decide whether to write the orchestrator routing block into the project's
 * CLAUDE.md, then write it on consent. This is a channel SEPARATE from the
 * wizard intake answers — supplying `answers` does NOT imply consent.
 *
 * Consent rules (no-TTY-aware, PROMPT-ONCE):
 *   1. EXPLICIT SIGNAL (the `--claude-md-consent` flag OR `claude_md_consent:true`
 *      in the answers object) → write WITHOUT prompting. This is the answers-mode
 *      / slash-command path, which has no interactive TTY.
 *   2. EXISTING BLOCK → a CLAUDE.md that already carries our marker block is
 *      refreshed (replaced) WITHOUT re-prompting — PROMPT-ONCE means the prompt
 *      only ever fires for the FIRST write.
 *   3. OTHERWISE → prompt ONCE through the prompter. A 'y'-prefixed answer writes
 *      the block; anything else (including a prompter that throws because there
 *      is no TTY, e.g. the answers-mode throw-if-called prompter) leaves the file
 *      untouched. Swallowing the throw is what makes answers-mode-without-signal
 *      a clean no-op rather than a crash.
 *
 * @param {object} opts
 * @param {string} opts.repoRoot
 * @param {(ctx: object) => Promise<string>|null} opts.prompter
 * @param {boolean} opts.explicitConsent - flag or answers-key consent signal.
 */
async function maybeWriteOrchestratorRouting({ repoRoot, prompter, explicitConsent }) {
  // 1. Explicit signal → write, never prompt.
  if (explicitConsent) {
    writeOrchestratorRouting({ repoRoot });
    return;
  }

  const existing = readProjectClaudeMd(repoRoot);

  // 2. Existing marker block → refresh idempotently, never re-prompt.
  if (existing !== null && hasRoutingBlock(existing)) {
    writeOrchestratorRouting({ repoRoot });
    return;
  }

  // 3. First write, no signal → prompt once. A throwing/absent prompter (no TTY)
  //    is treated as a decline.
  if (typeof prompter !== 'function') return;
  let answer;
  try {
    answer = await prompter({
      prompt:
        'Add the hivemind orchestrator routing block to this project\'s ' +
        'CLAUDE.md? It activates the RESUME-FIRST session contract. [y/N]',
      type: 'string',
    });
  } catch {
    // No TTY / prompter refused → decline, leave CLAUDE.md untouched.
    return;
  }
  const trimmed = typeof answer === 'string' ? answer.trim() : '';
  if (/^y/i.test(trimmed)) {
    writeOrchestratorRouting({ repoRoot });
  }
}

/**
 * Main entrypoint. See file header for branch semantics.
 *
 * @param {object} opts
 * @param {string[]} opts.argv
 * @param {(ctx: {prompt: string, type: string, enum?: string[], error?: string}) => Promise<string>} opts.prompter
 * @param {string} opts.repoRoot
 * @param {() => string} [opts.now]
 * @param {object} [opts.answers] - when truthy, the NON-INTERACTIVE path: the
 *   interactive runQuestionnaire is skipped entirely and the project is
 *   materialized straight from this object. `prompter` is never called. This is
 *   the Bash-tool-compatible mode the /init-project slash command relies on
 *   (TASK-024). The already_initialized guard still short-circuits even with
 *   answers supplied, so a re-run is idempotent (it never clobbers PROJECT.md).
 * @param {object[]} [opts.packDescriptors] - TASK-128: candidate addon-pack
 *   descriptors (src/pack-descriptor.js shape) to resolve via
 *   src/pack-registry.js. TASK-129 — defaults to
 *   src/builtin-packs.js#BUILTIN_PACK_DESCRIPTORS (the design-power FP-1 seed
 *   descriptor), the always-loaded first-party candidate; pass [] explicitly
 *   to opt out of every pack, built-in included. Tests inject a fixture pack
 *   here to exercise the generic pack-hook seam independent of design-power.
 * @param {object} [opts.packModules] - TASK-128: map of descriptor id -> pack
 *   module ({questions?, deriveProjectMd?}), consumed by src/pack-hooks.js.
 *   TASK-129 — defaults to src/builtin-packs.js#BUILTIN_PACK_MODULES,
 *   matching packDescriptors' new default; pass {} explicitly alongside
 *   packDescriptors:[] for a true zero-pack run.
 * @returns {Promise<{state: 'already_initialized'|'forced'|'resumed'|'created', projectMdPath: string, sessionId: string|null}>}
 */
export async function runInit({
  argv,
  prompter,
  repoRoot,
  now = () => new Date().toISOString(),
  answers = null,
  packDescriptors = BUILTIN_PACK_DESCRIPTORS,
  packModules = BUILTIN_PACK_MODULES,
}) {
  const parsed = parseArgs(argv);

  // In non-interactive answers mode, validate the supplied object BEFORE any
  // disk mutation so malformed input errors cleanly instead of writing a
  // PROJECT.md and then failing partway through the backlog seed (TASK-024
  // item 2). The already_initialized branch below never materializes, so it is
  // safe to validate here regardless of which branch we end up taking.
  if (answers) {
    validateSuppliedAnswers(answers);
  }

  const projectMdPath = join(repoRoot, 'PROJECT.md');
  const projectMdExists = existsSync(projectMdPath);

  // ---- Branch 0: --apply-models (short-circuits before all wizard logic) ----
  // Reads agent_models from PROJECT.md and applies to agent frontmatter files.
  // Never calls the prompter. Exits with state 'applied_models' (map present)
  // or 'no_op' (map absent). Unknown extra flags have already been rejected by
  // parseArgs above, so by the time we get here all tokens are valid.
  if (parsed.applyModels) {
    if (!projectMdExists) {
      // eslint-disable-next-line no-console
      console.log('--apply-models: PROJECT.md not found; nothing to apply.');
      return { state: 'no_op', projectMdPath, sessionId: null };
    }
    const { answers: projectAnswers } = await readProjectMd({ repoRoot });
    if (!projectAnswers.agent_models ||
        typeof projectAnswers.agent_models !== 'object' ||
        Object.keys(projectAnswers.agent_models).length === 0) {
      // eslint-disable-next-line no-console
      console.log('--apply-models: no agent_models map in PROJECT.md; nothing to apply.');
      return { state: 'no_op', projectMdPath, sessionId: null };
    }
    const changed = await applyAgentModels({
      repoRoot,
      agentModels: projectAnswers.agent_models,
    });
    // eslint-disable-next-line no-console
    console.log(`--apply-models: updated ${changed.length} file(s): ${changed.join(', ')}`);
    return { state: 'applied_models', projectMdPath, sessionId: null };
  }

  // ---- Branch 0a: --get-wargame-engine / --set-wargame-engine (TASK-240) ----
  // Standalone modes for the orchestrator (and shipped dist/init.cjs users) to
  // read/save the per-project wargaming engine. get prints one JSON line with
  // a distinguishable status (set|unset|invalid|no-project-md); set saves only
  // a valid value and otherwise leaves PROJECT.md untouched (skip / invalid).
  if (parsed.getWargameEngine) {
    const result = await readWargameEngine({ repoRoot });
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(result));
    return { state: 'wargame_engine_read', projectMdPath, sessionId: null, result };
  }
  if (parsed.setWargameEngine !== null) {
    const result = await saveWargameEngine({ repoRoot, value: parsed.setWargameEngine });
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(result));
    return { state: 'wargame_engine_set', projectMdPath, sessionId: null, result };
  }

  // ---- Branch 0a'': --record-spawn <agentId> <ticket> (TASK-228) ----
  if (parsed.recordSpawn !== null) {
    const result = recordSpawnTicket(repoRoot, parsed.recordSpawn.agentId, parsed.recordSpawn.ticket);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ ok: true, ...result }));
    return { state: 'spawn_recorded', projectMdPath, sessionId: null, result };
  }

  // ---- Branch 0a': --wrecker-record <file> (TASK-240 CU4) ----
  // Pure mapping of Wrecker findings -> FINDING-HIGH markers / questions /
  // [WARGAMING] body. Prints one JSON object; writes nothing.
  if (parsed.wreckerRecord !== null) {
    // --ticket (required) reads tasks/<KEY>.json READ-ONLY: its comments (re-opened candidates, WG-1) and its
    // approved cases (acceptance_criteria items starting `CU<n>:`) - never a caller-supplied list.
    const ticketPath = join(repoRoot, 'tasks', `${parsed.ticket}.json`);
    if (!existsSync(ticketPath)) {
      throw new Error(`--ticket ${parsed.ticket}: tasks/${parsed.ticket}.json was not found under ${repoRoot} (run from the project root, or set CLAUDE_PROJECT_DIR)`);
    }
    const tk = JSON.parse(readFileSync(ticketPath, 'utf8'));
    let ticketApproved;
    try { ticketApproved = approvedFromAcceptanceCriteria(tk.acceptance_criteria); } catch (e) { throw new Error(`--ticket ${parsed.ticket}: ${e.message}`); }
    if (ticketApproved.length === 0) {
      throw new Error(`--ticket ${parsed.ticket}: no acceptance_criteria item starts with "CU<n>:" - the approved cases must be on the ticket`);
    }
    const result = buildWreckerRecord(JSON.parse(readFileSync(parsed.wreckerRecord, 'utf8')), { comments: Array.isArray(tk.comments) ? tk.comments : [], ticketApproved });
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(result));
    return { state: 'wrecker_record', projectMdPath, sessionId: null, result };
  }

  // ---- Branch 0b: --apply-workflows (short-circuits before all wizard logic) ----
  // Runs ONLY materializeWorkflows against the target project — no wizard, no
  // PROJECT.md read/write, no session bundle, regardless of init state.
  // Preserves the materializer's never-overwrite contract: existing files in
  // .claude/workflows/ are left untouched; only missing files are added.
  // Works on both already-initialized and not-yet-initialized projects (AC1+AC2).
  if (parsed.applyWorkflows) {
    const { added, skipped } = materializeWorkflows(repoRoot);
    // eslint-disable-next-line no-console
    console.log(
      `--apply-workflows: ${added.length} file(s) added` +
      (added.length > 0 ? ` (${added.join(', ')})` : '') +
      `; ${skipped.length} file(s) already present and skipped` +
      (skipped.length > 0 ? ` (${skipped.join(', ')})` : '') +
      '.',
    );
    return { state: 'applied_workflows', projectMdPath, sessionId: null };
  }

  // ---- Branch 0c: --apply-settings (TASK-009) ----
  // Runs ONLY writeClaudeSettings against the target project — no wizard, no
  // PROJECT.md read/write, no session bundle, regardless of init state.
  // Closes the --apply-workflows short-circuit gap: existing projects initialized
  // before the context-autoflush feature can now get the settings.json wiring
  // without re-running the full intake wizard. Deep-merge and idempotency are
  // handled by writeClaudeSettings (same as the full-init path). Works on both
  // already-initialized and not-yet-initialized projects.
  if (parsed.applySettings) {
    const { wrote } = writeClaudeSettings({ repoRoot });
    // eslint-disable-next-line no-console
    console.log(
      `--apply-settings: .claude/settings.json ${wrote ? 'written' : 'already up-to-date (no write needed)'}.`,
    );
    return { state: 'applied_settings', projectMdPath, sessionId: null };
  }

  // ---- Branch 0d: --apply-permissions (TASK-091) ----
  // Reads dev_stack from PROJECT.md's ## Stack section and applies the
  // generated Bash(...) allowlist to agents/developer.md's tools: frontmatter.
  // Never calls the prompter. Unlike --apply-models (which no-ops when the
  // map is absent, since an absent agent_models means "keep the shipped
  // defaults"), an absent dev_stack does NOT no-op the whole flag: the
  // core git/npm/node/npx scoping is the actual security value this flag
  // delivers, and it must land even when no stack-specific tokens are
  // declared. The ONLY no-op condition is a missing PROJECT.md (nothing to
  // read at all). Exits with state 'applied_permissions' or 'no_op'.
  if (parsed.applyPermissions) {
    if (!projectMdExists) {
      // eslint-disable-next-line no-console
      console.log('--apply-permissions: PROJECT.md not found; nothing to apply.');
      return { state: 'no_op', projectMdPath, sessionId: null };
    }
    const { answers: projectAnswers } = await readProjectMd({ repoRoot });
    const changed = await applyDeveloperPermissions({
      repoRoot,
      devStack: projectAnswers.dev_stack,
    });
    // Review rider (LOW-2): a dangling ": " separator with nothing after it
    // when changed.length is 0 (e.g. an idempotent re-apply, or every target
    // skipped as malformed) reads oddly on a clean terminal — omit the
    // colon-and-list suffix entirely when there is nothing to list.
    // eslint-disable-next-line no-console
    console.log(
      `--apply-permissions: updated ${changed.length} file(s)` +
      (changed.length > 0 ? `: ${changed.join(', ')}` : '.'),
    );
    return { state: 'applied_permissions', projectMdPath, sessionId: null };
  }

  // The CLAUDE.md routing consent is a SEPARATE channel from the intake answers:
  // an explicit signal is either the --claude-md-consent flag or a truthy
  // claude_md_consent key in the supplied answers object.
  const explicitConsent =
    parsed.claudeMdConsent ||
    Boolean(answers && answers.claude_md_consent === true);

  // TASK-046 — skipConfirm: suppress the confirmation gate when in answers-mode
  // (suppliedAnswers → no prompter, no TTY) or when --yes was passed explicitly.
  const skipConfirm = parsed.yes || Boolean(answers);

  // ---- Branch 2: forced (takes precedence over already_initialized) ----
  if (parsed.force) {
    const { sessionId } = await startSession({ repoRoot });
    const wResult = await runWizardAndWriteProjectMd({
      repoRoot, sessionId, prompter, now, suppliedAnswers: answers, skipConfirm,
      packDescriptors, packModules,
    });
    if (wResult && wResult.aborted) {
      // eslint-disable-next-line no-console
      console.log('Init cancelled — no changes written.');
      return { state: 'cancelled', projectMdPath, sessionId };
    }
    await maybeWriteOrchestratorRouting({ repoRoot, prompter, explicitConsent });
    return { state: 'forced', projectMdPath, sessionId };
  }

  // ---- Branch 1: already_initialized ----
  // This guard short-circuits BEFORE any wizard/answers materialization, so a
  // second answers-mode run on an already-initialized project returns
  // already_initialized without re-prompting and without overwriting PROJECT.md
  // (TASK-024 AC3 idempotency). This branch never touches the prompter.
  if (projectMdExists) {
    const { frontmatter } = await readProjectMd({ repoRoot });
    // One-line summary to stdout. Non-emoji marker — see header.
    // eslint-disable-next-line no-console
    console.log(
      `Project already initialized: ${frontmatter.name} ` +
      `(${frontmatter.type}, created ${frontmatter.created_at})`,
    );
    const pointer = readPointer(repoRoot);
    const sessionId = pointer && pointer.active_session_id ? pointer.active_session_id : null;
    return { state: 'already_initialized', projectMdPath, sessionId };
  }

  // ---- Branch 3: resumed ----
  const pointer = readPointer(repoRoot);
  if (pointer && pointer.active_session_id) {
    const candidatePath = intakePath(repoRoot, pointer.active_session_id);
    const partial = tryReadIntake(candidatePath);
    if (partial) {
      const sessionId = pointer.active_session_id;
      const wResult = await runWizardAndWriteProjectMd({
        repoRoot, sessionId, prompter, now, suppliedAnswers: answers, skipConfirm,
        packDescriptors, packModules,
      });
      if (wResult && wResult.aborted) {
        // eslint-disable-next-line no-console
        console.log('Init cancelled — no changes written.');
        return { state: 'cancelled', projectMdPath, sessionId };
      }
      await maybeWriteOrchestratorRouting({ repoRoot, prompter, explicitConsent });
      return { state: 'resumed', projectMdPath, sessionId };
    }
  }

  // ---- Branch 4: created ----
  // The archive prompt is strictly a created-branch concern. forced and
  // already_initialized both imply the project has past-the-archive state on
  // disk; resumed already has a half-answered wizard and replaying the
  // archive prompt mid-resume would be jarring.
  //
  // SKIP the archive prompt entirely in non-interactive answers mode: a slash
  // command / --answers-file caller has no TTY to answer a [Y/n], so prompting
  // would hang (or, with a throwing prompter, crash) the bootstrap. In a fresh
  // target dir countFrameworkHistory is 0 and the prompt no-ops anyway, but
  // guarding here is correct for the general no-TTY case (TASK-024 item 1).
  if (!answers) {
    await maybeArchiveFrameworkHistory({
      repoRoot,
      prompter,
      noArchive: parsed.noArchive,
      now,
    });
  }
  const { sessionId } = await startSession({ repoRoot });
  const wResult = await runWizardAndWriteProjectMd({
    repoRoot, sessionId, prompter, now, suppliedAnswers: answers, skipConfirm,
    packDescriptors, packModules,
  });
  if (wResult && wResult.aborted) {
    // eslint-disable-next-line no-console
    console.log('Init cancelled — no changes written.');
    return { state: 'cancelled', projectMdPath, sessionId };
  }
  await maybeWriteOrchestratorRouting({ repoRoot, prompter, explicitConsent });
  return { state: 'created', projectMdPath, sessionId };
}

/* -------------------------------------------------------------------------- */
/*                                CLI shell                                   */
/* -------------------------------------------------------------------------- */

/**
 * Engine-shape readline prompter for terminal use. Renders the prompt with an
 * `(error)` prefix when the engine signals a validation retry, and appends the
 * enum/multi hint so the user sees the valid choices inline.
 */
function realReadlinePrompter() {
  const rl = createInterface({ input, output });
  return async (ctx) => {
    let text = ctx.prompt;
    if (ctx.type === 'enum' && Array.isArray(ctx.enum)) {
      text += ` (${ctx.enum.join(' | ')})`;
    } else if (ctx.type === 'multi' && Array.isArray(ctx.enum)) {
      text += ` (comma-separated from: ${ctx.enum.join(', ')})`;
    }
    if (ctx.error) {
      text = `(${ctx.error}) ${text}`;
    }
    return rl.question(`${text} `);
  };
}

// States that print their own summary line inside runInit and need no further
// output from printFriendlyOutcome.  Add any future apply-* state here so the
// false-epilogue defect (TASK-040, TASK-044) can never silently recur.
const SELF_SUMMARIZING_STATES = new Set([
  'already_initialized',
  'applied_workflows',
  'applied_models',
  'applied_settings',
  'applied_permissions',
  'wargame_engine_read',
  'wargame_engine_set',
  'wrecker_record',
  'spawn_recorded',
  'no_op',
  'cancelled',
]);

function printFriendlyOutcome({ state, projectMdPath, sessionId }) {
  if (SELF_SUMMARIZING_STATES.has(state)) {
    // Summary already printed inside runInit's detection branch (or inline for
    // 'cancelled').  No further output needed.
    return;
  }
  // eslint-disable-next-line no-console
  console.log(`* PROJECT.md written to ${projectMdPath}`);
  // eslint-disable-next-line no-console
  console.log(`* Session bundle: state/sessions/${sessionId}/`);
  // eslint-disable-next-line no-console
  console.log('Next step: start a chat with the orchestrator and ask it to plan the first phase.');
}

function printFriendlyError(err) {
  // eslint-disable-next-line no-console
  console.error(`Error: ${err.message}`);
  process.exit(1);
}

/**
 * Read + JSON.parse the --answers-file path into the flat {questionId: value}
 * answers object. A missing/unreadable file or invalid JSON throws an Error
 * with a friendly, path-naming message so the entry runner's
 * .catch(printFriendlyError) prints a clean one-liner (exit 1) instead of an
 * unhandled stacktrace (TASK-024 item 3).
 */
function loadAnswersFile(path) {
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (err) {
    throw new Error(`could not read --answers-file ${path}: ${err.message}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`--answers-file ${path} is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`--answers-file ${path} must contain a JSON object of answers`);
  }
  return parsed;
}

// Only fire the top-level runner when invoked as the entry script (not on
// import from tests). Two forms must be supported:
//   - dev/test ESM (`node bin/init.js`): import.meta.url is the file URL, so
//     compare it to argv[1] normalized via pathToFileURL.
//   - the shipped esbuild CJS bundle (`node dist/init.cjs`): esbuild empties
//     import.meta.url under the cjs format, so fall back to the canonical
//     `require.main === module` main-module check (TASK-023).
// When imported (vitest), import.meta.url is truthy but != argv[1] ⇒ false; when
// the bundle is require()'d rather than run, require.main != module ⇒ false.
const __isEntryScript = import.meta.url
  ? Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href
  : (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module);
if (__isEntryScript) {
  // Wrap in Promise.resolve().then(...) so a synchronous throw from argv
  // parsing or answers-file loading routes through printFriendlyError (a clean
  // exit-1 message) rather than crashing with an unhandled stacktrace.
  Promise.resolve()
    .then(() => {
      const argv = process.argv.slice(2);
      const parsed = parseArgs(argv);
      const answers = parsed.answersFile ? loadAnswersFile(parsed.answersFile) : null;
      // In --answers-file mode no prompter is ever called, so we do NOT open a
      // readline interface (it would otherwise hold the process open with no
      // TTY). The interactive path keeps the real readline prompter.
      // TASK-240: the get/set-wargame-engine modes never prompt either, and an
      // open readline would hold the process (and the orchestrator's Bash call) open.
      const noPrompt = parsed.answersFile || parsed.getWargameEngine || parsed.setWargameEngine !== null || parsed.wreckerRecord !== null || parsed.recordSpawn !== null;
      const prompter = noPrompt ? null : realReadlinePrompter();
      return runInit({
        argv,
        prompter,
        repoRoot: resolveRepoRoot(process.env, process.cwd()),
        answers,
      });
    })
    .then(printFriendlyOutcome)
    .catch(printFriendlyError);
}
