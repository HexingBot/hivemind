---
# approved: CU5: CLAUDE.md, la skill orchestrator-routing y su copia en plugin-root dicen que wrecker es el defecto y, en el procedimiento de Wrecker no conectado, dan los dos comandos de instalación y la verificación con /mcp; la opción de usar hivemind UNA VEZ sigue requiriendo que el humano la elija.
# TASK-259 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU5
name: Docs say wrecker is the default and the not-connected procedure gives install commands, /mcp check and a human-chosen hivemind-once option
actor: Reader
level: user_goal
scope: hivemind CLAUDE.md, .claude/skills/orchestrator-routing/SKILL.md, plugin-root skills/orchestrator-routing/SKILL.md
spec_version: CU5-v1
trigger: "A reader (human or Orchestrator) reads the three documents, then follows the Wrecker-not-connected procedure"
preconditions:
  - the TASK-259 change is in the repo

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  claude_md_read: false
  skill_read: false
  plugin_copy_read: false
  claude_md_says_default_wrecker: false
  skill_says_default_wrecker: false
  plugin_copy_says_default_wrecker: false
  install_commands_given: false
  mcp_check_given: false
  options_offered: false
  human_chose_hivemind_once: false
  engine_used: none

success_postcondition:
  all:
    - { op: eq, path: claude_md_says_default_wrecker, value: true }
    - { op: eq, path: skill_says_default_wrecker, value: true }
    - { op: eq, path: plugin_copy_says_default_wrecker, value: true }
    - { op: eq, path: install_commands_given, value: true }
    - { op: eq, path: mcp_check_given, value: true }
    - { op: eq, path: human_chose_hivemind_once, value: true }
    - { op: eq, path: engine_used, value: hivemind }
failure_postcondition:
  any:
    - { op: eq, path: human_chose_hivemind_once, value: false }
    - { op: eq, path: install_commands_given, value: false }

referenced_states:
  - claude_md_read
  - skill_read
  - plugin_copy_read
  - options_offered
---

## Main flow

1. [read_claude_md] Reader: reads CLAUDE.md → it says wrecker is the default, and its Wrecker-not-connected procedure gives the two install commands and the /mcp verification.
   - effect: { claude_md_read: true, claude_md_says_default_wrecker: true, install_commands_given: true, mcp_check_given: true }
   - goto: 2
2. [read_orchestrator_routing_skill] Reader: reads the orchestrator-routing skill → it says wrecker is the default, and its not-connected procedure gives the two install commands and the /mcp verification.
   - requires: { op: eq, path: claude_md_read, value: true }
   - effect: { skill_read: true, skill_says_default_wrecker: true }
   - goto: 3
3. [read_plugin_root_skill_copy] Reader: reads the plugin-root copy of the skill → it says the same: wrecker is the default, two install commands, /mcp verification.
   - requires: { op: eq, path: skill_read, value: true }
   - effect: { plugin_copy_read: true, plugin_copy_says_default_wrecker: true }
   - goto: 4
4. [offer_not_connected_options] Orchestrator: follows the Wrecker-not-connected procedure → offers the options, one being to use hivemind ONCE, which only the human can choose.
   - requires: { op: eq, path: plugin_copy_read, value: true }
   - effect: { options_offered: true }
   - goto: 5
5. [human_chooses_hivemind_once] Human: chooses to use hivemind ONCE → the wargaming runs on hivemind this once, by the human's choice.
   - requires: { op: eq, path: options_offered, value: true }
   - effect: { human_chose_hivemind_once: true, engine_used: hivemind }
   - goto: end_success

## Alternate flows

## Exception flows
