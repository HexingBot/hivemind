---
# approved: CU6: audit antes y después: bajan los falsos positivos por mala atribución, TASK-218 sigue not-corroborated, y la advertencia de CLAUDE.md (Live visibility) se actualiza.
# TASK-228 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU6
name: Audit before and after - misattribution false positives drop, TASK-218 stays not-corroborated, the CLAUDE.md warning is updated
actor: Human running the audit
level: user_goal
scope: node bin/audit-reviewer-verdict.js and CLAUDE.md "Live visibility" section
spec_version: CU6-v1
trigger: "The human runs node bin/audit-reviewer-verdict.js before and after TASK-228"

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  audit_before_run: false
  audit_after_run: false
  false_positives_dropped: false
  task218_not_corroborated: false
  claude_md_warning_updated: false

success_postcondition:
  all:
    - { op: eq, path: false_positives_dropped, value: true }
    - { op: eq, path: task218_not_corroborated, value: true }
    - { op: eq, path: claude_md_warning_updated, value: true }
failure_postcondition:
  any:
    - { op: eq, path: false_positives_dropped, value: false }
    - { op: eq, path: task218_not_corroborated, value: false }

referenced_states:
  - audit_before_run
  - audit_after_run
  - false_positives_dropped
---

## Main flow

1. [run_audit_before] Human running the audit: runs node bin/audit-reviewer-verdict.js before the change → records the count of not-corroborated results caused by misattribution.
   - effect: { audit_before_run: true }
   - goto: 2
2. [run_audit_after] Human running the audit: runs the audit again after the change → misattribution false positives are fewer than before, and TASK-218 is still not-corroborated.
   - requires: { op: eq, path: audit_before_run, value: true }
   - effect: { audit_after_run: true, false_positives_dropped: true, task218_not_corroborated: true }
   - goto: 3
3. [read_claude_md_warning] Human running the audit: reads CLAUDE.md's Live visibility section → its attribution warning describes what the mechanism does after the change.
   - requires: { all: [ { op: eq, path: audit_after_run, value: true }, { op: eq, path: false_positives_dropped, value: true } ] }
   - effect: { claude_md_warning_updated: true }
   - goto: end_success

## Alternate flows

## Exception flows
