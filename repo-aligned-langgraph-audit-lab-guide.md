# Repo-Aligned LangGraph Audit Lab

> A step-by-step TypeScript exercise that mirrors a production architecture where **LangGraph controls audit workflows**, **LangChain supplies model primitives**, and a centralized **LLM configuration/model-locator layer** chooses the provider and model.

## Goal

Build a small but realistic local loan-audit pipeline with:

- A parent `audit` graph.
- A reusable `documentHealth` subgraph.
- Deterministic document checks in ordinary TypeScript.
- One LLM-powered summary node that obtains its model through `getChatModel(step)`.
- A local fake-model mode that requires no API key or network access.
- Three complete synthetic loan packages and exact expected outputs.
- An optional `piiValidation` subgraph after the core exercise works.

This is deliberately more substantial than a to-do app, but small enough that every state field, node, edge, test, and model call can be explained during an interview.

---

# 1. Why this exercise now matches the real system

The architecture you found is layered like this:

```text
Audit business workflow
        |
        v
LangGraph StateGraph / subgraphs
        |
        v
Graph node declares a logical LLM step
        |
        v
llm-config / llm-model-locator.ts
        |
        v
LangChain chat-model interface
        |
        +----------+
        |          |
        v          v
   Anthropic     OpenAI
```

The key separation is:

| Layer | Responsibility |
|---|---|
| Audit graph | Business control flow, state, routing, subgraph composition |
| Audit node | One focused unit of work |
| Co-located `llm-steps.ts` | Names the logical AI operation |
| LLM step registry | Governs which steps exist and how they are configured |
| Model locator | Resolves the configured model implementation |
| LangChain | Common model, message, structured-output, and tool primitives |
| Provider package/SDK | Sends the remote model request |

A graph node should know that it is performing:

```text
documentHealth.summarizeFindings
```

It should not know:

```text
claude-sonnet-something
```

or instantiate this directly:

```typescript
new ChatAnthropic(...)
```

That is the most important change from the earlier exercise.

---

# 2. What will run locally

| Component | Runs locally? |
|---|---:|
| TypeScript application | Yes |
| LangGraph orchestration | Yes |
| Parent graph and subgraph | Yes |
| JSON loan packages | Yes |
| Deterministic audit rules | Yes |
| Vitest tests | Yes |
| Fake model responses | Yes |
| Generated audit result | Yes |
| LangSmith | Not required |
| Redis/BullMQ | Not required |
| Database | Not required |
| Anthropic/OpenAI model call | Remote only when explicitly enabled |

The default configuration should be:

```dotenv
LLM_MODE=fake
```

With that setting, the entire program and test suite must work without an API key.

---

# 3. Final workflow

The first finished version is:

```text
START
  |
  v
loadAuditPackage
  |
  v
runDocumentHealthSubgraph
  |
  v
assembleAuditResult
  |
  v
END
```

Inside `documentHealth`:

```text
START
  |
  v
inventoryDocuments
  |
  v
validateRequiredDocuments
  |
  v
evaluateDocumentQuality
  |
  v
finalizeDocumentHealth
  |
  v
summarizeFindings
  |
  v
END
```

The first four nodes are deterministic. Only `summarizeFindings` may use an LLM.

## State ownership

The parent graph owns:

```text
loanId
auditPackage
requirements
documentHealthResult
finalAuditResult
```

The subgraph owns:

```text
loanId
auditAsOfDate
borrowerName
documents
requirements
inventory
findings
result
summary
```

The wrapper node translates parent state into subgraph input, invokes the compiled subgraph, and maps its output back into parent state.

This explicit mapping is worth learning because it keeps the parent graph from depending on every internal subgraph field.

---

# 4. Version strategy: match the repository before matching tutorials

Your repository uses:

```text
@langchain/langgraph 0.2.68
```

Use the same graph API style already present in the repository, likely including:

```typescript
Annotation.Root(...)
new StateGraph(...)
```

Do not silently migrate the learning code to a newer state-schema style merely because a current tutorial uses it.

## First local inspection

From the repository root, run:

```bash
node - <<'NODE'
const api = require("./packages/api/package.json");

for (const name of [
  "@langchain/langgraph",
  "@langchain/core",
  "@langchain/anthropic",
  "@langchain/openai",
  "zod"
]) {
  const version =
    api.dependencies?.[name] ??
    api.devDependencies?.[name] ??
    "not declared";

  console.log(`${name}: ${version}`);
}

console.log("Node engine:", api.engines?.node ?? "not declared");
NODE
```

Also inspect the actual repository pattern:

```bash
find packages/api/src/langgraph/agents -name "buildGraph.ts" | head
find packages/api/src/langgraph/agents -name "llm-steps.ts" | head
```

Choose one simple existing agent and read:

```text
buildGraph.ts
state definition
one deterministic node
one LLM-backed node
llm-steps.ts
the related tests
```

## AI discovery prompt

Give your coding assistant this prompt before it writes anything:

```text
Do not edit any files yet.

Inspect this repository and report the exact patterns used by packages/api for:

1. LangGraph state definitions.
2. StateGraph construction and compilation.
3. Subgraph invocation and parent/subgraph state mapping.
4. Node function signatures and return types.
5. Co-located llm-steps.ts declarations.
6. llm-step-registry.ts registration.
7. llm-model-locator.ts and getChatModel usage.
8. Fake or mocked chat models in tests.
9. The test framework and normal test command.
10. The package manager and Node version.

Use documentHealth or the smallest audit agent as the primary example.
Do not propose a migration and do not use APIs newer than the installed package versions.
End with a concise implementation checklist for a scratch learning exercise.
```

The purpose of this step is to learn the architecture from the codebase rather than asking AI to guess it.

---

# 5. Recommended project location

## Option A — scratch folder inside the repository

