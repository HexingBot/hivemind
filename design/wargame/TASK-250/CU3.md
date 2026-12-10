---
# approved: CU3: append_comment con [FINDING-DEGRADED: WG-2 falso positivo] (sin separador): mismo rechazo, con la causa "falta el separador".
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
# "mismo rechazo" = CU2's rejection: E_MALFORMED_FINDING_MARKER and the ticket file does not change.
id: CU3
name: A FINDING-DEGRADED without the separator is rejected at write
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment)
spec_version: CU3-v1
trigger: "The Orchestrator writes [FINDING-DEGRADED: WG-2 falso positivo]"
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
  cause: none

success_postcondition:
  all:
    - { op: eq, path: rejected, value: true }
    - { op: eq, path: error_code, value: E_MALFORMED_FINDING_MARKER }
    - { op: eq, path: ticket_file_changed, value: false }
    - { op: eq, path: cause, value: missing_separator }
failure_postcondition:
  all:
    - { op: eq, path: ticket_file_changed, value: false }

referenced_states:
  - comment_written
---

## Main flow

1. [write_degraded_no_separator] Orchestrator: composes `[FINDING-DEGRADED: WG-2 falso positivo]` (no separator between id and justification).
   - effect: { comment_written: true }
   - goto: 2
2. [append_degraded_no_separator] Orchestrator: calls append_comment with it → same rejection as CU2 (E_MALFORMED_FINDING_MARKER, ticket file unchanged), with the cause "falta el separador".
   - requires: { op: eq, path: comment_written, value: true }
   - effect: { rejected: true, error_code: E_MALFORMED_FINDING_MARKER, ticket_file_changed: false, cause: missing_separator }
   - goto: end_success

## Alternate flows

## Exception flows
