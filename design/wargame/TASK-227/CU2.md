---
# approved: CU2: se elige la dirección con una regla fijada de antemano: si domina la carga de archivos, se fusionan archivos de test del mismo módulo sin perder ningún test; si domina la ejecución, se reparte en corridas paralelas; si es mixto, el Orchestrator decide con los números (delegación del humano) y deja el motivo escrito.
# TASK-227 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: The speed-up direction is chosen by a rule fixed in advance from the measured breakdown
actor: Orchestrator
level: user_goal
scope: hivemind e2e test suite speed-up direction
spec_version: CU2-v1
trigger: "The measured breakdown of the e2e suite time is available"
preconditions:
  - the rule (loading dominates -> merge; execution dominates -> parallel; mixed -> Orchestrator decides) is fixed before looking at the numbers
  - the breakdown of the e2e suite time has been measured

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  rule_fixed: false
  dominant: none
  direction: none
  tests_lost: false
  reason_written: false

success_postcondition:
  all:
    - { op: eq, path: rule_fixed, value: true }
    - { op: eq, path: tests_lost, value: false }
    - any:
        - all:
            - { op: eq, path: dominant, value: execution }
            - { op: eq, path: direction, value: parallel }
        - all:
            - { op: eq, path: dominant, value: loading }
            - { op: eq, path: direction, value: merge_same_module }
        - all:
            - { op: eq, path: dominant, value: mixed }
            - { op: eq, path: reason_written, value: true }
            - any:
                - { op: eq, path: direction, value: parallel }
                - { op: eq, path: direction, value: merge_same_module }
failure_postcondition:
  any:
    - { op: eq, path: direction, value: none }
    - { op: eq, path: tests_lost, value: true }

referenced_states:
  - rule_fixed
  - dominant
---

## Main flow

1. [fix_rule_in_advance] Orchestrator: fixes the decision rule before reading the numbers.
   - effect: { rule_fixed: true }
   - goto: 2
2. [read_breakdown_execution_dominates] Orchestrator: reads the measured breakdown → real execution dominates.
   - requires: { op: eq, path: rule_fixed, value: true }
   - effect: { dominant: execution }
   - goto: 3
3. [split_into_parallel_runs] Orchestrator: applies the rule → the suite is split into parallel runs.
   - requires: { op: eq, path: dominant, value: execution }
   - effect: { direction: parallel }
   - goto: end_success

## Alternate flows

- 2a. condition: loading the test files dominates
  - anchor: 2
  - applies_when: { op: eq, path: rule_fixed, value: true }
  - 2a1. [read_breakdown_loading_dominates] Orchestrator: reads the measured breakdown → loading the test files dominates.
    - effect: { dominant: loading }
    - goto: 2a2
  - 2a2. [merge_same_module_files] Orchestrator: applies the rule → test files of the same module are merged without losing any test.
    - requires: { op: eq, path: dominant, value: loading }
    - effect: { direction: merge_same_module, tests_lost: false }
    - goto: end_success
- 2b. condition: the breakdown is mixed
  - anchor: 2
  - applies_when: { op: eq, path: rule_fixed, value: true }
  - 2b1. [read_breakdown_mixed] Orchestrator: reads the measured breakdown → neither part dominates.
    - effect: { dominant: mixed }
    - goto: 2b2
  - 2b2. [orchestrator_decides_with_numbers] Orchestrator: decides the direction with the numbers (human delegation) and writes the reason down.
    - requires: { op: eq, path: dominant, value: mixed }
    - effect: { direction: parallel, reason_written: true }
    - goto: end_success
