---
# approved: CU4: si el spec de concurrencia puede volver al carril paralelo después del arreglo, se mueve y se mide; si no, queda en el serial con el motivo escrito.
# TASK-262 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: After the fix the concurrency spec moves to the parallel lane and is measured, or stays serial with the reason written
actor: Developer
level: user_goal
scope: hivemind test lanes (parallel vs serial) for the concurrency spec
spec_version: CU4-v1
trigger: "The fix has landed and the concurrency spec's lane is decided"
preconditions:
  - the fix for the concurrent EPERM has landed

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  fix_landed: true
  lane: serial
  measured: false
  reason_written: false

success_postcondition:
  any:
    - all:
        - { op: eq, path: lane, value: parallel }
        - { op: eq, path: measured, value: true }
    - all:
        - { op: eq, path: lane, value: serial }
        - { op: eq, path: reason_written, value: true }
failure_postcondition:
  all:
    - { op: eq, path: lane, value: serial }
    - { op: eq, path: reason_written, value: false }

referenced_states:
  - fix_landed
---

## Main flow

1. [move_spec_to_parallel_and_measure] Developer: the concurrency spec can go back to the parallel lane → it is moved there and measured.
   - requires: { op: eq, path: fix_landed, value: true }
   - effect: { lane: parallel, measured: true }
   - goto: end_success

## Alternate flows

- 1a. condition: the concurrency spec cannot go back to the parallel lane
  - anchor: 1
  - applies_when: { op: eq, path: fix_landed, value: true }
  - 1a1. [keep_serial_with_reason] Developer: leaves the spec in the serial lane and writes the reason.
    - effect: { lane: serial, reason_written: true }
    - goto: end_success
