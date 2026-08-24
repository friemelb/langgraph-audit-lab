import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AuditDocumentSchema,
  BorrowerSchema,
  DocumentHealthFindingSchema,
  DocumentHealthRequirementsSchema,
  DocumentHealthResultSchema,
  DocumentHealthStatusSchema,
  DocumentHealthSummarySchema,
  DocumentTypeSchema,
  FinalAuditResultSchema,
  LoanAuditPackageSchema,
  ReadabilityStatusSchema,
} from "../src/domain.js";

const LOAN_IDS = ["LOAN-1001", "LOAN-1002", "LOAN-1003"] as const;

function readJson(relativePath: string): unknown {
  return JSON.parse(readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8"));
}

describe("DocumentTypeSchema", () => {
  it("accepts exactly the five known document types", () => {
    for (const type of [
      "application",
      "credit_report",
      "appraisal",
      "bank_statement",
      "income_verification",
    ]) {
      expect(DocumentTypeSchema.parse(type)).toBe(type);
    }
  });

  it("rejects an unknown document type", () => {
    expect(DocumentTypeSchema.safeParse("tax_return").success).toBe(false);
  });
});

describe("ReadabilityStatusSchema", () => {
  it("accepts readable and unreadable", () => {
    expect(ReadabilityStatusSchema.parse("readable")).toBe("readable");
    expect(ReadabilityStatusSchema.parse("unreadable")).toBe("unreadable");
  });

  it("rejects other values", () => {
    expect(ReadabilityStatusSchema.safeParse("blurry").success).toBe(false);
  });
});

describe("DocumentHealthStatusSchema", () => {
  it("accepts exactly pass, review_required, incomplete", () => {
    for (const status of ["pass", "review_required", "incomplete"]) {
      expect(DocumentHealthStatusSchema.parse(status)).toBe(status);
    }
  });

  it("rejects an unknown status", () => {
    expect(DocumentHealthStatusSchema.safeParse("failed").success).toBe(false);
  });
});

describe("AuditDocumentSchema", () => {
  const fixtureDocument = (readJson("data/loan-packages/LOAN-1001.json") as {
    documents: unknown[];
  }).documents[0];

  it("accepts a real fixture document", () => {
    expect(AuditDocumentSchema.parse(fixtureDocument)).toEqual(fixtureDocument);
  });

  it("rejects a document with a malformed date", () => {
    expect(
      AuditDocumentSchema.safeParse({
        ...(fixtureDocument as object),
        documentDate: "08/01/2026",
      }).success,
    ).toBe(false);
  });

  it("rejects a document with a negative page count", () => {
    expect(
      AuditDocumentSchema.safeParse({ ...(fixtureDocument as object), pageCount: -1 }).success,
    ).toBe(false);
  });

  it("rejects a document with an unknown extra key", () => {
    expect(
      AuditDocumentSchema.safeParse({ ...(fixtureDocument as object), ocrScore: 0.9 }).success,
    ).toBe(false);
  });
});

describe("BorrowerSchema", () => {
  it("accepts a real fixture borrower", () => {
    expect(BorrowerSchema.parse({ canonicalName: "Jordan Lee" })).toEqual({
      canonicalName: "Jordan Lee",
    });
  });

  it("rejects an empty canonical name", () => {
    expect(BorrowerSchema.safeParse({ canonicalName: "" }).success).toBe(false);
  });
});

describe("LoanAuditPackageSchema", () => {
  it.each(LOAN_IDS)("accepts the real fixture %s", (loanId) => {
    const raw = readJson(`data/loan-packages/${loanId}.json`);
    expect(LoanAuditPackageSchema.parse(raw)).toEqual(raw);
  });

  it("rejects a package whose documents entry is malformed", () => {
    const raw = readJson("data/loan-packages/LOAN-1001.json") as Record<string, unknown>;
    const malformed = { ...raw, documents: [{ id: "DOC-X" }] };
    expect(LoanAuditPackageSchema.safeParse(malformed).success).toBe(false);
  });

  it("rejects a package missing its loanId", () => {
    const raw = readJson("data/loan-packages/LOAN-1001.json") as Record<string, unknown>;
    const { loanId: _dropped, ...rest } = raw;
    expect(LoanAuditPackageSchema.safeParse(rest).success).toBe(false);
  });
});

describe("DocumentHealthRequirementsSchema", () => {
  const raw = readJson("data/requirements/document-health.json");

  it("accepts the real requirements fixture", () => {
    expect(DocumentHealthRequirementsSchema.parse(raw)).toEqual(raw);
  });

  it("rejects requirements missing a minimum-pages entry for a document type", () => {
    const malformed = {
      ...(raw as Record<string, unknown>),
      minimumPagesByType: { application: 4 },
    };
    expect(DocumentHealthRequirementsSchema.safeParse(malformed).success).toBe(false);
  });

  it("rejects a non-integer maxAppraisalAgeDays", () => {
    const malformed = { ...(raw as Record<string, unknown>), maxAppraisalAgeDays: "180" };
    expect(DocumentHealthRequirementsSchema.safeParse(malformed).success).toBe(false);
  });
});

describe("DocumentHealthFindingSchema", () => {
  it("accepts a missing-document finding without a documentId", () => {
    const finding = {
      code: "MISSING_REQUIRED_DOCUMENT",
      documentType: "income_verification",
      message: "Required document type income_verification is missing.",
    };
    expect(DocumentHealthFindingSchema.parse(finding)).toEqual(finding);
  });

  it("accepts a document-scoped finding with a documentId", () => {
    const finding = {
      code: "STALE_APPRAISAL",
      documentId: "DOC-1001-APR",
      documentType: "appraisal",
      message: "Appraisal DOC-1001-APR is 266 days old, exceeding the 180-day limit.",
    };
    expect(DocumentHealthFindingSchema.parse(finding)).toEqual(finding);
  });

  it("rejects an unknown finding code", () => {
    expect(
      DocumentHealthFindingSchema.safeParse({
        code: "SOMETHING_ELSE",
        message: "nope",
      }).success,
    ).toBe(false);
  });

  it("rejects a finding with an empty message", () => {
    expect(
      DocumentHealthFindingSchema.safeParse({
        code: "UNREADABLE_DOCUMENT",
        documentId: "DOC-1",
        message: "",
      }).success,
    ).toBe(false);
  });
});

describe("DocumentHealthResultSchema", () => {
  it.each(LOAN_IDS)("accepts the real expected result for %s", (loanId) => {
    const raw = readJson(`data/expected/document-health/${loanId}.json`);
    expect(DocumentHealthResultSchema.parse(raw)).toEqual(raw);
  });

  it("rejects a result with an unknown status", () => {
    const raw = readJson("data/expected/document-health/LOAN-1001.json") as Record<
      string,
      unknown
    >;
    expect(DocumentHealthResultSchema.safeParse({ ...raw, status: "failed" }).success).toBe(false);
  });

  it("rejects a result with an unknown finding code", () => {
    const raw = readJson("data/expected/document-health/LOAN-1001.json") as Record<
      string,
      unknown
    >;
    expect(
      DocumentHealthResultSchema.safeParse({ ...raw, findingCodes: ["NOT_A_CODE"] }).success,
    ).toBe(false);
  });
});

describe("DocumentHealthSummarySchema", () => {
  const summaries = readJson("data/expected/summaries/fake-summary-responses.json") as Record<
    string,
    unknown
  >;

  it.each(LOAN_IDS)("accepts the real fake summary for %s", (loanId) => {
    expect(DocumentHealthSummarySchema.parse(summaries[loanId])).toEqual(summaries[loanId]);
  });

  it("rejects an unknown severity", () => {
    const malformed = { ...(summaries["LOAN-1001"] as object), severity: "critical" };
    expect(DocumentHealthSummarySchema.safeParse(malformed).success).toBe(false);
  });

  it("rejects an empty headline", () => {
    const malformed = { ...(summaries["LOAN-1001"] as object), headline: "" };
    expect(DocumentHealthSummarySchema.safeParse(malformed).success).toBe(false);
  });

  it("rejects an empty recommended action", () => {
    const malformed = { ...(summaries["LOAN-1001"] as object), recommendedActions: [""] };
    expect(DocumentHealthSummarySchema.safeParse(malformed).success).toBe(false);
  });
});

describe("FinalAuditResultSchema", () => {
  const validFinal = {
    loanId: "LOAN-1002",
    overallStatus: "pass",
    documentHealth: {
      result: readJson("data/expected/document-health/LOAN-1002.json"),
      summary: (
        readJson("data/expected/summaries/fake-summary-responses.json") as Record<string, unknown>
      )["LOAN-1002"],
    },
  };

  it("accepts a final result assembled from real fixtures", () => {
    expect(FinalAuditResultSchema.parse(validFinal)).toEqual(validFinal);
  });

  it("rejects a final result whose overallStatus is unknown", () => {
    expect(
      FinalAuditResultSchema.safeParse({ ...validFinal, overallStatus: "approved" }).success,
    ).toBe(false);
  });

  it("rejects a final result missing the documentHealth summary", () => {
    const malformed = {
      ...validFinal,
      documentHealth: { result: validFinal.documentHealth.result },
    };
    expect(FinalAuditResultSchema.safeParse(malformed).success).toBe(false);
  });
});
