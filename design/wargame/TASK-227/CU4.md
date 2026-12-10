---
# approved: CU4: se reporta el tiempo de reloj de la suite e2e antes y después en la misma máquina.
# TASK-227 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: The e2e suite wall-clock time is reported before and after on the same machine
actor: Orchestrator
level: user_goal
scope: hivemind e2e test suite wall-clock time
spec_version: CU4-v1
trigger: "The speed-up change to the e2e suite is ready to report"
preconditions:
  - the e2e suite runs on this machine

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  before_measured: false
  after_measured: false
  same_machine: unknown
  reported: false

success_postcondition:
  all:
    - { op: eq, path: before_measured, value: true }
    - { op: eq, path: after_measured, value: true }
    - { op: eq, path: same_machine, value: true }
    - { op: eq, path: reported, value: true }
failure_postcondition:
  any:
    - { op: eq, path: reported, value: false }
    - { op: eq, path: same_machine, value: false }

referenced_states:
  - before_measured
  - after_measured
---

## Main flow

1. [measure_wall_time_before] Orchestrator: measures the e2e suite wall-clock time before the change on this machine.
   - effect: { before_measured: true, same_machine: true }
   - goto: 2
2. [measure_wall_time_after] Orchestrator: measures the e2e suite wall-clock time after the change on the same machine.
   - requires: { op: eq, path: before_measured, value: true }
   - effect: { after_measured: true }
   - goto: 3
3. [report_before_and_after] Orchestrator: reports both wall-clock times.
   - requires: { op: eq, path: after_measured, value: true }
   - effect: { reported: true }
   - goto: end_success
