---
# approved: CU1: una variante parecida de la palabra del marcador (espacio antes de los dos puntos, guion bajo, guion corto o signo menos, corchetes o dos puntos de ancho completo, letras cirílicas u otras parecidas, marcas combinantes) se rechaza al escribir con un mensaje que muestra la forma correcta, y el guard de cierre trata el mismo texto como malformado.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: A look-alike marker word is rejected at write and malformed at close
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment / close guard)
spec_version: CU1-v1
trigger: "The Orchestrator writes a comment whose marker word is a look-alike variant of the real marker"
preconditions:
  - the ticket exists and is not done

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  variant_written: false
  rejected: false
  persisted: false
  message_shows_correct_form: false
  close_verdict: none

success_postcondition:
  all:
    - { op: eq, path: rejected, value: true }
    - { op: eq, path: persisted, value: false }
    - { op: eq, path: message_shows_correct_form, value: true }
    - { op: eq, path: close_verdict, value: malformed }
failure_postcondition:
  all:
    - { op: eq, path: persisted, value: false }

referenced_states:
  - variant_written
  - rejected
---

## Main flow

1. [compose_lookalike_marker] Orchestrator: composes a comment whose marker word is a look-alike variant (space before the colon, underscore, hyphen or minus sign, full-width brackets or colon, Cyrillic or other look-alike letters, combining marks).
   - effect: { variant_written: true }
   - goto: 2
2. [append_lookalike_marker] Orchestrator: calls append_comment with it → it is rejected at write with a message that shows the correct form; nothing is persisted.
   - requires: { op: eq, path: variant_written, value: true }
   - effect: { rejected: true, persisted: false, message_shows_correct_form: true }
   - goto: 3
3. [evaluate_close_guard_lookalike] Orchestrator: the close guard evaluates the same text → it treats it as malformed.
   - requires: { op: eq, path: rejected, value: true }
   - effect: { close_verdict: malformed }
   - goto: end_success

## Alternate flows

## Exception flows
