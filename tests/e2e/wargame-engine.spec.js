// TASK-240 CU1 — per-project wargame_engine setting (init question, save, read).
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PROD } from '../helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from '../helpers/tmpRepo.js';
import { makeScriptedPrompter, webSaasAnswers } from '../helpers/scripted-prompter.js';

afterAll(cleanupAll);

const FM = '---\nname: demo\ntype: cli-tool\ncreated_at: 2026-01-01T00:00:00Z\nschema_version: 1\n---\n\n# demo\n\n## Description\nhi\n';
const mod = () => import('../../src/wargame-engine.js');

describe('TASK-240 CU1 — wargame_engine', () => {
  // Harm: a skipped or invalid answer silently persisting would make a choice the human never made.
  it('save_only_writes_valid_values_and_leaves_PROJECT_md_untouched_otherwise', async () => {
    const { saveWargameEngine } = await mod();
    const dir = makeTmpDir('wge-save');
    const p = join(dir, 'PROJECT.md');
    writeFileSync(p, FM);
    for (const v of ['', undefined, null, 'banana', 'wrecker, hivemind']) {
      const r = await saveWargameEngine({ repoRoot: dir, value: v });
      expect(r.saved).toBe(false);
      expect(readFileSync(p, 'utf8')).toBe(FM);
    }
    expect(await saveWargameEngine({ repoRoot: dir, value: 'Wrecker' })).toEqual({ saved: true, engine: 'wrecker' });
    // Surgical: exactly one line added to the frontmatter, nothing else changed.
    expect(readFileSync(p, 'utf8')).toBe(FM.replace('schema_version: 1\n', 'schema_version: 1\nwargame_engine: wrecker\n'));
    await saveWargameEngine({ repoRoot: dir, value: 'hivemind' });
    expect(readFileSync(p, 'utf8')).toBe(FM.replace('schema_version: 1\n', 'schema_version: 1\nwargame_engine: hivemind\n'));
  });

  // Harm: an absent key reported as a plain 'set' hides that it is the fallback; an invalid value turned into a pick is a silent choice.
  it('read_distinguishes_default_invalid_set_and_no_project', async () => {
    const { readWargameEngine } = await mod();
    const dir = makeTmpDir('wge-read');
    expect(await readWargameEngine({ repoRoot: dir })).toEqual({ status: 'no-project-md' });
    const p = join(dir, 'PROJECT.md');
    writeFileSync(p, FM);
    expect(await readWargameEngine({ repoRoot: dir })).toEqual({ status: 'default', engine: 'wrecker' });
    writeFileSync(p, FM.replace('schema_version: 1\n', 'schema_version: 1\nwargame_engine: bogus\n'));
    expect(await readWargameEngine({ repoRoot: dir })).toEqual({ status: 'invalid', raw: 'bogus' });
    writeFileSync(p, FM.replace('schema_version: 1\n', 'schema_version: 1\nwargame_engine: hivemind\n'));
    expect(await readWargameEngine({ repoRoot: dir })).toEqual({ status: 'set', engine: 'hivemind' });
  });

  // Harm: a new project with no engine line (or a dropped valid answer) leaves the engine implicit instead of wrecker.
  it('init_saves_a_valid_answer_and_defaults_to_wrecker_when_skipped_or_invalid', async () => {
    const { runInit } = await import(PROD.init);
    const { readWargameEngine } = await mod();
    const run = async (answer) => {
      const dir = makeTmpDir('wge-init');
      await runInit({
        argv: [], repoRoot: dir, now: () => '2026-05-26T12:00:00Z', hostname: 'h',
        prompter: makeScriptedPrompter(webSaasAnswers({ wargame_engine: answer })),
      });
      return readWargameEngine({ repoRoot: dir });
    };
    expect(await run('wrecker')).toEqual({ status: 'set', engine: 'wrecker' });
    expect(await run('hivemind')).toEqual({ status: 'set', engine: 'hivemind' });
    expect(await run('')).toEqual({ status: 'set', engine: 'wrecker' }); // TASK-259 CU4: intake writes wrecker
    expect(await run('nope')).toEqual({ status: 'set', engine: 'wrecker' });
  });

  // Harm: a natural hand edit (quoted/capitalised) read as invalid makes the orchestrator re-ask a setting the human already chose;
  // a bad value read as set would silently pick an engine. Also: --set with no value must fail, not silently no-op.
  it('CU3_hand_edit_is_normalized_on_read_and_set_without_value_is_a_parse_error', async () => {
    const { readWargameEngine, saveWargameEngine } = await mod();
    const { runInit } = await import(PROD.init);
    const dir = makeTmpDir('wge-cu3');
    const p = join(dir, 'PROJECT.md');
    const NL = String.fromCharCode(10);
    const withLine = (v) => FM.replace(`schema_version: 1${NL}`, `schema_version: 1${NL}wargame_engine: ${v}${NL}`);
    for (const [v, want] of [['"wrecker"', 'wrecker'], ["'Hivemind'", 'hivemind'], ['Wrecker', 'wrecker']]) {
      writeFileSync(p, withLine(v));
      expect(await readWargameEngine({ repoRoot: dir })).toEqual({ status: 'set', engine: want });
    }
    for (const v of ['banana', `"wrecker'`, '""']) {
      writeFileSync(p, withLine(v));
      expect((await readWargameEngine({ repoRoot: dir })).status).toBe('invalid');
    }
    writeFileSync(p, withLine('"wrecker"'));
    await saveWargameEngine({ repoRoot: dir, value: 'hivemind' });
    expect(readFileSync(p, 'utf8')).toBe(withLine('hivemind'));
    for (const argv of [['--set-wargame-engine'], ['--set-wargame-engine', '--yes']]) {
      await expect(runInit({ argv, repoRoot: dir, prompter: () => { throw new Error('asked'); } }))
        .rejects.toThrow(/--set-wargame-engine requires a value/);
    }
    expect(readFileSync(p, 'utf8')).toBe(withLine('hivemind'));
    // WG-2 (replays probes/projmd/dup): two disagreeing wargame_engine lines must never read as `set`, and saving leaves exactly one.
    // Harm: set saying "hivemind" while get says "wrecker" runs the wrong engine with no warning.
    const dup = FM.replace(`schema_version: 1${NL}`, `schema_version: 1${NL}wargame_engine: hivemind${NL}wargame_engine: wrecker${NL}`);
    writeFileSync(p, dup);
    expect((await readWargameEngine({ repoRoot: dir })).status).toBe('invalid');
    await runInit({ argv: ['--set-wargame-engine', 'hivemind'], repoRoot: dir, prompter: () => { throw new Error('asked'); } });
    expect(readFileSync(p, 'utf8')).toBe(withLine('hivemind'));
    expect(await readWargameEngine({ repoRoot: dir })).toEqual({ status: 'set', engine: 'hivemind' });
    // mixed EOL: only the touched line's EOL changes, body EOLs stay byte-identical.
    // Harm: rewriting every EOL on a one-line setting change dirties the whole PROJECT.md diff.
    const CR = String.fromCharCode(13);
    const mixed = `${withLine('wrecker')}${CR}${NL}tail${CR}${NL}`;
    writeFileSync(p, mixed);
    await saveWargameEngine({ repoRoot: dir, value: 'hivemind' });
    expect(readFileSync(p, 'utf8')).toBe(mixed.replace('wargame_engine: wrecker', 'wargame_engine: hivemind'));
    // Harm: get+set together would silently pick one and report it as the other (the engine the human asked for is not the one saved).
    await expect(runInit({ argv: ['--get-wargame-engine', '--set-wargame-engine', 'hivemind'], repoRoot: dir, prompter: () => { throw new Error('asked'); } }))
      .rejects.toThrow(/cannot be combined/);
  });

  // TASK-259 CU1/CU3. Harm: the CLI reporting an absent key as plain 'set' (indistinguishable from a choice), or an invalid value as the default (a silent pick), skips or hides the question.
  it('cli_get_reports_default_for_absent_key_and_invalid_stays_invalid', async () => {
    const { runInit } = await import(PROD.init);
    const dir = makeTmpDir('wge-cli');
    const p = join(dir, 'PROJECT.md');
    writeFileSync(p, FM);
    const out = await runInit({ argv: ['--get-wargame-engine'], repoRoot: dir, prompter: () => { throw new Error('asked'); } });
    expect(out.result).toEqual({ status: 'default', engine: 'wrecker' });
    writeFileSync(p, FM.replace('schema_version: 1\n', 'schema_version: 1\nwargame_engine: bogus\n'));
    const bad = await runInit({ argv: ['--get-wargame-engine'], repoRoot: dir, prompter: () => { throw new Error('asked'); } });
    expect(bad.result).toEqual({ status: 'invalid', raw: 'bogus' });
    // an empty `wargame_engine:` value is invalid too (asks), never the silent default
    writeFileSync(p, FM.replace('schema_version: 1\n', 'schema_version: 1\nwargame_engine:\n'));
    const empty = await runInit({ argv: ['--get-wargame-engine'], repoRoot: dir, prompter: () => { throw new Error('asked'); } });
    expect(empty.result.status).toBe('invalid');
  });

  // TASK-259 CU5. Harm: an Orchestrator facing a disconnected Wrecker finds no install steps, or reads a stale "ask when unset" rule.
  it('docs_state_wrecker_default_and_install_commands', () => {
    const root = join(import.meta.dirname, '..', '..');
    for (const f of ['CLAUDE.md', 'skills/orchestrator-routing/SKILL.md', '.claude/skills/orchestrator-routing/SKILL.md']) {
      const s = readFileSync(join(root, f), 'utf8');
      expect(s, f).toContain('/plugin marketplace add lordiwa/wrecker');
      expect(s, f).toContain('/plugin install wrecker@wrecker-marketplace');
      expect(s, f).toContain('status: default');
      expect(s, f).not.toContain('status: unset');
      expect(s, f).toContain('verify with `/mcp`');
      expect(s, f).toContain('only if the human chooses it');
      expect(s, f).not.toContain('hivemind (default)');
    }
  });
});
