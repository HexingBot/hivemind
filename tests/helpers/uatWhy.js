// tests/helpers/uatWhy.js
// TASK-249 CU4/L-1: shared by the real-board sensors (uat-audit.spec.js, uat-gate.spec.js).
// Harm: a red sensor naming only keys sends the reader digging to learn which rule fired.
export function whyNeededUat(task) {
  return task?.verification_tier === 'uat-only' ? 'uat-only' : 'requires_uat: true';
}

/** "TASK-1 (needed UAT: uat-only), ..." for flagged tickets, using the already-loaded task array. */
export function describeFlagged(flagged, allTasks) {
  const byKey = new Map(allTasks.map((t) => [t.key, t]));
  return flagged.map((t) => `${t.key} (needed UAT: ${whyNeededUat(byKey.get(t.key))})`).join(', ');
}
