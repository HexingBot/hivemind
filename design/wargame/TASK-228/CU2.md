---
# approved: CU2: spawn por TASK-X mientras active_task es TASK-Y: el registro dice TASK-X.
# TASK-228 wargaming (Wrecker). Derived from the approved case text, not from the code.
# The pair is recorded after the spawn as in CU1 (the mechanism the ticket's approved decision D1 names).
id: CU2
name: Spawn for TASK-X while active_task is TASK-Y gives a record that says TASK-X
actor: Orchestrator
level: user_goal
scope: hivemind SubagentStop hook (src/subagent-log.js) and node bin/init.js --record-spawn
spec_version: CU2-v1
trigger: "The Orchestrator spawns a subagent for TASK-X while the bundle's active_task is TASK-Y"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  active_task: TASK-Y
  spawned: false
  pair_recorded: false
  subagent_stopped: false
  record_ticket: none

success_postcondition:
  all:
    - { op: eq, path: active_task, value: TASK-Y }
    - { op: eq, path: record_ticket, value: TASK-X }
failure_postcondition:
  all:
    - { op: eq, path: record_ticket, value: none }

referenced_states:
  - active_task
  - spawned
  - pair_recorded
  - subagent_stopped
---

## Main flow

1. [spawn_for_task_x_while_y_active] Orchestrator: with active_task TASK-Y, spawns a subagent for TASK-X → the Agent tool returns its agentId.
   - requires: { op: eq, path: active_task, value: TASK-Y }
   - effect: { spawned: true }
   - goto: 2
2. [record_spawn_pair] Orchestrator: runs node bin/init.js --record-spawn <agentId> TASK-X → the pair agentId → TASK-X is stored.
   - requires: { op: eq, path: spawned, value: true }
   - effect: { pair_recorded: true }
   - goto: 3
3. [subagent_stops] Orchestrator: the subagent finishes while active_task is still TASK-Y → the SubagentStop hook runs.
   - requires: { all: [ { op: eq, path: pair_recorded, value: true }, { op: eq, path: active_task, value: TASK-Y } ] }
   - effect: { subagent_stopped: true }
   - goto: 4
4. [read_stop_record] Orchestrator: reads the hook's record → it says TASK-X, not TASK-Y.
   - requires: { op: eq, path: subagent_stopped, value: true }
   - effect: { record_ticket: TASK-X }
   - goto: end_success

## Alternate flows

## Exception flows
