---
# approved: CU6: sobre un ticket que ya tiene un marcador malformado viejo, append_comment con un comentario sin marcadores: se acepta; solo se juzga el comentario nuevo.
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU6
name: A clean comment on a ticket with an old malformed marker is accepted
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment)
spec_version: CU6-v1
trigger: "The Orchestrator appends a marker-free comment to a ticket that already holds an old malformed marker"
preconditions:
  - the ticket already holds an old malformed marker

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  old_malformed_present: true
  comment_written: false
  accepted: false
  persisted: false
  judged: none

success_postcondition:
  all:
    - { op: eq, path: accepted, value: true }
    - { op: eq, path: persisted, value: true }
    - { op: eq, path: judged, value: new_comment_only }
    - { op: eq, path: old_malformed_present, value: true }
failure_postcondition:
  all:
    - { op: eq, path: judged, value: new_comment_only }

referenced_states:
  - old_malformed_present
  - comment_written
---

## Main flow

1. [write_clean_comment] Orchestrator: composes a comment with no markers.
   - requires: { op: eq, path: old_malformed_present, value: true }
   - effect: { comment_written: true }
   - goto: 2
2. [append_clean_comment] Orchestrator: calls append_comment with it → accepted; only the new comment is judged, the old malformed marker is left as it is.
   - requires: { op: eq, path: comment_written, value: true }
   - effect: { accepted: true, persisted: true, judged: new_comment_only }
   - goto: end_success

## Alternate flows

## Exception flows
