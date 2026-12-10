---
# approved: CU6: commands/init-project.md y la plantilla del pedido describen solo lo que el intake realmente guarda.
id: CU6
name: init-project.md and the pedido template describe only what the intake really saves
actor: Reader
level: user_goal
scope: commands/init-project.md and docs/PLANTILLA-PEDIDO.md versus what bin/init.js persists in PROJECT.md
spec_version: CU6-v1
trigger: "A reader reads commands/init-project.md and the pedido template to learn what the intake saves"
preconditions:
  - the intake persists the expected-paths field (or that it was skipped) in PROJECT.md

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  read_command_doc: false
  read_template: false
  docs_claim_unsaved_data: false

success_postcondition:
  all:
    - { op: eq, path: read_command_doc, value: true }
    - { op: eq, path: read_template, value: true }
    - { op: eq, path: docs_claim_unsaved_data, value: false }
failure_postcondition:
  all:
    - { op: eq, path: docs_claim_unsaved_data, value: true }

referenced_states:
  - read_command_doc
---

## Main flow

1. [read_init_project_doc] Reader: reads commands/init-project.md → it describes only what the intake really saves in PROJECT.md.
   - effect: { read_command_doc: true }
   - goto: 2
2. [read_pedido_template] Reader: reads the pedido template → it describes only what the intake really saves.
   - requires: { op: eq, path: read_command_doc, value: true }
   - effect: { read_template: true }
   - goto: end_success
