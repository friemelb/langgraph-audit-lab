import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { LoanAuditPackageSchema } from "../src/domain.js";
import {
  loadDocumentHealthRequirements,
  loadExpectedDocumentHealthResult,
  loadLoanAuditPackage,
  loadValidatedJsonFile,
} from "../src/fixture-loader.js";

const LOAN_IDS = ["LOAN-1001", "LOAN-1002", "LOAN-1003"] as const;

function readJson(relativePath: string): unknown {
  return JSON.parse(readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8"));
}

describe("loadLoanAuditPackage", () => {
  it.each(LOAN_IDS)("parses the %s loan package", async (loanId) => {
    const auditPackage = await loadLoanAuditPackage(loanId);
    expect(auditPackage).toEqual(readJson(`data/loan-packages/${loanId}.json`));
    expect(auditPackage.loanId).toBe(loanId);
  });

  it("throws an error naming an unknown loan ID", async () => {
    await expect(loadLoanAuditPackage("LOAN-9999")).rejects.toThrow(/LOAN-9999/);
  });
});

describe("loadDocumentHealthRequirements", () => {
  it("parses the requirements fixture", async () => {
    const requirements = await loadDocumentHealthRequirements();
    expect(requirements).toEqual(readJson("data/requirements/document-health.json"));
  });
});

describe("loadExpectedDocumentHealthResult", () => {
  it.each(LOAN_IDS)("parses the expected result for %s", async (loanId) => {
    const expected = await loadExpectedDocumentHealthResult(loanId);
    expect(expected).toEqual(readJson(`data/expected/document-health/${loanId}.json`));
    expect(expected.loanId).toBe(loanId);
  });

  it("throws an error naming an unknown loan ID", async () => {
    await expect(loadExpectedDocumentHealthResult("LOAN-9999")).rejects.toThrow(/LOAN-9999/);
  });
});

describe("loadValidatedJsonFile", () => {
  let tempDir: string | undefined;

  afterAll(async () => {
    if (tempDir !== undefined) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("rejects a malformed fixture via Zod instead of returning it", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "audit-lab-fixture-"));
    const malformedPath = join(tempDir, "malformed.json");
    // A loan package missing loanId and carrying an unknown key.
    await writeFile(
      malformedPath,
      JSON.stringify({ borrower: { canonicalName: "Priya Shah" }, documents: [], surprise: true }),
      "utf8",
    );

    const attempt = loadValidatedJsonFile(pathToFileURL(malformedPath), LoanAuditPackageSchema);
    await expect(attempt).rejects.toThrow(/malformed\.json/);
    await expect(attempt).rejects.toSatisfy(
      (error: unknown) => error instanceof Error && error.cause instanceof ZodError,
    );
  });
});
