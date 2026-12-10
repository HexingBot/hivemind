---
# approved: CU2: append_comment con un FINDING-DEGRADED cuyo "]" cae más allá del scan cap (justificación de 732 chars): se rechaza con E_MALFORMED_FINDING_MARKER, el archivo del ticket no cambia, y el mensaje nombra la causa (el "]" más allá de 500) y el máximo de justificación.
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: An over-cap FINDING-DEGRADED is rejected at write with the real cause
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment)
spec_version: CU2-v1
trigger: "The Orchestrator writes a FINDING-DEGRADED with a 732-char justification"
preconditions:
  - the ticket exists

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  comment_written: false
  rejected: false
  error_code: none
  ticket_file_changed: false
  message_names_bracket_beyond_500: false
  message_names_max_justification: false

success_postcondition:
  all:
    - { op: eq, path: rejected, value: true }
    - { op: eq, path: error_code, value: E_MALFORMED_FINDING_MARKER }
    - { op: eq, path: ticket_file_changed, value: false }
    - { op: eq, path: message_names_bracket_beyond_500, value: true }
    - { op: eq, path: message_names_max_justification, value: true }
failure_postcondition:
  all:
    - { op: eq, path: ticket_file_changed, value: false }

referenced_states:
  - comment_written
---

## Main flow

1. [write_overcap_degraded] Orchestrator: composes a FINDING-DEGRADED whose justification is 732 chars, so its "]" falls beyond the 500-char scan cap.
   - effect: { comment_written: true }
   - goto: 2
2. [append_overcap_degraded] Orchestrator: calls append_comment with it → rejected with E_MALFORMED_FINDING_MARKER, the ticket file does not change, and the message names the cause (the "]" beyond 500) and the maximum justification.
   - requires: { op: eq, path: comment_written, value: true }
   - effect: { rejected: true, error_code: E_MALFORMED_FINDING_MARKER, ticket_file_changed: false, message_names_bracket_beyond_500: true, message_names_max_justification: true }
   - goto: end_success

## Alternate flows

## Exception flows
