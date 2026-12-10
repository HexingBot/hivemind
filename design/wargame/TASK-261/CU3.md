---
# approved: CU3: la detección se hace una sola vez en un helper compartido, probando crear un symlink real en un directorio temporal, no por process.platform.
id: CU3
name: Symlink capability detected once in a shared helper by creating a real symlink in a temp dir
actor: Test runner
level: user_goal
scope: test_suite
spec_version: CU3-v1
trigger: "The test runner loads the test files that use symlinks"
initial_world:
  probe_count: 0
  detection_method: none
  temp_dir_used: false
  platform_checked: false
  result_shared: false
success_postcondition:
  all:
    - { op: eq, path: probe_count, value: 1 }
    - { op: eq, path: detection_method, value: real_symlink }
    - { op: eq, path: temp_dir_used, value: true }
    - { op: eq, path: platform_checked, value: false }
    - { op: eq, path: result_shared, value: true }
failure_postcondition:
  { op: eq, path: platform_checked, value: true }
referenced_states:
  - probe_count
---

## Main flow

1. [load_shared_helper] Test runner: loads the shared helper from the test files → the helper runs the detection.
   - requires: { op: eq, path: probe_count, value: 0 }
   - goto: 2
2. [probe_real_symlink] Test runner: the helper tries to create a real symlink in a temporary directory, not by process.platform → the result is recorded once.
   - effect: { probe_count: { inc: 1 }, detection_method: real_symlink, temp_dir_used: true, platform_checked: false }
   - goto: 3
3. [reuse_detection_result] Test runner: every symlink test reads the shared result without detecting again.
   - effect: { result_shared: true }
   - goto: end_success

## Alternate flows

## Exception flows
