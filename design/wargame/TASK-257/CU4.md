---
# approved: CU4: un cliente MCP cuyo comentario se rechaza recibe el código E_MALFORMED_FINDING_MARKER, no solo el mensaje.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU4
name: An MCP client whose comment is rejected receives the E_MALFORMED_FINDING_MARKER code
actor: MCP client
level: user_goal
scope: hivemind MCP server (append_comment)
spec_version: CU4-v1
trigger: "An MCP client calls append_comment with a comment that is rejected"
preconditions:
  - the ticket exists

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  comment_rejected: false
  response_code: none
  response_message: false

success_postcondition:
  all:
    - { op: eq, path: comment_rejected, value: true }
    - { op: eq, path: response_code, value: E_MALFORMED_FINDING_MARKER }
    - { op: eq, path: response_message, value: true }
failure_postcondition:
  all:
    - { op: eq, path: comment_rejected, value: true }

referenced_states:
  - comment_rejected
---

## Main flow

1. [mcp_append_rejected_comment] MCP client: calls append_comment through the MCP server with a comment that is rejected.
   - effect: { comment_rejected: true }
   - goto: 2
2. [mcp_receive_error] MCP client: reads the error response → it carries the code E_MALFORMED_FINDING_MARKER, not only the message.
   - requires: { op: eq, path: comment_rejected, value: true }
   - effect: { response_code: E_MALFORMED_FINDING_MARKER, response_message: true }
   - goto: end_success

## Alternate flows

## Exception flows
