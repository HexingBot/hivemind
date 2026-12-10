---
# approved: CU4: la lista de primary_use_cases y la backlog sembrada no cambian.
id: CU4
name: primary_use_cases and the seeded backlog do not change
actor: Person
level: user_goal
scope: hivemind project intake (bin/init.js) with the new expected-paths field
spec_version: CU4-v1
trigger: "The person runs the project intake, which now also handles the expected-paths field"
preconditions:
  - the intake produces a primary_use_cases list and seeds a backlog

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  intake_started: false
  intake_done: false
  primary_use_cases_changed: false
  seeded_backlog_changed: false

success_postcondition:
  all:
    - { op: eq, path: intake_done, value: true }
    - { op: eq, path: primary_use_cases_changed, value: false }
    - { op: eq, path: seeded_backlog_changed, value: false }
failure_postcondition:
  any:
    - { op: eq, path: primary_use_cases_changed, value: true }
    - { op: eq, path: seeded_backlog_changed, value: true }

referenced_states:
  - intake_started
---

## Main flow

1. [start_intake] Person: starts the project intake → the intake asks its questions, the expected-paths block included.
   - effect: { intake_started: true }
   - goto: 2
2. [finish_intake] Person: completes the intake → the primary_use_cases list and the seeded backlog are the same as without the new field.
   - requires: { op: eq, path: intake_started, value: true }
   - effect: { intake_done: true }
   - goto: end_success
