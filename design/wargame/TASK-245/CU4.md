---
# approved: CU4: los demás chequeos del reviewer no cambian y las copias de los archivos de agentes quedan idénticas.
# TASK-245 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: The other reviewer checks are unchanged and the agent file copies stay identical
actor: Reviewer
level: user_goal
scope: hivemind reviewer instructions (agents/reviewer.md, .claude/agents/reviewer.md, reviews/REVIEWER-CHECKLIST.md)
spec_version: CU4-v1
trigger: "Someone compares the reviewer files after the change with the files before it"
preconditions:
  - the change a229191 + 3d308da is on main

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  other_checks_compared: false
  other_checks_unchanged: false
  copies_compared: false
  copies_identical: false

success_postcondition:
  all:
    - { op: eq, path: other_checks_unchanged, value: true }
    - { op: eq, path: copies_identical, value: true }
failure_postcondition:
  any:
    - { op: eq, path: other_checks_unchanged, value: false }
    - { op: eq, path: copies_identical, value: false }

referenced_states:
  - other_checks_compared
---

## Main flow

1. [compare_other_reviewer_checks] Reviewer: compares every reviewer check other than the e2e-ran and uat-comment checks with its version before the change → none changed.
   - effect: { other_checks_compared: true, other_checks_unchanged: true }
   - goto: 2
2. [compare_agent_file_copies] Reviewer: compares agents/reviewer.md with .claude/agents/reviewer.md → they are identical.
   - requires: { op: eq, path: other_checks_compared, value: true }
   - effect: { copies_compared: true, copies_identical: true }
   - goto: end_success

## Alternate flows

## Exception flows