This best mirrors the actual environment because it uses the repository's installed dependencies and TypeScript/test configuration.

Example:

```text
packages/api/src/langgraph/learning/auditLab/
```

Keep it out of commits with a local exclude entry:

```bash
printf "\npackages/api/src/langgraph/learning/auditLab/\n" >> .git/info/exclude
```

## Option B — standalone project

Use this when you want complete isolation. Copy the exact dependency versions from `packages/api/package.json` instead of combining LangGraph `0.2.68` with arbitrary latest LangChain packages.

The rest of this guide uses neutral commands such as:

```bash
npm run typecheck
npm test
npm run audit -- LOAN-1001
```

Adapt those to the repository's actual package manager and test scripts.

---

# 6. Target file structure

```text
audit-lab/
├── data/
│   ├── requirements/
│   │   └── document-health.json
│   ├── loan-packages/
│   │   ├── LOAN-1001.json
│   │   ├── LOAN-1002.json
│   │   └── LOAN-1003.json
│   └── expected/
│       ├── document-health/
│       │   ├── LOAN-1001.json
│       │   ├── LOAN-1002.json
│       │   └── LOAN-1003.json
│       ├── summaries/
│       │   └── fake-summary-responses.json
│       └── pii/
│           ├── LOAN-1001.json
│           ├── LOAN-1002.json
│           └── LOAN-1003.json
├── src/
│   ├── cli.ts
│   ├── domain.ts
│   ├── fixture-loader.ts
│   ├── llm-config/
│   │   ├── llm-model-locator.ts
│   │   ├── llm-step-registry.ts
│   │   └── llm-step.ts
│   └── langgraph/
│       ├── audit/
│       │   ├── buildGraph.ts
│       │   ├── state.ts
│       │   └── nodes/
│       │       ├── assembleAuditResult.ts
│       │       ├── loadAuditPackage.ts
│       │       └── runDocumentHealth.ts
│       └── agents/
│           └── documentHealth/
│               ├── buildGraph.ts
│               ├── evaluate.ts
│               ├── llm-steps.ts
│               ├── state.ts
│               └── nodes/
│                   ├── evaluateDocumentQuality.ts
│                   ├── finalizeDocumentHealth.ts
│                   ├── inventoryDocuments.ts
│                   ├── summarizeFindings.ts
│                   └── validateRequiredDocuments.ts
└── tests/
    ├── fixture-loader.test.ts
    ├── document-health-evaluate.test.ts
    ├── document-health-graph.test.ts
    ├── audit-graph.test.ts
    └── model-boundary.test.ts
```

This is intentionally split by business responsibility rather than putting every node in one giant `nodes.ts` file.

---

# 7. Synthetic test data

All names, identifiers, values, and documents below are fictional.

## 7.1 `data/requirements/document-health.json`

```json
{
  "version": "2026-08-24",
  "requiredDocumentTypes": [
    "application",
    "credit_report",
    "appraisal",
    "bank_statement",
    "income_verification"
  ],
  "minimumPagesByType": {
    "application": 4,
    "credit_report": 6,
    "appraisal": 10,
    "bank_statement": 2,
    "income_verification": 1
  },
  "maxAppraisalAgeDays": 180,
  "requireBorrowerNameMatch": true,
  "allowedReadabilityStatuses": [
    "readable"
  ]
}
```

### What these rules mean

- Every package must have five document types.
- Each document type has a minimum plausible page count.
- An appraisal older than 180 days is stale.
- Borrower names must exactly match after trimming and case normalization.
- Only `readable` documents pass the readability check.

This is deliberately simple policy. The point is learning orchestration, not recreating a mortgage rules engine.

---

## 7.2 `data/loan-packages/LOAN-1001.json`

```json
{
  "loanId": "LOAN-1001",
  "auditAsOfDate": "2026-08-24",
  "borrower": {
    "canonicalName": "Jordan Lee"
  },
  "documents": [
    {
      "id": "DOC-1001-APP",
      "type": "application",
      "fileName": "application.json",
      "pageCount": 8,
      "readability": "readable",
      "borrowerName": "Jordan Lee",
      "documentDate": "2026-08-01",
      "extractedText": "Residential mortgage application for Jordan Lee. Test SSN is masked as XXX-XX-1234."
    },
    {
      "id": "DOC-1001-CREDIT",
      "type": "credit_report",
      "fileName": "credit-report.json",
      "pageCount": 12,
      "readability": "readable",
      "borrowerName": "Jordan Lee",
      "documentDate": "2026-08-02",
      "extractedText": "Test credit report for Jordan Lee. Score: 742."
    },
    {
      "id": "DOC-1001-APR",
      "type": "appraisal",
      "fileName": "appraisal.json",
      "pageCount": 18,
      "readability": "readable",
      "borrowerName": "Jordan Lee",
      "documentDate": "2025-12-01",
      "extractedText": "Test appraisal. Estimated property value: 425000."
    },
    {
      "id": "DOC-1001-BANK",
      "type": "bank_statement",
      "fileName": "bank-statement.json",
      "pageCount": 6,
      "readability": "readable",
      "borrowerName": "Jordon Lee",
      "documentDate": "2026-07-31",
      "extractedText": "Test bank statement for Jordon Lee. Account number ending in 0042."
    }
  ],
  "notes": [
    "Borrower says the bank statement contains a legacy spelling of the first name."
  ]
}
```

### Expected issues

- `income_verification` is missing.
- The appraisal is 266 days old on the audit date.
- `Jordon Lee` does not match `Jordan Lee`.

The overall status is `incomplete` because a required document is missing. The stale appraisal and name mismatch remain visible as additional findings.

---

## 7.3 `data/loan-packages/LOAN-1002.json`

