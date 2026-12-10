---
# approved: CU1: un ticket done cuyo último [WARGAMING] no tiene línea Atacado válida, aunque el bloque 3 del cierre sí la tenga, ya no da verified: da not-verified con el motivo, igual que el close guard.
# TASK-255 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: Invalid latest WARGAMING is not rescued by a valid block 3 in the audit
actor: Human running the audit
level: user_goal
scope: hivemind audit-close-verification (src/close-verification.js)
spec_version: CU1-v1
trigger: "The human runs audit-close-verification over a done ticket whose latest [WARGAMING] comment has no valid Atacado line while block 3 of the closing comment has one"
preconditions:
  - the ticket is done
  - its latest [WARGAMING] comment has no valid Atacado line
  - block 3 of its closing comment has a valid Atacado line

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  ticket_done: true
  latest_wargaming_valid: false
  block3_valid: true
  audit_run: false
  verdict: none
  reason_given: false
  guard_verdict: rejects

success_postcondition:
  all:
    - { op: eq, path: audit_run, value: true }
    - { op: eq, path: verdict, value: not-verified }
    - { op: eq, path: reason_given, value: true }
    - { op: eq, path: guard_verdict, value: rejects }
failure_postcondition:
  all:
    - { op: eq, path: verdict, value: none }

referenced_states:
  - ticket_done
  - latest_wargaming_valid
  - block3_valid
  - audit_run
---

## Main flow

1. [run_audit] Human running the audit: runs audit-close-verification over the done ticket → the audit reads the latest [WARGAMING] comment and the closing comment.
   - requires: { all: [ { op: eq, path: ticket_done, value: true }, { op: eq, path: latest_wargaming_valid, value: false }, { op: eq, path: block3_valid, value: true } ] }
   - effect: { audit_run: true }
   - goto: 2
2. [read_verdict] Human running the audit: reads the verdict → it is not-verified with the reason (the latest [WARGAMING] record is invalid), the same verdict the close guard gives; it is not verified.
   - requires: { op: eq, path: audit_run, value: true }
   - effect: { verdict: not-verified, reason_given: true }
   - goto: end_success

## Alternate flows

## Exception flows
