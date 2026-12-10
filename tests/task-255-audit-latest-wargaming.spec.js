// TASK-255 — the close audit must give the same verdict as the close guard on the LATEST [WARGAMING] comment
// (assertLatestWargamingCommentValid, TASK-242 WG-01): a valid block 3 in the closing body never rescues it.
import { describe, it, expect } from 'vitest';
import { auditCloseVerification, CLOSE_VERIFICATION_STATUS } from '../src/close-verification.js';
import { deliveryBody } from './helpers/deliveryBody.js';

const AT = '2027-01-01T00:00:00Z';
const verifier = (_root, shas) => ({ checked: true, reason: null, commits: shas.map((sha) => ({ sha, state: 'verified' })) });

function doneTask(wargamingBody) {
  return {
    key: 'TASK-9255',
    status: 'done',
    closed_at: AT,
    linked_commits: ['abc1234'],
    linked_commits_verification: { checked: true, commits: [] },
    comments: [
      { author: 'orchestrator', at: AT, body: wargamingBody },
      { author: 'orchestrator', at: AT, body: deliveryBody({ ticket: 'TASK-9255' }) },
    ],
  };
}
const audit = (t) => auditCloseVerification(t, { repoRoot: '/unused', commitVerifier: verifier });

describe('TASK-255 — audit agrees with the close guard on the latest [WARGAMING] comment', () => {
  it('CU1 — latest record with no valid Atacado line is not-verified even though block 3 is valid', () => {
    // HARM: a hand-edited "nothing was attacked" record kept reading verified, hiding that the close guard would reject it.
    const r = audit(doneTask('[WARGAMING] No se ataco nada.'));
    expect(r.status).toBe(CLOSE_VERIFICATION_STATUS.NOT_VERIFIED);
    expect(r.reason).toBe('latest-wargaming-comment-invalid');
    expect(r.message).toMatch(/most recent "\[WARGAMING\]" comment/);
  });

  it('CU3 — a legacy close (pre-ATACADO_REQUIRED_FROM) is not re-judged by the new check', () => {
    // HARM: retroactively failing closes that conformed to the rule in force when they closed (TASK-242 CU6).
    const OLD = '2026-01-01T00:00:00Z';
    const t = doneTask('[WARGAMING] No se ataco nada.');
    t.closed_at = OLD;
    t.comments.forEach((c) => { c.at = OLD; });
    expect(audit(t).status).toBe(CLOSE_VERIFICATION_STATUS.VERIFIED);
  });

  it('CU2 — a valid latest record still reads verified', () => {
    // HARM: over-tightening would flip every legitimately wargamed close to not-verified.
    const r = audit(doneTask('[WARGAMING] Atacado: CU1 (path de fallo)\nVeredicto: PASS'));
    expect(r.status).toBe(CLOSE_VERIFICATION_STATUS.VERIFIED);
  });
});
