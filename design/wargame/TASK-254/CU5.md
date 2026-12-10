---
# approved: CU5: crear un ticket desde el board acepta source_tier; sin él, la respuesta trae el aviso y el board lo muestra.
# TASK-254 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU5
name: Creating a ticket from the board accepts source_tier; without it the response carries the warning and the board shows it
actor: Board user
level: user_goal
scope: hivemind task board (create form and create API)
spec_version: CU5-v1
trigger: "The board user opens the create form on the task board"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  form_open: false
  ticket_created: false
  ticket_has_tier: false
  response_has_warning: false
  board_shows_warning: false

success_postcondition:
  any:
    - all:
        - { op: eq, path: ticket_created, value: true }
        - { op: eq, path: ticket_has_tier, value: true }
    - all:
        - { op: eq, path: ticket_created, value: true }
        - { op: eq, path: ticket_has_tier, value: false }
        - { op: eq, path: response_has_warning, value: true }
        - { op: eq, path: board_shows_warning, value: true }
failure_postcondition:
  all:
    - { op: eq, path: ticket_created, value: false }

referenced_states:
  - form_open
  - ticket_created
  - response_has_warning
---

## Main flow

1. [open_create_form] Board user: opens the create form on the board → the form offers a source_tier field.
   - effect: { form_open: true }
   - goto: 2
2. [create_with_tier] Board user: submits the ticket with a source_tier → the board creates the ticket with that tier.
   - requires: { op: eq, path: form_open, value: true }
   - effect: { ticket_created: true, ticket_has_tier: true }
   - goto: end_success

## Alternate flows

- 2a. condition: the board user submits without a source_tier
  - anchor: 2
  - 2a1. [create_without_tier] Board user: submits the ticket with no source_tier → the board creates the ticket and the response carries the missing-source_tier warning.
    - requires: { op: eq, path: form_open, value: true }
    - effect: { ticket_created: true, ticket_has_tier: false, response_has_warning: true }
    - goto: 2a2
  - 2a2. [see_warning_on_board] Board user: looks at the board → the board shows the warning from the response.
    - requires: { all: [ { op: eq, path: ticket_created, value: true }, { op: eq, path: response_has_warning, value: true } ] }
    - effect: { board_shows_warning: true }
    - goto: end_success

## Exception flows
