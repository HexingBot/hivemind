---
# approved: CU3: un ticket con requires_uat que llega al cierre sin UAT sigue siendo rechazado (el close guard no cambia).
# TASK-245 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: A requires_uat ticket reaching close with no UAT is still refused by the close guard
actor: Orchestrator
level: user_goal
scope: hivemind close guard (close_task / checkUatGuard)
spec_version: CU3-v1
trigger: "The Orchestrator calls close_task on a requires_uat ticket that has no uat comment"
preconditions:
  - the ticket carries requires_uat true
  - the ticket has no uat comment

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  requires_uat: true
  uat_comment_present: false
  close_attempted: false
  close_rejected: false
  status_done: false

success_postcondition:
  all:
    - { op: eq, path: close_attempted, value: true }
    - { op: eq, path: close_rejected, value: true }
    - { op: eq, path: status_done, value: false }
failure_postcondition:
  all:
    - { op: eq, path: status_done, value: true }

referenced_states:
  - requires_uat
  - uat_comment_present
  - close_attempted
---

## Main flow

1. [call_close_task_without_uat] Orchestrator: calls close_task on the requires_uat ticket with no uat comment.
   - requires: { all: [ { op: eq, path: requires_uat, value: true }, { op: eq, path: uat_comment_present, value: false } ] }
   - effect: { close_attempted: true }
   - goto: 2
2. [close_guard_rejects] Orchestrator: the close guard (unchanged) refuses the close → the ticket stays not done.
   - requires: { op: eq, path: close_attempted, value: true }
   - effect: { close_rejected: true, status_done: false }
   - goto: end_success

## Alternate flows

## Exception flows
