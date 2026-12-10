---
# approved: CU1: en modo texto, los tickets con registro del reviewer presente pero vacío se listan por key con su motivo, separados de los que no tienen registro.
# TASK-256 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: Text mode lists record-present-but-empty tickets by key with their reason, apart from no-record tickets
actor: Human running the audit
level: user_goal
scope: hivemind bin/audit-reviewer-verdict.js in text mode
spec_version: CU1-v1
trigger: "The human runs audit-reviewer-verdict in text mode"
preconditions:
  - the board has at least one ticket whose reviewer record is present but empty
  - the board has at least one ticket with no reviewer record

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  audit_run: false
  empty_record_tickets_listed_by_key: false
  empty_record_reason_shown: false
  separated_from_no_record: false

success_postcondition:
  all:
    - { op: eq, path: audit_run, value: true }
    - { op: eq, path: empty_record_tickets_listed_by_key, value: true }
    - { op: eq, path: empty_record_reason_shown, value: true }
    - { op: eq, path: separated_from_no_record, value: true }
failure_postcondition:
  any:
    - { op: eq, path: empty_record_tickets_listed_by_key, value: false }
    - { op: eq, path: separated_from_no_record, value: false }

referenced_states:
  - audit_run
  - empty_record_tickets_listed_by_key
---

## Main flow

1. [run_audit_text_mode] Human running the audit: runs audit-reviewer-verdict in text mode → the audit prints its text report.
   - effect: { audit_run: true }
   - goto: 2
2. [read_empty_record_list] Human running the audit: reads the text report → each ticket whose reviewer record is present but empty is listed by key with its reason.
   - requires: { op: eq, path: audit_run, value: true }
   - effect: { empty_record_tickets_listed_by_key: true, empty_record_reason_shown: true }
   - goto: 3
3. [check_separation_from_no_record] Human running the audit: compares that list with the tickets that have no reviewer record → the two groups are listed separately.
   - requires: { op: eq, path: empty_record_tickets_listed_by_key, value: true }
   - effect: { separated_from_no_record: true }
   - goto: end_success

## Alternate flows

## Exception flows
