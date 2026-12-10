---
# approved: CU7: CU¹, CU①, ＣＵ１, CU１, ＣU1, CU₁ o CU𝟏: rechazo; CU1, CU10, cu1, CU 1 y CU01 en ASCII siguen pasando.
id: CU7
name: Non-ASCII digit or letter forms of a case id are rejected; ASCII forms still pass
actor: Orchestrator
level: user_goal
scope: close_guard
spec_version: CU7-v1
trigger: "The Orchestrator posts a [WARGAMING] record and the close guard checks it"
initial_world:
  record_posted: false
  id_form: none
  verdict: pending
success_postcondition:
  any:
    - all:
        - { op: eq, path: id_form, value: non_ascii }
        - { op: eq, path: verdict, value: rejected }
    - all:
        - { op: eq, path: id_form, value: ascii }
        - { op: eq, path: verdict, value: pass }
failure_postcondition:
  any:
    - all:
        - { op: eq, path: id_form, value: non_ascii }
        - { op: eq, path: verdict, value: pass }
    - all:
        - { op: eq, path: id_form, value: ascii }
        - { op: eq, path: verdict, value: rejected }
referenced_states:
  - record_posted
  - id_form
---

## Main flow

1. [post_non_ascii_id] Orchestrator: posts a record whose Atacado line names CU¹, CU①, ＣＵ１, CU１, ＣU1, CU₁ or CU𝟏.
   - effect: { record_posted: true, id_form: non_ascii }
   - goto: 2
2. [guard_rejects_non_ascii] Close guard: checks the wargaming record → it rejects it.
   - requires: { all: [ { op: eq, path: record_posted, value: true }, { op: eq, path: id_form, value: non_ascii } ] }
   - effect: { verdict: rejected }
   - goto: end_success

## Alternate flows

- 1a. condition: the line names CU1, CU10, cu1, CU 1 or CU01 in ASCII
  - anchor: 1
  - 1a1. [post_ascii_id] Orchestrator: posts a record whose Atacado line names CU1, CU10, cu1, CU 1 or CU01 in ASCII.
    - effect: { record_posted: true, id_form: ascii }
    - goto: 1a2
  - 1a2. [guard_passes_ascii] Close guard: checks the wargaming record → it still passes.
    - requires: { all: [ { op: eq, path: record_posted, value: true }, { op: eq, path: id_form, value: ascii } ] }
    - effect: { verdict: pass }
    - goto: end_success

## Exception flows
