---
# approved: CU3: sobre el tablero real da los números de hoy (235 examinados / 12 verified / 223 unverifiable / 0 not-verified) o se explica cada diferencia.
# TASK-255 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: The real board gives today's numbers or each difference is explained
actor: Human running the audit
level: user_goal
scope: hivemind bin/audit-close-verification.js over the real tasks/ board
spec_version: CU3-v1
trigger: "The human runs audit-close-verification over the real board"
preconditions:
  - the real tasks/ board is present

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  audit_run: false
  numbers_match: false
  differences_explained: false
  unexplained_difference: false

success_postcondition:
  all:
    - { op: eq, path: audit_run, value: true }
    - { op: eq, path: unexplained_difference, value: false }
    - { any: [ { op: eq, path: numbers_match, value: true }, { op: eq, path: differences_explained, value: true } ] }
failure_postcondition:
  all:
    - { op: eq, path: unexplained_difference, value: true }

referenced_states:
  - audit_run
---

## Main flow

1. [run_audit_on_board] Human running the audit: runs audit-close-verification over the real board → the audit prints examined / verified / unverifiable / not-verified counts.
   - effect: { audit_run: true }
   - goto: 2
2. [compare_numbers_match] Human running the audit: compares the counts with today's (235 examined / 12 verified / 223 unverifiable / 0 not-verified) → they are the same.
   - requires: { op: eq, path: audit_run, value: true }
   - effect: { numbers_match: true }
   - goto: end_success

## Alternate flows

- 2a. condition: the counts differ from today's
  - anchor: 2
  - 2a1. [explain_each_difference] Human running the audit: compares the counts and each difference from today's numbers is explained.
    - requires: { op: eq, path: audit_run, value: true }
    - effect: { differences_explained: true }
    - goto: end_success

## Exception flows
