---
# approved: CU1: primero se mide en qué se va el tiempo de la suite e2e: arranque de procesos, carga de los archivos de test y ejecución real, con números reales en esta máquina.
# TASK-227 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: The e2e suite time is first measured and split into process startup, test-file loading and real execution
actor: Orchestrator
level: user_goal
scope: hivemind e2e test suite timing on this machine
spec_version: CU1-v1
trigger: "Before choosing how to speed up the e2e suite, its time is measured"
preconditions:
  - the e2e suite runs on this machine

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  suite_run: false
  startup_measured: false
  collect_measured: false
  execution_measured: false
  numbers_real: false
  reported: false

success_postcondition:
  all:
    - { op: eq, path: suite_run, value: true }
    - { op: eq, path: startup_measured, value: true }
    - { op: eq, path: collect_measured, value: true }
    - { op: eq, path: execution_measured, value: true }
    - { op: eq, path: numbers_real, value: true }
    - { op: eq, path: reported, value: true }
failure_postcondition:
  any:
    - { op: eq, path: reported, value: false }
    - { op: eq, path: numbers_real, value: false }

referenced_states:
  - suite_run
  - startup_measured
  - collect_measured
  - execution_measured
---

## Main flow

1. [run_e2e_suite_on_this_machine] Orchestrator: runs the e2e suite on this machine and captures its timings → real measured numbers exist.
   - effect: { suite_run: true, numbers_real: true }
   - goto: 2
2. [measure_process_startup] Orchestrator: reads the time spent starting processes from the real run.
   - requires: { op: eq, path: suite_run, value: true }
   - effect: { startup_measured: true }
   - goto: 3
3. [measure_test_file_loading] Orchestrator: reads the time spent loading (collecting) the test files from the real run.
   - requires: { op: eq, path: suite_run, value: true }
   - effect: { collect_measured: true }
   - goto: 4
4. [measure_real_execution] Orchestrator: reads the time spent in real test execution from the real run.
   - requires: { op: eq, path: suite_run, value: true }
   - effect: { execution_measured: true }
   - goto: 5
5. [report_breakdown] Orchestrator: reports the breakdown of startup, loading and execution with the real numbers.
   - requires: { all: [ { op: eq, path: startup_measured, value: true }, { op: eq, path: collect_measured, value: true }, { op: eq, path: execution_measured, value: true } ] }
   - effect: { reported: true }
   - goto: end_success
