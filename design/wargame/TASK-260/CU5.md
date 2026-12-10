---
# approved: CU5: no se borra ningún test existente en este ticket; el retiro de tests sigue la política de retiro de TASK-215, y cualquier candidato a retiro queda listado como propuesta para el humano.
# TASK-260 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU5
name: No existing test is deleted; retirement follows TASK-215 and any candidate is listed as a proposal for the human
actor: Developer
level: user_goal
scope: TASK-260 diff over tests/
spec_version: CU5-v1
trigger: "The ticket changes the test policy"
preconditions:
  - the TASK-215 retirement policy exists

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  tests_deleted: 0
  candidate_found: false
  retirement_policy: none
  candidates_listed_as_proposal: false

success_postcondition:
  all:
    - { op: eq, path: tests_deleted, value: 0 }
    - { op: eq, path: retirement_policy, value: task_215 }
    - any:
        - { op: eq, path: candidate_found, value: false }
        - { op: eq, path: candidates_listed_as_proposal, value: true }
failure_postcondition:
  any:
    - { op: eq, path: tests_deleted, value: 1 }
    - { op: eq, path: retirement_policy, value: none }

referenced_states:
  - retirement_policy
---

## Main flow

1. [keep_existing_tests] Developer: deletes no existing test in this ticket; test retirement follows the TASK-215 retirement policy.
   - effect: { tests_deleted: 0, retirement_policy: task_215 }
   - goto: end_success

## Alternate flows

- 1a. condition: there is a retirement candidate
  - anchor: 1
  - 1a1. [list_retirement_candidate] Developer: finds a retirement candidate and lists it as a proposal for the human, deletes no test, and follows the TASK-215 retirement policy.
    - effect: { candidate_found: true, tests_deleted: 0, retirement_policy: task_215, candidates_listed_as_proposal: true }
    - goto: end_success

## Exception flows
