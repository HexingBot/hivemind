---
# approved: CU6: "Atacado: CU0 (x)", "CU00 (x)" o "CU1 (a), CU0 (b)": rechazo.
id: CU6
name: An Atacado line naming CU0 or CU00 is rejected
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU6-v1
trigger: "The Orchestrator posts a [WARGAMING] record and the close guard checks it"
initial_world:
  record_posted: false
  line_value: none
  verdict: pending
success_postcondition:
  { op: eq, path: verdict, value: rejected }
failure_postcondition:
  { op: eq, path: verdict, value: pass }
referenced_states:
  - record_posted
---

## Main flow

1. [post_cu0] Orchestrator: posts a record with "Atacado: CU0 (x)".
   - effect: { record_posted: true, line_value: cu0 }
   - goto: 2
2. [guard_checks_record] Close guard: checks the wargaming record → it rejects it.
   - requires: { op: eq, path: record_posted, value: true }
   - effect: { verdict: rejected }
   - goto: end_success

## Alternate flows

- 1a. condition: the line names "CU00 (x)"
  - anchor: 1
  - 1a1. [post_cu00] Orchestrator: posts a record whose Atacado line names "CU00 (x)".
    - effect: { record_posted: true, line_value: cu00 }
    - goto: 2
- 1b. condition: the line names "CU1 (a), CU0 (b)"
  - anchor: 1
  - 1b1. [post_cu1_and_cu0] Orchestrator: posts a record whose Atacado line names "CU1 (a), CU0 (b)".
    - effect: { record_posted: true, line_value: cu1_cu0 }
    - goto: 2

## Exception flows
