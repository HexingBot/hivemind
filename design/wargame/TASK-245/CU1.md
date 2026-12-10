---
# approved: CU1: agents/reviewer.md, su copia en .claude y reviews/REVIEWER-CHECKLIST.md ya no piden al reviewer confirmar que los e2e corrieron en el wargaming ni que exista un comentario uat; cada chequeo nombra el paso dueño (wargaming para los e2e, el close guard para el UAT).
# TASK-245 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU1
name: Reviewer docs no longer ask for post-pass e2e runs or the uat comment; owners named
actor: Reviewer
level: user_goal
scope: hivemind reviewer instructions (agents/reviewer.md, .claude/agents/reviewer.md, reviews/REVIEWER-CHECKLIST.md)
spec_version: CU1-v1
trigger: "The reviewer reads its instructions and checklist before a review pass"
preconditions:
  - the change a229191 + 3d308da is on main

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  agent_doc_read: false
  claude_copy_read: false
  checklist_read: false
  asks_e2e_ran: true
  asks_uat_comment: true
  e2e_owner_named: false
  uat_owner_named: false

success_postcondition:
  all:
    - { op: eq, path: agent_doc_read, value: true }
    - { op: eq, path: claude_copy_read, value: true }
    - { op: eq, path: checklist_read, value: true }
    - { op: eq, path: asks_e2e_ran, value: false }
    - { op: eq, path: asks_uat_comment, value: false }
    - { op: eq, path: e2e_owner_named, value: true }
    - { op: eq, path: uat_owner_named, value: true }
failure_postcondition:
  all:
    - { op: eq, path: asks_e2e_ran, value: true }

referenced_states:
  - agent_doc_read
  - claude_copy_read
---

## Main flow

1. [read_agent_reviewer_md] Reviewer: reads agents/reviewer.md → it does not ask to confirm that the e2e ran at wargaming (owner: the wargaming step) nor that a uat comment exists (owner: the close guard).
   - effect: { agent_doc_read: true, asks_e2e_ran: false, asks_uat_comment: false, e2e_owner_named: true, uat_owner_named: true }
   - goto: 2
2. [read_claude_copy_reviewer_md] Reviewer: reads .claude/agents/reviewer.md → same wording as agents/reviewer.md, same owners named.
   - requires: { op: eq, path: agent_doc_read, value: true }
   - effect: { claude_copy_read: true }
   - goto: 3
3. [read_reviewer_checklist] Reviewer: reads reviews/REVIEWER-CHECKLIST.md → the items say do NOT check that e2e ran (wargaming owns it) and do NOT require a uat comment (close guard owns it).
   - requires: { op: eq, path: claude_copy_read, value: true }
   - effect: { checklist_read: true }
   - goto: end_success

## Alternate flows

## Exception flows
