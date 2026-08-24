import { describe, expect, it } from "vitest";

import {
  evaluateDocumentHealth,
  normalizeName,
  wholeDaysBetween,
} from "../src/langgraph/agents/documentHealth/evaluate.js";
import {
  DocumentHealthRequirementsSchema,
  LoanAuditPackageSchema,
  type AuditDocument,
  type DocumentHealthRequirements,
  type LoanAuditPackage,
} from "../src/domain.js";

/**
 * Edge-case tests pinning each policy boundary of the evaluator (guide §11 and
 * the §18 test matrix). Fixtures are built in this file — never under data/ —
 * and parsed through the domain schemas so a malformed builder fails loudly.
 */

function makeDocument(overrides: Partial<AuditDocument> = {}): AuditDocument {
  return {
    id: "DOC-APP",
    type: "application",
    fileName: "application.pdf",
    pageCount: 5,
    readability: "readable",
    borrowerName: "Priya Shah",
    documentDate: "2026-06-01",
    extractedText: "",
    ...overrides,
  };
}

function makePackage(overrides: Partial<LoanAuditPackage> = {}): LoanAuditPackage {
  return LoanAuditPackageSchema.parse({
    loanId: "LOAN-TEST",
    auditAsOfDate: "2026-06-30",
    borrower: { canonicalName: "Priya Shah" },
    documents: [makeDocument()],
    notes: [],
    ...overrides,
  });
}

function makeRequirements(
  overrides: Partial<DocumentHealthRequirements> = {},
): DocumentHealthRequirements {
  return DocumentHealthRequirementsSchema.parse({
    version: "test-1",
    requiredDocumentTypes: ["application"],
    minimumPagesByType: {
      application: 1,
      credit_report: 1,
      appraisal: 1,
      bank_statement: 1,
      income_verification: 1,
    },
    maxAppraisalAgeDays: 180,
    requireBorrowerNameMatch: true,
    allowedReadabilityStatuses: ["readable"],
    ...overrides,
  });
}

describe("appraisal age boundary", () => {
  // auditAsOfDate 2026-06-30; 2026-01-01 is exactly 180 days earlier and
  // 2025-12-31 is 181. Pin the date math itself so the boundary tests below
  // cannot silently drift.
  it("the chosen fixture dates are exactly 180 and 181 days apart", () => {
    expect(wholeDaysBetween("2026-01-01", "2026-06-30")).toBe(180);
    expect(wholeDaysBetween("2025-12-31", "2026-06-30")).toBe(181);
  });

  it("an appraisal exactly 180 days old is NOT stale", () => {
    const auditPackage = makePackage({
      documents: [
        makeDocument(),
        makeDocument({ id: "DOC-APPRAISAL", type: "appraisal", documentDate: "2026-01-01" }),
      ],
    });

    const result = evaluateDocumentHealth(auditPackage, makeRequirements());

    expect(result.staleDocumentIds).toEqual([]);
    expect(result.findingCodes).toEqual([]);
    expect(result.status).toBe("pass");
  });

  it("an appraisal 181 days old IS stale", () => {
    const auditPackage = makePackage({
      documents: [
        makeDocument(),
        makeDocument({ id: "DOC-APPRAISAL", type: "appraisal", documentDate: "2025-12-31" }),
      ],
    });

    const result = evaluateDocumentHealth(auditPackage, makeRequirements());

    expect(result.staleDocumentIds).toEqual(["DOC-APPRAISAL"]);
    expect(result.findingCodes).toEqual(["STALE_APPRAISAL"]);
    expect(result.status).toBe("review_required");
  });
});

describe("borrower-name matching", () => {
  it("ignores case, outer whitespace, and repeated interior spaces (PRIYA SHAH matches Priya Shah)", () => {
    expect(normalizeName("  PRIYA   SHAH  ")).toBe(normalizeName("Priya Shah"));

    const auditPackage = makePackage({
      documents: [makeDocument({ borrowerName: "  PRIYA   SHAH  " })],
    });

    const result = evaluateDocumentHealth(auditPackage, makeRequirements());

    expect(result.borrowerNameMismatchDocumentIds).toEqual([]);
    expect(result.status).toBe("pass");
  });

  it("does NOT fuzzy-match: Jordon Lee is not Jordan Lee", () => {
    const auditPackage = makePackage({
      borrower: { canonicalName: "Jordan Lee" },
      documents: [makeDocument({ borrowerName: "Jordon Lee" })],
    });

    const result = evaluateDocumentHealth(auditPackage, makeRequirements());

    expect(result.borrowerNameMismatchDocumentIds).toEqual(["DOC-APP"]);
    expect(result.findingCodes).toEqual(["BORROWER_NAME_MISMATCH"]);
    expect(result.status).toBe("review_required");
  });
});

describe("status precedence", () => {
  it("a missing required document yields incomplete even when quality findings exist", () => {
    // Appraisal is required but absent; the application present is unreadable,
    // too short, and name-mismatched — quality findings that must not outrank
    // the missing document.
    const auditPackage = makePackage({
      documents: [
        makeDocument({
          readability: "unreadable",
          pageCount: 1,
          borrowerName: "Someone Else",
        }),
      ],
    });
    const requirements = makeRequirements({
      requiredDocumentTypes: ["application", "appraisal"],
      minimumPagesByType: {
        application: 3,
        credit_report: 1,
        appraisal: 1,
        bank_statement: 1,
        income_verification: 1,
      },
    });

    const result = evaluateDocumentHealth(auditPackage, requirements);

    expect(result.missingDocumentTypes).toEqual(["appraisal"]);
    expect(result.findingCodes).toEqual([
      "MISSING_REQUIRED_DOCUMENT",
      "UNREADABLE_DOCUMENT",
      "DOCUMENT_TOO_SHORT",
      "BORROWER_NAME_MISMATCH",
    ]);
    expect(result.status).toBe("incomplete");
  });
});

describe("stable sorting", () => {
  it("produces identical, sorted arrays regardless of input document order", () => {
    const documents = [
      makeDocument({ id: "DOC-C", type: "income_verification", readability: "unreadable" }),
      makeDocument({ id: "DOC-A", type: "bank_statement", readability: "unreadable" }),
      makeDocument({ id: "DOC-B", type: "credit_report", readability: "unreadable" }),
      makeDocument(),
    ];
    const requirements = makeRequirements();

    const forward = evaluateDocumentHealth(makePackage({ documents }), requirements);
    const reversed = evaluateDocumentHealth(
      makePackage({ documents: [...documents].reverse() }),
      requirements,
    );

    expect(reversed).toEqual(forward);
    expect(forward.unreadableDocumentIds).toEqual(["DOC-A", "DOC-B", "DOC-C"]);
    expect(forward.availableDocumentTypes).toEqual([
      "application",
      "bank_statement",
      "credit_report",
      "income_verification",
    ]);
  });
});
