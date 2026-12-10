---
# approved: CU6: el hueco de test de TASK-250 queda cerrado: las filas DEGRADED de justificación larga usan texto con espacios y hay una fila RESOLVED con guion largo pegado.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU6
name: The TASK-250 test gap is closed
actor: Reviewer
level: user_goal
scope: hivemind finding-marker tests
spec_version: CU6-v1
trigger: "The Reviewer inspects the finding-marker test table"
preconditions:
  - the TASK-257 change is merged

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  table_inspected: false
  long_degraded_rows_spaced: false
  resolved_emdash_row_present: false

success_postcondition:
  all:
    - { op: eq, path: long_degraded_rows_spaced, value: true }
    - { op: eq, path: resolved_emdash_row_present, value: true }
failure_postcondition:
  all:
    - { op: eq, path: table_inspected, value: true }

referenced_states:
  - table_inspected
---

## Main flow

1. [inspect_long_degraded_rows] Reviewer: inspects the DEGRADED rows with a long justification → they use text with spaces.
   - effect: { table_inspected: true, long_degraded_rows_spaced: true }
   - goto: 2
2. [inspect_resolved_emdash_row] Reviewer: looks for a RESOLVED row with an attached em dash → it is present.
   - requires: { op: eq, path: table_inspected, value: true }
   - effect: { resolved_emdash_row_present: true }
   - goto: end_success

## Alternate flows

## Exception flows
