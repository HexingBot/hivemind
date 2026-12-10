---
# approved: CU5: una línea válida más "+ Atacado: ninguno", "### Atacado: ninguno" o "1. Atacado: ninguno": rechazo por forma (shape).
id: CU5
name: "A valid Atacado line plus a prefixed 'Atacado: ninguno' line is rejected by shape"
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU5-v1
trigger: "The Orchestrator posts a [WARGAMING] record and the close guard checks it"
initial_world:
  record_posted: false
  extra_line: none
  verdict: pending
  reason: none
success_postcondition:
  all:
    - { op: eq, path: verdict, value: rejected }
    - { op: eq, path: reason, value: shape }
failure_postcondition:
  { op: eq, path: verdict, value: pass }
referenced_states:
  - record_posted
---

## Main flow

1. [post_valid_plus_plus_prefix] Orchestrator: posts a record with a valid Atacado line plus "+ Atacado: ninguno".
   - effect: { record_posted: true, extra_line: plus }
   - goto: 2
2. [guard_checks_record] Close guard: checks the wargaming record → it rejects it by shape.
   - requires: { op: eq, path: record_posted, value: true }
   - effect: { verdict: rejected, reason: shape }
   - goto: end_success

## Alternate flows

- 1a. condition: the extra line is "### Atacado: ninguno"
  - anchor: 1
  - 1a1. [post_valid_plus_heading_prefix] Orchestrator: posts a record with a valid Atacado line plus "### Atacado: ninguno".
    - effect: { record_posted: true, extra_line: heading }
    - goto: 2
- 1b. condition: the extra line is "1. Atacado: ninguno"
  - anchor: 1
  - 1b1. [post_valid_plus_ordered_prefix] Orchestrator: posts a record with a valid Atacado line plus "1. Atacado: ninguno".
    - effect: { record_posted: true, extra_line: ordered }
    - goto: 2

## Exception flows
