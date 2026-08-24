import { readFile } from "node:fs/promises";
import { z } from "zod";
import {
  DocumentHealthRequirementsSchema,
  DocumentHealthResultSchema,
  LoanAuditPackageSchema,
  type DocumentHealthRequirements,
  type DocumentHealthResult,
  type LoanAuditPackage,
} from "./domain.js";

/**
 * Validated fixture loaders. Every fixture crosses into the program through a
 * Zod parse here, so graph state can only ever hold data a schema vouched for.
 * No `as` casts on unvalidated JSON anywhere in this file.
 */

const DATA_DIR = new URL("../data/", import.meta.url);

function isFileMissingError(error: unknown): boolean {
  return (
    error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}

/**
 * Reads a JSON file and parses it through the given schema. On schema failure
 * the rejection names the offending file and carries the ZodError as `cause`,
 * so a malformed fixture is reported at the boundary instead of leaking through.
 */
export async function loadValidatedJsonFile<Schema extends z.ZodType>(
  fileUrl: URL,
  schema: Schema,
): Promise<z.output<Schema>> {
  const raw = await readFile(fileUrl, "utf8");
  const parsed = schema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    throw new Error(
      `Fixture ${fileUrl.pathname} failed schema validation:\n${z.prettifyError(parsed.error)}`,
      { cause: parsed.error },
    );
  }
  return parsed.data;
}

async function loadLoanScopedFixture<Schema extends z.ZodType>(
  relativePath: string,
  loanId: string,
  schema: Schema,
): Promise<z.output<Schema>> {
  try {
    return await loadValidatedJsonFile(new URL(relativePath, DATA_DIR), schema);
  } catch (error) {
    if (isFileMissingError(error)) {
      throw new Error(
        `Unknown loan ID "${loanId}": no fixture at data/${relativePath}`,
        { cause: error },
      );
    }
    throw error;
  }
}

export async function loadLoanAuditPackage(loanId: string): Promise<LoanAuditPackage> {
  return loadLoanScopedFixture(`loan-packages/${loanId}.json`, loanId, LoanAuditPackageSchema);
}

export async function loadDocumentHealthRequirements(): Promise<DocumentHealthRequirements> {
  return loadValidatedJsonFile(
    new URL("requirements/document-health.json", DATA_DIR),
    DocumentHealthRequirementsSchema,
  );
}

export async function loadExpectedDocumentHealthResult(
  loanId: string,
): Promise<DocumentHealthResult> {
  return loadLoanScopedFixture(
    `expected/document-health/${loanId}.json`,
    loanId,
    DocumentHealthResultSchema,
  );
}
