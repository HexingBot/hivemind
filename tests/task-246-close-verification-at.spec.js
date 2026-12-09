// TASK-246 — which wargaming rule an audited close is judged by must not depend on a hand-editable,
// loosely-parsed timestamp. Pure logic: no linked commits, so a close that passes the delivery-body
// check lands on 'unverifiable/no-linked-commits-recorded' and one that fails it on 'not-verified'.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { auditCloseVerification, CLOSE_VERIFICATION_STATUS } from '../src/close-verification.js';
import { deliveryBody } from './helpers/deliveryBody.js';

// A "nothing attacked" record that the legacy rule (case word + path word) accepts but the strict rule rejects.
const LAX_BODY = deliveryBody({
  wargaming: '   - Atacado: ninguno\n   - Probamos el caso CU1 por el camino principal.\n   - Veredicto: PASS',
});

function audit(at, extra = {}) {
  return auditCloseVerification({
    key: 'TASK-9',
    status: 'done',
    linked_commits: [],
    linked_commits_verification: { commits: [] },
    comments: [{ author: 'orchestrator', at, body: LAX_BODY }],
    ...extra,
  });
}
const LEGACY = 'no-linked-commits-recorded'; // got past the body check
const STRICT = 'delivery-body-incomplete';

describe('TASK-246 close-verification picks the legacy rule only from a strict ISO instant', () => {
  // Harm: a hand-edited local/date-only timestamp selecting the lax pre-TASK-242 rule would verify a close that attacked nothing.
  it('CU1/CU2: strict instants before the cutoff are legacy (also across offsets); the cutoff itself is strict', () => {
    expect(audit('2026-09-17T20:11:19.876Z').reason).toBe(LEGACY);
    expect(audit('2026-12-08T23:59:59.999Z').reason).toBe(LEGACY);
    expect(audit('2026-12-09T03:00:00+05:00').reason).toBe(LEGACY); // = 2026-12-08T22:00Z
    expect(audit('2026-12-09T00:00:00Z').reason).toBe(STRICT);
  });

  // Harm: "Dec 8 2026" / "2026-12-08" parse via Date.parse and would select the lax rule, verifying a "nothing attacked" close.
  it('CU3/CU5: date-only, free-form, missing or garbage `at` get the strict rule', () => {
    for (const at of ['2026-12-08', 'Dec 8 2026', undefined, 'garbage', 12345]) {
      const r = audit(at);
      expect(r.status).toBe(CLOSE_VERIFICATION_STATUS.NOT_VERIFIED);
      expect(r.reason).toBe(STRICT);
    }
  });

  // Harm: a zone-less timestamp is read as machine-local time, so the same file would verify on one machine and not on another.
  it('CU4: a zone-less `at` is strict under every machine timezone', () => {
    const src = `import { auditCloseVerification as a } from ${JSON.stringify(new URL('../src/close-verification.js', import.meta.url).href)};`
      + `const r = a({key:'T',status:'done',linked_commits:[],linked_commits_verification:{commits:[]},`
      + `comments:[{author:'o',at:'2026-12-08T20:00:00',body:${JSON.stringify(LAX_BODY)}}]});console.log(r.reason);`;
    for (const tz of ['Etc/GMT+5', 'UTC', 'Etc/GMT-9']) {
      const out = spawnSync(process.execPath, ['--input-type=module', '-e', src], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
      expect(out.stdout.trim()).toBe(STRICT);
    }
  });

  // Harm: a ticket whose real close (closed_at) is after the cutoff could be backdated via `at` into the lax rule.
  it('CU6: a valid closed_at at/after the cutoff overrides an early `at`; without closed_at, `at` decides', () => {
    expect(audit('2026-09-17T20:11:19.876Z', { closed_at: '2026-12-09T00:00:00Z' }).reason).toBe(STRICT);
    expect(audit('2026-09-17T20:11:19.876Z', { closed_at: '2026-09-17T20:11:19.876Z' }).reason).toBe(LEGACY);
    expect(audit('2026-09-17T20:11:19.876Z').reason).toBe(LEGACY);
  });
});
