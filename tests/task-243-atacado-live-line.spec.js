// TASK-243 / TASK-244 — which text counts as a LIVE "Atacado:" line (CU1..CU8 of the approved list).
// Inputs are the WG-02 / WG-07 replay probes of the TASK-242 wargaming pass (design/wargame/TASK-242/probes/).
import { describe, it, expect } from 'vitest';
import { checkAtacadoLine } from '../src/finding-markers.js';
import { findDeliveryBodyProblems } from '../src/task-store.js';
import { deliveryBody } from './helpers/deliveryBody.js';

const NOTHING = 'Wrecker no conectado, nada atacado.\n';
const verdict = (t) => { const r = checkAtacadoLine(t); return r.ok ? 'ok' : r.reason; };

const CU1 = ['Atacado: CU1 (principal)', '- Atacado: CU1 (x)', '**Atacado:** CU1 (x)', '- **Atacado:** CU1 (a), CU2 (b)', '   - Atacado: CU1 (x)', 'Attacked: CU1 (main)'];
const CU2 = ['> Atacado: CU1 (principal)', '>> Atacado: CU1 (principal)', '> - Atacado: CU1 (principal)'];
const CU3 = ['\n    Atacado: CU1 (principal)', '\n\tAtacado: CU1 (principal)'];
const CU4 = ['~~~\nAtacado: CU1 (principal)\n~~~', '~~~md\nAtacado: CU1 (principal)\n~~~', '<!--\nAtacado: CU1 (principal)\n-->',
  // TASK243-R1: a ``` / ~~~ / <!-- delimiter must not erase the other masker's delimiter
  '```\nAtacado: CU1 (x)\n~~~\n```\n~~~', '```\nAtacado: CU1 (x)\n<!--\n```\n-->', '```\nAtacado: CU1 (x)\n\n    ```',
  // TASK243-R2: a stray ``` inside a ~~~ fence / comment / indented code must not pair with the real one
  '~~~\n```\n~~~\n```\nAtacado: CU1 (principal)\n```', '<!--\n```\n-->\n```\nAtacado: CU1 (principal)\n```',
  '<!-- ``` -->\n```\nAtacado: CU1 (principal)\n```', '\n    ```\n\n```\nAtacado: CU1 (principal)\n```',
  // TASK243-R3: openers after list markers / mid-line comments, closer at any indentation
  '- ```\n  Atacado: CU1 (principal)\n  ```', '1. ```\n   Atacado: CU1 (principal)\n   ```', 'Detalle: <!--\nAtacado: CU1 (principal)\n-->',
  'Nota <!-- oculto\nAtacado: CU1 (principal)\nfin -->', '- <!--\n  Atacado: CU1 (principal)\n  -->',
  // M-4: a bare closing ``` pairs with an earlier stray ``` run (info string with a backtick, mid-line, blockquote)
  '``` js`\nAtacado: CU1 (principal)\n```', '```js `x`\nAtacado: CU1 (principal)\n```', 'ver ```\nAtacado: CU1 (principal)\n```', '> ```\nAtacado: CU1 (principal)\n```',
  // M-5: ~~~ fence inside a list item
  '- ~~~\n  Atacado: CU1 (principal)\n  ~~~', '- ~~~\n    Atacado: CU1 (principal)\n    ~~~',
  // TASK243-R4: fail-closed enclosure (an opener-shaped line before and a closer-shaped line after hide the candidate, whatever the pairing)
  '~~~\n      ~~~\nAtacado: CU1 (principal)\n~~~', '~~~\n\t~~~\nAtacado: CU1 (principal)\n~~~', 'texto\n        ~~~\n~~~\nAtacado: CU1 (principal)\n~~~',
  '- ~~~\n~~~\nAtacado: CU1 (principal)\n~~~', 'x <!--\nAtacado: CU1 (principal)\n`-->`', 'x <!--\nAtacado: CU1 (principal)\n"-->"',
  'x <!--\nAtacado: CU1 (principal)\ny ``` --> ```', 'x <!--\n~~~\n-->\n~~~\nAtacado: CU1 (principal)\n~~~', 'x <!--\n```\n-->\n```\nAtacado: CU1 (principal)\n```',
  '```\n      ```\nAtacado: CU1 (principal)\n```', 'texto\n        ```\n```\nAtacado: CU1 (principal)\n```', '- ```\n```\nAtacado: CU1 (principal)\n```',
  // R5: a backtick before <!-- must not exempt it from the enclosure test
  '` <!-- \nAtacado: CU1 (principal)\n-->', '`` ` <!-- `\nAtacado: CU1 (principal)\n-->',
  // M-6: an unclosed ``` fence at line start hides the rest
  '```\nAtacado: CU1 (principal)'];
