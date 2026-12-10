---
# approved: CU2: un valor inválido (--source-tier T9) se rechaza con mensaje y código de error, sin crear el ticket.
# TASK-254 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: An invalid --source-tier value is rejected with a message and an error code, no ticket created
actor: Ticket author
level: user_goal
scope: hivemind CLI bin/new-task.js
spec_version: CU2-v1
trigger: "The ticket author runs node bin/new-task.js with --source-tier T9"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  command_run: false
  rejected: false
  error_message_shown: false
  exit_code_nonzero: false
  ticket_created: false

success_postcondition:
  all:
    - { op: eq, path: rejected, value: true }
    - { op: eq, path: error_message_shown, value: true }
    - { op: eq, path: exit_code_nonzero, value: true }
    - { op: eq, path: ticket_created, value: false }
failure_postcondition:
  any:
    - { op: eq, path: ticket_created, value: true }
    - { op: eq, path: exit_code_nonzero, value: false }

referenced_states:
  - command_run
  - rejected
---

## Main flow

1. [run_new_task_with_t9] Ticket author: runs node bin/new-task.js … --source-tier T9 → the CLI validates the value before writing anything.
   - effect: { command_run: true }
   - goto: 2
2. [read_rejection] Ticket author: reads the result → the CLI rejected T9 with a message on the output and a non-zero exit code, and no ticket file was written.
   - requires: { op: eq, path: command_run, value: true }
   - effect: { rejected: true, error_message_shown: true, exit_code_nonzero: true }
   - goto: end_success

## Alternate flows

## Exception flows
