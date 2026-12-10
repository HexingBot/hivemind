---
# approved: CU1: el Orchestrator spawnea por TASK-X y registra el par agentId → TASK-X con el CLI; el registro del stop dice ticket TASK-X con origen spawn.
# TASK-228 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: Spawn for TASK-X with the pair recorded gives a stop record with ticket TASK-X and source spawn
actor: Orchestrator
level: user_goal
scope: hivemind SubagentStop hook (src/subagent-log.js) and node bin/init.js --record-spawn
spec_version: CU1-v1
trigger: "The Orchestrator spawns a subagent for TASK-X"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  spawned: false
  pair_recorded: false
  subagent_stopped: false
  record_ticket: none
  record_source: none

success_postcondition:
  all:
    - { op: eq, path: record_ticket, value: TASK-X }
    - { op: eq, path: record_source, value: spawn }
failure_postcondition:
  all:
    - { op: eq, path: record_ticket, value: none }

referenced_states:
  - spawned
  - pair_recorded
  - subagent_stopped
---

## Main flow

1. [spawn_for_task_x] Orchestrator: spawns a subagent for TASK-X → the Agent tool returns its agentId.
   - effect: { spawned: true }
   - goto: 2
2. [record_spawn_pair] Orchestrator: runs node bin/init.js --record-spawn <agentId> TASK-X → the pair agentId → TASK-X is stored.
   - requires: { op: eq, path: spawned, value: true }
   - effect: { pair_recorded: true }
   - goto: 3
3. [subagent_stops] Orchestrator: the subagent finishes its turn → the SubagentStop hook runs.
   - requires: { op: eq, path: pair_recorded, value: true }
   - effect: { subagent_stopped: true }
   - goto: 4
4. [read_stop_record] Orchestrator: reads the hook's record → it says ticket TASK-X with ticket_source spawn.
   - requires: { all: [ { op: eq, path: subagent_stopped, value: true }, { op: eq, path: pair_recorded, value: true } ] }
   - effect: { record_ticket: TASK-X, record_source: spawn }
   - goto: end_success

## Alternate flows

## Exception flows
