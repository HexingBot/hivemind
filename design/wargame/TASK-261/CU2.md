---
# approved: CU2: en una máquina que sí puede (Linux, o Windows con Modo desarrollador), los 8 tests siguen corriendo y fallando si el guard se rompe; la detección de capacidad no esconde una falla real del guard.
id: CU2
name: On a machine that can create symlinks the 8 tests run and fail if the guard breaks
actor: Test runner
level: user_goal
scope: test_suite
spec_version: CU2-v1
preconditions:
  - the machine can create symlinks (Linux, or Windows with Developer Mode)
trigger: "The test runner runs the 8 symlink tests"
initial_world:
  can_symlink: true
  guard_broken: false
  tests_ran: 0
  test_outcome: not_run
  skipped: false
success_postcondition:
  all:
    - { op: eq, path: tests_ran, value: 8 }
    - { op: eq, path: test_outcome, value: passed }
    - { op: eq, path: skipped, value: false }
failure_postcondition:
  all:
    - { op: eq, path: tests_ran, value: 8 }
    - { op: eq, path: guard_broken, value: true }
    - { op: eq, path: test_outcome, value: failed }
    - { op: eq, path: skipped, value: false }
referenced_states:
  - can_symlink
  - guard_broken
---

## Main flow

1. [detect_capability] Test runner: the capability detection runs on a machine that can create symlinks → the tests are not skipped.
   - requires: { op: eq, path: can_symlink, value: true }
   - effect: { skipped: false }
   - goto: 2
2. [run_eight_tests] Test runner: runs the 8 tests with the guard intact → they pass.
   - requires: { op: eq, path: guard_broken, value: false }
   - effect: { tests_ran: 8, test_outcome: passed }
   - goto: end_success

## Alternate flows

## Exception flows

- 2a. condition: the guard is broken
  - anchor: 2
  - recovery: the failing tests expose the broken guard so it can be fixed; the capability detection does not hide it
  - 2a1. [run_eight_tests_guard_broken] Test runner: runs the 8 tests with the guard broken → they still run and fail.
    - effect: { guard_broken: true, tests_ran: 8, test_outcome: failed, skipped: false }
    - goto: end_failure
