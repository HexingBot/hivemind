---
# approved: CU3: un valor inválido a mano sigue dando status invalid y el Orchestrator pregunta; nunca se elige en silencio (ni siquiera el defecto).
# TASK-259 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: A hand-edited invalid wargame_engine gives status invalid and the Orchestrator asks
actor: Orchestrator
level: user_goal
scope: hivemind bin/init.js --get-wargame-engine, Orchestrator wargaming step
spec_version: CU3-v1
trigger: "The Orchestrator reaches the wargaming step in a project whose wargame_engine line holds an invalid hand-edited value"
preconditions:
  - PROJECT.md has a wargame_engine line with an invalid value written by hand

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  engine_line: invalid_value
  get_run: false
  reported_status: none
  orchestrator_asked: false
  engine_chosen_silently: false
  engine_used: none

success_postcondition:
  all:
    - { op: eq, path: get_run, value: true }
    - { op: eq, path: reported_status, value: invalid }
    - { op: eq, path: orchestrator_asked, value: true }
    - { op: eq, path: engine_chosen_silently, value: false }
    - { op: eq, path: engine_used, value: none }
failure_postcondition:
  any:
    - { op: eq, path: engine_chosen_silently, value: true }
    - { op: eq, path: reported_status, value: none }

referenced_states:
  - engine_line
  - reported_status
---

## Main flow

1. [run_get_with_invalid_line] Orchestrator: runs --get-wargame-engine on a project whose wargame_engine line holds an invalid hand-edited value → it still reports status invalid.
   - requires: { op: eq, path: engine_line, value: invalid_value }
   - effect: { get_run: true, reported_status: invalid }
   - goto: 2
2. [ask_human_engine] Orchestrator: reads status invalid → asks the human which engine to use; it never picks one silently, not even the default.
   - requires: { op: eq, path: reported_status, value: invalid }
   - effect: { orchestrator_asked: true, engine_chosen_silently: false, engine_used: none }
   - goto: end_success

## Alternate flows

## Exception flows
