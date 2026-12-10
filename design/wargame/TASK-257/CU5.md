---
# approved: CU5: al cerrar, un DEGRADED viejo sin separador antes de la justificación aparece nombrado en el error.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU5
name: At close, an old DEGRADED with no separator before its justification is named in the error
actor: Orchestrator
level: user_goal
scope: hivemind close guard (close_task)
spec_version: CU5-v1
trigger: "The Orchestrator tries to close a ticket that carries an old DEGRADED with no separator before the justification"
preconditions:
  - the ticket already carries an old FINDING-DEGRADED written with no separator before its justification

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  old_degraded_present: true
  close_attempted: false
  error_names_degraded: false

success_postcondition:
  all:
    - { op: eq, path: close_attempted, value: true }
    - { op: eq, path: error_names_degraded, value: true }
failure_postcondition:
  all:
    - { op: eq, path: close_attempted, value: true }

referenced_states:
  - old_degraded_present
  - close_attempted
---

## Main flow

1. [attempt_close_with_old_degraded] Orchestrator: calls close on the ticket that carries the old DEGRADED with no separator.
   - requires: { op: eq, path: old_degraded_present, value: true }
   - effect: { close_attempted: true }
   - goto: 2
2. [read_close_error] Orchestrator: reads the close error → the old DEGRADED appears named in it.
   - requires: { op: eq, path: close_attempted, value: true }
   - effect: { error_names_degraded: true }
   - goto: end_success

## Alternate flows

## Exception flows
