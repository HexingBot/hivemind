---
# approved: CU5: append_comment con prosa que cita un marcador entre backticks, comillas dobles o un bloque cercado: se acepta sin aviso.
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU5
name: Prose that quotes a marker is accepted without warning
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment)
spec_version: CU5-v1
trigger: "The Orchestrator writes prose that mentions a marker"
preconditions:
  - the ticket exists

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  comment_written: false
  accepted: false
  warning_shown: false
  persisted: false

success_postcondition:
  all:
    - { op: eq, path: accepted, value: true }
    - { op: eq, path: warning_shown, value: false }
    - { op: eq, path: persisted, value: true }
failure_postcondition:
  all:
    - { op: eq, path: warning_shown, value: false }

referenced_states:
  - comment_written
---

## Main flow

1. [write_mention_backticks] Orchestrator: composes prose that quotes a marker between backticks.
   - effect: { comment_written: true }
   - goto: 2
2. [append_mention] Orchestrator: calls append_comment with it → accepted with no warning; the comment is persisted.
   - requires: { op: eq, path: comment_written, value: true }
   - effect: { accepted: true, warning_shown: false, persisted: true }
   - goto: end_success

## Alternate flows

- 1a. condition: the marker is quoted between double quotes
  - anchor: 1
  - 1a1. [write_mention_double_quotes] Orchestrator: composes prose that quotes a marker between double quotes.
    - effect: { comment_written: true }
    - goto: 2
- 1b. condition: the marker is quoted inside a fenced code block
  - anchor: 1
  - 1b1. [write_mention_fenced_block] Orchestrator: composes prose that quotes a marker inside a fenced block.
    - effect: { comment_written: true }
    - goto: 2

## Exception flows
