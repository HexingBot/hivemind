---
# approved: CU4: stop sin par registrado: se usa active_task con ticket_source "active_task-at-stop"; nunca se infiere por tiempo.
# TASK-228 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: A stop with no recorded pair uses active_task with ticket_source active_task-at-stop, never a time inference
actor: Orchestrator
level: user_goal
scope: hivemind SubagentStop hook (src/subagent-log.js)
spec_version: CU4-v1
trigger: "A subagent whose agentId was never recorded with --record-spawn finishes its turn"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  pair_recorded: false
  active_task: TASK-Y
  subagent_stopped: false
  record_ticket: none
  record_source: none
  inferred_by_time: false

success_postcondition:
  all:
    - { op: eq, path: record_ticket, value: TASK-Y }
    - { op: eq, path: record_source, value: active_task-at-stop }
    - { op: eq, path: inferred_by_time, value: false }
failure_postcondition:
  all:
    - { op: eq, path: record_ticket, value: none }

referenced_states:
  - pair_recorded
  - active_task
  - subagent_stopped
---

## Main flow

1. [subagent_stops_without_pair] Orchestrator: a subagent with no recorded pair finishes → the SubagentStop hook runs and finds no pair for its agent_id.
   - requires: { op: eq, path: pair_recorded, value: false }
   - effect: { subagent_stopped: true }
   - goto: 2
2. [read_fallback_record] Orchestrator: reads the hook's record → it carries the bundle's active_task with ticket_source "active_task-at-stop", and nothing was inferred from timing.
   - requires: { all: [ { op: eq, path: subagent_stopped, value: true }, { op: eq, path: active_task, value: TASK-Y } ] }
   - effect: { record_ticket: TASK-Y, record_source: active_task-at-stop }
   - goto: end_success

## Alternate flows

## Exception flows