```json
{
  "loanId": "LOAN-1002",
  "auditAsOfDate": "2026-08-24",
  "borrower": {
    "canonicalName": "Priya Shah"
  },
  "documents": [
    {
      "id": "DOC-1002-APP",
      "type": "application",
      "fileName": "application.json",
      "pageCount": 7,
      "readability": "readable",
      "borrowerName": "Priya Shah",
      "documentDate": "2026-08-03",
      "extractedText": "Residential mortgage application for Priya Shah. Test SSN is masked."
    },
    {
      "id": "DOC-1002-CREDIT",
      "type": "credit_report",
      "fileName": "credit-report.json",
      "pageCount": 11,
      "readability": "readable",
      "borrowerName": "Priya Shah",
      "documentDate": "2026-08-03",
      "extractedText": "Test credit report for Priya Shah. Score: 781."
    },
    {
      "id": "DOC-1002-APR",
      "type": "appraisal",
      "fileName": "appraisal.json",
      "pageCount": 16,
      "readability": "readable",
      "borrowerName": "Priya Shah",
      "documentDate": "2026-07-01",
      "extractedText": "Test appraisal. Estimated property value: 610000."
    },
    {
      "id": "DOC-1002-BANK",
      "type": "bank_statement",
      "fileName": "bank-statement.json",
      "pageCount": 5,
      "readability": "readable",
      "borrowerName": "Priya Shah",
      "documentDate": "2026-07-31",
      "extractedText": "Test bank statement for Priya Shah. Account number is masked."
    },
    {
      "id": "DOC-1002-INCOME",
      "type": "income_verification",
      "fileName": "income-verification.json",
      "pageCount": 2,
      "readability": "readable",
      "borrowerName": "Priya Shah",
      "documentDate": "2026-08-05",
      "extractedText": "Test income verification for Priya Shah. Annualized income: 154000."
    }
  ],
  "notes": []
}
```

### Expected issues

None. This is the clean control fixture and should return `pass`.

---

## 7.4 `data/loan-packages/LOAN-1003.json`

```json
{
  "loanId": "LOAN-1003",
  "auditAsOfDate": "2026-08-24",
  "borrower": {
    "canonicalName": "Mateo Rivera"
  },
  "documents": [
    {
      "id": "DOC-1003-APP",
      "type": "application",
      "fileName": "application.json",
      "pageCount": 2,
      "readability": "readable",
      "borrowerName": "Mateo Rivera",
      "documentDate": "2026-08-10",
      "extractedText": "Short test application for Mateo Rivera."
    },
    {
      "id": "DOC-1003-CREDIT",
      "type": "credit_report",
      "fileName": "credit-report.json",
      "pageCount": 10,
      "readability": "readable",
      "borrowerName": "Mateo Rivera",
      "documentDate": "2026-08-10",
      "extractedText": "Test credit report for Mateo Rivera. Score: 699."
    },
    {
      "id": "DOC-1003-APR",
      "type": "appraisal",
      "fileName": "appraisal.json",
      "pageCount": 14,
      "readability": "readable",
      "borrowerName": "Mateo Rivera",
      "documentDate": "2026-05-20",
      "extractedText": "Test appraisal. Estimated property value: 355000."
    },
    {
      "id": "DOC-1003-BANK",
      "type": "bank_statement",
      "fileName": "bank-statement.json",
      "pageCount": 4,
      "readability": "unreadable",
      "borrowerName": "Mateo Rivera",
      "documentDate": "2026-07-31",
      "extractedText": "TEST DATA ONLY. Full SSN: 000-12-3456. Test account number: 000000000000."
    },
    {
      "id": "DOC-1003-INCOME",
      "type": "income_verification",
      "fileName": "income-verification.json",
      "pageCount": 1,
      "readability": "readable",
      "borrowerName": "Mateo Rivera",
      "documentDate": "2026-08-11",
      "extractedText": "Test income verification for Mateo Rivera. Annualized income: 92000."
    }
  ],
  "notes": [
    "Bank statement OCR confidence was below the local quality threshold."
  ]
}
```

### Expected issues

- The application has only two pages; the configured minimum is four.
- The bank statement is marked `unreadable`.

All required document types are present, so the overall status is `review_required`, not `incomplete`.

The SSN and account number are intentionally invalid synthetic test values for the optional PII exercise.

---

# 8. Exact expected deterministic outputs

The evaluator must produce stable, sorted results. These files become your test oracle.

## 8.1 `data/expected/document-health/LOAN-1001.json`

```json
{
  "loanId": "LOAN-1001",
  "status": "incomplete",
  "availableDocumentTypes": [
    "application",
    "appraisal",
    "bank_statement",
    "credit_report"
  ],
  "missingDocumentTypes": [
    "income_verification"
  ],
  "unreadableDocumentIds": [],
  "tooShortDocumentIds": [],
  "staleDocumentIds": [
    "DOC-1001-APR"
  ],
  "borrowerNameMismatchDocumentIds": [
    "DOC-1001-BANK"
  ],
  "findingCodes": [
    "MISSING_REQUIRED_DOCUMENT",
    "STALE_APPRAISAL",
    "BORROWER_NAME_MISMATCH"
  ]
}
```

## 8.2 `data/expected/document-health/LOAN-1002.json`

```json
{
  "loanId": "LOAN-1002",
  "status": "pass",
  "availableDocumentTypes": [
    "application",
    "appraisal",
    "bank_statement",
    "credit_report",
    "income_verification"
  ],
  "missingDocumentTypes": [],
  "unreadableDocumentIds": [],
  "tooShortDocumentIds": [],
  "staleDocumentIds": [],
  "borrowerNameMismatchDocumentIds": [],
  "findingCodes": []
}
```

## 8.3 `data/expected/document-health/LOAN-1003.json`

