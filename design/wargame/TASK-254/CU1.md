---
# approved: CU1: node bin/new-task.js … --source-tier T1 crea el ticket con ese tier y pasa check:calibration.
# TASK-254 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: new-task with --source-tier T1 creates the ticket with that tier and passes check:calibration
actor: Ticket author
level: user_goal
scope: hivemind CLI bin/new-task.js and npm run check:calibration
spec_version: CU1-v1
trigger: "The ticket author runs node bin/new-task.js with --source-tier T1"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  ticket_created: false
  ticket_tier: none
  calibration_run: false
  calibration_passes: false

success_postcondition:
  all:
    - { op: eq, path: ticket_created, value: true }
    - { op: eq, path: ticket_tier, value: T1 }
    - { op: eq, path: calibration_run, value: true }
    - { op: eq, path: calibration_passes, value: true }
failure_postcondition:
  all:
    - { op: eq, path: calibration_passes, value: false }

referenced_states:
  - ticket_created
  - ticket_tier
  - calibration_run
---

## Main flow

1. [run_new_task_with_t1] Ticket author: runs node bin/new-task.js … --source-tier T1 → the CLI creates the ticket with source_tier T1.
   - effect: { ticket_created: true, ticket_tier: T1 }
   - goto: 2
2. [run_check_calibration] Ticket author: runs check:calibration → the check runs over the board including the new ticket.
   - requires: { all: [ { op: eq, path: ticket_created, value: true }, { op: eq, path: ticket_tier, value: T1 } ] }
   - effect: { calibration_run: true, calibration_passes: true }
   - goto: end_success

## Alternate flows

## Exception flows
