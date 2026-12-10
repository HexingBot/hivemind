---
# approved: CU2: si el último registro no tiene captured_at válido, un registro anterior no decide el veredicto; el ticket queda unverifiable con ese motivo.
# TASK-256 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: A latest record without a valid captured_at leaves the ticket unverifiable; an earlier record does not decide
actor: Human running the audit
level: user_goal
scope: hivemind bin/audit-reviewer-verdict.js / src/reviewer-verdict-provenance.js
spec_version: CU2-v1
trigger: "The human runs audit-reviewer-verdict on a ticket whose latest reviewer record has no valid captured_at"
preconditions:
  - the ticket's latest reviewer record has no valid captured_at
  - the ticket may also have earlier reviewer records

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  latest_has_valid_captured_at: false
  audit_run: false
  earlier_record_decided: false
  status: none
  reason: none

success_postcondition:
  all:
    - { op: eq, path: audit_run, value: true }
    - { op: eq, path: earlier_record_decided, value: false }
    - { op: eq, path: status, value: unverifiable }
    - { op: eq, path: reason, value: latest_record_without_valid_captured_at }
failure_postcondition:
  any:
    - { op: eq, path: earlier_record_decided, value: true }
    - { op: eq, path: status, value: none }

referenced_states:
  - latest_has_valid_captured_at
  - audit_run
---

## Main flow

1. [run_audit_on_ticket] Human running the audit: runs audit-reviewer-verdict over the board → the audit evaluates the ticket.
   - requires: { op: eq, path: latest_has_valid_captured_at, value: false }
   - effect: { audit_run: true }
   - goto: 2
2. [read_ticket_verdict] Human running the audit: reads the ticket's result → no earlier record decided the verdict; the ticket is unverifiable with the reason that its latest record has no valid captured_at.
   - requires: { op: eq, path: audit_run, value: true }
   - effect: { status: unverifiable, reason: latest_record_without_valid_captured_at, earlier_record_decided: false }
   - goto: end_success

## Alternate flows

## Exception flows
