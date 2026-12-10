---
# approved: CU7: en el tablero real ningún ticket cambia su veredicto de cierre y ningún comentario existente se rechazaría al escribir; si alguno cambia, se reporta antes de publicar.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU7
name: On the real board no close verdict changes and no existing comment would be rejected
actor: Orchestrator
level: user_goal
scope: hivemind real task board (close guard / append_comment)
spec_version: CU7-v1
trigger: "The Orchestrator measures the real board before and after the change"
preconditions:
  - the real board under tasks/ is available

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  measured: false
  change_found: false
  verdicts_unchanged: false
  no_comment_rejected: false
  reported_before_publish: false
  published: false

success_postcondition:
  all:
    - { op: eq, path: verdicts_unchanged, value: true }
    - { op: eq, path: no_comment_rejected, value: true }
failure_postcondition:
  all:
    - { op: eq, path: change_found, value: true }
    - { op: eq, path: reported_before_publish, value: true }
    - { op: eq, path: published, value: false }

referenced_states:
  - measured
  - change_found
---

## Main flow

1. [measure_real_board] Orchestrator: measures every real ticket's close verdict before and after, and re-checks every existing comment at write.
   - effect: { measured: true }
   - goto: 2
2. [confirm_no_change] Orchestrator: compares the results → no ticket changes its close verdict and no existing comment would be rejected at write.
   - requires: { op: eq, path: change_found, value: false }
   - effect: { verdicts_unchanged: true, no_comment_rejected: true }
   - goto: end_success

## Alternate flows

## Exception flows

- 2a. condition: some ticket changes its close verdict or some existing comment would be rejected
  - anchor: 2
  - recovery: the change is reported before publishing
  - 2a1. [report_change_before_publish] Orchestrator: finds the change and reports it before publishing.
    - requires: { op: eq, path: measured, value: true }
    - effect: { change_found: true, reported_before_publish: true, published: false }
    - goto: end_failure
