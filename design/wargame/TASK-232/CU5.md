---
# approved: CU5: si la persona salta el bloque, el intake guarda que se saltó, lo dice, y no inventa caminos.
id: CU5
name: Skipping block 4 is saved as skipped, announced, and no paths are invented
actor: Person
level: user_goal
scope: hivemind project intake (bin/init.js) writing PROJECT.md
spec_version: CU5-v1
trigger: "The person runs the project intake and skips the expected-paths block"
preconditions:
  - PROJECT.md does not exist yet

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  intake_started: false
  block4_skipped: false
  skip_announced: false
  project_md_written: false
  saved_skipped: false
  paths_invented: false

success_postcondition:
  all:
    - { op: eq, path: project_md_written, value: true }
    - { op: eq, path: saved_skipped, value: true }
    - { op: eq, path: skip_announced, value: true }
    - { op: eq, path: paths_invented, value: false }
failure_postcondition:
  any:
    - { op: eq, path: paths_invented, value: true }
    - { op: eq, path: project_md_written, value: false }

referenced_states:
  - intake_started
  - block4_skipped
---

## Main flow

1. [start_intake] Person: starts the project intake → the intake reaches block 4 (expected paths).
   - effect: { intake_started: true }
   - goto: 2
2. [skip_block4] Person: skips block 4 → the intake says the block was skipped.
   - requires: { op: eq, path: intake_started, value: true }
   - effect: { block4_skipped: true, skip_announced: true }
   - goto: 3
3. [write_project_md_skipped] Person: confirms the intake → the intake writes PROJECT.md recording that block 4 was skipped, with no invented paths.
   - requires: { op: eq, path: block4_skipped, value: true }
   - effect: { project_md_written: true, saved_skipped: true }
   - goto: end_success
