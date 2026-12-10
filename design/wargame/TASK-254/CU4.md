---
# approved: CU4: el backlog seeder muestra el aviso por cada ticket que crea sin tier, en vez de descartarlo en silencio.
# TASK-254 wargaming (Wrecker). Derived from the approved case text, not from the code.
# Modelled with a seed run that creates two tickets without tier; the promise is one shown warning per ticket.
id: CU4
name: The backlog seeder shows the warning for every ticket it creates without a tier
actor: Seeder user
level: user_goal
scope: hivemind backlog seeder
spec_version: CU4-v1
trigger: "The seeder user runs the backlog seeder over a backlog of two tickets with no source_tier"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  seeder_started: false
  tickets_created: 0
  warnings_shown: 0
  seeder_done: false

success_postcondition:
  all:
    - { op: eq, path: seeder_done, value: true }
    - { op: eq, path: tickets_created, value: 2 }
    - { op: eq, path: warnings_shown, value: 2 }
failure_postcondition:
  all:
    - { op: eq, path: seeder_done, value: false }

referenced_states:
  - seeder_started
  - tickets_created
---

## Main flow

1. [run_seeder] Seeder user: runs the backlog seeder → it starts creating the backlog's tickets.
   - effect: { seeder_started: true }
   - goto: 2
2. [seed_first_ticket] Seeder user: the seeder creates the first ticket with no source_tier → it shows the missing-source_tier warning for that ticket.
   - requires: { all: [ { op: eq, path: seeder_started, value: true }, { op: eq, path: tickets_created, value: 0 } ] }
   - effect: { tickets_created: 1, warnings_shown: 1 }
   - goto: 3
3. [seed_second_ticket] Seeder user: the seeder creates the second ticket with no source_tier → it shows the missing-source_tier warning for that ticket too.
   - requires: { op: eq, path: tickets_created, value: 1 }
   - effect: { tickets_created: 2, warnings_shown: 2 }
   - goto: 4
4. [read_seeder_output] Seeder user: reads the seeder output → one warning per created ticket, none discarded.
   - requires: { op: eq, path: tickets_created, value: 2 }
   - effect: { seeder_done: true }
   - goto: end_success

## Alternate flows

## Exception flows
