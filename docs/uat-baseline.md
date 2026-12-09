# UAT baseline: the frozen cutoff and why it exists

## Where this is enforced

`src/uat-audit.js` exports `UAT_BASELINE_CUTOFF_DATE` — the single, canonical value the
audit command reads. This document is the explanation that constant points back to
(TASK-223 AC3): the date is not a magic literal buried in the CLI, it lives here, with the
reasoning below, and the code carries only a short comment pointing at this file.

```
UAT_BASELINE_CUTOFF_DATE = "2026-09-09"
```

Run the audit with `npm run audit:uat` (or `node bin/audit-uat.js [--json]`).

**TASK-225 — CI gate.** `npm run gate:uat` (`bin/ci-uat-gate.js`, wired into `.github/workflows/ci.yml`'s
`uat-gate` job) promotes this same cutoff into a build-blocking check, scoped to only the
tickets that actually needed a UAT verdict (`src/uat-gate.js`'s `needsUat` — the same
`verification_tier === 'uat-only' || requiresUat(task)` union `checkUatGuard` enforces at
close time). It reads `UAT_BASELINE_CUTOFF_DATE` from `src/uat-audit.js` too — there is no
second cutoff constant. See `bin/ci-uat-gate.js`'s header for its three-outcome exit-code
contract (`zero-examined` / `compliant` both exit `0` with a distinguishing marker,
`violations` exits `2`, a board-read failure exits `1`).

## Scope of each tool (TASK-247)

Three consumers share `UAT_BASELINE_CUTOFF_DATE` and `hasRecordedUatVerdict`, but NOT the same
population of tickets:

| Tool | Scope | Purpose |
|---|---|---|
| `npm run audit:uat` (`bin/audit-uat.js`) | **Broad** — every `done` ticket, whatever its tier or `requires_uat` | Debt view: how much closed work carries no UAT verdict. Exit `0` always on a readable board (prints `UAT_AUDIT_DEBT: count=N` when there is post-cutoff debt). Its `actionable` count may be non-zero for tickets that never needed UAT (e.g. `tests-after` with `requires_uat` false/absent). |
| Fast-tier sensors (`tests/uat-audit.spec.js` and `tests/uat-gate.spec.js`, real-board tests; the latter since TASK-225) | **`needsUat`** (`src/uat-gate.js`): `verification_tier === 'uat-only'`, or `requiresUat(task)` | Regression gate: red only when a ticket that actually needed UAT closed after the cutoff without a valid verdict. |
| CI gate (`npm run gate:uat`, `bin/ci-uat-gate.js`) | **`needsUat`** — same predicate, reused, not copied | Build-blocking version of the same check. |

So the audit can list post-cutoff `tests-after` closes as `actionable` while the sensor and the
CI gate stay green: those closes were legitimate under current policy.

## Why a cutoff, and why this date (TASK-223)

TASK-223 grew out of an adversarial review of the UAT close-guard fix (2026-09-09):
closing the hole going forward (TASK-220/TASK-221/TASK-222 — `requires_uat`, the close
guard, per-AC coverage) says nothing about tickets that were *already* `done` before those
guards existed. Retroactively demanding a `uat` comment on hundreds of months-old closed
tickets would produce exactly one outcome: someone (human or agent) fabricates a
plausible-looking `uat` comment after the fact to make the sensor pass. A fabricated
verdict is **worse** than an honestly-absent one — the absence is at least truthful about
what was and wasn't verified.

**Decision, taken up front, not discovered by the audit:** tickets closed on or before
**2026-09-09** are frozen as a documented historical baseline. They are never migrated, and
the audit command reports them as baseline — informational, never as a violation. Only
tickets closed **after** that date are held to the current UAT-recording standard; a
`done` ticket that should have carried a valid `uat` verdict and doesn't, closed after the
cutoff, is a real, actionable regression.

2026-09-09 is the date this decision was made and the date the baseline below was measured
— the cutoff is the day the freeze took effect, not an arbitrarily chosen earlier date.

### Closed-date: `closed_at` (TASK-248)

The audit uses a task's `closed_at` as the close instant. `closeTask`/`transitionStatus`
(`src/task-store.js`) write it on every transition INTO `done` (a re-close after leaving
`done` records the new instant; leaving `done` clears it). A later comment or edit on a
closed ticket refreshes `updated_at` but never `closed_at`, so it cannot make an old
ticket look closed after the cutoff. A ticket with no `closed_at` (closed before TASK-248
and not backfilled, or whose `closed_at` is unparseable) falls back to `updated_at` — the original TASK-223 proxy,
see `src/uat-audit.js`'s `closedAtOf`. `scripts/backfill-closed-at.mjs` stamped every
existing `done` ticket with its then-current `updated_at`. An undated or unparseable
timestamp fails closed toward the **baseline** side (never silently promoted to
"actionable").

### What "a valid UAT verdict" means

