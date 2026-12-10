---
# approved: CU2: si es un defecto del producto, una escritura concurrente legítima sobre el mismo ticket nunca deja escapar un EPERM crudo: o reintenta y gana, o falla con el error tipado E_TASK_MUTATION_LOCK_TIMEOUT; y ningún comentario se pierde.
# TASK-262 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: A legitimate concurrent write on the same ticket never leaks raw EPERM and loses no comment
actor: Writer
level: user_goal
scope: hivemind src/task-store.js acquireTasksLock / appendComment under contention
spec_version: CU2-v1
trigger: "Two or more writers append comments to the same ticket at the same time"
preconditions:
  - the raw EPERM under contention is a product defect
  - another writer holds or races for the same ticket's lock

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  contended: false
  raw_eperm_escaped: false
  result: none
  comment_lost: false

success_postcondition:
  all:
    - { op: eq, path: result, value: written }
    - { op: eq, path: raw_eperm_escaped, value: false }
    - { op: eq, path: comment_lost, value: false }
failure_postcondition:
  all:
    - { op: eq, path: result, value: typed_lock_timeout }
    - { op: eq, path: raw_eperm_escaped, value: false }
    - { op: eq, path: comment_lost, value: false }

referenced_states:
  - contended
---

## Main flow

1. [start_concurrent_write] Writer: starts appending a comment to a ticket another writer is also writing → the lock is contended.
   - effect: { contended: true }
   - goto: 2
2. [retry_and_win] Writer: the lock attempt hits contention, the writer retries and wins the lock → the comment is written and no committed comment is lost.
   - requires: { op: eq, path: contended, value: true }
   - effect: { result: written, raw_eperm_escaped: false, comment_lost: false }
   - goto: end_success

## Exception flows

- 2a. condition: the writer keeps losing the lock until the wait limit
  - anchor: 2
  - applies_when: { op: eq, path: contended, value: true }
  - recovery: the caller gets the typed E_TASK_MUTATION_LOCK_TIMEOUT and can retry the write
  - 2a1. [fail_with_typed_lock_timeout] Writer: gives up → fails with the typed error E_TASK_MUTATION_LOCK_TIMEOUT, not a raw EPERM, and no comment already written is lost.
    - effect: { result: typed_lock_timeout, raw_eperm_escaped: false, comment_lost: false }
    - goto: end_failure
