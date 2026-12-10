---
# approved: CU6: ningún camino de creación se bloquea por falta de tier.
# TASK-254 wargaming (Wrecker). Derived from the approved case text, not from the code.
# The creation paths are the three of this ticket: the new-task CLI, the backlog seeder and the board.
id: CU6
name: No creation path is blocked by a missing tier
actor: Ticket author
level: user_goal
scope: hivemind ticket creation paths (new-task CLI, backlog seeder, board)
spec_version: CU6-v1
trigger: "The ticket author creates a ticket without source_tier through each creation path"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  cli_created: false
  seeder_created: false
  board_created: false

success_postcondition:
  all:
    - { op: eq, path: cli_created, value: true }
    - { op: eq, path: seeder_created, value: true }
    - { op: eq, path: board_created, value: true }
failure_postcondition:
  any:
    - { op: eq, path: cli_created, value: false }
    - { op: eq, path: seeder_created, value: false }
    - { op: eq, path: board_created, value: false }

referenced_states:
  - cli_created
  - seeder_created
---

## Main flow

1. [create_via_cli_no_tier] Ticket author: runs node bin/new-task.js without --source-tier → the ticket is created; the missing tier does not block it.
   - effect: { cli_created: true }
   - goto: 2
2. [create_via_seeder_no_tier] Ticket author: runs the backlog seeder on a ticket with no source_tier → the ticket is created; the missing tier does not block it.
   - requires: { op: eq, path: cli_created, value: true }
   - effect: { seeder_created: true }
   - goto: 3
3. [create_via_board_no_tier] Ticket author: creates a ticket from the board with no source_tier → the ticket is created; the missing tier does not block it.
   - requires: { op: eq, path: seeder_created, value: true }
   - effect: { board_created: true }
   - goto: end_success

## Alternate flows

## Exception flows
