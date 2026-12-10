---
# approved: CU4: el intake de un proyecto nuevo (bin/init.js / init-project) escribe wargame_engine: wrecker en PROJECT.md.
# TASK-259 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: New-project intake writes wargame_engine wrecker into PROJECT.md
actor: Human
level: user_goal
scope: hivemind bin/init.js intake wizard / init-project command
spec_version: CU4-v1
trigger: "The human runs the intake (bin/init.js or init-project) on a new project"
preconditions:
  - the project has no PROJECT.md yet

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  project_md_exists: false
  intake_done: false
  engine_line: none

success_postcondition:
  all:
    - { op: eq, path: intake_done, value: true }
    - { op: eq, path: project_md_exists, value: true }
    - { op: eq, path: engine_line, value: wrecker }
failure_postcondition:
  any:
    - { op: eq, path: project_md_exists, value: false }
    - { op: eq, path: engine_line, value: none }

referenced_states:
  - project_md_exists
---

## Main flow

1. [run_intake_new_project] Human: runs the intake (bin/init.js / init-project) on a new project → PROJECT.md is written with the line wargame_engine: wrecker.
   - requires: { op: eq, path: project_md_exists, value: false }
   - effect: { intake_done: true, project_md_exists: true, engine_line: wrecker }
   - goto: end_success

## Alternate flows

## Exception flows
