---
# approved: CU4: si el ticket propone usar el ancla en vivo de Wrecker (anchor.target) para atacar código real en lugar de tests, queda medido qué costaría y si funciona en este repo, o descartado con su motivo.
# TASK-260 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: A proposal to use Wrecker's live anchor is either measured (cost and whether it works) or discarded with its reason
actor: Developer
level: user_goal
scope: TASK-260 decision on Wrecker live anchor (anchor.target)
spec_version: CU4-v1
trigger: "The ticket proposes using Wrecker's live anchor (anchor.target) to attack real code instead of tests"
preconditions:
  - the ticket proposes using the live anchor instead of tests

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  proposal_made: true
  decision: none
  cost_measured: false
  works_in_repo_measured: false
  discard_reason_written: false

success_postcondition:
  any:
    - all:
        - { op: eq, path: decision, value: measured }
        - { op: eq, path: cost_measured, value: true }
        - { op: eq, path: works_in_repo_measured, value: true }
    - all:
        - { op: eq, path: decision, value: discarded }
        - { op: eq, path: discard_reason_written, value: true }
failure_postcondition:
  all:
    - { op: eq, path: decision, value: none }

referenced_states:
  - proposal_made
---

## Main flow

1. [measure_live_anchor] Developer: measures what using the live anchor would cost and whether it works in this repo.
   - requires: { op: eq, path: proposal_made, value: true }
   - effect: { decision: measured, cost_measured: true, works_in_repo_measured: true }
   - goto: end_success

## Alternate flows

- 1a. condition: the live anchor proposal is discarded instead of measured
  - anchor: 1
  - applies_when: { op: eq, path: proposal_made, value: true }
  - 1a1. [discard_live_anchor] Developer: discards the live anchor proposal and writes its reason.
    - effect: { decision: discarded, discard_reason_written: true }
    - goto: end_success

## Exception flows
