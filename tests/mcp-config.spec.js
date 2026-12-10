// tests/mcp-config.spec.js
// TASK-026 — Plugin chain P6: MCP task-store server registration (AC1 + AC2).
// TASK-258 — registration moved INLINE into .claude-plugin/plugin.json.
//
// Authoritative design: the `mcp-server` skill's
// references/esbuild-and-mcp-json.md (the interpolation rules) and
// SKILL.md workflow step 6, plus tasks/TASK-020.research.md §E.
//
// REGISTRATION LOCATION (TASK-258): the `mcpServers` OBJECT inside
// .claude-plugin/plugin.json — NOT a repo-root .mcp.json. The framework repo is
// also the plugin root, so Claude Code reads a root .mcp.json a second time as a
// PROJECT-scope config, where ${CLAUDE_PLUGIN_ROOT} is undefined: a second,
// permanently broken hivemind-tasks entry in /mcp. The `args` point at the
// BUNDLED dist/mcp-server.cjs (NOT src/), because a git-URL plugin install runs
// no npm install and ESM imports ignore NODE_PATH — esbuild inlines the SDK into
// the .cjs (P3 bundling decision).

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { REPO_ROOT } from './helpers/repoRoot.js';

const ROOT_MCP_JSON = join(REPO_ROOT, '.mcp.json');
const PLUGIN_JSON = join(REPO_ROOT, '.claude-plugin', 'plugin.json');

const SERVER_NAME = 'hivemind-tasks';

function readJson(path) {
  expect(existsSync(path), `${path} must exist`).toBe(true);
  return JSON.parse(readFileSync(path, 'utf8'));
}

// The server map from the inline plugin.json declaration. CU4: a missing or
// mis-shaped declaration fails here naming the missing setting.
function pluginMcpServers() {
  const manifest = readJson(PLUGIN_JSON);
  const m = manifest.mcpServers;
  expect(
    m && typeof m === 'object' && !Array.isArray(m),
    'plugin.json must declare "mcpServers" as an inline object (missing setting: mcpServers)',
  ).toBe(true);
  return m;
}

// ===========================================================================
// AC2 — plugin.json declares the server inline; no root .mcp.json exists.
// ===========================================================================
describe('AC2 — plugin.json registers the task-store MCP server inline', () => {
  it('no_repo_root_dot_mcp_json_exists', () => {
    // Harm prevented: a root .mcp.json is re-read as a project-scope config where
    // plugin variables are undefined -> a second, broken hivemind-tasks in /mcp.
    expect(
      existsSync(ROOT_MCP_JSON),
      '<REPO_ROOT>/.mcp.json must NOT exist (the plugin declares its server inline in plugin.json)',
    ).toBe(false);
  });

  it('plugin_json_declares_exactly_one_stdio_server', () => {
    const names = Object.keys(pluginMcpServers());
    expect(names.length, 'exactly one MCP server must be declared').toBe(1);
    expect(names[0]).toBe(SERVER_NAME);
  });

  it('the_server_is_a_node_stdio_invocation_of_the_bundled_cjs', () => {
    const srv = pluginMcpServers()[SERVER_NAME];
    expect(srv, 'the named server entry must exist (missing setting: mcpServers.hivemind-tasks)').toBeTruthy();
    expect(srv.command).toBe('node');
    expect(Array.isArray(srv.args), 'args must be an array').toBe(true);
    const argsBlob = srv.args.join(' ');
    expect(
      argsBlob.includes('${CLAUDE_PLUGIN_ROOT}'),
      'args must locate the bundle via ${CLAUDE_PLUGIN_ROOT}',
    ).toBe(true);
    expect(
      argsBlob.includes('dist/mcp-server.cjs'),
      'args must point at the bundled dist/mcp-server.cjs (NOT src/mcp-server.js)',
    ).toBe(true);
    expect(
      /src[/\\]mcp-server\.js/.test(argsBlob),
      'args must NOT point at the unbundled src/mcp-server.js',
    ).toBe(false);
  });

  it('the_server_env_passes_CLAUDE_PROJECT_DIR_through_for_repoRoot_binding', () => {
    const srv = pluginMcpServers()[SERVER_NAME];
    expect(srv.env && typeof srv.env === 'object', 'server must declare an env block').toBe(true);
    expect(srv.env.CLAUDE_PROJECT_DIR).toBe('${CLAUDE_PROJECT_DIR}');
  });

  it('the_server_does_NOT_reintroduce_NODE_PATH', () => {
    const env = pluginMcpServers()[SERVER_NAME].env || {};
    expect(Object.prototype.hasOwnProperty.call(env, 'NODE_PATH')).toBe(false);
  });
});

// ===========================================================================
// AC2 (live registration) — MANUAL CLI SENSOR.
// Mirrors the it.skip manifesto pattern in tests/plugin-scaffold.spec.js and
// tests/init-command.spec.js. `claude plugin install/details` mutate the user's
// real plugin config and spawn the MCP subprocess — slow/flaky under vitest, so
// this is a hand-run sensor the impl phase + Reviewer execute and paste into the
// ticket close.
//
//   # Build the bundle first so dist/mcp-server.cjs exists:
//   node scripts/build-plugin.mjs
//
//   # Bundle smoke test — should print the stderr banner and wait on stdin
//   # (Ctrl-C to stop). A crash on start is a bundling miss (externals / dynamic
//   # require), NOT a logic bug:
//   node dist/mcp-server.cjs
//
//   # Install from the same-repo local marketplace and confirm registration:
//   claude plugin marketplace add C:\Users\srpar\OneDrive\Documents\hivemind
//   claude plugin install hivemind@hivemind-marketplace
//   claude plugin details hivemind
//     # EXPECT: "MCP servers (1)" listing hivemind-tasks, with NO
//     #         startup error in the details output.
//
//   # Leave no residue:
//   claude plugin uninstall hivemind
//   claude plugin marketplace remove hivemind-marketplace
// ===========================================================================
describe('AC2 — claude plugin details shows MCP servers (1) (MANUAL sensor)', () => {
  it.skip('install_then_details_shows_one_mcp_server_no_startup_error_run_by_hand', () => {
    // Deliberately not automated. See the command manifesto in the comment block
    // immediately above this describe(). The reviewer executes it on Windows /
    // PowerShell and pastes the observed "MCP servers (1)" inventory line.
  });
});
