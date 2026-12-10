---
# approved: CU1: queda escrito, con evidencia de los registros [WARGAMING] reales de los tickets cerrados con Wrecker, qué verifica Wrecker en este repo (specs, dry run, run_session, ancla) y qué no verifica (ejecución del código).
# TASK-260 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: What Wrecker verifies and does not verify is written with evidence from real WARGAMING records
actor: Developer
level: user_goal
scope: hivemind testing policy docs (CLAUDE.md and related)
spec_version: CU1-v1
trigger: "The ticket asks to document what Wrecker verifies in this repo"
preconditions:
  - tickets closed with Wrecker carry real [WARGAMING] records

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  evidence_read: false
  verifies_written: false
  verifies_items: none
  not_verifies_written: false
  not_verifies_item: none
  evidence_cited: false

success_postcondition:
  all:
    - { op: eq, path: evidence_cited, value: true }
    - { op: eq, path: verifies_written, value: true }
    - { op: eq, path: verifies_items, value: specs_dry_run_run_session_anchor }
    - { op: eq, path: not_verifies_written, value: true }
    - { op: eq, path: not_verifies_item, value: code_execution }
failure_postcondition:
  any:
    - { op: eq, path: evidence_cited, value: false }
    - { op: eq, path: not_verifies_written, value: false }

referenced_states:
  - evidence_read
  - verifies_written
---

## Main flow

1. [read_wargaming_records] Developer: reads the real [WARGAMING] records of the tickets closed with Wrecker → the evidence is gathered.
   - effect: { evidence_read: true }
   - goto: 2
2. [write_what_wrecker_verifies] Developer: writes, citing that evidence, what Wrecker verifies in this repo (specs, dry run, run_session, anchor).
   - requires: { op: eq, path: evidence_read, value: true }
   - effect: { verifies_written: true, verifies_items: specs_dry_run_run_session_anchor, evidence_cited: true }
   - goto: 3
3. [write_what_wrecker_does_not_verify] Developer: writes what Wrecker does not verify (execution of the code).
   - requires: { op: eq, path: verifies_written, value: true }
   - effect: { not_verifies_written: true, not_verifies_item: code_execution }
   - goto: end_success

## Alternate flows

## Exception flows
