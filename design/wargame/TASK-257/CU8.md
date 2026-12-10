---
# approved: CU8: la prosa ordinaria y el residual aceptado en TASK-250 siguen pasando como hoy.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU8
name: Ordinary prose and the TASK-250 accepted residual still pass as today
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment / close guard)
spec_version: CU8-v1
trigger: "The Orchestrator writes ordinary prose and the TASK-250 accepted residual"
preconditions:
  - the ticket exists and is not done

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  prose_passes: false
  residual_passes: false
  rejected: false

success_postcondition:
  all:
    - { op: eq, path: prose_passes, value: true }
    - { op: eq, path: residual_passes, value: true }
    - { op: eq, path: rejected, value: false }
failure_postcondition:
  all:
    - { op: eq, path: rejected, value: false }

referenced_states:
  - prose_passes
---

## Main flow

1. [append_ordinary_prose] Orchestrator: calls append_comment with ordinary prose → it passes as today.
   - effect: { prose_passes: true }
   - goto: 2
2. [append_task250_residual] Orchestrator: calls append_comment with the residual accepted in TASK-250 → it passes as today.
   - requires: { op: eq, path: prose_passes, value: true }
   - effect: { residual_passes: true }
   - goto: end_success

## Alternate flows

## Exception flows
