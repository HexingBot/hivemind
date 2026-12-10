---
# approved: CU3: "nada atacado" con la línea como código indentado (4+ espacios o tab, tras línea en blanco o al inicio): rechazo missing.
id: CU3
name: A nothing-attacked record whose Atacado line is only an indented code block is rejected as missing
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU3-v1
trigger: "The Orchestrator posts a [WARGAMING] record and the close guard checks it"
initial_world:
  record_posted: false
  line_form: none
  verdict: pending
  reason: none
success_postcondition:
  all:
    - { op: eq, path: verdict, value: rejected }
    - { op: eq, path: reason, value: missing }
failure_postcondition:
  { op: eq, path: verdict, value: pass }
referenced_states:
  - record_posted
---

## Main flow

1. [post_four_space_after_blank] Orchestrator: posts a record saying "nada atacado" whose Atacado line is indented 4+ spaces after a blank line.
   - effect: { record_posted: true, line_form: spaces_after_blank }
   - goto: 2
2. [guard_checks_record] Close guard: checks the wargaming record → it rejects it as missing.
   - requires: { op: eq, path: record_posted, value: true }
   - effect: { verdict: rejected, reason: missing }
   - goto: end_success

## Alternate flows

- 1a. condition: the line is indented with a tab after a blank line
  - anchor: 1
  - 1a1. [post_tab_after_blank] Orchestrator: posts the record with the Atacado line indented by a tab after a blank line.
    - effect: { record_posted: true, line_form: tab_after_blank }
    - goto: 2
- 1b. condition: the indented line (4+ spaces) is at the start of the record
  - anchor: 1
  - 1b1. [post_four_space_at_start] Orchestrator: posts the record with the Atacado line indented 4+ spaces at its start.
    - effect: { record_posted: true, line_form: spaces_at_start }
    - goto: 2
- 1c. condition: the tab-indented line is at the start of the record
  - anchor: 1
  - 1c1. [post_tab_at_start] Orchestrator: posts the record with the Atacado line indented by a tab at its start.
    - effect: { record_posted: true, line_form: tab_at_start }
    - goto: 2

## Exception flows
