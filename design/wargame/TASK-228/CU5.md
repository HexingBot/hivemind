---
# approved: CU5: archivo de pares ausente o corrupto: el hook escribe el registro con el fallback y sale 0.
# TASK-228 wargaming (Wrecker). Derived from the approved case text, not from the code.
# The two conditions the case names (absent, corrupt) are the main flow and one alternate flow.
id: CU5
name: A missing or corrupt pairs file makes the hook write the fallback record and exit 0
actor: Orchestrator
level: user_goal
scope: hivemind SubagentStop hook (src/subagent-log.js), state/sessions/<id>/spawn-tickets.json
spec_version: CU5-v1
trigger: "A subagent finishes while the pairs file is missing or corrupt"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  pairs_file: absent
  hook_ran: false
  record_written: false
  record_source: none
  hook_exit: none

success_postcondition:
  all:
    - { op: eq, path: record_written, value: true }
    - { op: eq, path: record_source, value: active_task-at-stop }
    - { op: eq, path: hook_exit, value: 0 }
failure_postcondition:
  all:
    - { op: eq, path: record_written, value: false }

referenced_states:
  - pairs_file
  - hook_ran
---

## Main flow

1. [stop_with_pairs_file_absent] Orchestrator: a subagent finishes while spawn-tickets.json does not exist → the SubagentStop hook runs.
   - requires: { op: eq, path: pairs_file, value: absent }
   - effect: { hook_ran: true }
   - goto: 2
2. [read_hook_result] Orchestrator: reads the hook's record and exit code → the record was written with the fallback (ticket_source "active_task-at-stop") and the hook exited 0.
   - requires: { op: eq, path: hook_ran, value: true }
   - effect: { record_written: true, record_source: active_task-at-stop, hook_exit: 0 }
   - goto: end_success

## Alternate flows

- 1a. condition: the pairs file exists but is corrupt
  - anchor: 1
  - 1a1. [corrupt_pairs_file] Orchestrator: spawn-tickets.json is present with corrupt content.
    - requires: { op: eq, path: pairs_file, value: absent }
    - effect: { pairs_file: corrupt }
    - goto: 1a2
  - 1a2. [stop_with_pairs_file_corrupt] Orchestrator: a subagent finishes while spawn-tickets.json is corrupt → the SubagentStop hook runs.
    - requires: { op: eq, path: pairs_file, value: corrupt }
    - effect: { hook_ran: true }
    - goto: 2

## Exception flows
