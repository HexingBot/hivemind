---
# approved: CU3: new-task sin el flag sigue creando el ticket e imprime el aviso, que ahora nombra el flag.
# TASK-254 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: new-task without the flag still creates the ticket and prints the warning naming the flag
actor: Ticket author
level: user_goal
scope: hivemind CLI bin/new-task.js
spec_version: CU3-v1
trigger: "The ticket author runs node bin/new-task.js without --source-tier"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  command_run: false
  ticket_created: false
  warning_printed: false
  warning_names_flag: false

success_postcondition:
  all:
    - { op: eq, path: ticket_created, value: true }
    - { op: eq, path: warning_printed, value: true }
    - { op: eq, path: warning_names_flag, value: true }
failure_postcondition:
  any:
    - { op: eq, path: ticket_created, value: false }
    - { op: eq, path: warning_printed, value: false }

referenced_states:
  - command_run
  - ticket_created
---

## Main flow

1. [run_new_task_without_flag] Ticket author: runs node bin/new-task.js … without --source-tier → the CLI creates the ticket with no source_tier.
   - effect: { command_run: true, ticket_created: true }
   - goto: 2
2. [read_warning] Ticket author: reads the output → it carries the missing-source_tier warning, which names the --source-tier flag.
   - requires: { all: [ { op: eq, path: command_run, value: true }, { op: eq, path: ticket_created, value: true } ] }
   - effect: { warning_printed: true, warning_names_flag: true }
   - goto: end_success

## Alternate flows

## Exception flows
