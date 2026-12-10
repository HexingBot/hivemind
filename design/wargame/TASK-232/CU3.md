---
# approved: CU3: un PROJECT.md previo sin el campo sigue siendo válido; correr el intake sobre un proyecto existente no lo cambia.
id: CU3
name: An older PROJECT.md without the field stays valid and the intake does not change it
actor: Person
level: user_goal
scope: hivemind project with a PROJECT.md written before the expected-paths field existed
spec_version: CU3-v1
trigger: "The person works in a project whose PROJECT.md predates the expected-paths field"
preconditions:
  - PROJECT.md exists and has no expected-paths field

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  project_md_exists: true
  project_md_has_field: false
  validated: false
  project_md_valid: false
  intake_run: false
  project_md_changed: false

success_postcondition:
  all:
    - { op: eq, path: project_md_valid, value: true }
    - { op: eq, path: intake_run, value: true }
    - { op: eq, path: project_md_changed, value: false }
failure_postcondition:
  any:
    - { op: eq, path: project_md_valid, value: false }
    - { op: eq, path: project_md_changed, value: true }

referenced_states:
  - project_md_exists
  - validated
---

## Main flow

1. [read_existing_project_md] Person: has the older PROJECT.md without the field read and validated → it is still valid.
   - requires: { op: eq, path: project_md_exists, value: true }
   - effect: { validated: true, project_md_valid: true }
   - goto: 2
2. [run_intake_on_existing_project] Person: runs the intake on the existing project → the intake does not change PROJECT.md.
   - requires: { op: eq, path: validated, value: true }
   - effect: { intake_run: true }
   - goto: end_success
