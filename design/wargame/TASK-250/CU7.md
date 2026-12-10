---
# approved: CU7: el detector al escribir no tiene regex propia: usa src/finding-markers.js, y para CU2-CU4 su veredicto coincide con el del guard al cerrar.
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU7
name: The write-time detector reuses the close parser and agrees with it on CU2-CU4
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment detector / close guard)
spec_version: CU7-v1
trigger: "A CU2, CU3 or CU4 comment is judged at write and the same comment is judged at close"
preconditions:
  - src/finding-markers.js is the only marker parser

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  input_case: none
  write_parser: none
  write_verdict: none
  close_verdict: none
  verdicts_match: false

success_postcondition:
  all:
    - { op: eq, path: write_parser, value: finding_markers_js }
    - { op: eq, path: write_verdict, value: malformed }
    - { op: eq, path: close_verdict, value: malformed }
    - { op: eq, path: verdicts_match, value: true }
failure_postcondition:
  all:
    - { op: eq, path: write_parser, value: finding_markers_js }

referenced_states:
  - input_case
  - write_verdict
---

## Main flow

1. [pick_cu2_comment] Orchestrator: takes the CU2 comment (DEGRADED whose "]" falls beyond the cap).
   - effect: { input_case: cu2 }
   - goto: 2
2. [judge_at_write] Orchestrator: append_comment's detector judges it with src/finding-markers.js (no regex of its own) → malformed.
   - requires: { any: [ { op: eq, path: input_case, value: cu2 }, { op: eq, path: input_case, value: cu3 }, { op: eq, path: input_case, value: cu4 } ] }
   - effect: { write_parser: finding_markers_js, write_verdict: malformed }
   - goto: 3
3. [judge_at_close] Orchestrator: the close guard judges the same comment → malformed, the same verdict as at write.
   - requires: { op: eq, path: write_verdict, value: malformed }
   - effect: { close_verdict: malformed, verdicts_match: true }
   - goto: end_success

## Alternate flows

- 1a. condition: the comment is the CU3 one (DEGRADED without separator)
  - anchor: 1
  - 1a1. [pick_cu3_comment] Orchestrator: takes the CU3 comment.
    - effect: { input_case: cu3 }
    - goto: 2
- 1b. condition: the comment is a CU4 one (HIGH or RESOLVED with an invalid id)
  - anchor: 1
  - 1b1. [pick_cu4_comment] Orchestrator: takes a CU4 comment.
    - effect: { input_case: cu4 }
    - goto: 2

## Exception flows
