---
# approved: CU3: el mismo agent_id con varios turnos: todos sus registros dicen TASK-X.
# TASK-228 wargaming (Wrecker). Derived from the approved case text, not from the code.
# Modelled with two turns of the same agent_id whose pair agentId -> TASK-X was recorded at spawn.
id: CU3
name: The same agent_id over several turns gives records that all say TASK-X
actor: Orchestrator
level: user_goal
scope: hivemind SubagentStop hook (src/subagent-log.js)
spec_version: CU3-v1
trigger: "A subagent spawned for TASK-X, with its pair recorded, is continued for a second turn"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  pair_recorded: true
  turns_stopped: 0
  records_task_x: 0
  done_reading: false

success_postcondition:
  all:
    - { op: eq, path: done_reading, value: true }
    - { op: eq, path: turns_stopped, value: 2 }
    - { op: eq, path: records_task_x, value: 2 }
failure_postcondition:
  all:
    - { op: eq, path: done_reading, value: false }

referenced_states:
  - pair_recorded
  - turns_stopped
---

## Main flow

1. [first_turn_stops] Orchestrator: the subagent's first turn ends → the hook writes a record that says TASK-X.
   - requires: { all: [ { op: eq, path: pair_recorded, value: true }, { op: eq, path: turns_stopped, value: 0 } ] }
   - effect: { turns_stopped: 1, records_task_x: 1 }
   - goto: 2
2. [second_turn_stops] Orchestrator: continues the same agent_id and its second turn ends → the hook writes another record that says TASK-X.
   - requires: { all: [ { op: eq, path: pair_recorded, value: true }, { op: eq, path: turns_stopped, value: 1 } ] }
   - effect: { turns_stopped: 2, records_task_x: 2 }
   - goto: 3
3. [read_all_records] Orchestrator: reads every record of that agent_id → all of them say TASK-X.
   - requires: { op: eq, path: turns_stopped, value: 2 }
   - effect: { done_reading: true }
   - goto: end_success

## Alternate flows

## Exception flows
