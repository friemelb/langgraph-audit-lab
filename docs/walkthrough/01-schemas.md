# Milestone 1 Walkthrough — Schemas and Fixture Loading

This milestone built the data-contract layer: Zod schemas for every domain object in the
audit pipeline, TypeScript types inferred from those schemas, and loaders that refuse to
hand out any fixture data that has not passed validation. No graph, no LLM — just the
contracts everything later flows through.

## Understanding check (guide §10)

### Why can TypeScript not validate JSON at runtime?

TypeScript's types are erased at compile time — they do not exist in the running program.
When `JSON.parse` reads a fixture file, it returns a value typed as `any` (or `unknown`),
and nothing in the JavaScript that actually executes checks that the value has the shape
the type annotation claims. Writing `const pkg: LoanAuditPackage = JSON.parse(text)` or
`JSON.parse(text) as LoanAuditPackage` is a promise to the compiler, not a check: if the
file has a typo'd key, a missing field, or a date in the wrong format, the program carries
that broken value forward with full type-checker approval. Runtime validation needs code
that runs at runtime — that is what a Zod schema's `parse` call is. This project goes one
step further and *infers* the TypeScript types from the schemas (`z.infer`), so the
compile-time contract is generated from the runtime check and the two can never drift.

### Why should nodes consume validated domain objects?

A graph node should implement one piece of logic, not re-litigate whether its input is
trustworthy. If every node had to defensively check "is `documents` actually an array?
does each entry have a `pageCount`?", that defensive code would be duplicated, inconsistent,
and eventually skipped. Instead, validation happens once at the boundary — the fixture
loader (and later, model output parsing) — and everything past the boundary works with
values the type system can genuinely vouch for, because a schema actually inspected them
at runtime. This also localizes failure: if bad data exists, it fails in the loader with
the file named, not three nodes downstream in a reducer where the origin is invisible.

### Why is a descriptive loader error better than letting `undefined` into graph state?

An `undefined` that slips into graph state does not fail where it was born — it fails
wherever some node finally touches it, often as a generic
`Cannot read properties of undefined` several steps away from the real cause, or worse,
it silently propagates (an `undefined` compared, sorted, or serialized without throwing)
and produces a wrong audit result that *looks* valid. A loader that throws
`Unknown loan ID "LOAN-9999": no fixture at data/...` fails immediately, at the boundary,
with the exact missing thing named. In an audit pipeline the second failure mode is the
dangerous one: a wrong-but-plausible result is far worse than a loud crash. Descriptive
boundary errors turn data problems into diagnosable events instead of downstream mysteries.

## Schemas created (all in `src/domain.ts`)

Every object schema uses `z.strictObject`, so unknown keys are rejected, and every schema
exports a matching TypeScript type via `z.infer` — no hand-written parallel interfaces.

- **DocumentType** — the closed list of document kinds the pipeline knows about:
  `application`, `credit_report`, `appraisal`, `bank_statement`, `income_verification`.
- **ReadabilityStatus** — whether a document's content could be read: `readable` or
  `unreadable`.
- **DocumentHealthStatus** — the three possible audit outcomes for a loan package:
  `pass`, `review_required`, or `incomplete`.
- **AuditDocument** — one document inside a loan package: its id, type, file name, page
  count, readability, the borrower name printed on it, its date, and its extracted text.
- **Borrower** — the borrower as the system of record knows them, currently just the
  canonical name every document should match.
- **LoanAuditPackage** — everything submitted for one loan's audit: the loan id, the
  as-of date the audit is evaluated against, the borrower, the documents, and free-form
  notes.
- **DocumentHealthRequirements** — the audit policy configuration: which document types
  are required, the minimum page count for every type (exhaustive — each type must be
  configured), how old an appraisal may be, whether borrower names must match, and which
  readability statuses are acceptable.
- **DocumentHealthFindingCode** — the closed list of problem codes a document-health check
  can raise (missing required document, unreadable, too short, stale appraisal, borrower
  name mismatch), declared in reporting-precedence order.
- **DocumentHealthFinding** — one concrete problem found in a package: a code, a
  human-readable message, and (when it concerns a specific document) that document's id
  and type.
- **DocumentHealthResult** — the deterministic outcome of evaluating one loan: the final
  status plus the sorted lists of what was present, what was missing, and which documents
  triggered each kind of problem.
- **DocumentHealthSummary** — the human-facing narration of a result: a severity, a
  headline, a prose summary, and recommended actions. (An LLM will later *describe* a
  result in this shape — it never computes the status.)
- **FinalAuditResult** — the top-level output the parent graph will assemble: the loan id,
  the overall status copied from the deterministic result, and the document-health result
  and summary together.

## Files created in this milestone

- **`src/domain.ts`** — the single source of truth for data shapes: all Zod schemas above
  and their inferred TypeScript types. Anything crossing a boundary is parsed through a
  schema from this file.
- **`src/fixture-loader.ts`** — validated access to the fixtures in `data/`. Exports
  `loadLoanAuditPackage(loanId)`, `loadDocumentHealthRequirements()`, and
  `loadExpectedDocumentHealthResult(loanId)`, all built on a shared
  `loadValidatedJsonFile(fileUrl, schema)` helper that reads a JSON file, parses it through
  its schema, and throws an error naming the file (with the `ZodError` as `cause`) when
  validation fails. An unknown loan id throws an error naming that id. There are no `as`
  casts on unvalidated data anywhere.
- **`tests/domain.test.ts`** — proves each schema accepts its real fixture from `data/`
  and rejects malformed variants (bad dates, unknown enum values, extra keys, missing
  keys, empty strings).
- **`tests/fixture-loader.test.ts`** — proves all three loan packages, the requirements
  file, and all three expected results load and match the raw JSON; that `LOAN-9999`
  throws a descriptive error; and that a malformed fixture (written to a temp directory,
  never under `data/`) is rejected with a `ZodError` cause.
