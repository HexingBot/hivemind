---
# approved: CU3: una comilla doble suelta en el texto (p. ej. pulgadas) ya no convierte un marcador real posterior en mención: solo un par de comillas que abre y cierra en la misma línea cuenta como mención.
# TASK-257 wargaming (Wrecker). Derived from the approved case text, not from the code.
id: CU3
name: A stray double quote no longer turns a later real marker into a mention
actor: Orchestrator
level: user_goal
scope: hivemind finding-marker parser (close guard)
spec_version: CU3-v1
trigger: "A comment carries a stray double quote (e.g. inches) followed by a real marker"
preconditions:
  - the ticket exists

fog:
  injects: 4
  success_postcondition: 4
  failure_postcondition: 4

initial_world:
  quote_shape: none
  marker_reading: none

success_postcondition:
  any:
    - all:
        - { op: eq, path: quote_shape, value: stray }
        - { op: eq, path: marker_reading, value: live }
    - all:
        - { op: eq, path: quote_shape, value: same_line_pair }
        - { op: eq, path: marker_reading, value: mention }
failure_postcondition:
  all:
    - { op: eq, path: marker_reading, value: none }

referenced_states:
  - quote_shape
---

## Main flow

1. [write_stray_quote_then_marker] Orchestrator: writes a comment with a stray double quote (e.g. inches) and a real marker after it.
   - effect: { quote_shape: stray }
   - goto: 2
2. [read_marker_after_stray_quote] Orchestrator: the marker parser reads the comment → the later real marker is live, not a mention.
   - requires: { op: eq, path: quote_shape, value: stray }
   - effect: { marker_reading: live }
   - goto: end_success

## Alternate flows

- 1a. condition: the marker sits inside a pair of double quotes that opens and closes on the same line
  - anchor: 1
  - 1a1. [read_marker_in_same_line_quote_pair] Orchestrator: writes the marker inside a same-line quote pair and the parser reads it → it counts as a mention.
    - effect: { quote_shape: same_line_pair, marker_reading: mention }
    - goto: end_success

## Exception flows
