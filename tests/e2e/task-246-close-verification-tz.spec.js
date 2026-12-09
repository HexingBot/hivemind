// TASK-246 — process-spawning half of the close-verification `at` rule (spawns node, so it lives in e2e).
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { deliveryBody } from '../helpers/deliveryBody.js';

// A "nothing attacked" record that the legacy rule accepts but the strict rule rejects.
const LAX_BODY = deliveryBody({
  wargaming: '   - Atacado: ninguno\n   - Probamos el caso CU1 por el camino principal.\n   - Veredicto: PASS',
});
const STRICT = 'delivery-body-incomplete';

describe('TASK-246 close-verification timezone independence', () => {
  // Harm: a zone-less timestamp is read as machine-local time, so the same file would verify on one machine and not on another.
  it('CU4: a zone-less `at` is strict under every machine timezone', () => {
    const src = `import { auditCloseVerification as a } from ${JSON.stringify(new URL('../../src/close-verification.js', import.meta.url).href)};`
      + `const r = a({key:'T',status:'done',linked_commits:[],linked_commits_verification:{commits:[]},`
      + `comments:[{author:'o',at:'2026-12-08T20:00:00',body:${JSON.stringify(LAX_BODY)}}]});console.log(r.reason);`;
    for (const tz of ['Etc/GMT+5', 'UTC', 'Etc/GMT-9']) {
      const out = spawnSync(process.execPath, ['--input-type=module', '-e', src], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
      expect(out.stdout.trim()).toBe(STRICT);
    }
  });
});
