---
# approved: CU1: se reproduce o se descarta con evidencia: corriendo el spec de escritores concurrentes con contención (paralelo o un loop de N procesos) en esta máquina, se mide cuántas veces aparece EPERM crudo y en qué llamada del task-store (lock, rename atómico o unlink).
# TASK-262 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: Concurrent-writer EPERM is reproduced or ruled out with a measured count and the failing task-store call
actor: Orchestrator
level: user_goal
scope: hivemind src/task-store.js concurrent writers (lock, atomic rename, unlink) on this machine
spec_version: CU1-v1
trigger: "The concurrent-writer spec is run under contention (parallel or a loop of N processes) on this machine"
preconditions:
  - the concurrent-writer spec exists

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  run_done: false
  eperm_counted: false
  eperm_seen: unknown
  call_named: false
  outcome: none

success_postcondition:
  all:
    - { op: eq, path: run_done, value: true }
    - { op: eq, path: eperm_counted, value: true }
    - any:
        - all:
            - { op: eq, path: outcome, value: reproduced }
            - { op: eq, path: eperm_seen, value: true }
            - { op: eq, path: call_named, value: true }
        - all:
            - { op: eq, path: outcome, value: ruled_out }
            - { op: eq, path: eperm_seen, value: false }
failure_postcondition:
  any:
    - { op: eq, path: outcome, value: none }
    - { op: eq, path: eperm_counted, value: false }

referenced_states:
  - run_done
  - eperm_seen
---

## Main flow

1. [run_concurrent_spec_under_contention] Orchestrator: runs the concurrent-writer spec with contention (parallel or a loop of N processes) on this machine → the raw EPERM occurrences are counted.
   - effect: { run_done: true, eperm_counted: true }
   - goto: 2
2. [report_reproduced_with_call] Orchestrator: raw EPERM appeared → reports how many times and in which task-store call (lock, atomic rename or unlink); the defect is reproduced.
   - requires: { all: [ { op: eq, path: run_done, value: true }, { op: eq, path: eperm_seen, value: true } ] }
   - effect: { outcome: reproduced, call_named: true }
   - goto: end_success

## Alternate flows

- 2a. condition: the measured run shows zero raw EPERM
  - anchor: 2
  - applies_when: { op: eq, path: run_done, value: true }
  - 2a1. [report_ruled_out_with_evidence] Orchestrator: reports a count of zero raw EPERM as the evidence → the defect is ruled out.
    - effect: { eperm_seen: false, outcome: ruled_out }
    - goto: end_success
- 2b. condition: the measured run shows raw EPERM
  - anchor: 2
  - applies_when: { op: eq, path: run_done, value: true }
  - 2b1. [record_eperm_seen] Orchestrator: records that raw EPERM was seen in the measured run.
    - effect: { eperm_seen: true }
    - goto: 2
