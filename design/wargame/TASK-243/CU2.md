---
# approved: CU2: registro que dice "nada atacado" con la línea solo en blockquote ("> Atacado: CU1 (principal)", ">>", "> - "): rechazo missing.
id: CU2
name: A nothing-attacked record whose Atacado line is only inside a blockquote is rejected as missing
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU2-v1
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

1. [post_blockquote_line] Orchestrator: posts a record saying "nada atacado" whose Atacado line is only "> Atacado: CU1 (principal)".
   - effect: { record_posted: true, line_form: blockquote }
   - goto: 2
2. [guard_checks_record] Close guard: checks the wargaming record → it rejects it as missing.
   - requires: { op: eq, path: record_posted, value: true }
   - effect: { verdict: rejected, reason: missing }
   - goto: end_success

## Alternate flows

- 1a. condition: the line is in a nested blockquote (">>")
  - anchor: 1
  - 1a1. [post_nested_blockquote_line] Orchestrator: posts the record with the Atacado line only behind ">>".
    - effect: { record_posted: true, line_form: nested_blockquote }
    - goto: 2
- 1b. condition: the line is a list item inside a blockquote ("> - ")
  - anchor: 1
  - 1b1. [post_blockquote_list_line] Orchestrator: posts the record with the Atacado line only behind "> - ".
    - effect: { record_posted: true, line_form: blockquote_list }
    - goto: 2

## Exception flows
