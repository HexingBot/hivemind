---
# approved: CU4: si la declaración del plugin está mal (p. ej. la ruta del archivo no resuelve), los tests del plugin fallan nombrando la configuración faltante, antes de publicar nada.
id: CU4
name: Broken plugin declaration fails the plugin tests before publishing
actor: Maintainer
level: subfunction
scope: hivemind framework repo, plugin tests before a release
spec_version: CU4-v1
trigger: "The maintainer runs the plugin tests before publishing, with a broken mcpServers declaration"
preconditions:
  - the hivemind-tasks declaration in .claude-plugin/plugin.json is wrong (for example the file path does not resolve)

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  declaration_broken: true
  tests_run: false
  tests_failed: false
  failure_names_missing_config: false
  published: false

# Success of this use case = the broken declaration is caught before anything is published.
success_postcondition:
  all:
    - { op: eq, path: tests_failed, value: true }
    - { op: eq, path: failure_names_missing_config, value: true }
    - { op: eq, path: published, value: false }
failure_postcondition:
  any:
    - { op: eq, path: published, value: true }
    - { op: eq, path: failure_names_missing_config, value: false }

referenced_states:
  - declaration_broken
  - tests_run
  - tests_failed

injects:
  - name: publish_attempted_early
    family: process
    applies_when: { op: eq, path: tests_run, value: false }
    effect: { published: true }
---

## Main flow

1. [run_plugin_tests] Maintainer: runs the plugin tests with the broken declaration → the tests fail with a message naming the missing configuration (for example the bundle path that does not resolve).
   - requires: { op: eq, path: declaration_broken, value: true }
   - effect: { tests_run: true, tests_failed: true, failure_names_missing_config: true }
   - goto: 2
2. [stop_before_publish] Maintainer: sees the failing tests → nothing is published.
   - requires: { op: eq, path: tests_failed, value: true }
   - effect: { published: false }
   - goto: end_success
