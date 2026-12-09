---
id: blanking-must-only-decide-liveness-never-the-shape
problem: >-
  A fixed-form line check (the wargaming Atacado line, TASK-242) blanked
  quoted/backticked/fenced spans first, so mentions would not count, and then
  ran the shape test on the blanked text. Every quoted span became whitespace
  the grammar silently skipped: a trailing quoted admission passed (WG-03), a
  backticked path inside the items was rejected (WG-04), and after the first fix
  moved the shape test to the original value but sliced it from the blanked
  match, a leading quoted admission still passed (R-3). Three review rounds for
  one rule.
symptoms:
  - >-
    A line that admits failure inside quotes or backticks passes a fixed-form
    check
  - A legitimate value containing backticks or quotes is rejected as shape
  - >-
    The fix covers the trailing case but the same smuggle works before the first
    item or before the label
solution: >-
  Use blanking ONLY to decide whether a line is a live (non-mention) line. Then
  take the whole ORIGINAL line span (norm.slice(m.index, m.index +
  m[0].length)), re-match the anchored label regex on it, and shape-test that
  original single line; reject any span containing a line break. Blanking only
  turns characters into spaces, so it must never be the input to a grammar that
  is supposed to reject everything outside its items. Probe leading,
  between-item and trailing positions, plus quote-before-label, every time.
tags:
  - wargaming
  - close-guard
  - parsing
  - tests-after
projects:
  - hivemind
created_at: '2026-12-09T21:14:13.537Z'
last_seen_at: '2026-12-09T21:14:13.537Z'
source_tier: T1
---
Source: TASK-242 (R-1, WG-03/04, R-3), commits c4ef1ea, edbf5ae, b8de508. Probes: design/wargame/TASK-242/probes/r1_shape.mjs.
