---
# approved: CU4: un log ilegible da un motivo que distingue archivo vacío, directorio, línea mayor al tope y hand-off fuera de la ventana leída.
# TASK-256 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: An unreadable log gives a reason that tells empty file, directory, line over the cap and hand-off outside the read window apart
actor: Human running the audit
level: user_goal
scope: hivemind bin/audit-reviewer-verdict.js / src/subagent-log.js
spec_version: CU4-v1
trigger: "The human runs audit-reviewer-verdict and the subagent log cannot be read"
preconditions:
  - the subagent log is unreadable for one of the four causes the case names

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  cause: unknown
  audit_run: false
  reason: none

success_postcondition:
  all:
    - { op: eq, path: audit_run, value: true }
    - any:
        - { all: [ { op: eq, path: cause, value: empty_file }, { op: eq, path: reason, value: reason_empty_file } ] }
        - { all: [ { op: eq, path: cause, value: directory }, { op: eq, path: reason, value: reason_directory } ] }
        - { all: [ { op: eq, path: cause, value: line_over_cap }, { op: eq, path: reason, value: reason_line_over_cap } ] }
        - { all: [ { op: eq, path: cause, value: handoff_outside_window }, { op: eq, path: reason, value: reason_handoff_outside_window } ] }
failure_postcondition:
  all:
    - { op: eq, path: reason, value: none }

referenced_states:
  - cause
  - audit_run
---

## Main flow

1. [audit_empty_log_file] Human running the audit: runs the audit when the subagent log is an empty file → the audit cannot read a record from it.
   - effect: { cause: empty_file, audit_run: true }
   - goto: 2
2. [read_reason_empty_file] Human running the audit: reads the reason → it says the log file is empty.
   - requires: { all: [ { op: eq, path: audit_run, value: true }, { op: eq, path: cause, value: empty_file } ] }
   - effect: { reason: reason_empty_file }
   - goto: end_success

## Alternate flows

- 1a. condition: the subagent log path is a directory
  - anchor: 1
  - 1a1. [audit_log_is_directory] Human running the audit: runs the audit when the subagent log path is a directory → the audit cannot read it.
    - effect: { cause: directory, audit_run: true }
    - goto: 1a2
  - 1a2. [read_reason_directory] Human running the audit: reads the reason → it says the log path is a directory.
    - requires: { all: [ { op: eq, path: audit_run, value: true }, { op: eq, path: cause, value: directory } ] }
    - effect: { reason: reason_directory }
    - goto: end_success
- 1b. condition: a line of the subagent log is larger than the cap
  - anchor: 1
  - 1b1. [audit_line_over_cap] Human running the audit: runs the audit when a line of the subagent log is larger than the cap → the audit cannot read that line.
    - effect: { cause: line_over_cap, audit_run: true }
    - goto: 1b2
  - 1b2. [read_reason_line_over_cap] Human running the audit: reads the reason → it says a line is larger than the cap.
    - requires: { all: [ { op: eq, path: audit_run, value: true }, { op: eq, path: cause, value: line_over_cap } ] }
    - effect: { reason: reason_line_over_cap }
    - goto: end_success
- 1c. condition: the reviewer hand-off is outside the window of the log that was read
  - anchor: 1
  - 1c1. [audit_handoff_outside_window] Human running the audit: runs the audit when the reviewer hand-off is outside the read window of the log → the audit does not find it in what it read.
    - effect: { cause: handoff_outside_window, audit_run: true }
    - goto: 1c2
  - 1c2. [read_reason_handoff_outside_window] Human running the audit: reads the reason → it says the hand-off is outside the read window.
    - requires: { all: [ { op: eq, path: audit_run, value: true }, { op: eq, path: cause, value: handoff_outside_window } ] }
    - effect: { reason: reason_handoff_outside_window }
    - goto: end_success

## Exception flows
