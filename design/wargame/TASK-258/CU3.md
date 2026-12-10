---
# approved: CU3: el .mcp.json raíz ya no existe; los tres tests que fijan dónde se declara el servidor apuntan al lugar nuevo y la documentación que nombra el lugar viejo está actualizada.
id: CU3
name: Root .mcp.json gone, location tests and docs point to plugin.json
actor: Maintainer
level: subfunction
scope: hivemind framework repo
spec_version: CU3-v1
trigger: "The maintainer checks the repo after the TASK-258 change"
preconditions:
  - the change of TASK-258 is committed

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  root_mcp_json_present: false
  checked_file: false
  tests_point_to_new_location: true
  tests_run: false
  tests_pass: false
  docs_name_old_location: false
  docs_checked: false

success_postcondition:
  all:
    - { op: eq, path: root_mcp_json_present, value: false }
    - { op: eq, path: tests_point_to_new_location, value: true }
    - { op: eq, path: tests_pass, value: true }
    - { op: eq, path: docs_name_old_location, value: false }
    - { op: eq, path: docs_checked, value: true }
failure_postcondition:
  any:
    - { op: eq, path: root_mcp_json_present, value: true }
    - { op: eq, path: tests_pass, value: false }
    - { op: eq, path: docs_name_old_location, value: true }

referenced_states:
  - root_mcp_json_present
  - checked_file
  - tests_point_to_new_location
  - tests_run
  - docs_name_old_location

injects:
  - name: doc_still_names_root_mcp_json
    family: data
    applies_when: { op: eq, path: docs_checked, value: false }
    effect: { docs_name_old_location: true }
---

## Main flow

1. [check_root_mcp_json] Maintainer: looks for .mcp.json at the repo root → it does not exist.
   - requires: { op: eq, path: root_mcp_json_present, value: false }
   - effect: { checked_file: true }
   - goto: 2
2. [run_three_location_tests] Maintainer: runs the three tests that pin where the server is declared → they read .claude-plugin/plugin.json and pass.
   - requires: { all: [ { op: eq, path: checked_file, value: true }, { op: eq, path: tests_point_to_new_location, value: true } ] }
   - effect: { tests_run: true, tests_pass: true }
   - goto: 3
3. [check_docs_for_old_location] Maintainer: searches the docs for the old location → no doc names the root .mcp.json as where the server is declared.
   - requires: { all: [ { op: eq, path: tests_run, value: true }, { op: eq, path: docs_name_old_location, value: false } ] }
   - effect: { docs_checked: true }
   - goto: end_success
