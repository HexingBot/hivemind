---
# approved: CU4: append_comment con [FINDING-HIGH: <250 chars sin espacios>] o con un id con espacios (también RESOLVED): mismo rechazo, con la causa "id inválido".
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
# "mismo rechazo" = CU2's rejection: E_MALFORMED_FINDING_MARKER and the ticket file does not change.
id: CU4
name: A HIGH or RESOLVED with an invalid id is rejected at write
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment)
spec_version: CU4-v1
trigger: "The Orchestrator writes a HIGH or RESOLVED marker whose id is invalid"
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
    - { op: eq, path: cause, value: invalid_id }
failure_postcondition:
  all:
    - { op: eq, path: ticket_file_changed, value: false }

referenced_states:
  - comment_written
---

## Main flow

1. [write_high_250_char_id] Orchestrator: composes `[FINDING-HIGH: <250 chars without spaces>]`.
   - effect: { comment_written: true }
   - goto: 2
2. [append_invalid_id_marker] Orchestrator: calls append_comment with it → same rejection as CU2 (E_MALFORMED_FINDING_MARKER, ticket file unchanged), with the cause "id inválido".
   - requires: { op: eq, path: comment_written, value: true }
   - effect: { rejected: true, error_code: E_MALFORMED_FINDING_MARKER, ticket_file_changed: false, cause: invalid_id }
   - goto: end_success

## Alternate flows

- 1a. condition: the HIGH marker's id contains spaces
  - anchor: 1
  - 1a1. [write_high_spaced_id] Orchestrator: composes a FINDING-HIGH whose id contains spaces.
    - effect: { comment_written: true }
    - goto: 2
- 1b. condition: the marker is a RESOLVED with a 250-char id without spaces
  - anchor: 1
  - 1b1. [write_resolved_250_char_id] Orchestrator: composes `[FINDING-RESOLVED: <250 chars without spaces>]`.
    - effect: { comment_written: true }
    - goto: 2
- 1c. condition: the marker is a RESOLVED whose id contains spaces
  - anchor: 1
  - 1c1. [write_resolved_spaced_id] Orchestrator: composes a FINDING-RESOLVED whose id contains spaces.
    - effect: { comment_written: true }
    - goto: 2

## Exception flows
