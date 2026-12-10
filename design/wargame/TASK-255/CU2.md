---
# approved: CU2: un último registro válido sigue dando verified, como hoy.
# TASK-255 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: A valid latest WARGAMING record still gives verified
actor: Human running the audit
level: user_goal
scope: hivemind audit-close-verification (src/close-verification.js)
spec_version: CU2-v1
trigger: "The human runs audit-close-verification over a done ticket whose latest [WARGAMING] record is valid"
preconditions:
  - the ticket is done
  - its latest [WARGAMING] record is valid

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  ticket_done: true
  latest_wargaming_valid: true
  audit_run: false
  verdict: none

success_postcondition:
  all:
    - { op: eq, path: audit_run, value: true }
    - { op: eq, path: verdict, value: verified }
failure_postcondition:
  all:
    - { op: eq, path: verdict, value: none }

referenced_states:
  - ticket_done
  - latest_wargaming_valid
  - audit_run
---

## Main flow

1. [run_audit] Human running the audit: runs audit-close-verification over the done ticket → the audit reads the latest [WARGAMING] record.
   - requires: { all: [ { op: eq, path: ticket_done, value: true }, { op: eq, path: latest_wargaming_valid, value: true } ] }
   - effect: { audit_run: true }
   - goto: 2
2. [read_verdict] Human running the audit: reads the verdict → it is verified, as today.
   - requires: { op: eq, path: audit_run, value: true }
   - effect: { verdict: verified }
   - goto: end_success

## Alternate flows

## Exception flows
