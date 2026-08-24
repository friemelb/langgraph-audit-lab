import {
  DocumentHealthFindingCodeSchema,
  type DocumentHealthFindingCode,
  type DocumentHealthRequirements,
  type DocumentHealthResult,
  type DocumentHealthStatus,
  type DocumentType,
  type LoanAuditPackage,
} from "../../../domain.js";

/**
 * The deterministic policy engine for document health.
 *
 * All audit policy — missing documents, readability, page minimums, appraisal
 * age, borrower-name matching, and status precedence — lives here as ordinary
 * TypeScript. LangGraph decides WHEN this runs; it never decides WHAT the
 * status is. An LLM may later describe this result, never compute it.
 *
 * The function is pure: no file reads, no environment reads, no clock reads.
 * Appraisal age is computed from the package's own auditAsOfDate so the same
 * inputs always produce byte-identical output.
 */
export function evaluateDocumentHealth(
  auditPackage: LoanAuditPackage,
  requirements: DocumentHealthRequirements,
): DocumentHealthResult {
  const { documents } = auditPackage;

  const availableDocumentTypes = sortedUnique(documents.map((doc) => doc.type));
  const availableTypeSet = new Set<DocumentType>(availableDocumentTypes);

  const missingDocumentTypes = sortedUnique(
    requirements.requiredDocumentTypes.filter((type) => !availableTypeSet.has(type)),
  );

  const allowedReadability = new Set(requirements.allowedReadabilityStatuses);
  const unreadableDocumentIds = sortedIds(
    documents.filter((doc) => !allowedReadability.has(doc.readability)),
  );

  const tooShortDocumentIds = sortedIds(
    documents.filter((doc) => doc.pageCount < requirements.minimumPagesByType[doc.type]),
  );

  const staleDocumentIds = sortedIds(
    documents.filter(
      (doc) =>
        doc.type === "appraisal" &&
        wholeDaysBetween(doc.documentDate, auditPackage.auditAsOfDate) >
          requirements.maxAppraisalAgeDays,
    ),
  );

  const canonicalName = normalizeName(auditPackage.borrower.canonicalName);
  const borrowerNameMismatchDocumentIds = requirements.requireBorrowerNameMatch
    ? sortedIds(documents.filter((doc) => normalizeName(doc.borrowerName) !== canonicalName))
    : [];

  const presentCodes = new Set<DocumentHealthFindingCode>();
  if (missingDocumentTypes.length > 0) presentCodes.add("MISSING_REQUIRED_DOCUMENT");
  if (unreadableDocumentIds.length > 0) presentCodes.add("UNREADABLE_DOCUMENT");
  if (tooShortDocumentIds.length > 0) presentCodes.add("DOCUMENT_TOO_SHORT");
  if (staleDocumentIds.length > 0) presentCodes.add("STALE_APPRAISAL");
  if (borrowerNameMismatchDocumentIds.length > 0) presentCodes.add("BORROWER_NAME_MISMATCH");

  // Emit finding codes in the enum's declaration order (missing → unreadable →
  // too short → stale → name mismatch), matching the expected fixtures.
  const findingCodes = DocumentHealthFindingCodeSchema.options.filter((code) =>
    presentCodes.has(code),
  );

  // Status precedence: missing required documents make the package incomplete;
  // otherwise any quality finding requires review; otherwise it passes.
  let status: DocumentHealthStatus;
  if (missingDocumentTypes.length > 0) {
    status = "incomplete";
  } else if (findingCodes.length > 0) {
    status = "review_required";
  } else {
    status = "pass";
  }

  return {
    loanId: auditPackage.loanId,
    status,
    availableDocumentTypes,
    missingDocumentTypes,
    unreadableDocumentIds,
    tooShortDocumentIds,
    staleDocumentIds,
    borrowerNameMismatchDocumentIds,
    findingCodes,
  };
}

/**
 * Borrower-name normalization: trim, lowercase, collapse repeated interior
 * whitespace. Deliberately NO fuzzy matching — "Jordon Lee" is not "Jordan Lee".
 */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Whole calendar days from one ISO date (YYYY-MM-DD) to another. Both are
 * parsed as UTC midnights, so the difference is always an exact day count.
 */
export function wholeDaysBetween(fromIsoDate: string, toIsoDate: string): number {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return (Date.parse(`${toIsoDate}T00:00:00Z`) - Date.parse(`${fromIsoDate}T00:00:00Z`)) / MS_PER_DAY;
}

/** Deduplicate and sort with a locale-independent comparator for stable output. */
function sortedUnique<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)].sort(compareStrings);
}

function sortedIds(documents: ReadonlyArray<{ id: string }>): string[] {
  return documents.map((doc) => doc.id).sort(compareStrings);
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
