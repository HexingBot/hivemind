---
# approved: CU3: si el corte de los últimos 8 MiB cae justo en un fin de línea, la primera línea completa se conserva; si cae a mitad de línea, esa línea parcial se descarta como hoy.
# TASK-256 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: The last-8-MiB cut keeps the first complete line at a line end and drops a partial line mid-line
actor: Human running the audit
level: user_goal
scope: hivemind src/subagent-log.js tail read used by audit-reviewer-verdict
spec_version: CU3-v1
trigger: "The human runs audit-reviewer-verdict on a subagent log larger than 8 MiB"
preconditions:
  - the subagent log is larger than 8 MiB, so only its last 8 MiB are read

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  cut_at: unknown
  log_read: false
  first_complete_line_kept: false
  partial_line_discarded: false
  complete_line_lost: false

success_postcondition:
  all:
    - { op: eq, path: log_read, value: true }
    - { op: eq, path: complete_line_lost, value: false }
    - any:
        - { all: [ { op: eq, path: cut_at, value: line_end }, { op: eq, path: first_complete_line_kept, value: true } ] }
        - { all: [ { op: eq, path: cut_at, value: mid_line }, { op: eq, path: partial_line_discarded, value: true } ] }
failure_postcondition:
  all:
    - { op: eq, path: complete_line_lost, value: true }

referenced_states:
  - cut_at
  - log_read
---

## Main flow

1. [read_tail_cut_at_line_end] Human running the audit: runs the audit on a log whose last-8-MiB cut falls exactly on an end of line → the last 8 MiB are read.
   - effect: { cut_at: line_end, log_read: true }
   - goto: 2
2. [check_first_complete_line_kept] Human running the audit: checks the records read → the first complete line after the cut is kept.
   - requires: { all: [ { op: eq, path: log_read, value: true }, { op: eq, path: cut_at, value: line_end } ] }
   - effect: { first_complete_line_kept: true }
   - goto: end_success

## Alternate flows

- 1a. condition: the last-8-MiB cut falls in the middle of a line
  - anchor: 1
  - 1a1. [read_tail_cut_mid_line] Human running the audit: runs the audit on a log whose last-8-MiB cut falls in the middle of a line → the last 8 MiB are read.
    - effect: { cut_at: mid_line, log_read: true }
    - goto: 1a2
  - 1a2. [check_partial_line_discarded] Human running the audit: checks the records read → that partial line is discarded, as today.
    - requires: { all: [ { op: eq, path: log_read, value: true }, { op: eq, path: cut_at, value: mid_line } ] }
    - effect: { partial_line_discarded: true }
    - goto: end_success

## Exception flows
