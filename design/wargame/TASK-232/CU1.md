---
# approved: CU1: el intake de un proyecto guarda en PROJECT.md el bloque de caminos esperados del pedido: el principal y los alternativos y de fallo.
id: CU1
name: Intake persists block 4 expected paths (main, alternatives, failures) in PROJECT.md
actor: Person
level: user_goal
scope: hivemind project intake (bin/init.js) writing PROJECT.md
spec_version: CU1-v1
trigger: "The person runs the project intake on a project that has no PROJECT.md yet"
preconditions:
  - PROJECT.md does not exist yet

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  intake_started: false
  block4_answered: false
  project_md_written: false
  saved_main_path: false
  saved_alternative_paths: false
  saved_failure_paths: false

success_postcondition:
  all:
    - { op: eq, path: project_md_written, value: true }
    - { op: eq, path: saved_main_path, value: true }
    - { op: eq, path: saved_alternative_paths, value: true }
    - { op: eq, path: saved_failure_paths, value: true }
failure_postcondition:
  all:
    - { op: eq, path: project_md_written, value: false }

referenced_states:
  - intake_started
  - block4_answered
---

## Main flow

1. [start_intake] Person: starts the project intake → the intake asks the pedido blocks, including block 4 (expected paths).
   - effect: { intake_started: true }
   - goto: 2
2. [answer_block4_paths] Person: gives the main path, the alternative paths and the failure paths for block 4 → the intake keeps all three.
   - requires: { op: eq, path: intake_started, value: true }
   - effect: { block4_answered: true }
   - goto: 3
3. [write_project_md] Person: confirms the intake → the intake writes PROJECT.md with the block 4 expected paths: the main one, the alternatives and the failures.
   - requires: { op: eq, path: block4_answered, value: true }
   - effect: { project_md_written: true, saved_main_path: true, saved_alternative_paths: true, saved_failure_paths: true }
   - goto: end_success
