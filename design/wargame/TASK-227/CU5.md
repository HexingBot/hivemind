---
# approved: CU5: test:all muestra solo las fallas conocidas antes y después, con la cantidad de archivos y tests anotada en ambos momentos.
# TASK-227 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU5
name: test:all shows only the known failures before and after, with file and test counts noted both times
actor: Orchestrator
level: user_goal
scope: hivemind npm run test:all before and after the speed-up change
spec_version: CU5-v1
trigger: "test:all is run before and after the speed-up change"
preconditions:
  - the set of known failures is listed before the run

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  ran_before: false
  only_known_before: unknown
  counts_before_noted: false
  ran_after: false
  only_known_after: unknown
  counts_after_noted: false

success_postcondition:
  all:
    - { op: eq, path: ran_before, value: true }
    - { op: eq, path: only_known_before, value: true }
    - { op: eq, path: counts_before_noted, value: true }
    - { op: eq, path: ran_after, value: true }
    - { op: eq, path: only_known_after, value: true }
    - { op: eq, path: counts_after_noted, value: true }
failure_postcondition:
  any:
    - { op: eq, path: only_known_before, value: false }
    - { op: eq, path: only_known_after, value: false }

referenced_states:
  - ran_before
  - ran_after
---

## Main flow

1. [run_test_all_before] Orchestrator: runs test:all before the change → only the known failures show, and the file and test counts are noted.
   - effect: { ran_before: true, only_known_before: true, counts_before_noted: true }
   - goto: 2
2. [run_test_all_after] Orchestrator: runs test:all after the change → only the known failures show, and the file and test counts are noted.
   - requires: { op: eq, path: ran_before, value: true }
   - effect: { ran_after: true, only_known_after: true, counts_after_noted: true }
   - goto: end_success
