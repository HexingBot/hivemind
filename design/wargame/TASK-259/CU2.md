---
# approved: CU2: un proyecto con wargame_engine: hivemind sigue usando hivemind; uno con wargame_engine: wrecker usa wrecker; el cambio con --set-wargame-engine sigue funcionando igual.
# TASK-259 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: A set wargame_engine keeps being used; --set-wargame-engine still switches it
actor: Orchestrator
level: user_goal
scope: hivemind bin/init.js --get-wargame-engine / --set-wargame-engine, Orchestrator wargaming step
spec_version: CU2-v1
trigger: "The Orchestrator reaches the wargaming step in a project whose PROJECT.md sets wargame_engine"
preconditions:
  - PROJECT.md exists with a wargame_engine line

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  engine_line: hivemind
  set_done: false
  get_run: false
  reported_engine: none
  orchestrator_asked: false
  engine_used: none

success_postcondition:
  all:
    - { op: eq, path: get_run, value: true }
    - { op: eq, path: orchestrator_asked, value: false }
    - any:
        - all:
            - { op: eq, path: engine_line, value: hivemind }
            - { op: eq, path: reported_engine, value: hivemind }
            - { op: eq, path: engine_used, value: hivemind }
        - all:
            - { op: eq, path: engine_line, value: wrecker }
            - { op: eq, path: reported_engine, value: wrecker }
            - { op: eq, path: engine_used, value: wrecker }
failure_postcondition:
  any:
    - { op: eq, path: orchestrator_asked, value: true }
    - { op: eq, path: reported_engine, value: none }

referenced_states:
  - engine_line
  - set_done
---

## Main flow

1. [run_get_with_hivemind_line] Orchestrator: runs --get-wargame-engine on a project with wargame_engine: hivemind → it reports hivemind as set, and the Orchestrator keeps using hivemind.
   - requires: { op: eq, path: engine_line, value: hivemind }
   - effect: { get_run: true, reported_engine: hivemind, engine_used: hivemind, orchestrator_asked: false }
   - goto: end_success

## Alternate flows

- 1a. condition: the project has wargame_engine: wrecker
  - anchor: 1
  - 1a1. [run_get_with_wrecker_line] Orchestrator: runs --get-wargame-engine on a project with wargame_engine: wrecker → it reports wrecker as set, and the Orchestrator uses wrecker.
    - effect: { engine_line: wrecker, get_run: true, reported_engine: wrecker, engine_used: wrecker, orchestrator_asked: false }
    - goto: end_success
- 1b. condition: the engine is changed with --set-wargame-engine
  - anchor: 1
  - 1b1. [set_wargame_engine_wrecker] Orchestrator: runs --set-wargame-engine wrecker → the wargame_engine line is replaced with wrecker, as before.
    - effect: { engine_line: wrecker, set_done: true }
    - goto: 1b2
  - 1b2. [run_get_after_set] Orchestrator: runs --get-wargame-engine at the next wargaming step → it reports wrecker as set, and the Orchestrator uses wrecker.
    - requires: { op: eq, path: set_done, value: true }
    - effect: { get_run: true, reported_engine: wrecker, engine_used: wrecker, orchestrator_asked: false }
    - goto: end_success

## Exception flows
