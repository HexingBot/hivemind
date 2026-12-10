---
# approved: CU1: en el repo del framework, /mcp muestra exactamente un hivemind-tasks, el del plugin, conectado.
id: CU1
name: Framework repo shows one plugin hivemind-tasks in /mcp
actor: Maintainer
level: user_goal
scope: hivemind framework repo (repo root is also the plugin root), Claude Code with the hivemind plugin installed
spec_version: CU1-v1
trigger: "The maintainer opens Claude Code in the framework repo and runs /mcp"
preconditions:
  - the hivemind plugin is installed and enabled
  - the change of TASK-258 is in the repo (server declared inline in .claude-plugin/plugin.json, no root .mcp.json)

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  session_started: false
  root_mcp_json_present: false
  plugin_server_listed: false
  plugin_server_connected: false
  project_server_listed: false
  mcp_list_shown: false

success_postcondition:
  all:
    - { op: eq, path: mcp_list_shown, value: true }
    - { op: eq, path: plugin_server_listed, value: true }
    - { op: eq, path: plugin_server_connected, value: true }
    - { op: eq, path: project_server_listed, value: false }
failure_postcondition:
  any:
    - { op: eq, path: project_server_listed, value: true }
    - { op: eq, path: plugin_server_connected, value: false }

referenced_states:
  - session_started
  - root_mcp_json_present

injects:
  # A root .mcp.json reappears in the repo (stale checkout, someone re-adds it).
  - name: root_mcp_json_reintroduced
    family: config
    applies_when: { op: eq, path: session_started, value: false }
    effect: { root_mcp_json_present: true }
---

## Main flow

1. [start_session_in_framework_repo] Maintainer: starts Claude Code in the framework repo → Claude Code loads the plugin's mcpServers from .claude-plugin/plugin.json and finds no project-scope .mcp.json at the repo root.
   - requires: { op: eq, path: root_mcp_json_present, value: false }
   - effect: { session_started: true, plugin_server_listed: true, plugin_server_connected: true, project_server_listed: false }
   - goto: 2
2. [run_mcp] Maintainer: runs /mcp → the list shows exactly one hivemind-tasks, the plugin one, connected.
   - requires: { op: eq, path: session_started, value: true }
   - effect: { mcp_list_shown: true }
   - goto: end_success
