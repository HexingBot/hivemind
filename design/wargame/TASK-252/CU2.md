---
# approved: CU2: tras claude plugin update, el MCP instalado escribe closed_at al cerrar y acepta un comentario sobre un ticket done con closed_at.
# TASK-252 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU2
name: After plugin update the installed MCP writes closed_at on close and accepts a comment on a done ticket with closed_at
actor: Orchestrator
level: user_goal
scope: installed hivemind plugin MCP server (close_task, append_comment)
spec_version: CU2-v2
trigger: "claude plugin update hivemind has run"
preconditions:
  - version 0.24.0 is published locally

fog:
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  plugin_updated: false
  installed_mcp_is_new: false
  ticket_done: false
  closed_at_written: false
  comment_on_done_accepted: false

success_postcondition:
  all:
    - { op: eq, path: plugin_updated, value: true }
    - { op: eq, path: ticket_done, value: true }
    - { op: eq, path: closed_at_written, value: true }
    - { op: eq, path: comment_on_done_accepted, value: true }
failure_postcondition:
  any:
    - { op: eq, path: closed_at_written, value: false }
    - { op: eq, path: comment_on_done_accepted, value: false }

referenced_states:
  - plugin_updated
  - installed_mcp_is_new
  - ticket_done
  - closed_at_written
---

## Main flow

1. [run_plugin_update] Orchestrator: runs claude plugin update hivemind → the installed plugin moves to 0.24.0.
   - effect: { plugin_updated: true, installed_mcp_is_new: true }
   - goto: 2
2. [close_ticket_with_installed_mcp] Orchestrator: closes a ticket through the installed MCP close_task → the ticket is done and closed_at is written.
   - requires: { all: [ { op: eq, path: plugin_updated, value: true }, { op: eq, path: installed_mcp_is_new, value: true } ] }
   - effect: { ticket_done: true, closed_at_written: true }
   - goto: 3
3. [comment_on_done_ticket] Orchestrator: appends a comment to the done ticket that has closed_at → the installed MCP accepts it.
   - requires: { all: [ { op: eq, path: ticket_done, value: true }, { op: eq, path: closed_at_written, value: true } ] }
   - effect: { comment_on_done_accepted: true }
   - goto: end_success
