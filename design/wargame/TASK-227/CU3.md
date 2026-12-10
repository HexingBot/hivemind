---
# approved: CU3: la cantidad de tests y de assertions antes y después es la misma; no se borra nada.
# TASK-227 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: Test and assertion counts are the same before and after; nothing is deleted
actor: Orchestrator
level: user_goal
scope: hivemind e2e test suite before and after the speed-up change
spec_version: CU3-v1
trigger: "The speed-up change is applied to the e2e suite"
preconditions:
  - the e2e suite exists

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  counted_before: false
  change_applied: false
  counted_after: false
  tests_same: unknown
  assertions_same: unknown
  deleted_something: false

success_postcondition:
  all:
    - { op: eq, path: counted_before, value: true }
    - { op: eq, path: counted_after, value: true }
    - { op: eq, path: tests_same, value: true }
    - { op: eq, path: assertions_same, value: true }
    - { op: eq, path: deleted_something, value: false }
failure_postcondition:
  any:
    - { op: eq, path: tests_same, value: false }
    - { op: eq, path: assertions_same, value: false }
    - { op: eq, path: deleted_something, value: true }

referenced_states:
  - counted_before
  - change_applied
  - counted_after
---

## Main flow

1. [count_tests_and_assertions_before] Orchestrator: counts the tests and assertions before the change.
   - effect: { counted_before: true }
   - goto: 2
2. [apply_change_without_deleting] Orchestrator: applies the speed-up change without deleting anything.
   - requires: { op: eq, path: counted_before, value: true }
   - effect: { change_applied: true, deleted_something: false }
   - goto: 3
3. [count_tests_and_assertions_after] Orchestrator: counts the tests and assertions after the change → both counts equal the before counts.
   - requires: { op: eq, path: change_applied, value: true }
   - effect: { counted_after: true, tests_same: true, assertions_same: true }
   - goto: end_success
