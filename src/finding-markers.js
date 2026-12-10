// src/finding-markers.js
// TASK-240 (WG-3) — the ONE parser of finding-marker state, split out of src/task-store.js so that
// src/wargame-wrecker.js (bundled into dist/init.cjs) can share it with the close guard without
// dragging task-store.js and its schema validator into that bundle. Pure text parsing, no I/O.
// checkNoOpenHighFindings (task-store.js) and the wargame record builder both read markers through
// collectFindingMarkerState, so a marker the guard counts is counted identically everywhere.
// Moved verbatim from task-store.js; behavior is unchanged.

// BRAILLE PATTERN BLANK etc.: see the rationale in task-store.js's delivery-body section.
const KNOWN_BLANK_GLYPHS = '⠀'; // BRAILLE PATTERN BLANK — see above.
export const IGNORABLE_OR_BLANK_RE = new RegExp(
  `[\\p{Cf}\\p{Default_Ignorable_Code_Point}\\p{M}${KNOWN_BLANK_GLYPHS}]`, 'gu',
);

// TASK-238 — id-shape bound, and the two caps behind it. HARM this closes:
// the old `[^\]]+` was unbounded, so any comment PROSE that happened to
// start with the marker's literal syntax got its "id" match extended all
// the way to the next `]` ANYWHERE later in the same comment — measured on
// TASK-234's own comments[3] (offset 3213): a reviewer sentence describing
// the marker convention itself ("El marcador [FINDING-HIGH: aparece en...")
// swallowed ~1196 chars before hitting an unrelated closing bracket, and the
// resulting ~1190-char "id" could never be resolved by any
// `[FINDING-RESOLVED: <id>]`, leaving the ticket incerrable.
//
// FINDING_ID_MAX_LEN is generous against the longest real id in this repo's
// own corpus (11 chars, e.g. "WG4-236-002") but far short of a sentence.
// FINDING_MARKER_SCAN_CAP bounds how far past the marker's colon the FAST,
// WELL-FORMED path below (FINDING_HIGH_RE/FINDING_RESOLVED_RE) will look for
// a closing `]` before giving up on that path entirely (the TASK-234
// runaway-prose case, CU2, whose real gap is ~1196 chars — comfortably past
// this cap). 200 sits comfortably above any realistic id attempt and far
// below that gap, so a genuine attempt and runaway prose stay distinguishable
// ON THIS PATH ALONE.
//
// WG5-238-001 (FIFTH wargaming pass, 2026-09-17) — that "on this path alone"
// qualifier is load-bearing and used to be missing from this comment, which
// is exactly the bug: when the well-formed regex fails to find a `]` within
// the cap, it does not match AT ALL at that position (a bounded quantifier
// immediately followed by a required literal simply fails to match — it does
// not fall through to some "malformed" branch), so nothing downstream ever
// saw the attempt. A marker written in the SAME documented shape
// FINDING-DEGRADED already uses (id, separator, prose) — e.g. `[FINDING-HIGH:
// WG5-238-001 — <a 300-char sentence>]` — has real id-shaped content
// immediately after the colon, but the closing `]` sits past the 200-char
// cap, so the well-formed regex never matches here and the id was
// (incorrectly) claimed to be undroppable. It was silently dropped: neither
// opened nor reported as malformed, and `checkNoOpenHighFindings` returned
// clean. The old sentence this replaces ("a real id can never be hidden ...
// by simply making it long") stated the INTENT, not what the code measurably
// did — the LONGFORM_ATTEMPT_RE discriminator below is what actually makes
// that sentence true, independently of whether a closing `]` was ever
// found. (TASK-238 closing round: the discriminator no longer requires this
// example's trailing separator either — see isLikelyMarkerAttempt's own
// doc comment for the two residual bands that requirement still missed.)
export const FINDING_ID_MAX_LEN = 40;
const FINDING_MARKER_SCAN_CAP = 200;
// FINDING-DEGRADED's bracket carries a justification sentence after the id
// (see DEGRADED_SEPARATOR_RE below), so it needs more room than the bare-id
// markers above — still bounded, for the same runaway-prose reason. Same
// WG5-238-001 qualifier applies: this bounds only the well-formed fast path,
// not whether an attempt past this cap gets reported (LONGFORM_RE below
// covers that regardless of which of the three marker types is involved).
const FINDING_DEGRADED_SCAN_CAP = 500;

/**
 * TASK-238 — true iff `raw` (after trimming) has "id shape": non-empty, no
 * whitespace of any kind (spaces or newlines — CU3), and at most
 * FINDING_ID_MAX_LEN chars (CU3's "excede el tope de longitud" path). A
 * legitimate id like "WG2-234-001" or "WG-H-050" always passes (CU1/CU4).
 * This predicate alone only governs the WELL-FORMED fast path
 * (FINDING_HIGH_RE/FINDING_RESOLVED_RE/FINDING_DEGRADED_RE); see
 * LONGFORM_RE below (WG5-238-001) for what catches an id-shaped attempt
 * whose surrounding bracket never closes within the scan cap — the case
 * this predicate cannot see by itself, because a regex that requires a `]`
 * within N chars simply fails to match past N, it does not hand control to
 * this function at all.
 */
function isValidFindingId(raw) {
  const id = String(raw).trim();
  return id.length > 0 && id.length <= FINDING_ID_MAX_LEN && !/\s/.test(id);
}

