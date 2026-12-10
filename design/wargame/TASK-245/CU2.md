---
# approved: CU2: un ticket con requires_uat revisado antes de su UAT ya no recibe un HIGH automático por falta del comentario uat.
# TASK-245 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: A requires_uat ticket reviewed before its UAT gets no automatic HIGH for the missing uat comment
actor: Reviewer
level: user_goal
scope: hivemind review pass (agents/reviewer.md instructions)
spec_version: CU2-v1
trigger: "The reviewer reviews a requires_uat ticket whose UAT has not happened yet"
preconditions:
  - the ticket carries requires_uat true
  - the ticket has no uat comment yet

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  requires_uat: true
  uat_comment_present: false
  review_started: false
  review_done: false
  high_for_missing_uat: false

success_postcondition:
  all:
    - { op: eq, path: review_done, value: true }
    - { op: eq, path: high_for_missing_uat, value: false }
    - { op: eq, path: uat_comment_present, value: false }
failure_postcondition:
  all:
    - { op: eq, path: high_for_missing_uat, value: true }

referenced_states:
  - requires_uat
  - uat_comment_present
  - review_started
---

## Main flow

1. [start_review_requires_uat] Reviewer: starts the review of a requires_uat ticket that has no uat comment yet.
   - requires: { all: [ { op: eq, path: requires_uat, value: true }, { op: eq, path: uat_comment_present, value: false } ] }
   - effect: { review_started: true }
   - goto: 2
2. [finish_review_no_uat_high] Reviewer: finishes the review → the missing uat comment is a pending step (at most a note outside the verdict), never a HIGH.
   - requires: { op: eq, path: review_started, value: true }
   - effect: { review_done: true, high_for_missing_uat: false }
   - goto: end_success

## Alternate flows

## Exception flows
