---
# approved: CU3: npm run test:all pasa salvo las fallas conocidas registradas.
# TASK-252 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: The release gate npm run test:all passes except for the recorded known failures
actor: Orchestrator
level: user_goal
scope: hivemind release gate (npm run test:all)
spec_version: CU3-v1
trigger: "The version bump is committed and the release gate runs"
preconditions:
  - the known failures are recorded

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  gate_ran: false
  unknown_failures: false
  gate_passed: false

success_postcondition:
  all:
    - { op: eq, path: gate_ran, value: true }
    - { op: eq, path: unknown_failures, value: false }
    - { op: eq, path: gate_passed, value: true }
failure_postcondition:
  all:
    - { op: eq, path: gate_ran, value: true }
    - { op: eq, path: gate_passed, value: false }

referenced_states:
  - gate_ran
  - unknown_failures
---

## Main flow

1. [run_test_all] Orchestrator: runs npm run test:all → every lane reports its results.
   - effect: { gate_ran: true }
   - goto: 2
2. [accept_only_known_failures] Orchestrator: every failure is one of the recorded known failures → the gate passes.
   - requires: { all: [ { op: eq, path: gate_ran, value: true }, { op: eq, path: unknown_failures, value: false } ] }
   - effect: { gate_passed: true }
   - goto: end_success

## Exception flows

- 2a. condition: test:all shows a failure that is not among the recorded known failures
  - anchor: 2
  - applies_when: { op: eq, path: gate_ran, value: true }
  - recovery: the failure is escalated to the human (CU4) and nothing is published
  - 2a1. [find_unknown_failure] Orchestrator: finds a failure that is not recorded as known → the gate does not pass.
    - effect: { unknown_failures: true, gate_passed: false }
    - goto: end_failure