const FINDING_HIGH_RE = new RegExp(`\\[FINDING-HIGH:\\s*([^\\]]{1,${FINDING_MARKER_SCAN_CAP}})\\]`, 'gi');
const FINDING_RESOLVED_RE = new RegExp(`\\[FINDING-RESOLVED:\\s*([^\\]]{1,${FINDING_MARKER_SCAN_CAP}})\\]`, 'gi');
// NAMED LIMIT (THIRD wargaming pass, 2026-09-17, WG3 medium/low list) — a
// `[FINDING-RESOLVED: <id>]` marker written inside a NEGATING sentence
// ("Todavia NO corresponde poner [FINDING-RESOLVED: R-1]; el bug sigue
// vivo.") still resolves the finding, because the marker is live prose (not
// quoted/fenced) exactly like a genuine resolution would be. Evaluated and
// NOT fixed this round: a cheap "look for a negation word near the marker"
// heuristic was considered and rejected on the same false-positive risk the
// blockQuotedAndFencedSpans doc comment already flags for the wargaming
// marker — "no" and "todavia no" appear constantly in legitimate prose that
// is NOT negating the marker itself ("Se resolvio, no queda nada
// pendiente. [FINDING-RESOLVED: R-1]" must NOT be treated as negated). A
// correct fix needs real negation-scope parsing, not a keyword window, and
// is out of scope for this ticket's surface. Left as a named, open gap for a
// future ticket, not resolved in silence.
// The whole marker body is captured, then split on the FIRST em-dash (or a
// spaced hyphen) inside it. Matching the id with a "no dash" character class
// instead would truncate every realistic id — "WG-H-005" and "R-1" both carry
// hyphens — and quietly register the degradation against the wrong id, which
// is worse than not registering it at all.
// TASK-238 — bounded the same way as FINDING_HIGH_RE/FINDING_RESOLVED_RE
// above (see that block's comment), but with FINDING_DEGRADED_SCAN_CAP
// instead of FINDING_MARKER_SCAN_CAP since this bracket also carries a
// justification sentence after the id/separator — the ID portion (before
// the separator, sliced out below) is still validated against
// FINDING_ID_MAX_LEN via isValidFindingId, unaffected by how long the
// justification text is.
const FINDING_DEGRADED_RE = new RegExp(`\\[FINDING-DEGRADED:\\s*([^\\]]{0,${FINDING_DEGRADED_SCAN_CAP}})\\]`, 'gi');
const DEGRADED_SEPARATOR_RE = /—|\s-\s/;

// WG5-238-001 (FIFTH wargaming pass, 2026-09-17) — the discriminator that
// makes "no length band can silently discard an attempted marker" actually
// true. It does NOT depend on ever finding a closing `]`.
//
// TASK-238 (closing round, 2026-09-17) — the ORIGINAL version of this
// discriminator (removed here, see git history) additionally required the
// DOCUMENTED separator (an em-dash, or a spaced hyphen) to appear right
// after the id-shaped token, on the theory that "id + separator + prose" was
// the only realistic longform-attempt shape. Measured against the real,
// LIVE code in this tree: that requirement left three bands silently
// undetected — neither opened as a finding nor reported as malformed, the
// ticket closing clean regardless:
//   - a bare id-shaped/over-length token with NO separator and NO `]`
//     within the scan cap at all (e.g. a 250-char unbroken run);
//   - a short id followed by ordinary prose with no separator (e.g.
//     "[FINDING-HIGH: WG-1 palabra palabra ... ]", `]` past the cap);
//   - the same shapes when the bracket never closes at all.
// FIXED by dropping the separator requirement and matching on the FIRST
// whitespace/`]`-delimited token alone: the marker header, then either (a)
// the token has "id shape with an internal separator"
// (ID_SHAPE_WITH_SEPARATOR_RE below — the charset every real id in this
// repo's corpus already uses, e.g. "WG-H-050", "WG2-234-001") or (b) the
// token is an unbroken non-whitespace run longer than FINDING_ID_MAX_LEN
// (an id-shaped attempt that simply forgot internal separators, or runaway
// prose typed with no spaces at all — either way, too long to be a real id
// and too id-shaped-by-absence-of-spaces to be ordinary prose). Neither
// condition depends on a closing `]` or a following separator.
//
// Measured against every real `[FINDING-...` occurrence in this repo's own
// tasks/ corpus (44 total, all five already-closed tickets: TASK-233
// through TASK-237, plus TASK-234's own history): 42 classify as an attempt
// under this discriminator and exactly 2 as prose — both are the real
// TASK-234 offset-3213 case ("aparece en EXACTAMENTE...", and its later
// all-caps restatement "APARECE EN EXACTAMENTE..." in a different comment),
// whose first token is an ordinary word with no internal separator and well
// under the length cap — CU2 (this ticket's own approved case) stays silent
// on exactly the text it must stay silent on, and no real marker anywhere on
// the live board changes classification.
const ID_SHAPE_WITH_SEPARATOR_RE = /^[A-Za-z0-9]+(?:[-._/][A-Za-z0-9]+)+$/;

// TASK-250 CU11 — an alphanumeric id with NO internal separator (`H1`, `WG250H1`) is a real attempt too. It is told
// apart from ordinary prose (CU2's "aparece" / "APARECE", all letters) by carrying at least one digit.
// TASK-257 CU2: `\p{Nd}` so a non-ASCII digit (`H١`; `Ｈ１` is NFKC-folded first, see attemptId) still counts as the digit.
const ID_SHAPE_WITH_DIGIT_RE = /^[A-Za-z0-9\p{Nd}]*\p{Nd}[A-Za-z0-9\p{Nd}]*$/u;

// TASK-250 R-2 — an all-letters token (an id like `ABC`, no digit, no internal separator) is told apart from CU2's prose
// ("aparece", "APARECE") ONLY by being followed by the documented DEGRADED separator (DEGRADED_SEPARATOR_RE's own
// vocabulary: an em-dash, or a spaced hyphen) — `ABC — texto largo`. An alphabetic token followed by plain prose, with no
// separator, stays silent on purpose (named, open residual: a real all-letters id with prose and no separator is not caught).
const ALPHABETIC_RE = /^\p{L}+$/u;
// TASK-257: every dash-like character (U+2010-2015 incl. the en dash and em dash, the minus sign U+2212, small/fullwidth hyphen,
// U+02D7, U+2796, ...) for the look-alike fold (foldWithMap) AND for the id classification below (attemptId / separators).
// Never contains the ASCII hyphen-minus itself, which is a legal id character.
const DASH_LIKE_RE = /[\u2010-\u2015\u2212\u2043\u207B\u208B\u02D7\u2796\uFE58\uFE63\uFF0D\u2E3A\u2E3B\u058A\u05BE\u1806]/;
const DASH_CUT_RE = new RegExp(`[,:;]|${DASH_LIKE_RE.source}`);
// TASK-257 CU2: a spaced hyphen with NO space after it (`ABC -texto`) and any dash-like character are separators too.
const FOLLOWING_SEPARATOR_RE = new RegExp(`^(?:\\s*${DASH_LIKE_RE.source}|\\s+-)`);

