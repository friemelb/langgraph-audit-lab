# Milestone 2 — The Deterministic Document-Health Evaluator

This milestone put every piece of audit *policy* into one pure TypeScript function. This
document explains where the status is computed, why that logic is ordinary code rather than
a prompt, how the precedence rule works, how each fixture loan reaches its status, and why
the audit date comes from the fixture instead of the system clock.

## Where the status is computed

The status is computed in exactly one place:

- **File:** `src/langgraph/agents/documentHealth/evaluate.ts`
- **Function:** `evaluateDocumentHealth(auditPackage, requirements): DocumentHealthResult`

The function takes a validated `LoanAuditPackage` and the validated
`DocumentHealthRequirements` (both parsed through the Zod schemas from `src/domain.ts` by
the Milestone 1 loaders) and returns a complete `DocumentHealthResult`, including the
`status` field. Nothing upstream or downstream of this function decides or amends a status.
Later milestones will have a LangGraph node (`finalizeDocumentHealth`) *call* this function,
and an LLM node *describe* its output — but neither of them computes policy.

The function is deliberately **pure**: it performs no file reads, no environment reads, no
network or model calls, and no clock reads. Given the same two arguments it always returns
byte-identical output, which is what lets the test suite compare it directly against the
frozen JSON oracle in `data/expected/document-health/`.

## Why this is ordinary TypeScript and not a prompt

The checks in this milestone — is a required document missing, is a page count below its
minimum, is an appraisal older than 180 days, does a borrower name match after
normalization — are rules with exact, auditable answers. Encoding them as TypeScript gives
us properties a prompt can never give:

- **Determinism.** The same loan package always yields the same status. An LLM is
  probabilistic; in a loan audit, "usually the same answer" is a compliance failure.
- **Testability.** `tests/evaluate.test.ts` asserts exact equality (`toEqual`) against the
  expected JSON, and `tests/evaluate-edge-cases.test.ts` pins each boundary (180 vs 181
  days, exact-match-only names, precedence, sort stability). You cannot pin a prompt to a
  boundary like "181 days is stale, 180 is not."
- **Auditability.** When a regulator or reviewer asks "why was this loan marked
  incomplete?", the answer is a line of code you can point to, not a sampled completion.
- **Cost and speed.** Policy runs in microseconds, offline, for free.

This is the guide's §11 understanding check in one sentence: *the evaluator is the policy
engine — LangGraph orchestrates **when** it runs, but LangGraph (and any LLM) never makes
the policy decision.* The LLM's only future role is to summarize a result that has already
been decided.

## The status precedence rule

`evaluateDocumentHealth` first gathers every finding, then applies a strict precedence:

1. **Any missing required document type → `incomplete`.** If the package is not even
   complete, quality findings are secondary; the audit cannot proceed on absent evidence.
2. **Otherwise, any quality finding (unreadable, too short, stale appraisal, name
   mismatch) → `review_required`.** Everything required is present, but something needs a
   human look.
3. **Otherwise → `pass`.**

Findings are *collected* independently — a loan can simultaneously have a missing document,
a stale appraisal, and a name mismatch, and all of them appear in the result's ID arrays and
`findingCodes` — but the single `status` is decided by this precedence, with "missing"
outranking every quality issue. `findingCodes` is emitted in the declaration order of
`DocumentHealthFindingCodeSchema` (missing → unreadable → too short → stale → name
mismatch), and every output array is sorted with a plain codepoint comparator so results are
byte-reproducible.

## How each fixture loan reaches its status

All three loans are audited as of `auditAsOfDate = 2026-08-24` against the same
requirements: all five document types required, per-type page minimums (application 4,
credit report 6, appraisal 10, bank statement 2, income verification 1), appraisals no older
than 180 days, borrower-name match required, and only `readable` documents allowed.

**LOAN-1001 → `incomplete`.** The package has four documents; `income_verification` is
missing entirely, which alone forces `incomplete`. Two quality findings are also recorded:
the appraisal `DOC-1001-APR` is dated 2025-12-01, which is 266 whole days before the audit
date — over the 180-day maximum, so it is stale — and the bank statement `DOC-1001-BANK`
names the borrower "Jordon Lee" while the canonical name is "Jordan Lee"; normalization
only trims, lowercases, and collapses spaces, and there is deliberately no fuzzy matching,
so this is a mismatch. The precedence rule means those two findings appear in the result but
the missing document decides the status: `incomplete`, with finding codes
`MISSING_REQUIRED_DOCUMENT`, `STALE_APPRAISAL`, `BORROWER_NAME_MISMATCH`.

**LOAN-1002 → `pass`.** All five required types are present, every document is readable and
meets its page minimum, the appraisal (2026-07-01) is only 54 days old, and every document
names "Priya Shah" exactly as the canonical borrower. No findings of any kind, so the
precedence rule falls through to `pass` with empty finding arrays.

**LOAN-1003 → `review_required`.** All five required types are present — note that the
unreadable bank statement still *counts* for inventory, because presence and quality are
independent checks. But two quality findings exist: `DOC-1003-BANK` has readability
`unreadable` (not in the allowed set), and the application `DOC-1003-APP` has 2 pages
against a minimum of 4. The appraisal (2026-05-20, 96 days old) is fine and all names match.
Nothing is missing, so step 1 does not fire; the quality findings trigger step 2:
`review_required`, with finding codes `UNREADABLE_DOCUMENT`, `DOCUMENT_TOO_SHORT`.

## Why the fixture supplies `auditAsOfDate` instead of reading the clock

Appraisal staleness is a function of *two* dates: the appraisal's `documentDate` and the
date the audit is performed. If the evaluator called `Date.now()` for the second one, it
would stop being a pure function:

- **Tests would rot.** LOAN-1001's appraisal is 266 days old *as of 2026-08-24*. Against a
  live clock, every loan's staleness drifts daily, and the frozen expected-JSON oracle in
  `data/expected/document-health/` would start failing on a future date with no code change.
- **Results would be unreproducible.** Re-running the same audit tomorrow could yield a
  different status — indefensible for an audit artifact, which must be reconstructible
  exactly as it was originally computed.
- **The boundary tests would be impossible.** `tests/evaluate-edge-cases.test.ts` proves
  that exactly 180 days is allowed and 181 is stale by constructing date pairs with known
  gaps (via the exported `wholeDaysBetween` helper). That only works because the "today"
  side of the comparison is an input.

So the fixture carries `auditAsOfDate` as data, and the evaluator computes
`wholeDaysBetween(documentDate, auditAsOfDate)` as a UTC-midnight whole-day difference.
"When is the audit dated?" is an input to policy, not something policy discovers on its own
— the same reason it does not read files or the environment.

## Files in this milestone

- `src/langgraph/agents/documentHealth/evaluate.ts` — `evaluateDocumentHealth` plus the
  exported helpers `normalizeName` (trim, lowercase, collapse repeated spaces) and
  `wholeDaysBetween` (UTC whole-day date difference).
- `tests/evaluate.test.ts` — the table-driven oracle test: all three loans compared with
  `toEqual` against `data/expected/document-health/*.json`.
- `tests/evaluate-edge-cases.test.ts` — boundary tests pinning the 180/181-day rule, the
  normalization and no-fuzzy-matching rules, status precedence, and sort stability, using
  fixtures built in the test file.
