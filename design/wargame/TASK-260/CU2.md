---
# approved: CU2: la política de tests-after (CLAUDE.md, sección Testing / New-test budget, agents/developer.md y agents/reviewer.md con sus copias en plugin-root) se actualiza: un test nuevo solo se justifica si protege algo que el wargaming de Wrecker no ejecuta (comportamiento real del código, una regresión real, o un daño nombrado); un test que solo repite un caso que Wrecker ya ataca sobre el spec se marca como innecesario.
# TASK-260 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: The tests-after policy is updated in every named file with the justified and unnecessary test rule
actor: Developer
level: user_goal
scope: CLAUDE.md Testing / New-test budget, agents/developer.md, agents/reviewer.md and their plugin-root copies
spec_version: CU2-v1
trigger: "The ticket asks to update the tests-after policy"
preconditions:
  - the tests-after policy lives in CLAUDE.md, agents/developer.md, agents/reviewer.md and their plugin-root copies

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  claude_md_updated: false
  developer_md_updated: false
  reviewer_md_updated: false
  plugin_root_copies_updated: false
  justified_rule: none
  unnecessary_rule: none

success_postcondition:
  all:
    - { op: eq, path: claude_md_updated, value: true }
    - { op: eq, path: developer_md_updated, value: true }
    - { op: eq, path: reviewer_md_updated, value: true }
    - { op: eq, path: plugin_root_copies_updated, value: true }
    - { op: eq, path: justified_rule, value: protects_what_wrecker_does_not_execute }
    - { op: eq, path: unnecessary_rule, value: repeats_case_wrecker_attacks_on_spec }
failure_postcondition:
  any:
    - { op: eq, path: plugin_root_copies_updated, value: false }
    - { op: eq, path: justified_rule, value: none }
    - { op: eq, path: unnecessary_rule, value: none }

referenced_states:
  - claude_md_updated
  - developer_md_updated
  - reviewer_md_updated
---

## Main flow

1. [update_claude_md_testing] Developer: updates CLAUDE.md, Testing / New-test budget section → a new test is justified only if it protects something Wrecker's wargaming does not execute (real code behavior, a real regression, or a named harm); a test that only repeats a case Wrecker already attacks on the spec is marked unnecessary.
   - effect: { claude_md_updated: true, justified_rule: protects_what_wrecker_does_not_execute, unnecessary_rule: repeats_case_wrecker_attacks_on_spec }
   - goto: 2
2. [update_developer_md] Developer: updates agents/developer.md with the same rule.
   - requires: { op: eq, path: claude_md_updated, value: true }
   - effect: { developer_md_updated: true }
   - goto: 3
3. [update_reviewer_md] Developer: updates agents/reviewer.md with the same rule.
   - requires: { op: eq, path: developer_md_updated, value: true }
   - effect: { reviewer_md_updated: true }
   - goto: 4
4. [update_plugin_root_copies] Developer: updates the plugin-root copies of developer.md and reviewer.md with the same rule.
   - requires: { op: eq, path: reviewer_md_updated, value: true }
   - effect: { plugin_root_copies_updated: true }
   - goto: end_success

## Alternate flows

## Exception flows
