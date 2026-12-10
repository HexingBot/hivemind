---
# approved: CU3: el tope de la Regla 3 se revisa con un número o regla nueva explícita y su motivo, y el reviewer sabe cuándo marcar un test como innecesario y con qué severidad.
# TASK-260 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: The Rule 3 cap is revised with an explicit number or rule and its reason, and the reviewer knows when and with what severity to mark a test unnecessary
actor: Developer
level: user_goal
scope: Rule 3 new-test cap (CLAUDE.md, agents/reviewer.md)
spec_version: CU3-v1
trigger: "The ticket asks to revise the Rule 3 cap"
preconditions:
  - Rule 3 caps new tests per ticket

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  cap_revised: false
  cap_explicit: false
  cap_reason_written: false
  reviewer_knows_when: false
  reviewer_knows_severity: false

success_postcondition:
  all:
    - { op: eq, path: cap_revised, value: true }
    - { op: eq, path: cap_explicit, value: true }
    - { op: eq, path: cap_reason_written, value: true }
    - { op: eq, path: reviewer_knows_when, value: true }
    - { op: eq, path: reviewer_knows_severity, value: true }
failure_postcondition:
  any:
    - { op: eq, path: cap_reason_written, value: false }
    - { op: eq, path: reviewer_knows_severity, value: false }

referenced_states:
  - cap_revised
---

## Main flow

1. [revise_rule3_cap] Developer: revises the Rule 3 cap with an explicit new number or rule and its reason.
   - effect: { cap_revised: true, cap_explicit: true, cap_reason_written: true }
   - goto: 2
2. [tell_reviewer_unnecessary_test] Developer: writes for the reviewer when to mark a test as unnecessary and with what severity.
   - requires: { op: eq, path: cap_revised, value: true }
   - effect: { reviewer_knows_when: true, reviewer_knows_severity: true }
   - goto: end_success

## Alternate flows

## Exception flows
