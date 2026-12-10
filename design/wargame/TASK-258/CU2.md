---
# approved: CU2: en otro proyecto con el plugin instalado, tras claude plugin update (incluida la actualización desde 0.23.0), hivemind-tasks conecta y sus tools funcionan.
id: CU2
name: Consumer project keeps a working hivemind-tasks after claude plugin update
actor: Consumer
level: user_goal
scope: a project other than the framework repo, with the hivemind plugin installed
spec_version: CU2-v1
trigger: "The consumer runs claude plugin update for the hivemind plugin"
preconditions:
  - the hivemind plugin is installed in the project
  - the new plugin version declares hivemind-tasks inline in .claude-plugin/plugin.json

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  installed_version: older
  updated: false
  session_restarted: false
  server_connected: false
  tools_work: false

success_postcondition:
  all:
    - { op: eq, path: updated, value: true }
    - { op: eq, path: server_connected, value: true }
    - { op: eq, path: tools_work, value: true }
failure_postcondition:
  any:
    - { op: eq, path: server_connected, value: false }
    - { op: eq, path: tools_work, value: false }

referenced_states:
  - installed_version
  - updated
  - session_restarted
  - server_connected

injects:
  - name: session_not_restarted_after_update
    family: session
    applies_when: { op: eq, path: updated, value: true }
    effect: { session_restarted: false }
---

## Main flow

1. [run_plugin_update] Consumer: runs claude plugin update for hivemind → the new version is installed.
   - effect: { updated: true, installed_version: new }
   - goto: 2
2. [restart_session] Consumer: starts a new Claude Code session in the project → hivemind-tasks, declared in the plugin's plugin.json, connects.
   - requires: { op: eq, path: updated, value: true }
   - effect: { session_restarted: true, server_connected: true }
   - goto: 3
3. [call_hivemind_tasks_tool] Consumer: calls a hivemind-tasks tool (for example list_todos) → the tool answers.
   - requires: { all: [ { op: eq, path: session_restarted, value: true }, { op: eq, path: server_connected, value: true } ] }
   - effect: { tools_work: true }
   - goto: end_success

## Alternate flows

- 1a. condition: the installed version is 0.23.0 (the one that still shipped the root .mcp.json)
  - anchor: 1
  - applies_when: { op: eq, path: installed_version, value: older }
  - 1a1. [update_from_0_23_0] Consumer: runs claude plugin update from 0.23.0 → the new version is installed, without the root .mcp.json.
    - effect: { updated: true, installed_version: new }
    - goto: 2
