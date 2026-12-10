---
# approved: CU2: una segunda sesión lee esos caminos de PROJECT.md sin volver a preguntarlos.
id: CU2
name: A second session reads the expected paths from PROJECT.md without asking again
actor: Second session
level: user_goal
scope: hivemind project whose PROJECT.md already holds the block 4 expected paths from the intake
spec_version: CU2-v1
trigger: "A new session starts in a project whose intake already saved the expected paths"
preconditions:
  - PROJECT.md holds the expected paths saved by the intake

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  project_md_has_paths: true
  session_started: false
  paths_known: false
  paths_asked_again: false

success_postcondition:
  all:
    - { op: eq, path: paths_known, value: true }
    - { op: eq, path: paths_asked_again, value: false }
failure_postcondition:
  all:
    - { op: eq, path: paths_known, value: false }

referenced_states:
  - project_md_has_paths
  - session_started
---

## Main flow

1. [start_second_session] Second session: starts in the project → it has no expected paths in memory.
   - effect: { session_started: true }
   - goto: 2
2. [read_paths_from_project_md] Second session: reads the expected paths from PROJECT.md → it knows the paths without asking the person for them again.
   - requires: { all: [ { op: eq, path: session_started, value: true }, { op: eq, path: project_md_has_paths, value: true } ] }
   - effect: { paths_known: true }
   - goto: end_success
