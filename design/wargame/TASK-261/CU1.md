---
# approved: CU1: en una máquina que no puede crear symlinks, esos tests se saltan con un motivo visible (skip con mensaje que dice que el entorno no permite symlinks), en vez de fallar con EPERM.
id: CU1
name: Symlink tests skip with a visible reason on a machine that cannot create symlinks
actor: Test runner
level: user_goal
scope: test_suite
spec_version: CU1-v1
preconditions:
  - the machine cannot create symlinks
trigger: "The test runner runs the symlink tests"
initial_world:
  can_symlink: false
  test_outcome: not_run
  skip_message: null
  failed_with_eperm: false
success_postcondition:
  all:
    - { op: eq, path: test_outcome, value: skipped }
    - { op: matches, path: skip_message, value: "does not allow creating symlinks" }
    - { op: eq, path: failed_with_eperm, value: false }
failure_postcondition:
  { op: eq, path: failed_with_eperm, value: true }
referenced_states:
  - can_symlink
---

## Main flow

1. [run_symlink_tests] Test runner: runs the symlink tests on a machine that cannot create symlinks → each test checks the capability first.
   - requires: { op: eq, path: can_symlink, value: false }
   - goto: 2
2. [skip_with_reason] Test runner: the test is skipped with a visible message saying the environment does not allow symlinks, instead of failing with EPERM.
   - effect: { test_outcome: skipped, skip_message: "the environment does not allow creating symlinks", failed_with_eperm: false }
   - goto: end_success

## Alternate flows

## Exception flows
