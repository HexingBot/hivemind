---
# approved: CU4: "nada atacado" con la línea dentro de un fence ~~~ (con o sin lenguaje) o de un <!-- … --> multilínea: rechazo missing.
id: CU4
name: A nothing-attacked record whose Atacado line is only inside a ~~~ fence or a multi-line HTML comment is rejected as missing
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU4-v1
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

1. [post_tilde_fence_no_lang] Orchestrator: posts a record saying "nada atacado" whose Atacado line is only inside a ~~~ fence without a language.
   - effect: { record_posted: true, line_form: tilde_fence }
   - goto: 2
2. [guard_checks_record] Close guard: checks the wargaming record → it rejects it as missing.
   - requires: { op: eq, path: record_posted, value: true }
   - effect: { verdict: rejected, reason: missing }
   - goto: end_success

## Alternate flows

- 1a. condition: the ~~~ fence carries a language
  - anchor: 1
  - 1a1. [post_tilde_fence_with_lang] Orchestrator: posts the record with the Atacado line only inside a ~~~ fence with a language.
    - effect: { record_posted: true, line_form: tilde_fence_lang }
    - goto: 2
- 1b. condition: the line is inside a multi-line <!-- … --> comment
  - anchor: 1
  - 1b1. [post_multiline_html_comment] Orchestrator: posts the record with the Atacado line only inside a multi-line <!-- … --> comment.
    - effect: { record_posted: true, line_form: html_comment }
    - goto: 2

## Exception flows