```json
{
  "loanId": "LOAN-1003",
  "status": "review_required",
  "availableDocumentTypes": [
    "application",
    "appraisal",
    "bank_statement",
    "credit_report",
    "income_verification"
  ],
  "missingDocumentTypes": [],
  "unreadableDocumentIds": [
    "DOC-1003-BANK"
  ],
  "tooShortDocumentIds": [
    "DOC-1003-APP"
  ],
  "staleDocumentIds": [],
  "borrowerNameMismatchDocumentIds": [],
  "findingCodes": [
    "UNREADABLE_DOCUMENT",
    "DOCUMENT_TOO_SHORT"
  ]
}
```

## Status precedence

Use this deterministic rule:

```text
missing required document exists
    |
    v
incomplete

otherwise, any quality finding exists
    |
    v
review_required

otherwise
    |
    v
pass
```

The LLM may explain these statuses, but it must never calculate or override them.

---

# 9. Fake LLM responses

Store this in:

```text
data/expected/summaries/fake-summary-responses.json
```

```json
{
  "LOAN-1001": {
    "severity": "high",
    "headline": "Loan package is incomplete and needs document follow-up",
    "summary": "Income verification is missing. The appraisal is 266 days old, which exceeds the 180-day limit, and the borrower name on the bank statement does not exactly match the application.",
    "recommendedActions": [
      "Request income verification.",
      "Confirm whether a new appraisal or appraisal recertification is required.",
      "Resolve the Jordan Lee versus Jordon Lee name mismatch."
    ]
  },
  "LOAN-1002": {
    "severity": "none",
    "headline": "Loan package passed document health checks",
    "summary": "All required document types are present, readable, long enough for the configured minimums, current, and associated with the expected borrower name.",
    "recommendedActions": [
      "Continue to the next audit stage."
    ]
  },
  "LOAN-1003": {
    "severity": "medium",
    "headline": "Loan package requires document-quality review",
    "summary": "All required document types are present, but the application is shorter than the configured minimum and the bank statement is marked unreadable.",
    "recommendedActions": [
      "Request a complete application.",
      "Request a readable bank statement or rerun document extraction."
    ]
  }
}
```

The fake model makes local tests:

- Fast.
- Free.
- Repeatable.
- Independent of API credentials.
- Independent of model behavior changes.

Do not assert exact prose from a real remote model. Assert its schema and critical facts instead.

---

# 10. Milestone 1 — Schemas and fixture loading

## What this teaches

Before building a graph, define the data contracts flowing through it.

Create Zod schemas and inferred TypeScript types for:

```text
DocumentType
ReadabilityStatus
AuditDocument
Borrower
LoanAuditPackage
DocumentHealthRequirements
DocumentHealthFinding
DocumentHealthResult
DocumentHealthSummary
FinalAuditResult
```

Suggested unions:

```typescript
type DocumentType =
  | "application"
  | "credit_report"
  | "appraisal"
  | "bank_statement"
  | "income_verification";

type DocumentHealthStatus =
  | "pass"
  | "review_required"
  | "incomplete";
```

Create loader functions:

```typescript
loadLoanAuditPackage(loanId: string): Promise<LoanAuditPackage>
loadDocumentHealthRequirements(): Promise<DocumentHealthRequirements>
loadExpectedDocumentHealthResult(loanId: string): Promise<DocumentHealthResult>
```

The loader must parse JSON through the Zod schema. Do not cast with `as LoanAuditPackage`.

## First tests

Write tests proving:

1. All three loan packages parse.
2. The requirements file parses.
3. An unknown loan ID throws a descriptive error.
4. A malformed fixture is rejected by Zod.

## AI implementation prompt

```text
Implement Milestone 1 only: domain schemas and fixture loading.

Before editing:
1. Explain why runtime validation is needed even though this is TypeScript.
2. List every file you will create or modify.
3. Confirm the existing repository's Zod major version and import style.

Requirements:
- Match the repository's TypeScript, test, and module conventions.
- Create strict Zod schemas for the provided fixtures.
- Infer TypeScript types from the schemas.
- Implement loadLoanAuditPackage, loadDocumentHealthRequirements, and loadExpectedDocumentHealthResult.
- Reject unknown loan IDs with a descriptive error.
- Do not build a graph.
- Do not add an LLM.
- Write failing tests first, run them, then add the minimum implementation.
- Run the focused tests, typecheck, and the full test suite.
- Stop after this milestone is green and explain each schema in plain language.
```

## Understanding check

You should be able to answer:

- Why can TypeScript not validate JSON at runtime?
- Why should nodes consume validated domain objects?
- Why is a descriptive loader error better than allowing `undefined` into graph state?

---

# 11. Milestone 2 — Deterministic document-health evaluator

## What this teaches

This milestone separates policy logic from graph orchestration.

Create a pure function:

```typescript
evaluateDocumentHealth(
  auditPackage: LoanAuditPackage,
  requirements: DocumentHealthRequirements,
): DocumentHealthResult
```

It must:

1. Inventory available document types.
2. Find missing required types.
3. Find unreadable documents.
4. Find documents below their configured minimum page count.
5. Determine appraisal age from `auditAsOfDate`.
6. Find borrower-name mismatches.
7. Create ordered finding codes.
8. Apply the status-precedence rule.

## Normalization rules

Use:

```text
trim
lowercase or locale-independent case folding
collapse repeated spaces
```

Do not add fuzzy name matching in this exercise. `Jordan Lee` and `Jordon Lee` should be treated as different.

## Date rule

Compute whole calendar days:

```text
auditAsOfDate - appraisal.documentDate
```

The fixture deliberately supplies an audit date so tests never depend on the current clock.

## Suggested test shape