/**
 * @param {string} token the first non-space token after the marker keyword
 * @param {string} [after] the text right after `token` (decides the all-letters case, see above)
 */
function isLikelyMarkerAttempt(token, after = '') {
  const t = attemptId(token);
  if (ID_SHAPE_WITH_SEPARATOR_RE.test(t) || ID_SHAPE_WITH_DIGIT_RE.test(t) || token.length > FINDING_ID_MAX_LEN) return true;
  // `ABC—texto`: an em-dash attached to the token already is the separator, so an all-letters id is an attempt here.
  if (DASH_LIKE_RE.test(token)) return ALPHABETIC_RE.test(t);
  return ALPHABETIC_RE.test(t) && FOLLOWING_SEPARATOR_RE.test(after);
}

/**
 * TASK-250 R-3/L-2, widened by TASK-257 M-2 — the id the writer meant: the NFKC-folded token cut at the first attached
 * dash-like character or `, : ;` (`H2—texto`, `H1,—`), then stripped of ALL leading and trailing non-alphanumerics
 * (`**H1**`, `'H1'`, `<H1>`, `{H1}`, `-H1`, `H1)`, `H1!`, `H1*`). A core with a digit or an internal separator is an attempt
 * (isLikelyMarkerAttempt); an all-letters core with plain prose stays the accepted CU8 residual. Used both to classify the
 * attempt and for the malformed preview/idLen.
 */
function attemptId(rawToken) {
  // TASK-257 CU2: judge the token NFKC-folded (`Ｈ１` -> `H1`), without a wrapping `(` and without trailing loose characters
  // (`H1)`, `H1!`, `H1?`, `H1-`, a fullwidth `］`): a loose character after an id never hides an attempt.
  const token = String(rawToken).normalize('NFKC');
  // WG250-R2-H1: cut at the first attached `—` / `,` / `:` / `;` (so `H1,bug`, `WG-1;x` classify as `H1` / `WG-1`); an
  // internal `.` is NOT a cut (`H1.2` is a valid id) — only a trailing run of punctuation is stripped.
  const cut = token.search(DASH_CUT_RE);
  return (cut > 0 ? token.slice(0, cut) : token).replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
}

const LONGFORM_ATTEMPT_RE = new RegExp('\\[FINDING-(HIGH|RESOLVED|DEGRADED):\\s*([^\\s\\]]+)', 'gi');

// WG5-238-004 (FIFTH wargaming pass, 2026-09-17) — U+2011 NON-BREAKING HYPHEN
// inside the literal marker keyword ("FINDING‑HIGH") defeats every regex
// above, which all hard-code an ASCII hyphen: the marker never matches at
// all, and nothing downstream ever sees it, not even as "malformed" (no
// signal whatsoever). Normalizing this ONE specific lookalike to ASCII
// hyphen before scanning closes the named reproduction without touching the
// separator vocabulary those regexes already parse on purpose (U+2014 EM
// DASH is DEGRADED_SEPARATOR_RE's own separator character and must not be
// folded into this — see that regex above). Scoped narrowly to the one
// lookalike actually reproduced. TASK-257 (L-5): U+2011 stays ACCEPTED (silently normalized, as here); every OTHER dash-like
// character inside the keyword (U+2010, en dash, minus sign, ...) is REJECTED at write and malformed at close by the
// look-alike pass (foldWithMap / findLookalikeHeaders below). That asymmetry is deliberate: U+2011 predates it.
const DASH_LOOKALIKE_RE = /‑/g;

/**
 * WG5-238-003 (FIFTH wargaming pass, 2026-09-17) — an id with an invisible
 * Unicode glyph (e.g. a zero-width space, which is not `\s` in JS and so
 * passed isValidFindingId's whitespace check unchanged) opened a finding
 * that a visually-identical `[FINDING-RESOLVED: <id>]` WITHOUT the invisible
 * glyph could never close — the Set-based open/closed comparison is exact
 * string equality, and the error message showed both ids looking identical
 * to a human reading it. Normalizing every id through the SAME
 * IGNORABLE_OR_BLANK_RE mechanism the delivery-body parser already uses
 * (see that constant's doc comment further below) before it enters the
 * opened/closed sets means an id and its invisible-glyph-padded twin always
 * normalize to the same string, so a plain-text resolution/degradation can
 * always close a finding opened with (or without) the padding, symmetrically
 * either direction.
 */
function normalizeFindingId(raw) {
  return String(raw).trim().normalize('NFD').replace(IGNORABLE_OR_BLANK_RE, '').toUpperCase();
}

/**
 * WG5-238-002 (FIFTH wargaming pass, 2026-09-17) — a FINDING-DEGRADED
 * justification made of nothing but Unicode's own "invisible" glyphs
 * (BRAILLE PATTERN BLANK U+2800, HANGUL FILLER U+3164 — both reachable
 * through the supported `append_comment` API, confirmed neither is stripped
 * by its sanitizer) or nothing but the separator's own dash vocabulary (a
 * bare "-" left over once DEGRADED_SEPARATOR_RE consumes the real
 * separator, e.g. `[FINDING-DEGRADED: id — -]`) closed a HIGH finding with
 * no human-readable justification at all — indistinguishable from writing
 * nothing, which WG-H-005 already requires to NOT count as closed. Reuses
 * IGNORABLE_OR_BLANK_RE (the same delegated-to-Unicode mechanism
 * normalizeFindingId above and normalizeDeliveryText below both use, not a
 * new hand-rolled denylist) for the general "Unicode says this renders with
 * no visible glyph" class, plus a narrow strip of the literal separator
 * characters (a dash is not Default_Ignorable and has a real glyph, but it
 * is this same regex block's own separator punctuation, not prose, so a
 * remainder made of nothing else is still not a justification).
 */
