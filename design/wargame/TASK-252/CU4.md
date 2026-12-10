---
# approved: CU4: si test:all muestra fallas nuevas, no se publica y se escala al humano.
# TASK-252 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: New test:all failures block publishing and are escalated to the human
actor: Orchestrator
level: user_goal
scope: hivemind release gate decision (publish or escalate)
spec_version: CU4-v1
trigger: "npm run test:all has finished on the release commit"
preconditions:
  - the known failures are recorded

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  new_failures: false
  failures_checked: false
  published: false
  escalated: false

success_postcondition:
  all:
    - { op: eq, path: failures_checked, value: true }
    - { op: eq, path: new_failures, value: true }
    - { op: eq, path: published, value: false }
    - { op: eq, path: escalated, value: true }
failure_postcondition:
  { op: eq, path: published, value: false }

referenced_states:
  - new_failures
  - failures_checked
  - published
---

## Main flow

1. [compare_failures_to_known] Orchestrator: compares the test:all failures with the recorded known failures → a new failure is found.
   - effect: { failures_checked: true, new_failures: true }
   - goto: 2
2. [withhold_publish] Orchestrator: does not publish the release.
   - requires: { all: [ { op: eq, path: new_failures, value: true }, { op: eq, path: published, value: false } ] }
   - goto: 3
3. [escalate_to_human] Orchestrator: escalates the new failures to the human.
   - requires: { op: eq, path: failures_checked, value: true }
   - effect: { escalated: true }
   - goto: end_success