```typescript
it.each([
  ["LOAN-1001", "incomplete"],
  ["LOAN-1002", "pass"],
  ["LOAN-1003", "review_required"],
])("matches the expected result for %s", async (loanId, status) => {
  const auditPackage = await loadLoanAuditPackage(loanId);
  const requirements = await loadDocumentHealthRequirements();
  const expected = await loadExpectedDocumentHealthResult(loanId);

  const actual = evaluateDocumentHealth(auditPackage, requirements);

  expect(actual.status).toBe(status);
  expect(actual).toEqual(expected);
});
```

Also write focused unit tests for:

- Exactly 180 days old is allowed.
- 181 days old is stale.
- Name comparison ignores case and outer whitespace.
- A missing document takes precedence over review warnings.
- Result arrays are consistently sorted.

## AI implementation prompt

```text
Implement Milestone 2 only: the deterministic document-health evaluator.

Before editing:
1. Describe the exact status precedence.
2. Explain why this logic belongs in ordinary TypeScript rather than an LLM node.
3. List the tests you will write before implementation.

Requirements:
- Implement evaluateDocumentHealth as a pure function.
- No file reads, environment reads, graph calls, prompts, model calls, or current-date calls inside the evaluator.
- Use auditAsOfDate from the fixture.
- Treat an appraisal age of 180 days as valid and 181 as stale.
- Normalize borrower names with trim, lowercase, and repeated-space collapse only.
- Keep output arrays stable and sorted.
- Compare all three fixtures against the exact expected-result JSON files.
- Use test-driven development and show the red and green test outputs.
- Stop after the evaluator is green.
```

## Understanding check

You should be able to explain:

> “The evaluator is the policy engine. LangGraph will orchestrate when it runs, but LangGraph does not make the policy decision.”

---

# 12. Milestone 3 — Build the `documentHealth` subgraph

## What this teaches

A graph is not merely a sequence of function calls. It gives named, inspectable stages a shared state contract and explicit transitions.

Use the same `Annotation.Root` conventions as the existing `0.2.68` repository code.

Conceptual state:

```typescript
const DocumentHealthState = Annotation.Root({
  loanId: Annotation<string>(),
  auditAsOfDate: Annotation<string>(),
  borrowerName: Annotation<string>(),
  documents: Annotation<AuditDocument[]>(),
  requirements: Annotation<DocumentHealthRequirements>(),
  availableDocumentTypes: Annotation<DocumentType[]>(),
  findings: Annotation<DocumentHealthFinding[]>({
    reducer: (current, update) => [...current, ...update],
    default: () => [],
  }),
  result: Annotation<DocumentHealthResult>(),
  summary: Annotation<DocumentHealthSummary>(),
});
```

Adapt the exact syntax and reducer conventions to the repository.

## Nodes

### `inventoryDocuments`

Reads:

```text
documents
```

Writes:

```text
availableDocumentTypes
```

### `validateRequiredDocuments`

Reads:

```text
availableDocumentTypes
requirements
```

Writes missing-document findings.

### `evaluateDocumentQuality`

Reads:

```text
documents
borrowerName
auditAsOfDate
requirements
```

Writes unreadable, too-short, stale-appraisal, and name-mismatch findings.

### `finalizeDocumentHealth`

Reads the complete state and calls the already-tested evaluator or a small result assembler.

Writes:

```text
result
```

### `summarizeFindings`

Initially uses the local fake response. It will be wired to the model locator in a later milestone.

Writes:

```text
summary
```

## Edges

```text
START
  -> inventoryDocuments
  -> validateRequiredDocuments
  -> evaluateDocumentQuality
  -> finalizeDocumentHealth
  -> summarizeFindings
  -> END
```

## Important design restraint

The graph should not duplicate the evaluator's policy logic in routing functions.

Bad:

```typescript
if (missingDocuments.length > 0) {
  // recalculate business status here
}
```

Better:

```typescript
const result = evaluateDocumentHealth(...);
return { result };
```

## Graph tests

Test the compiled subgraph with all three fixtures.

Verify:

- The final `result` equals the expected deterministic JSON.
- A structured summary exists.
- Fake mode performs no network call.
- A node returns only the state fields it owns.
- The graph can be streamed with node updates for learning/debugging.

## AI implementation prompt

```text
Implement Milestone 3 only: the documentHealth LangGraph subgraph.

First inspect an existing buildGraph.ts and state file from packages/api.
Use the repository's installed @langchain/langgraph 0.2.68 patterns exactly.

Before editing:
1. Show the proposed state keys.
2. Show each node's input and output fields.
3. Draw the edge sequence.
4. Explain which logic is orchestration and which logic remains in evaluateDocumentHealth.

Requirements:
- Use Annotation.Root and the repository's reducer conventions.
- Put the graph under langgraph/agents/documentHealth.
- Keep each node focused.
- Do not instantiate Anthropic or OpenAI.
- For summarizeFindings, return the provided local fixture response for now.
- Write graph tests before implementation.
- Invoke the compiled subgraph for all three loans.
- Run focused tests, typecheck, and the full suite.
- Stop after the subgraph is green.
```

## Understanding check

Be able to identify:

- The state contract.
- Every node.
- Every edge.
- Why `documentHealth` is a subgraph rather than just another parent node.
- Why a subgraph output is a contract, not its entire internal state.

---

# 13. Milestone 4 — Build the parent audit graph

## What this teaches

The parent graph coordinates business capabilities without owning their internal implementation.

Parent state might look like:

```typescript
const AuditState = Annotation.Root({
  loanId: Annotation<string>(),
  auditPackage: Annotation<LoanAuditPackage>(),
  requirements: Annotation<DocumentHealthRequirements>(),
  documentHealth: Annotation<DocumentHealthOutput>(),
  finalAuditResult: Annotation<FinalAuditResult>(),
});
```

## Parent nodes

### `loadAuditPackage`

Input:

```text
loanId
```

Output:

```text
auditPackage
requirements
```

### `runDocumentHealth`

This is a wrapper node because parent and subgraph state are different.

Conceptually:

