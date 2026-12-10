---
# approved: CU9: append_comment con un FINDING-DEGRADED con separador y justificación vacía, o hecha solo de espacios o glifos invisibles: mismo rechazo E_MALFORMED_FINDING_MARKER, el archivo del ticket no cambia, y el mensaje nombra la causa "justificación vacía"; un DEGRADED con justificación real sigue aceptándose (CU1).
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU9
name: A DEGRADED with an empty or blank justification is rejected at write
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment)
spec_version: CU9-v1
trigger: "The Orchestrator writes a FINDING-DEGRADED with the separator and no visible justification"
preconditions:
  - the ticket exists

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  justification: none
  rejected: false
  accepted: false
  error_code: none
  ticket_file_changed: false
  cause: none

success_postcondition:
  any:
    - all:
        - { op: eq, path: justification, value: blank }
        - { op: eq, path: rejected, value: true }
        - { op: eq, path: error_code, value: E_MALFORMED_FINDING_MARKER }
        - { op: eq, path: ticket_file_changed, value: false }
        - { op: eq, path: cause, value: empty_justification }
    - all:
        - { op: eq, path: justification, value: real }
        - { op: eq, path: accepted, value: true }
        - { op: eq, path: rejected, value: false }
failure_postcondition:
  all:
    - { op: eq, path: ticket_file_changed, value: false }

referenced_states:
  - justification
---

## Main flow

1. [write_degraded_empty_justification] Orchestrator: composes a FINDING-DEGRADED with the separator and an empty justification.
   - effect: { justification: blank }
   - goto: 2
2. [append_blank_degraded] Orchestrator: calls append_comment with it → rejected with E_MALFORMED_FINDING_MARKER, the ticket file does not change, and the message names the cause "justificación vacía".
   - requires: { op: eq, path: justification, value: blank }
   - effect: { rejected: true, error_code: E_MALFORMED_FINDING_MARKER, ticket_file_changed: false, cause: empty_justification }
   - goto: end_success

## Alternate flows

- 1a. condition: the justification is made only of spaces
  - anchor: 1
  - 1a1. [write_degraded_spaces_justification] Orchestrator: composes a FINDING-DEGRADED with the separator and a justification of spaces only.
    - effect: { justification: blank }
    - goto: 2
- 1b. condition: the justification is made only of invisible glyphs
  - anchor: 1
  - 1b1. [write_degraded_invisible_justification] Orchestrator: composes a FINDING-DEGRADED with the separator and a justification of invisible glyphs only.
    - effect: { justification: blank }
    - goto: 2
- 1c. condition: the DEGRADED carries a real justification (CU1)
  - anchor: 1
  - 1c1. [append_degraded_real_justification] Orchestrator: calls append_comment with a FINDING-DEGRADED with the separator and a real justification → it is still accepted.
    - effect: { justification: real, accepted: true, rejected: false }
    - goto: end_success

## Exception flows
