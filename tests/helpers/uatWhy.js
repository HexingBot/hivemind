// tests/helpers/uatWhy.js
// TASK-249 CU4/L-1: shared by the real-board sensors (uat-audit.spec.js, uat-gate.spec.js).
// Harm: a red sensor naming only keys sends the reader digging to learn which rule fired.
export function whyNeededUat(task) {
  const tier = task?.verification_tier === 'uat-only';
  const flag = task?.requires_uat === true;
  if (tier && flag) return 'uat-only, requires_uat: true';
  if (tier) return 'uat-only';
  if (flag) return 'requires_uat: true';
  return 'not needsUat (unexpected)';
}

/** "TASK-1 (needed UAT: uat-only), ..." for flagged tickets, using the already-loaded task array. */
export function describeFlagged(flagged, allTasks) {
  const byKey = new Map(allTasks.map((t) => [t.key, t]));
  return flagged.map((t) => `${t.key} (needed UAT: ${whyNeededUat(byKey.get(t.key))})`).join(', ');
}