```typescript
const subgraphResult = await documentHealthGraph.invoke({
  loanId: state.auditPackage.loanId,
  auditAsOfDate: state.auditPackage.auditAsOfDate,
  borrowerName: state.auditPackage.borrower.canonicalName,
  documents: state.auditPackage.documents,
  requirements: state.requirements,
});

return {
  documentHealth: {
    result: subgraphResult.result,
    summary: subgraphResult.summary,
  },
};
```

### `assembleAuditResult`

Creates a stable top-level result:

```typescript
type FinalAuditResult = {
  loanId: string;
  overallStatus: "pass" | "review_required" | "incomplete";
  documentHealth: {
    result: DocumentHealthResult;
    summary: DocumentHealthSummary;
  };
};
```

## Parent edges

```text
START
  -> loadAuditPackage
  -> runDocumentHealth
  -> assembleAuditResult
  -> END
```

## AI implementation prompt

```text
Implement Milestone 4 only: the parent audit graph.

Before editing:
1. Compare the parent and subgraph state contracts.
2. Show the exact mapping into documentHealth.
3. Show the exact mapping back into parent state.
4. Explain why the parent should not read documentHealth's private intermediate fields.

Requirements:
- Build a parent StateGraph using the repository's 0.2.68 conventions.
- Invoke the compiled documentHealth graph inside a wrapper node.
- The parent may retain only documentHealth.result and documentHealth.summary.
- Add tests for LOAN-1001, LOAN-1002, and LOAN-1003.
- Verify the overall status matches the deterministic document-health status.
- Do not add PII validation yet.
- Do not add a real model yet.
- Run focused tests, typecheck, and the full suite.
- Stop after the parent graph is green.
```

## Understanding check

You should be able to explain:

> “The parent graph knows what the `documentHealth` capability consumes and produces. It does not know how many internal nodes the subgraph contains.”

---

# 14. Milestone 5 — Add the logical LLM step and model locator

## What this teaches

This milestone creates the same architectural boundary found in the production system.

## Co-located step declaration

In:

```text
langgraph/agents/documentHealth/llm-steps.ts
```

declare a stable logical step:

```typescript
export const DOCUMENT_HEALTH_LLM_STEPS = {
  summarizeFindings: "documentHealth.summarizeFindings",
} as const;
```

The string names business intent, not a provider or model.

## Central registry

Register that step centrally:

```typescript
type LlmFramework = "langchain";

type LlmStepConfig = {
  framework: LlmFramework;
  purpose: string;
};

export const LLM_STEP_REGISTRY = {
  "documentHealth.summarizeFindings": {
    framework: "langchain",
    purpose: "Summarize deterministic document-health findings",
  },
} satisfies Record<string, LlmStepConfig>;
```

Adapt the exact shape to the production repository if you are importing its real framework.

## Model locator

The summary node should call:

```typescript
const model = getChatModel(
  DOCUMENT_HEALTH_LLM_STEPS.summarizeFindings,
);
```

The summary node must not:

- Import `ChatAnthropic`.
- Import `ChatOpenAI`.
- Reference a model ID.
- Read `LLM_MODE`.
- Select a provider.
- Contain experiment configuration.

## Fake mode

For the scratch exercise, the locator should resolve the logical step to a local fake model or test adapter when:

```dotenv
LLM_MODE=fake
```

Because fake-model APIs vary across LangChain versions, use this preference order:

1. Reuse the repository's existing fake/test model.
2. Reuse an existing model-locator test override.
3. Create the smallest local adapter that supports the exact `invoke` path used by this exercise.
4. Do not copy a current LangChain v1 `fakeModel()` example unless that symbol exists in the installed version.

The fake response should come from:

```text
data/expected/summaries/fake-summary-responses.json
```

## Model-boundary guard test

Add a test that reads the document-health node source files and verifies they do not contain:

```text
new ChatAnthropic
new ChatOpenAI
claude-
gpt-
ANTHROPIC_MODEL
OPENAI_MODEL
```

A simple source guard is not perfect, but it reinforces the architectural rule.

Also verify the node requests exactly:

```text
documentHealth.summarizeFindings
```

## AI implementation prompt

```text
Implement Milestone 5 only: the logical LLM step, central registration, model locator, and fake local resolution.

First inspect the repository's real llm-steps.ts, llm-step-registry.ts, llm-model-locator.ts, and fake-model testing patterns.

Before editing:
1. Explain the difference between a logical LLM step and a model ID.
2. Show the dependency direction from graph node to provider.
3. Identify the exact fake-model mechanism available in this repository version.

Requirements:
- Co-locate documentHealth.summarizeFindings in llm-steps.ts.
- Register it through the same pattern used by the repository.
- Make summarizeFindings obtain its model through getChatModel(step).
- LLM_MODE=fake must perform no network call.
- Do not import provider classes from any documentHealth node.
- Add model-boundary guard tests.
- Keep the deterministic status unchanged.
- Run focused tests, typecheck, and the full suite.
- Stop when fake mode is green.
```

## Understanding check

Explain this in your own words:

> “LangGraph decides when the summary node runs. The node asks for a logical model step. The model locator decides which LangChain model implementation satisfies that step.”

---

# 15. Milestone 6 — Add one real provider call

## What this teaches

The real proof of the abstraction is that you can change provider resolution without changing graph topology or business logic.

Set local configuration such as:

```dotenv
LLM_MODE=anthropic
ANTHROPIC_API_KEY=your-local-key
```

The exact model ID and configuration should live in the locator/config layer, following the repository's existing approach.

## Structured output schema

Require:

```typescript
const DocumentHealthSummarySchema = z.object({
  severity: z.enum(["none", "medium", "high"]),
  headline: z.string().min(1),
  summary: z.string().min(1),
  recommendedActions: z.array(z.string().min(1)),
});
```

The model receives:

- The deterministic result.
- A concise description of the rules.
- The relevant findings.
- No instruction allowing it to change the status.

Example prompt intent:

```text
Convert the deterministic document-health result into a concise reviewer summary.
Do not add findings that are absent from the input.
Do not change the status.
Return only the required structured schema.
```

## Real-model tests

Do not put real API calls in the normal unit suite.

Use one manually invoked integration command:

```bash
LLM_MODE=anthropic npm run audit -- LOAN-1001
```

Verify:

- The graph structure is unchanged.
- The deterministic result exactly matches fake mode.
- Only summary wording changes.
- Output satisfies the Zod schema.
- The model configuration is resolved centrally.

## AI implementation prompt

```text
Implement Milestone 6 only: enable one real LangChain chat-model provider through the existing model locator.

Before editing:
1. Show which locator/config files change.
2. Confirm that no graph or node imports a provider class.
3. Explain how structured output is implemented in the installed LangChain version.

Requirements:
- Follow the repository's provider construction and model-resolution pattern.
- Keep model IDs out of graph and node files.
- Validate the response against DocumentHealthSummarySchema.
- Normal tests remain fake and offline.
- Add a separate manually run integration command, not a default unit test.
- Prove that LOAN-1001's deterministic result is identical in fake and real modes.
- Stop after the manual integration run succeeds.
```

---

# 16. Milestone 7 — Optional `piiValidation` subgraph

Do this only after the parent graph and `documentHealth` subgraph are completely understood.

## Purpose

Add a second independently testable capability:

```text
piiValidation
  -> scanKnownPatterns
  -> finalizePiiResult
```

Use deterministic regular expressions for:

- Full SSN-shaped values.
- Long account-number-shaped values.

Do not use an LLM for obvious pattern detection.

## Expected PII outputs

### `LOAN-1001`

```json
{
  "loanId": "LOAN-1001",
  "status": "pass",
  "findings": []
}
```

### `LOAN-1002`

```json
{
  "loanId": "LOAN-1002",
  "status": "pass",
  "findings": []
}
```

### `LOAN-1003`

```json
{
  "loanId": "LOAN-1003",
  "status": "review_required",
  "findings": [
    {
      "documentId": "DOC-1003-BANK",
      "kind": "full_ssn",
      "matchedValue": "000-12-3456"
    },
    {
      "documentId": "DOC-1003-BANK",
      "kind": "long_account_number",
      "matchedValue": "000000000000"
    }
  ]
}
```

## Parent graph after extension

Start sequentially:

```text
loadAuditPackage
  -> runDocumentHealth
  -> runPiiValidation
  -> assembleAuditResult
```

Do not introduce parallel execution until you can explain reducers, branch completion, and result merging.

## AI implementation prompt

```text
Implement Milestone 7 only: add a deterministic piiValidation subgraph.

Before editing:
1. Define its input and output contract.
2. Explain why exact PII pattern detection does not need an LLM.
3. Show how the parent maps state into and out of the new subgraph.

Requirements:
- Detect the supplied fake full-SSN and long-account-number values.
- Preserve document IDs with findings.
- Do not log the entire extracted text.
- Redact matched values in any normal CLI output.
- Add exact fixture-based tests for all three loans.
- Add the subgraph sequentially after documentHealth.
- Do not add parallel fan-out yet.
- Run focused tests, typecheck, and the full suite.
```

---

# 17. CLI and graph inspection

A minimal command should support:

```bash
npm run audit -- LOAN-1001
npm run audit -- LOAN-1002
npm run audit -- LOAN-1003
```

Use graph streaming in update mode so you can see node execution:

```typescript
for await (const update of await graph.stream(
  { loanId },
  { streamMode: "updates" },
)) {
  console.dir(update, { depth: null });
}
```

Adapt the exact stream call to the repository version.

## Expected conceptual output for `LOAN-1001`

```text
loadAuditPackage
  loaded LOAN-1001 and document-health requirements

inventoryDocuments
  application, appraisal, bank_statement, credit_report

validateRequiredDocuments
  missing income_verification

evaluateDocumentQuality
  stale DOC-1001-APR
  borrower-name mismatch DOC-1001-BANK

finalizeDocumentHealth
  status incomplete

summarizeFindings
  model step documentHealth.summarizeFindings
  provider fake

assembleAuditResult
  overall status incomplete
```

## CLI safety

For the optional PII exercise:

- Never print the complete extracted text.
- Replace matched values with `[REDACTED]`.
- Print document ID and finding kind instead.

---

# 18. Complete test matrix

| Test | Input | Expected |
|---|---|---|
| Fixture parsing | All three loan files | Valid |
| Unknown fixture | `LOAN-9999` | Descriptive error |
| Clean package | `LOAN-1002` | `pass` |
| Missing required doc | `LOAN-1001` | `incomplete` |
| Quality warnings only | `LOAN-1003` | `review_required` |
| Appraisal exactly 180 days old | Focused unit fixture | Not stale |
| Appraisal 181 days old | Focused unit fixture | Stale |
| Name case difference | `PRIYA SHAH` vs `Priya Shah` | Match |
| Name spelling difference | `Jordon Lee` vs `Jordan Lee` | Mismatch |
| Parent/subgraph mapping | Any loan | Parent receives result and summary only |
| Fake model | All loans | No network request |
| Model boundary | Node source | No provider construction/model IDs |
| Real model integration | `LOAN-1001` | Same deterministic result, valid summary schema |
| PII extension | `LOAN-1003` | Two findings |
| PII CLI | `LOAN-1003` | Values redacted |

---

# 19. AI coding workflow for every milestone

Do not ask AI to generate the entire project at once.

Use this loop:

