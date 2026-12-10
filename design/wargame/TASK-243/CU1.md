---
# approved: CU1: registro con "Atacado: CU1 (principal)", "- Atacado: …", "**Atacado:** …", "- **Atacado:** CU1 (…), CU2 (…)", "   - Atacado: …" (3 espacios) o "Attacked: CU1 (main)": pasa, igual que hoy.
id: CU1
name: A genuine Atacado line in any accepted form passes the wargaming-record check
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU1-v1
trigger: "The Orchestrator posts a [WARGAMING] record and the close guard checks it"
initial_world:
  record_posted: false
  line_form: none
  verdict: pending
success_postcondition:
  all:
    - { op: eq, path: record_posted, value: true }
    - { op: eq, path: verdict, value: pass }
failure_postcondition:
  { op: eq, path: verdict, value: rejected }
referenced_states:
  - record_posted
---

## Main flow

1. [post_plain_line] Orchestrator: posts a record with the line "Atacado: CU1 (principal)".
   - effect: { record_posted: true, line_form: plain }
   - goto: 2
2. [guard_checks_record] Close guard: checks the wargaming record → it passes, the same as today.
   - requires: { op: eq, path: record_posted, value: true }
   - effect: { verdict: pass }
   - goto: end_success

## Alternate flows

- 1a. condition: the line is bulleted ("- Atacado: …")
  - anchor: 1
  - 1a1. [post_bulleted_line] Orchestrator: posts a record with "- Atacado: …".
    - effect: { record_posted: true, line_form: bulleted }
    - goto: 2
- 1b. condition: the label is bold ("**Atacado:** …")
  - anchor: 1
  - 1b1. [post_bold_line] Orchestrator: posts a record with "**Atacado:** …".
    - effect: { record_posted: true, line_form: bold }
    - goto: 2
- 1c. condition: bulleted bold label listing two cases ("- **Atacado:** CU1 (…), CU2 (…)")
  - anchor: 1
  - 1c1. [post_bulleted_bold_two_cases] Orchestrator: posts a record with "- **Atacado:** CU1 (…), CU2 (…)".
    - effect: { record_posted: true, line_form: bulleted_bold }
    - goto: 2
- 1d. condition: bulleted line indented 3 spaces ("   - Atacado: …")
  - anchor: 1
  - 1d1. [post_three_space_bulleted_line] Orchestrator: posts a record with "   - Atacado: …" (3 spaces).
    - effect: { record_posted: true, line_form: three_space_bulleted }
    - goto: 2
- 1e. condition: the English label ("Attacked: CU1 (main)")
  - anchor: 1
  - 1e1. [post_english_label] Orchestrator: posts a record with "Attacked: CU1 (main)".
    - effect: { record_posted: true, line_form: english }
    - goto: 2

## Exception flows
