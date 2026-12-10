---
# approved: CU4: el close guard no cambia.
# TASK-255 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: The close guard does not change
actor: Orchestrator
level: user_goal
scope: hivemind close guard (src/task-store.js assertLatestWargamingCommentValid / checkWargamingRecord / closeTask)
spec_version: CU4-v1
trigger: "A ticket is closed after the TASK-255 change landed"
preconditions:
  - the TASK-255 change is applied

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  change_applied: true
  close_attempted: false
  guard_behaves_as_before: false

success_postcondition:
  all:
    - { op: eq, path: close_attempted, value: true }
    - { op: eq, path: guard_behaves_as_before, value: true }
failure_postcondition:
  all:
    - { op: eq, path: guard_behaves_as_before, value: false }

referenced_states:
  - change_applied
  - close_attempted
---

## Main flow

1. [attempt_close] Orchestrator: attempts to close a ticket through the close guard → the guard evaluates it.
   - requires: { op: eq, path: change_applied, value: true }
   - effect: { close_attempted: true }
   - goto: 2
2. [observe_guard_unchanged] Orchestrator: observes the guard's verdict → it accepts and rejects exactly as before the change; the close guard did not change.
   - requires: { op: eq, path: close_attempted, value: true }
   - effect: { guard_behaves_as_before: true }
   - goto: end_success

## Alternate flows

## Exception flows
