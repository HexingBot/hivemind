---
# approved: CU8: las mismas entradas de CU2 a CU7 dentro del bloque "3. WARGAMING" del cuerpo de cierre dan el mismo veredicto que en el comentario [WARGAMING].
id: CU8
name: The CU2-CU7 inputs give the same verdict inside the closing body's "3. WARGAMING" block as in the [WARGAMING] comment
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU8-v1
trigger: "The Orchestrator closes a ticket whose closing body's 3. WARGAMING block carries one of the CU2-CU7 inputs"
initial_world:
  input_kind: none
  comment_verdict: pending
  body_verdict: pending
success_postcondition:
  any:
    - all:
        - { op: eq, path: comment_verdict, value: rejected }
        - { op: eq, path: body_verdict, value: rejected }
    - all:
        - { op: eq, path: comment_verdict, value: pass }
        - { op: eq, path: body_verdict, value: pass }
failure_postcondition:
  any:
    - all:
        - { op: eq, path: comment_verdict, value: rejected }
        - { op: eq, path: body_verdict, value: pass }
    - all:
        - { op: eq, path: comment_verdict, value: pass }
        - { op: eq, path: body_verdict, value: rejected }
referenced_states:
  - input_kind
---

## Main flow

1. [choose_rejected_input] Orchestrator: takes one of the CU2-CU7 inputs that the [WARGAMING] comment check rejects.
   - effect: { input_kind: rejected_in_comment, comment_verdict: rejected }
   - goto: 2
2. [put_input_in_body_block] Orchestrator: puts that same input inside the "3. WARGAMING" block of the closing body.
   - requires: { op: eq, path: input_kind, value: rejected_in_comment }
   - goto: 3
3. [guard_checks_body_rejects] Close guard: checks the closing body's 3. WARGAMING block → the same verdict as in the comment: rejected.
   - requires: { op: eq, path: input_kind, value: rejected_in_comment }
   - effect: { body_verdict: rejected }
   - goto: end_success

## Alternate flows

- 1a. condition: the input is one the [WARGAMING] comment check passes (CU7's ASCII forms)
  - anchor: 1
  - 1a1. [choose_passing_input] Orchestrator: takes one of the CU7 ASCII inputs that the comment check passes.
    - effect: { input_kind: passed_in_comment, comment_verdict: pass }
    - goto: 1a2
  - 1a2. [put_passing_input_in_body_block] Orchestrator: puts that same input inside the "3. WARGAMING" block of the closing body.
    - requires: { op: eq, path: input_kind, value: passed_in_comment }
    - goto: 1a3
  - 1a3. [guard_checks_body_passes] Close guard: checks the closing body's 3. WARGAMING block → the same verdict as in the comment: pass.
    - requires: { op: eq, path: input_kind, value: passed_in_comment }
    - effect: { body_verdict: pass }
    - goto: end_success

## Exception flows