const CU5 = ['+ Atacado: ninguno', '### Atacado: ninguno', '1. Atacado: ninguno'].map((x) => 'Atacado: CU1 (x)\n' + x);
const CU6 = ['Atacado: CU0 (x)', 'Atacado: CU00 (x)', 'Atacado: CU1 (a), CU0 (b)'];
const CU7_BAD = ['CU¹', 'CU①', 'ＣＵ１', 'CU１', 'ＣU1', 'CU₁', 'CU𝟏'].map((id) => `Atacado: ${id} (x)`);
const CU7_OK = ['CU1', 'CU10', 'cu1', 'CU 1', 'CU01'].map((id) => `Atacado: ${id} (x)`);

describe('TASK-243/244 — live Atacado line', () => {
  // Harm: a record that admits "nothing attacked" must not close because a genuine-looking line was only quoted; genuine lines must keep closing.
  it('CU1: genuine lines (plain, bullet, bold, 3-space bullet, Attacked) still pass', () => {
    for (const t of CU1) expect(verdict(t), t).toBe('ok');
  });
  // Harm: a "nothing attacked" record closes by quoting the expected format in a blockquote.
  it('CU2: a line only inside a blockquote is missing', () => {
    for (const t of CU2) expect(verdict(NOTHING + t), t).toBe('missing');
  });
  // Harm: a "nothing attacked" record closes by showing the format as an indented code block.
  it('CU3: a line only inside an indented code block is missing; a list continuation stays live', () => {
    for (const t of CU3) expect(verdict(NOTHING + t), t).toBe('missing');
    expect(verdict('- item\n\n    Atacado: CU1 (x)')).toBe('ok');
  });
  // Harm: a "nothing attacked" record closes by hiding the format in a ~~~ fence or an HTML comment (an unclosed one hides the rest of the text, M-1).
  it('CU4: a line only inside a ~~~ fence or a multi-line HTML comment is missing; an unclosed one hides the rest', () => {
    for (const t of CU4) expect(verdict(NOTHING + t), t).toBe('missing');
    expect(verdict(NOTHING + '~~~\nAtacado: CU1 (x)')).toBe('missing');
    expect(verdict(NOTHING + '<!--\nAtacado: CU1 (x)')).toBe('missing');
    // M-3: a mid-line / backticked <!-- or ~~~ is not an opener; a visible line after it is still validated
    expect(verdict('Se ataco el caso `<!--` sin cerrar.\nAtacado: CU4 (fence, comentario)')).toBe('ok');
    expect(verdict('Atacado: CU1 (probe `<!--` sin cerrar)\nAtacado: ninguno')).toBe('nothing');
    expect(verdict('```\n<!--\n~~~\n```\nAtacado: CU1 (x)')).toBe('ok');
  });
  // Harm: an invalid "Atacado: ninguno" line sits beside a valid one behind a +, ### or 1. prefix and is never validated.
  it('CU5: a valid line plus an invalid one behind a +, ### or 1. prefix is a shape error', () => {
    for (const t of CU5) expect(verdict(t), t).toBe('shape');
  });
  // Harm: a case id that can never be an approved CU<n> (CU0) satisfies the guard.
  it('CU6: CU0, CU00 and a CU0 item in a list are rejected', () => {
    for (const t of CU6) expect(verdict(t), t).toBe('bad-id');
  });
  // Harm: NFKC folds look-alike digits/letters (CU¹, ＣＵ１...) into a valid-looking id that is not ASCII CU<n>.
  it('CU7: non-ASCII digit/letter forms are rejected, ASCII forms still pass, fullwidth colon is still caught', () => {
    for (const t of CU7_BAD) expect(verdict(t), t).toBe('no-case'); // NFKC folds are replaced by a placeholder, so the id never forms
    for (const t of CU7_OK) expect(verdict(t), t).toBe('ok');
    expect(verdict('Atacado： ninguno')).toBe('nothing');
  });
  // Harm: the closing body's block 3 judges these inputs differently from the [WARGAMING] comment, so the guard has two doors.
  it('CU8: block 3 of the closing body gives the same verdict as the [WARGAMING] comment for the CU2..CU7 inputs', () => {
    const inBlock = (t) => findDeliveryBodyProblems(deliveryBody({ wargaming: t }), {}).filter((p) => /WARGAMING/i.test(p));
    for (const t of [...CU2, ...CU3, ...CU4].map((x) => NOTHING + x)) expect(inBlock(t).join(), t).toMatch(/has no "Atacado/);
    for (const t of [...CU5, ...CU6, ...CU7_BAD]) expect(inBlock(t).length, t).toBe(1);
    for (const t of CU7_OK) expect(inBlock(t), t).toEqual([]);
  });
});
