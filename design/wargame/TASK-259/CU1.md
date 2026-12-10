---
# approved: CU1: en un proyecto cuyo PROJECT.md no tiene la línea wargame_engine, --get-wargame-engine informa wrecker como motor a usar (marcado como valor por defecto, distinguible de uno fijado), y el Orchestrator no pregunta.
# TASK-259 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: No wargame_engine line reports wrecker as the default and the Orchestrator does not ask
actor: Orchestrator
level: user_goal
scope: hivemind bin/init.js --get-wargame-engine, Orchestrator wargaming step
spec_version: CU1-v1
trigger: "The Orchestrator reaches the wargaming step and runs --get-wargame-engine"
preconditions:
  - PROJECT.md exists and has no wargame_engine line

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  engine_line_present: false
  get_run: false
  reported_engine: none
  reported_as_default: false
  orchestrator_asked: false
  engine_used: none

success_postcondition:
  all:
    - { op: eq, path: get_run, value: true }
    - { op: eq, path: reported_engine, value: wrecker }
    - { op: eq, path: reported_as_default, value: true }
    - { op: eq, path: orchestrator_asked, value: false }
    - { op: eq, path: engine_used, value: wrecker }
failure_postcondition:
  any:
    - { op: eq, path: orchestrator_asked, value: true }
    - { op: eq, path: reported_engine, value: none }

referenced_states:
  - engine_line_present
  - get_run
---

## Main flow

1. [run_get_wargame_engine] Orchestrator: runs --get-wargame-engine on a project whose PROJECT.md has no wargame_engine line → it reports wrecker as the engine to use, marked as the default value, distinguishable from a set one.
   - requires: { op: eq, path: engine_line_present, value: false }
   - effect: { get_run: true, reported_engine: wrecker, reported_as_default: true }
   - goto: 2
2. [use_reported_engine] Orchestrator: reads the result → uses wrecker without asking the human.
   - requires: { op: eq, path: get_run, value: true }
   - effect: { engine_used: wrecker, orchestrator_asked: false }
   - goto: end_success

## Alternate flows

## Exception flows
