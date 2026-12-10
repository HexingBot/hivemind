---
# approved: CU1: append_comment con [FINDING-HIGH: WG-1] x y después [FINDING-DEGRADED: WG-1 — falso positivo medido]: ambos se aceptan como hoy y el cierre lo cuenta como cerrado.
# TASK-250 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: A valid HIGH and its valid DEGRADED are accepted and counted closed
actor: Orchestrator
level: user_goal
scope: hivemind task store (append_comment / close guard)
spec_version: CU1-v1
trigger: "The Orchestrator records a HIGH finding and later downgrades it with append_comment"
preconditions:
  - the ticket exists and is not done

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  high_persisted: false
  degraded_persisted: false
  high_open: false
  rejected: false
  close_counts_closed: false

success_postcondition:
  all:
    - { op: eq, path: high_persisted, value: true }
    - { op: eq, path: degraded_persisted, value: true }
    - { op: eq, path: rejected, value: false }
    - { op: eq, path: high_open, value: false }
    - { op: eq, path: close_counts_closed, value: true }
failure_postcondition:
  all:
    - { op: eq, path: rejected, value: false }

referenced_states:
  - high_persisted
  - high_open
---

## Main flow

1. [append_high_wg1] Orchestrator: append_comment with `[FINDING-HIGH: WG-1] x` → the comment is accepted as today and persisted; the close guard sees WG-1 open.
   - effect: { high_persisted: true, high_open: true }
   - goto: 2
2. [append_degraded_wg1] Orchestrator: append_comment with `[FINDING-DEGRADED: WG-1 — falso positivo medido]` → the comment is accepted as today and persisted.
   - requires: { op: eq, path: high_persisted, value: true }
   - effect: { degraded_persisted: true }
   - goto: 3
3. [evaluate_close_guard] Orchestrator: the close guard reads the ticket's comments → it counts WG-1 as closed.
   - requires: { op: eq, path: high_open, value: true }
   - effect: { high_open: false, close_counts_closed: true }
   - goto: end_success

## Alternate flows

## Exception flows
