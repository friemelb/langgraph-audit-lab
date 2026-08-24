import { describe, expect, it } from "vitest";

import { evaluateDocumentHealth } from "../src/langgraph/agents/documentHealth/evaluate.js";
import {
  loadDocumentHealthRequirements,
  loadExpectedDocumentHealthResult,
  loadLoanAuditPackage,
} from "../src/fixture-loader.js";

describe("evaluateDocumentHealth", () => {
  it.each([
    ["LOAN-1001", "incomplete"],
    ["LOAN-1002", "pass"],
    ["LOAN-1003", "review_required"],
  ] as const)("matches the expected result for %s (%s)", async (loanId, status) => {
    const auditPackage = await loadLoanAuditPackage(loanId);
    const requirements = await loadDocumentHealthRequirements();
    const expected = await loadExpectedDocumentHealthResult(loanId);

    const actual = evaluateDocumentHealth(auditPackage, requirements);

    expect(actual.status).toBe(status);
    expect(actual).toEqual(expected);
  });
});
