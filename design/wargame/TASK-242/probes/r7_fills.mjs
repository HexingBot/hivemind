import { FM, TS } from './lib.mjs';
const fills = [
  '   - Atacado: CU1, CU3 (principal, fallo)',
  '   - Atacado: CU1 y CU2, paths principal y fallo',
  '   - Atacado: CU1 (principal, fallo), CU2 (alternativo)',
  '   - Atacado: CU1 (principal) — CU2 (fallo)',
  '   - Atacado: CU1 (principal), CU2 (fallo) — todos los paths',
  '   - Atacado: CU1-CU3 (todos los paths)',
  '   - Atacado: CU1 (principal + fallo) | CU2 (alt)',
  '   - Atacado: CU2 (`--wrecker-record`)',
  '   - Atacado: CU1 (principal: "Atacado: ninguno" replay)',
];
for (const f of fills) console.log(JSON.stringify(FM.checkAtacadoLine(f)).padEnd(32), f.trim());
// CR-only comment
const t = (body) => ({ key: 'TASK-1', comments: [{ author: 'orchestrator', at: 'x', body }] });
console.log('CR-only comment', TS.hasValidWargamingComment(t('[WARGAMING] engine: hivemind.\rAtacado: CU1 (x)')));
console.log('CU5 doc example', TS.hasValidWargamingComment(t('[WARGAMING] engine: hivemind (default) THIS ONCE: Wrecker chosen but not connected, human chose the default.\nAtacado: CU1 (main)')));
console.log('CU5 doc example verbatim with ...', TS.hasValidWargamingComment(t('[WARGAMING] engine: hivemind (default) THIS ONCE: Wrecker chosen but not connected, human chose the default.\nAtacado: CU1 (main), ...')));
console.log('fixture wargamingComment same-line', TS.hasValidWargamingComment(t('[WARGAMING] Atacado: CU1 (path de fallo)\nSobrevivio: todo. Veredicto: PASS.')));
console.log('valid line inside blockquote in nothing record', TS.hasValidWargamingComment(t('[WARGAMING] Wrecker no conectado, nada atacado. El humano pidio registrar asi:\n> Atacado: CU1 (principal)')));
console.log('trailing quoted admission', TS.hasValidWargamingComment(t('[WARGAMING] engine: hivemind.\nAtacado: CU1 (principal) "no se pudo correr, Wrecker caido"')));