function hasVisibleJustification(text) {
  return String(text)
    .normalize('NFD')
    .replace(IGNORABLE_OR_BLANK_RE, '')
    .replace(/[-—\s]+/g, '')
    .length > 0;
}

/**
 * R-3 (reviewer finding, TASK-238 round) — the malformed-marker preview used
 * to append "..." unconditionally, even when the id was short enough to
 * never have been truncated at all. Only append it when slicing actually
 * dropped characters.
 */
function truncatePreview(raw) {
  const trimmed = String(raw).trim();
  const sliced = trimmed.slice(0, FINDING_ID_MAX_LEN);
  return sliced + (trimmed.length > FINDING_ID_MAX_LEN ? '...' : '');
}

// WG2-M-05 (wargaming 2026-09-17) — a finding marker mentioned inside a
// fenced code block, an inline backtick span, or a double-quoted string is a
// MENTION, not an assertion, and must not open or close a finding.
// Reproduction before this fix: `[FINDING-HIGH: WG-H-050] bug real sin
// arreglar`, followed by a process-reminder comment reading `Recordatorio:
// NUNCA escribas "[FINDING-RESOLVED: WG-H-050]" sin haber arreglado el bug.`
// closed WG-H-050 — the resolution marker was quoted, describing what NOT to
// write, and the scan counted it anyway. Blanking these spans out (same
// length, so no other match's index shifts) before scanning, rather than
// special-casing each of the three regexes below, is the same shape of fix
// WG2-M-03 needed for the wargaming marker, generalized: a marker only
// counts when it appears as live prose, not quoted/fenced text ABOUT the
// convention. Deliberately simple (no escape-sequence handling in the
// double-quote regex, and quotes cannot span a newline) — comments here are
// agent-authored prose, not a language needing string escaping; the
// conservative failure mode is a real marker someone chose to needlessly
// quote losing the block-until-resolved protection, never the reverse.
const FENCED_CODE_BLOCK_RE = /```[\s\S]*?```/g;
const BACKTICK_SPAN_RE = /`[^`\n]*`/g;
// TASK-257 CU3 (M-2): a quote span opens only at a quote NOT glued to a preceding letter/digit (`5"`, inches; `pulg"`), and
// never crosses a line. HARM closed: a stray inch mark earlier on the line paired with a later quote and turned the real live
// marker between them into a "mention" that neither opened nor closed a finding. A lone stray quote with a space before it
// is still indistinguishable from an opener: named residual (it pairs with the next quote on the same line, as before).
// Edge cases, decided: `f"[...]"` (opener glued to a letter) is now LIVE, not a mention; `"(5.5)" ... "ok"` (quote after a
// non-alphanumeric) still pairs and hides what sits between.
const DOUBLE_QUOTED_SPAN_RE = /(?<![\p{L}\p{N}])"[^"\n]*"/gu;

function blankQuotedAndFencedSpans(text) {
  return text
    .replace(FENCED_CODE_BLOCK_RE, (m) => ' '.repeat(m.length))
    .replace(BACKTICK_SPAN_RE, (m) => ' '.repeat(m.length))
    .replace(DOUBLE_QUOTED_SPAN_RE, (m) => ' '.repeat(m.length));
}

/**
 * TASK-240 (WG-3) — the ONE parser of finding-marker state. checkNoOpenHighFindings (below) and
 * src/wargame-wrecker.js's ticket-history lookup both read markers through this function, so a
 * marker the close guard counts (live prose, U+2011-normalized keyword, invisible-glyph-normalized
 * id, DEGRADED only with a visible justification) is counted identically by the record builder,
 * and a quoted/fenced mention counts for neither. Ids are normalized (normalizeFindingId).
 * Each comment is parsed ON ITS OWN (TASK-250 CU10) and the per-comment state is merged, so no marker can span two
 * comments. Returns { opened, closed, resolved, degraded } (Sets of normalized ids; `closed` = resolved OR degraded) plus
 * the arrays `malformed` (rendered messages), `malformedDetails` ({ marker, cause: 'id'|'cap'|'lookalike', preview, ... }),
 * `degradedWithoutSeparator` and `degradedEmptyJustification` (previews of DEGRADED markers the close guard ignores).
 */
export function collectFindingMarkerState(comments) {
  // TASK-250 CU10 — each comment is parsed on its own and the per-comment state is merged, so two comments that are
  // each fine can never combine into a broken marker or a phantom HIGH (a regex used to cross the join between them).
  const merged = {
    opened: new Set(), closed: new Set(), resolved: new Set(), degraded: new Set(), malformed: [],
    malformedDetails: [], degradedWithoutSeparator: [], degradedEmptyJustification: [],
  };
  for (const c of comments) {
    const st = collectOne(blankQuotedAndFencedSpans(String((c && c.body) || '')).replace(DASH_LOOKALIKE_RE, '-'));
    for (const k of ['opened', 'closed', 'resolved', 'degraded']) for (const id of st[k]) merged[k].add(id);
    for (const k of ['malformed', 'malformedDetails', 'degradedWithoutSeparator', 'degradedEmptyJustification']) merged[k].push(...st[k]);
  }
  return merged;
}

function collectOne(allText) {
  const opened = new Set();
  const closed = new Set();
  const resolved = new Set(); // closed by a live RESOLVED marker
  const degraded = new Set(); // closed by a live DEGRADED marker with a visible justification
  // TASK-238 — every attempt whose id fails isValidFindingId lands here
  // instead of being silently folded into `opened`/`closed`; a preview
  // (truncatePreview — R-3: only ellipsized when actually truncated) is
  // kept so the thrown message names what could not be parsed, not just
  // that something couldn't.
  const malformed = [];
  // TASK-250 — structured twin of `malformed` ({ marker, cause: 'id'|'cap', ... }) so a caller can
  // name the REAL cause (an over-long bracket is not an "invalid id"), plus the DEGRADED markers
  // the close guard silently ignores for lack of a separator. Same parse, no second regex.
  const malformedDetails = [];
  const degradedWithoutSeparator = [];
  const degradedEmptyJustification = []; // TASK-250 CU9: separator present, justification empty/invisible (ignored at close)
  const addMalformed = (detail) => {
    malformedDetails.push(detail);
    malformed.push(describeMalformed(detail));
  };

  for (const m of allText.matchAll(FINDING_HIGH_RE)) {
    const raw = m[1];
    if (isValidFindingId(raw)) {
      opened.add(normalizeFindingId(raw));
    } else {
      addMalformed({ marker: 'FINDING-HIGH', cause: 'id', preview: truncatePreview(raw) });
    }
  }
  for (const m of allText.matchAll(FINDING_RESOLVED_RE)) {
    const raw = m[1];
    if (isValidFindingId(raw)) {
      closed.add(normalizeFindingId(raw));
      resolved.add(normalizeFindingId(raw));
    } else {
      addMalformed({ marker: 'FINDING-RESOLVED', cause: 'id', preview: truncatePreview(raw) });
    }
  }
  for (const m of allText.matchAll(FINDING_DEGRADED_RE)) {
    const inner = m[1] || '';
    const sep = inner.search(DEGRADED_SEPARATOR_RE);
    if (sep === -1) { // no separator: no justification recorded (unchanged at close)
      degradedWithoutSeparator.push(truncatePreview(inner)); // TASK-250: reported so append_comment can reject it
      continue;
    }
    const rawId = inner.slice(0, sep);
    if (!isValidFindingId(rawId)) {
      addMalformed({ marker: 'FINDING-DEGRADED', cause: 'id', preview: truncatePreview(rawId) });
      continue;
    }
    const justification = inner.slice(sep).replace(DEGRADED_SEPARATOR_RE, '').trim();
    // WG5-238-002 — a justification made of nothing but invisible glyphs or
    // nothing but the separator's own dash vocabulary does not count as
    // "recorded" (see hasVisibleJustification's doc comment above).
    if (rawId.trim() !== '' && hasVisibleJustification(justification)) {
      closed.add(normalizeFindingId(rawId));
      degraded.add(normalizeFindingId(rawId));
    } else {
      degradedEmptyJustification.push(truncatePreview(rawId));
    }
  }

  // WG5-238-001 / TASK-238 closing round — an id-shaped (or over-length)
  // attempt whose closing `]` never falls within the well-formed regexes'
  // scan cap, and does not depend on a documented separator ever appearing
  // (LONGFORM_ATTEMPT_RE's doc comment above has the full rationale and the
  // real-corpus measurement). Only counted when the well-formed regexes
  // above did NOT already match at the same starting index, so a marker
  // already opened/closed/malformed through the fast path is never
  // double-reported.
  const wellFormedStarts = new Set();
  for (const re of [FINDING_HIGH_RE, FINDING_RESOLVED_RE, FINDING_DEGRADED_RE]) {
    for (const m of allText.matchAll(re)) wellFormedStarts.add(m.index);
  }
  for (const l of findLookalikeHeaders(allText)) addMalformed({ marker: l.marker, cause: 'lookalike', preview: l.preview });
  for (const m of allText.matchAll(LONGFORM_ATTEMPT_RE)) {
    if (wellFormedStarts.has(m.index)) continue;
    const token = m[2];
    if (!isLikelyMarkerAttempt(token, allText.slice(m.index + m[0].length))) continue; // ordinary prose (CU2) — stays silent, by design
    const marker = `FINDING-${m[1].toUpperCase()}`;
    // A first token over the id cap is an invalid id; a valid-length id whose "]" lies past the scan cap is a cap overflow.
    addMalformed(attemptId(token).length > FINDING_ID_MAX_LEN
      ? { marker, cause: 'id', preview: truncatePreview(token) }
      : {
        marker, cause: 'cap', preview: truncatePreview(attemptId(token)), idLen: attemptId(token).length,
        cap: marker === 'FINDING-DEGRADED' ? FINDING_DEGRADED_SCAN_CAP : FINDING_MARKER_SCAN_CAP,
      });
  }

  return { opened, closed, resolved, degraded, malformed, malformedDetails, degradedWithoutSeparator, degradedEmptyJustification };
}

// TASK-257 CU1 (M-1) — a LOOK-ALIKE of the marker header (space before the colon, underscore / en dash / minus sign / any
// dash for the hyphen, fullwidth brackets / colon / letters, Cyrillic or Greek letters in FINDING, combining marks or
// invisible characters inside it) is rejected, not ignored: the writer believes it opened or closed a finding and the strict
// parser sees nothing. The text is folded char by char (NFKD, combining/invisible dropped, confusables and dashes mapped), the
// loose header is searched in the fold, and every hit whose ORIGINAL span is not the strict ASCII header is malformed.
// Beyond the look-alikes it also rejects a header with NO colon (`[FINDING-HIGH A-1]`, the likeliest real typo) and markdown
// emphasis inside the bracket (`[**FINDING-HIGH**: A-1]`), both of which the strict parser ignores.
// THE TABLE IS PARTIAL (a deny-list, not a confusables database). Named residual, accepted and ignored: Cherokee / Lisu
// look-alikes, and ASCII look-alikes that are different letters (`FINDlNG`, `F1NDING`, `RES0LVED`).
const CONFUSABLE_LETTERS = {
  А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', І: 'I', Ј: 'J', К: 'K', М: 'M', О: 'O', Р: 'P', Ѕ: 'S', Т: 'T', Х: 'X', Ү: 'Y', Ԁ: 'D', Ԍ: 'G',
  а: 'a', с: 'c', е: 'e', о: 'o', р: 'p', х: 'x', у: 'y', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ո: 'n', ԍ: 'g', ν: 'v',
  Α: 'A', Β: 'B', Ε: 'E', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X', Υ: 'Y', ο: 'o', ι: 'i',
  Ӏ: 'I', ӏ: 'l', Ѵ: 'V', ѵ: 'v', Ϝ: 'F', ı: 'i', ɡ: 'g',
  '∶': ':', '꞉': ':', 'ː': ':', '։': ':', '׃': ':', '⁚': ':', '˸': ':', 'ɴ': 'n', 'ʜ': 'h', 'ɢ': 'g', 'ᴅ': 'd', 'ɪ': 'i',
};
const LOOSE_HEADER_RE = /\[[\s*_~]*FINDING[\s_-]*(HIGH|RESOLVED|DEGRADED)(?![A-Za-z])(?:[\s*_~]*:|[*_~]*\s+(?=[^\s\]]))/gi;
// (a bare `[FINDING-HIGH]` / `[FINDING-RESOLVED]` with no id names the marker in prose: it is NOT judged — real board comments do that)
const STRICT_HEADER_RE = /^\[FINDING-(?:HIGH|RESOLVED|DEGRADED):/i;
const LOOKALIKE_PREVIEW_LEN = 40;

function foldWithMap(text) {
  let folded = '';
  const start = []; // folded index -> original index
  const end = []; // folded index -> original end index
  let i = 0;
  for (const ch of text) {
    const next = i + ch.length;
    const base = ch.normalize('NFKD').replace(IGNORABLE_OR_BLANK_RE, '');
    for (const f of base) {
      // the dash map runs AFTER NFKD: U+207B / U+208B decompose to the minus sign U+2212
      const c = DASH_LIKE_RE.test(f) ? '-' : (CONFUSABLE_LETTERS[f] || f);
      for (let k = 0; k < c.length; k++) { folded += c[k]; start.push(i); end.push(next); }
    }
    i = next;
  }
  return { folded, start, end };
}

function findLookalikeHeaders(text) {
  const out = [];
  const { folded, start, end } = foldWithMap(text);
  for (const m of folded.matchAll(LOOSE_HEADER_RE)) {
    const from = start[m.index];
    const to = end[m.index + m[0].length - 1];
    const raw = text.slice(from, to);
    if (STRICT_HEADER_RE.test(raw)) continue;
    out.push({
      marker: `FINDING-${m[1].toUpperCase()}`,
      preview: raw.trim().length > LOOKALIKE_PREVIEW_LEN ? `${raw.trim().slice(0, LOOKALIKE_PREVIEW_LEN)}...` : raw.trim(),
    });
  }
  return out;
}

/**
 * TASK-250 — one human-readable line per malformed marker, naming the REAL cause. The close guard
 * and append_comment both render through this, so the two never disagree on why a marker failed.
 */
function describeMalformed(d) {
  if (d.cause === 'cap') {
    const room = d.marker === 'FINDING-DEGRADED'
      ? ` — el tope cuenta id + separador + justificación: con este id la justificación admite como máximo ~${Math.max(0, d.cap - d.idLen - 3)} caracteres`
      : ' — poné el texto libre DESPUÉS del "]", no dentro del corchete';
    return `${d.marker}: "${d.preview}" (causa: el "]" de cierre cae más allá del scan cap de ${d.cap} caracteres${room})`;
  }
  if (d.cause === 'lookalike') {
    return `${d.marker}: "${d.preview}" (causa: variante parecida de la palabra del marcador, o falta el ":" despues de la palabra, o hay markdown dentro del corchete — el guard de cierre no la lee; la forma correcta es [${d.marker}: <id>] escrita en ASCII, con guion normal y los dos puntos pegados a la palabra)`;
  }
  return `${d.marker}: "${d.preview}" (causa: id inválido — sin espacios/saltos de línea y de a lo sumo ${FINDING_ID_MAX_LEN} caracteres)`;
}

/** TASK-250 — message for a DEGRADED marker with no separator (ignored at close, rejected at write). */
export function describeDegradedWithoutSeparator(preview) {
  return `FINDING-DEGRADED: "${preview}" (causa: falta el separador — usá [FINDING-DEGRADED: <id> — <justificación>] con em-dash o " - ")`;
}

/** TASK-250 CU9 — message for a DEGRADED marker whose justification is empty or only invisible glyphs/dashes (ignored at close, rejected at write). */
export function describeDegradedEmptyJustification(preview) {
  return `FINDING-DEGRADED: "${preview}" (causa: justificación vacía — el separador no alcanza, hace falta texto visible después de él; el close guard ignora este marcador)`;
}

// TASK-242 (CU1-CU4) — the structured "Atacado:" line of a wargaming record. Analogous to UAT's
// `Verdict: PASS`: a line of FIXED form, never a negation matcher over free prose. The close guard
// (checkWargamingRecord / findDeliveryBodyProblems) and the record builder (src/wargame-wrecker.js)
// share this ONE definition. Form: `Atacado: CU1 (principal, fallo), CU3 (...)` (`Attacked:` is the
// accepted English label), at the start of a line (an optional list bullet / bold marker before it is
// tolerated). The value must be a list of `CU<n> (text)` items (see ATACADO_VALUE_RE); the sentinel list only picks
// the clearer 'nothing' error message. A list on the FOLLOWING lines is NOT recognised (L-2): write the line as
// `Atacado: CU1 (...), CU2 (...)`.
// Quoted, backticked and fenced mentions do not count (same blanking as the finding markers).
// TASK-243 (D1-D4): for THIS line only, text a reader takes as non-live is also a mention and is ignored entirely (D2): a
// blockquote line (`>` is no longer a tolerated bullet), a CommonMark indented code block (4+ spaces or a tab after a
// blank line or at the start, not a list continuation), a backtick or `~~~` fence and a `<!-- -->` comment (see
// blankNonLiveAtacadoBlocks). A line carrying the label behind a `+`, `###` or `1.` prefix is a shape error (D3).
// TASK-244 (D5): the case id must be ASCII CU + [0-9] in the ORIGINAL text (NFKC would fold CU¹, CU①, ＣＵ１ into CU1) and
// non-zero; NFKC stays for the rest (it catches the fullwidth colon in `Atacado： ninguno`).
const ATACADO_LINE_RE = /^[ \t]*(?:[-*•]+[ \t]*)*(?:\*\*|__)?(?:atacad[oa]s?|attacked)(?:\*\*|__)?[ \t]*:[ \t]*(?:\*\*|__)?(.*)$/gim;
const ATACADO_ORIG_RE = new RegExp(ATACADO_LINE_RE.source, 'i'); // single-line, anchored, applied to the ORIGINAL line
const ATACADO_BAD_PREFIX_RE = /^[ \t]*(?:\+|#{1,6}|\d+[.)])[ \t]+(?:[-*+•]+[ \t]*)*(?:\*\*|__)?(?:atacad[oa]s?|attacked)(?:\*\*|__)?[ \t]*:/im;
const ATACADO_ITEM_ID_RE = /(?:^|[,;])\s*CU\s?(\d+)\s*\(/gi;
const ATACADO_PLACEHOLDER = '�';

// D5: a non-ASCII char that NFKC folds into plain ASCII letters/digits (¹ ① １ Ｃ ₁ 𝟏 Ⅽ) must not become a valid CU id.
function foldNonAsciiAlnumToPlaceholder(text) {
  let out = '';
  for (const ch of text) {
    out += ch.codePointAt(0) > 127 && /^[A-Za-z0-9]+$/.test(ch.normalize('NFKC')) ? ATACADO_PLACEHOLDER : ch;
  }
  return out;
}

const blankKeepingBreaks = (m) => m.replace(/[^\n\r\u2028\u2029]/g, ' ');
const INDENT_CODE_RE = /^(?: {4}| {1,3}\t|\t)/;
const LIST_ITEM_RE = /^ {0,3}(?:[-*+•]|\d+[.)])(?:[ \t]|$)/;

// D1-D4 (TASK-243): ONE left-to-right block scanner; the first block to open wins and its content is opaque (a delimiter
// inside it never opens or closes anything). Blocks: a ~~~ fence, a closed backtick fence, a <!-- --> comment (opener at
// line start, after any indentation and list markers: fail closed) and an indented code block. An unclosed ~~~ fence or
// comment hides the rest of the text, as a renderer does; an unclosed backtick fence line is left alone so the inline
// masker (which the caller runs next) can pair it with an earlier stray ```. Blanked text keeps its length and line breaks.
function blankNonLiveAtacadoBlocks(text) {
  const lineRe = /[^\n\r\u2028\u2029]*(\r\n|[\n\r\u2028\u2029]|$)/g;
  const lines = []; // { start, end (excl. break) }
  for (const m of text.matchAll(lineRe)) {
    if (m[0] === '' && m.index >= text.length) break;
    lines.push({ start: m.index, end: m.index + m[0].length - m[1].length });
  }
  const out = text.split('');
  const blankRange = (from, to) => { for (let k = from; k < to; k++) if (!/[\n\r\u2028\u2029]/.test(out[k])) out[k] = ' '; };
  const txt = (l) => text.slice(l.start, l.end);
  let prevBlank = true; // start of text counts as after a blank line
  let inList = false;
  let inCode = false;
  for (let i = 0; i < lines.length; i++) {
    const line = txt(lines[i]);
    if (line.trim() === '') { prevBlank = true; continue; } // a blank line inside a code block does not end it
    if (INDENT_CODE_RE.test(line) && (inCode || (prevBlank && !inList))) {
      blankRange(lines[i].start, lines[i].end); inCode = true; prevBlank = false;
      continue;
    }
    const fence = /^[ \t]*(?:(?:[-*+•]|\d+[.)])[ \t]+)*(?:(~{3,})|(`{3,})(?!.*`))/.exec(line);
    if (fence) fence[1] = fence[1] || fence[2];
    if (fence) {
      const ch = fence[1][0];
      let close = -1;
      for (let j = i + 1; j < lines.length; j++) {
        const c = /^[ \t]*(~{3,}|`{3,})[ \t]*$/.exec(txt(lines[j]));
        if (c && c[1][0] === ch && c[1].length >= fence[1].length) { close = j + 1; break; }
      }
      if (close === -1) {
        // unclosed backtick fence: if an earlier ``` run is still live and unpaired, this line is its closer (left to the
        // inline masker); otherwise it opens a fence that hides the rest (M-6)
        const priorRuns = (out.slice(0, lines[i].start).join('').match(/`{3,}/g) || []).length;
        if (ch === '`' && priorRuns % 2 === 1) { prevBlank = false; continue; }
        close = lines.length; // unclosed ~~~: hides the rest
      }
      blankRange(lines[i].start, lines[close - 1].end);
      i = close - 1; prevBlank = false; inCode = false; inList = false;
      continue;
    }
    if (/^[ \t]*(?:(?:[-*+•]|\d+[.)])[ \t]+)*<!--/.test(line)) {
      const open = lines[i].start + line.indexOf('<!--');
      const closeAt = text.indexOf('-->', open + 4);
      const endPos = closeAt === -1 ? text.length : closeAt + 3;
      blankRange(open, endPos);
      let j = i;
      while (j + 1 < lines.length && lines[j].end < endPos) j++;
      i = j; prevBlank = false; inCode = false; inList = false;
      continue;
    }
    inCode = false;
    inList = LIST_ITEM_RE.test(line) ? true : (INDENT_CODE_RE.test(line) ? inList : false);
    prevBlank = false;
  }
  return out.join('');
}

const ATACADO_NOTHING_RE = /^[\s(]*(?:ningun[oa]s?|none|nada|nothing|n\/a|-+)(?![\p{L}\p{N}])/iu;
const ATACADO_CASE_RE = /\bCU\s?\d+\b/i;
// R-1 (review of TASK-242): the field is FIXED-FORM BY SHAPE, not by negation detection. The whole trimmed value
// must be a comma/semicolon-separated list of items, each exactly `CU<n> (<non-empty text without parens>)`,
// optionally ending in a period. Anything else ("ningun caso (CU1 pendiente)", "pendiente CU1", "CU1..CU9
// pendientes", "0 casos (CU1 pendiente)") is rejected without having to understand what it says.
const ATACADO_ITEM = String.raw`CU\s?\d+\s*\([^()]*\S[^()]*\)`;
const ATACADO_VALUE_RE = new RegExp(String.raw`^${ATACADO_ITEM}(?:\s*[,;]\s*${ATACADO_ITEM})*\s*\.?$`, 'i');

// R4 (TASK-243): FAIL-CLOSED ENCLOSURE. A candidate line is non-live, whatever pairing a renderer would pick, if (a) a
// fence-run line of one character (``` or ~~~, any indentation, optional list prefix) lies before it and a bare fence-run
// line of that same character lies after it, or (b) a `<!--` (even inside a backtick span: R5) lies before it and any `-->`
// lies after it. When in doubt this hides (a false "missing"), never shows.
const FENCE_OPEN_LINE_RE = /^[ \t]*(?:(?:[-*+•]|\d+[.)])[ \t]+)*(`{3,}|~{3,})/m;
const FENCE_BARE_LINE_RE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/m;
function isEnclosed(norm, from, to) {
  const before = norm.slice(0, from);
  const after = norm.slice(to);
  for (const ch of ['`', '~']) {
    const o = new RegExp(FENCE_OPEN_LINE_RE.source.replace('(`{3,}|~{3,})', ch === '`' ? '`{3,}' : '~{3,}'), 'm');
    const c = new RegExp(FENCE_BARE_LINE_RE.source.replace('(`{3,}|~{3,})', ch === '`' ? '`{3,}' : '~{3,}'), 'm');
    if (o.test(before) && c.test(after)) return true;
  }
  return /<!--/.test(before) && /-->/.test(after);
}

/**
 * @param {string} text the record text (a [WARGAMING] comment's capture, or a delivery block's content)
 * @returns {{ok: true} | {ok: false, reason: 'missing'|'empty'|'nothing'|'no-case'|'bad-id'|'shape'}} ('missing' = no live line at all; every other reason = a line is present but invalid)
 *   Every "Atacado:" line found must be valid, and there must be at least one.
 */
export function checkAtacadoLine(text) {
  // WG-03/WG-04: blanking (quotes/backticks/fences) decides only WHETHER a line is a live Atacado line (a line inside
  // a quote/fence/backtick span is a mention); the SHAPE test runs on the ORIGINAL value, so quotes/backticks inside
  // the parens are allowed content and anything outside the `CU<n> (...)` items (a trailing "quoted admission") is rejected.
  const norm = foldNonAsciiAlnumToPlaceholder(String(text || '')).normalize('NFKC').replace(IGNORABLE_OR_BLANK_RE, '');
  // TASK243-R2: block scanner first (first block to open wins, its content is opaque), then the inline backtick/quote
  // spans on what stayed live; a stray ``` inside a ~~~ fence / comment / indented code can no longer pair with a real one.
  // A closed <!-- --> pair left in what stayed live (mid-line opener) is hidden too; an unclosed mid-line one stays live.
  const live = blankQuotedAndFencedSpans(blankNonLiveAtacadoBlocks(norm)).replace(/<!--[\s\S]*?-->/g, blankKeepingBreaks);
  if (ATACADO_BAD_PREFIX_RE.test(live)) return { ok: false, reason: 'shape' };
  let found = 0;
  for (const m of live.matchAll(ATACADO_LINE_RE)) {
    if (isEnclosed(norm, m.index, m.index + m[0].length)) continue; // R4: fail-closed enclosure, no pairing is chosen
    found++;
    // R-3: the blanked match only says the line is LIVE. Re-match the label on the whole ORIGINAL span: a quote/fence/
    // backtick before the label or right after the colon ("no se corrio" Atacado: CU1 (x) / Atacado: `nada` CU1 (x)) fails
    // the anchored label regex, and a span that crosses a line break (multi-line fence inside the parens, L-7) is not one line.
    const orig = norm.slice(m.index, m.index + m[0].length);
    const om = /[\n\r\u2028\u2029\u0085\u000B\u000C]/.test(orig) ? null : ATACADO_ORIG_RE.exec(orig);
    if (!om) return { ok: false, reason: 'shape' };
    const value = om[1].trim();
    if (value === '') return { ok: false, reason: 'empty' };
    if (ATACADO_NOTHING_RE.test(value)) return { ok: false, reason: 'nothing' };
    if (!ATACADO_CASE_RE.test(value)) return { ok: false, reason: 'no-case' };
    if (!ATACADO_VALUE_RE.test(value)) return { ok: false, reason: 'shape' };
    for (const idm of value.matchAll(ATACADO_ITEM_ID_RE)) if (Number(idm[1]) === 0) return { ok: false, reason: 'bad-id' };
  }
  return found === 0 ? { ok: false, reason: 'missing' } : { ok: true };
}

export const ATACADO_REASON_TEXT = {
  missing: 'has no "Atacado: CU<n> (...)" line',
  empty: 'has an empty "Atacado:" line',
  nothing: 'has an "Atacado:" line that says nothing was attacked ("ninguno")',
  'no-case': 'has an "Atacado:" line naming no approved case (CU<n>)',
  'bad-id': 'has an "Atacado:" line with an invalid case id (CU0 is not an approved case id; ids start at CU1)',
  shape: 'has an "Atacado:" line that is not exactly a comma-separated list of `CU<n> (what was attacked)` items — e.g. `Atacado: CU1 (principal, fallo), CU3 (alternativo)`; nothing may sit outside the items, and nested parentheses are not allowed',
};
