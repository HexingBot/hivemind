---
# approved: CU8: el error de close_task para un marcador que desborda el cap nombra el cap como causa, no un id inválido.
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU8
name: close_task names the cap, not an invalid id, for an over-cap marker
actor: Orchestrator
level: user_goal
scope: hivemind task store (close_task / close guard)
spec_version: CU8-v1
trigger: "The Orchestrator calls close_task on a ticket holding a marker that overflows the scan cap"
preconditions:
  - the ticket already holds a marker that overflows the cap

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  overcap_marker_present: true
  close_failed: false
  error_cause: none

success_postcondition:
  all:
    - { op: eq, path: close_failed, value: true }
    - { op: eq, path: error_cause, value: scan_cap }
failure_postcondition:
  all:
    - { op: eq, path: error_cause, value: scan_cap }

referenced_states:
  - overcap_marker_present
---

## Main flow

1. [call_close_task_overcap] Orchestrator: calls close_task → it fails, and its error names the scan cap as the cause, not an invalid id.
   - requires: { op: eq, path: overcap_marker_present, value: true }
   - effect: { close_failed: true, error_cause: scan_cap }
   - goto: end_success

## Alternate flows

## Exception flows