The audit does not re-derive its own notion of "has UAT been recorded" — it imports and
calls `hasRecordedUatVerdict` from `src/task-store.js`, the exact function `checkUatGuard`
uses to gate a `done` transition today (TASK-222's per-acceptance-criterion coverage rule
included). A ticket is a "finding" (baseline or actionable) if and only if
`hasRecordedUatVerdict(task)` is `false` for a `status: "done"` task — regardless of that
task's own `verification_tier` or `requires_uat` value. This is deliberately broader than
"tickets the current close guard would have blocked": the whole point of this audit is the
debt accumulated under tiers (`tdd`, no tier at all, `tests-after` without
`requires_uat: true`) that were never gated on UAT in the first place — see the measured
breakdown below.

## Measured baseline

**Originally measured 2026-09-09 (ticket text, morning of the day the freeze decision was
made):** 214 tickets total, 206 `done`, 161 of those `done` tickets missing a valid `uat`
verdict. Tier breakdown of the 161: 100 `tdd`, 31 with no `verification_tier` field at all
(historical default, pre-dates the field), 30 `tests-after`. Zero `uat-only`.

**Re-measured for this ticket's implementation, 2026-09-09 (`npm run audit:uat --json`),
against the live board — these are the numbers this ticket's hand-off reports, and they
differ from the ones above:**

```
cutoff_date: 2026-09-09
tickets_on_board: 221
done_tickets_examined: 210
missing_uat_total: 169
baseline (frozen, closed on/before 2026-09-09): 169 — by tier:
  {"(none)": 31, "tests-after": 37, "tdd": 100, "uat-only": 1}
actionable (closed after 2026-09-09): 0
```

**Why the numbers moved, documented so a future reader doesn't mistake drift for a bug:**

1. **The board grew.** Between the original measurement and this one, the same day, more
   tickets landed and closed (`tasks/index.json` went from 214 to 221 total, 206 to 210
   `done`) — this is normal, ongoing work, not a data-quality problem.
2. **`TASK-222` tightened `hasRecordedUatVerdict` while this ticket was in flight.**
   TASK-222 added a per-acceptance-criterion coverage requirement to the harness-mode UAT
   check (a numbered-step `uat` comment must now cover every AC by number, not just meet a
   bare step-count floor). That flips 5 already-`done` tickets from "had a valid verdict"
   to "missing one" under the *current* sensor, even though nothing about those tickets
   changed: **TASK-052, TASK-053, TASK-054, TASK-068** (tier `tests-after`) and **TASK-055**
   (tier `uat-only` — the one `uat-only` finding in the re-measured baseline, explaining why
   the original "zero `uat-only`" claim no longer holds literally). This is a documented,
   zero-real-effect residual — `hasRecordedUatVerdict` is only evaluated at close time and
   never re-validates an already-closed ticket (see TASK-222's own doc comment in
   `src/task-store.js` for the same "zero real effect" reasoning applied there) — but it
   does change what a re-run of *this* audit reports, so it's recorded here rather than
   silently reconciled away.
3. All of the above tickets are already `status: "done"` and closed well before
   2026-09-09 — every one of them lands in the **baseline** bucket, not actionable. The
   **zero actionable** result was a *qualified* zero when measured (210 tickets examined, 169
   landed in baseline, 0 actionable — never an unqualified "OK"). Going forward the regression
   signal is NOT `audit:uat`'s broad `actionable` count (TASK-247): it is the
   `needsUat`-scoped sensors (`tests/uat-audit.spec.js` and `tests/uat-gate.spec.js`) and the
   CI gate (`npm run gate:uat`). A non-zero broad `actionable` from `audit:uat` is debt to
   read, not a violation (and does not change its exit code, `0`).

## Interpreting a re-run

- **`actionable.count === 0` and `examined_done_count > 0`** — qualified: the board
  was read fine, N tickets were examined, and none of the post-cutoff ones are missing a
  valid verdict (`RESULT: 0 debt — QUALIFIED ...`). Exit code `0`.
- **`examined_done_count === 0`** — nothing to examine (an empty board, or one with no
  `done` tickets yet). Distinguishable in the output from the qualified-success case above
  — it is not a claim that "0 tickets are compliant". Exit code `0`.
- **`actionable.count > 0`** — broad debt (TASK-249): a done ticket closed after the cutoff without a
  valid UAT verdict, whether or not it ever needed one. The audit prints the machine-greppable
  line `UAT_AUDIT_DEBT: count=N`, a `RESULT: debt ...` line that points to `npm run gate:uat`, and
  exits `0` — the audit is a debt view, never a gate. A ticket that needed UAT (`needsUat`) shows
  up as red in the sensors and `gate:uat` (exit `2`), which are the regression signal. When any
  listed debt ticket is `needsUat`, the audit also prints `UAT_AUDIT_GATE_VIOLATIONS: count=N <keys>`
  and its RESULT says those N ARE gate violations (run `npm run gate:uat`); "NOT a violation" is
  only said about the rest, so the audit never claims there is no violation while `gate:uat` is red
  on a listed ticket. `--json` carries the same keys as `gate_violations`. Exit stays `0`.
- **Board unreadable** (e.g. `tasks/` missing, or a task file fails to parse) — the command
  never produces a report at all; it prints `{ok:false, code:'E_BOARD_READ_FAILURE',
  message}` and exits `1`. This is distinct from both zero-result cases above: a failure to
  read is never rendered as a qualified zero.