```text
1. Give one milestone prompt.
2. Read its proposed design and file list.
3. Make it write the failing tests first.
4. Run the failing tests yourself.
5. Let it implement the minimum code.
6. Run focused tests.
7. Run typecheck.
8. Run the full suite.
9. Ask it to explain the graph state changes.
10. Commit or checkpoint the milestone.
```

## Universal review prompt

After each milestone:

```text
Review only the changes made for this milestone.

Check:
1. Does the code match the repository's installed LangGraph version?
2. Is business policy deterministic and outside prompts?
3. Does each node return only the state fields it owns?
4. Are parent/subgraph boundaries explicit?
5. Does any node instantiate a provider or contain a model ID?
6. Can every normal test run without network access?
7. Are fixture and expected-output comparisons exact?
8. Is there unnecessary abstraction or future-scope code?

Report concrete findings with file paths. Do not edit until I approve the review.
```

## Explanation prompt

Use this when code works but you do not yet understand it:

```text
Teach me this milestone as though I need to explain it in an interview tomorrow.

Walk one LOAN-1001 run through:
- initial parent state
- each parent node
- mapping into documentHealth
- each subgraph node
- every state update
- the getChatModel logical step
- mapping back to parent state
- final result

Distinguish LangGraph behavior, LangChain behavior, our llm-config behavior, and ordinary TypeScript behavior.
Do not give me a generic framework explanation; point to the actual files and functions.
```

---

# 20. What not to add

Keep the first exercise intentionally narrow.

Do not add:

- PDF parsing.
- OCR.
- A vector database.
- RAG.
- Redis or BullMQ.
- AWS.
- An HTTP API.
- React.
- LangSmith.
- Multiple LLM providers at once.
- Shadow experiments.
- AsyncLocalStorage config pinning.
- Human approval interrupts.
- Persistent checkpointing.
- A general-purpose multi-agent supervisor.

Those are useful production topics. They are not required to understand the architectural seam.

After the core exercise, the best next additions are:

```text
1. piiValidation subgraph
2. parent graph fan-out and reducer-based merge
3. checkpointer and human review
4. queue-backed execution
5. trace/evaluation instrumentation
```

---

# 21. Interview explanation

## Ninety-second version

> “I built a miniature loan-audit pipeline modeled after our production architecture. A parent LangGraph loads a synthetic loan package and invokes a reusable `documentHealth` subgraph through an explicit state mapping. The subgraph inventories documents, applies required-document and quality checks, assembles a deterministic status, and then runs one LLM-backed summary node. The graph node never instantiates Claude or GPT. It declares the logical step `documentHealth.summarizeFindings` and gets a LangChain chat model from the centralized model locator. In local mode the locator resolves to a predictable fake, so the complete graph and test suite run offline. Switching to Anthropic changes only model resolution; the graph topology and deterministic audit result stay unchanged.”

## Why LangGraph?

> “The workflow has named stages, shared typed state, explicit parent/subgraph contracts, and room for branching, persistence, and human review. A direct chain of functions could run the small demo, but LangGraph makes the workflow inspectable and extensible in the same way as the production audit system.”

## Why LangChain?

> “LangChain supplies the common chat-model and structured-output primitives used inside the LLM node. LangGraph owns orchestration. The internal LLM configuration layer sits between the node and LangChain provider implementation.”

## Why not let the model decide status?

> “Missing documents, page thresholds, date limits, and exact match rules are policy. They should be deterministic, testable, and auditable. The model is used only where language generation adds value.”

## Why a model locator?

> “It prevents business nodes from depending on a provider or model ID. That enables central configuration, provider changes, audit snapshots, experiments, and offline tests without rewriting graphs.”

---

# 22. Questions you should be ready to answer

1. What lives in graph state?
2. What does each document-health node read and write?
3. Why is `documentHealth` a subgraph?
4. How does the parent invoke a subgraph with a different state schema?
5. Where is the status calculated?
6. What exactly does the LLM do?
7. What exactly does LangChain do?
8. What exactly does LangGraph do?
9. What exactly does `llm-model-locator.ts` do?
10. How do tests run without an API key?
11. How would you add `piiValidation`?
12. How would you run independent audit subgraphs in parallel?
13. What would need a reducer when branches merge?
14. Where would you add a human interrupt?
15. How would you prevent a provider change from changing policy outcomes?
16. How would you trace which LLM configuration produced an audit summary?
17. Why should model IDs be absent from graph-node code?

---

# 23. Definition of done

The core exercise is complete when:

- [ ] All three loan fixtures parse through Zod.
- [ ] The evaluator exactly matches all three expected-result fixtures.
- [ ] `documentHealth` is a compiled LangGraph subgraph.
- [ ] A parent graph invokes the subgraph through explicit state mapping.
- [ ] `documentHealth.summarizeFindings` is declared and centrally registered.
- [ ] The summary node calls `getChatModel(step)`.
- [ ] No graph node imports Anthropic or OpenAI provider classes.
- [ ] No graph node contains a model ID.
- [ ] `LLM_MODE=fake` runs entirely offline.
- [ ] Fake summaries exactly match the supplied fixtures.
- [ ] One optional real-provider run returns valid structured output.
- [ ] The deterministic result is identical in fake and real modes.
- [ ] You can explain the full `LOAN-1001` execution without reading the code.

The optional extension is complete when:

- [ ] `piiValidation` is a separate subgraph.
- [ ] `LOAN-1003` produces two expected PII findings.
- [ ] CLI output redacts matched PII values.
- [ ] The parent graph composes both audit capabilities without knowing their internal nodes.

---

# 24. Final mental model

```text
LangGraph
  controls what runs and in what order

LangChain
  provides the model interface used by an LLM node

llm-config
  governs which configured model fulfills a logical step

TypeScript
  enforces deterministic audit policy

Zod
  validates data entering and leaving boundaries

Tests and fixtures
  prove the result without trusting model prose
```

That is the architecture this exercise is designed to make tangible.
