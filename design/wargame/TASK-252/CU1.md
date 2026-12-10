---
# approved: CU1: .claude-plugin/plugin.json pasa a 0.24.0 y CHANGELOG.md gana una entrada [0.24.0] que resume lo cerrado desde 0.23.0; docs/index.html y tests/publish-config.spec.js se actualizan como en el bump anterior.
# TASK-252 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: Version bump to 0.24.0 with changelog entry and the same companion files as the previous bump
actor: Orchestrator
level: user_goal
scope: hivemind release files (.claude-plugin/plugin.json, CHANGELOG.md, docs/index.html, tests/publish-config.spec.js)
spec_version: CU1-v1
trigger: "The release ticket asks for a new plugin version after 0.23.0"
preconditions:
  - .claude-plugin/plugin.json is at 0.23.0

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  plugin_version: "0.23.0"
  changelog_entry: false
  changelog_summarizes_since_0230: false
  docs_index_updated: false
  publish_spec_updated: false

success_postcondition:
  all:
    - { op: eq, path: plugin_version, value: "0.24.0" }
    - { op: eq, path: changelog_entry, value: true }
    - { op: eq, path: changelog_summarizes_since_0230, value: true }
    - { op: eq, path: docs_index_updated, value: true }
    - { op: eq, path: publish_spec_updated, value: true }
failure_postcondition:
  { op: eq, path: plugin_version, value: "0.23.0" }

referenced_states:
  - plugin_version
  - changelog_entry
  - docs_index_updated
---

## Main flow

1. [bump_plugin_json] Orchestrator: sets .claude-plugin/plugin.json version to 0.24.0.
   - effect: { plugin_version: "0.24.0" }
   - goto: 2
2. [add_changelog_entry] Orchestrator: adds a [0.24.0] entry to CHANGELOG.md summarizing what was closed since 0.23.0.
   - requires: { op: eq, path: plugin_version, value: "0.24.0" }
   - effect: { changelog_entry: true, changelog_summarizes_since_0230: true }
   - goto: 3
3. [update_docs_index] Orchestrator: updates docs/index.html as in the previous bump.
   - requires: { op: eq, path: changelog_entry, value: true }
   - effect: { docs_index_updated: true }
   - goto: 4
4. [update_publish_spec] Orchestrator: updates tests/publish-config.spec.js as in the previous bump.
   - requires: { op: eq, path: docs_index_updated, value: true }
   - effect: { publish_spec_updated: true }
   - goto: end_success
