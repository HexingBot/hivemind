---
# approved: CU2: un id seguido de un carácter suelto (guion corto, guion sin espacio después, !, ?, ), id entre paréntesis, o dígitos no ASCII como H١ o Ｈ１) con el corchete faltante o fuera del límite se rechaza al escribir y se trata como malformado al cerrar.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: A loose-character id with a missing or out-of-bound bracket is rejected at write and malformed at close
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment / close guard)
spec_version: CU2-v1
trigger: "The Orchestrator writes a marker whose id is followed by a loose character, with the bracket missing or out of bound"
preconditions:
  - the ticket exists and is not done

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  loose_id_written: false
  rejected: false
  persisted: false
  close_verdict: none

success_postcondition:
  all:
    - { op: eq, path: rejected, value: true }
    - { op: eq, path: persisted, value: false }
    - { op: eq, path: close_verdict, value: malformed }
failure_postcondition:
  all:
    - { op: eq, path: persisted, value: false }

referenced_states:
  - loose_id_written
  - rejected
---

## Main flow

1. [compose_loose_id_marker] Orchestrator: composes a marker whose id is followed by a loose character (hyphen, hyphen with no space after, !, ?, ), id in parentheses, or non-ASCII digits such as H١ or Ｈ１) with the bracket missing or out of bound.
   - effect: { loose_id_written: true }
   - goto: 2
2. [append_loose_id_marker] Orchestrator: calls append_comment with it → it is rejected at write; nothing is persisted.
   - requires: { op: eq, path: loose_id_written, value: true }
   - effect: { rejected: true, persisted: false }
   - goto: 3
3. [evaluate_close_guard_loose_id] Orchestrator: the close guard evaluates the same text → it treats it as malformed.
   - requires: { op: eq, path: rejected, value: true }
   - effect: { close_verdict: malformed }
   - goto: end_success

## Alternate flows

## Exception flows
