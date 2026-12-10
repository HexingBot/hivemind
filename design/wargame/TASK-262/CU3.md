---
# approved: CU3: un EPERM real que no viene de la contención (un archivo de solo lectura, por ejemplo) sigue fallando como error de permisos, sin quedar escondido detrás de reintentos infinitos.
# TASK-262 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: A real non-contention EPERM still fails as a permission error, not hidden behind endless retries
actor: Writer
level: user_goal
scope: hivemind src/task-store.js acquireTasksLock / appendComment on a path without write permission
spec_version: CU3-v1
trigger: "A writer writes a ticket where a real permission denial (e.g. a read-only file) applies, with no contention"
preconditions:
  - no other writer is contending for the lock
  - the target denies writes (for example a read-only file)

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  attempted: false
  error_kind: none
  retried_forever: false

success_postcondition:
  all:
    - { op: eq, path: error_kind, value: permission }
    - { op: eq, path: retried_forever, value: false }
failure_postcondition:
  any:
    - { op: eq, path: retried_forever, value: true }
    - { op: eq, path: error_kind, value: none }

referenced_states:
  - attempted
---

## Main flow

1. [attempt_write_on_denied_target] Writer: tries to write the ticket on a target that really denies writes → the write is attempted.
   - effect: { attempted: true }
   - goto: 2
2. [fail_as_permission_error] Writer: the write fails as a permission error, surfaced to the caller without endless retries.
   - requires: { op: eq, path: attempted, value: true }
   - effect: { error_kind: permission, retried_forever: false }
   - goto: end_success
