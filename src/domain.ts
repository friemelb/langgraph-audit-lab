import { z } from "zod";

/**
 * Domain schemas for the loan-audit pipeline.
 *
 * Every value crossing a boundary (fixture file, graph state, model output) is
 * parsed through one of these schemas. TypeScript types are inferred from the
 * schemas — never hand-written in parallel — so the runtime contract and the
 * compile-time contract cannot drift apart.
 *
 * Objects are declared with z.strictObject so unknown keys are rejected: a
 * fixture or model response with unexpected fields fails loudly at the boundary
 * instead of silently carrying data no schema vouched for.
 */

/** An ISO calendar date (YYYY-MM-DD); fixtures supply dates in this form only. */
const IsoDateSchema = z.iso.date();

export const DocumentTypeSchema = z.enum([
  "application",
  "credit_report",
  "appraisal",
  "bank_statement",
  "income_verification",
]);
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const ReadabilityStatusSchema = z.enum(["readable", "unreadable"]);
export type ReadabilityStatus = z.infer<typeof ReadabilityStatusSchema>;

export const DocumentHealthStatusSchema = z.enum(["pass", "review_required", "incomplete"]);
export type DocumentHealthStatus = z.infer<typeof DocumentHealthStatusSchema>;

export const AuditDocumentSchema = z.strictObject({
  id: z.string().min(1),
  type: DocumentTypeSchema,
  fileName: z.string().min(1),
  pageCount: z.number().int().nonnegative(),
  readability: ReadabilityStatusSchema,
  borrowerName: z.string().min(1),
  documentDate: IsoDateSchema,
  extractedText: z.string(),
});
export type AuditDocument = z.infer<typeof AuditDocumentSchema>;

export const BorrowerSchema = z.strictObject({
  canonicalName: z.string().min(1),
});
export type Borrower = z.infer<typeof BorrowerSchema>;

export const LoanAuditPackageSchema = z.strictObject({
  loanId: z.string().min(1),
  auditAsOfDate: IsoDateSchema,
  borrower: BorrowerSchema,
  documents: z.array(AuditDocumentSchema),
  notes: z.array(z.string()),
});
export type LoanAuditPackage = z.infer<typeof LoanAuditPackageSchema>;

export const DocumentHealthRequirementsSchema = z.strictObject({
  version: z.string().min(1),
  requiredDocumentTypes: z.array(DocumentTypeSchema),
  // Exhaustive record: every document type must have a configured minimum.
  minimumPagesByType: z.record(DocumentTypeSchema, z.number().int().positive()),
  maxAppraisalAgeDays: z.number().int().positive(),
  requireBorrowerNameMatch: z.boolean(),
  allowedReadabilityStatuses: z.array(ReadabilityStatusSchema),
});
export type DocumentHealthRequirements = z.infer<typeof DocumentHealthRequirementsSchema>;

/**
 * Finding codes, listed in status-precedence / reporting order. The expected
 * fixtures emit findingCodes in this order (missing → unreadable → too short →
 * stale → name mismatch).
 */
export const DocumentHealthFindingCodeSchema = z.enum([
  "MISSING_REQUIRED_DOCUMENT",
  "UNREADABLE_DOCUMENT",
  "DOCUMENT_TOO_SHORT",
  "STALE_APPRAISAL",
  "BORROWER_NAME_MISMATCH",
]);
export type DocumentHealthFindingCode = z.infer<typeof DocumentHealthFindingCodeSchema>;

/**
 * A single policy finding produced while evaluating a package. Missing-document
 * findings carry only a documentType; document-scoped findings also name the
 * offending document by id.
 */
export const DocumentHealthFindingSchema = z.strictObject({
  code: DocumentHealthFindingCodeSchema,
  documentId: z.string().min(1).optional(),
  documentType: DocumentTypeSchema.optional(),
  message: z.string().min(1),
});
export type DocumentHealthFinding = z.infer<typeof DocumentHealthFindingSchema>;

export const DocumentHealthResultSchema = z.strictObject({
  loanId: z.string().min(1),
  status: DocumentHealthStatusSchema,
  availableDocumentTypes: z.array(DocumentTypeSchema),
  missingDocumentTypes: z.array(DocumentTypeSchema),
  unreadableDocumentIds: z.array(z.string()),
  tooShortDocumentIds: z.array(z.string()),
  staleDocumentIds: z.array(z.string()),
  borrowerNameMismatchDocumentIds: z.array(z.string()),
  findingCodes: z.array(DocumentHealthFindingCodeSchema),
});
export type DocumentHealthResult = z.infer<typeof DocumentHealthResultSchema>;

export const DocumentHealthSummarySchema = z.strictObject({
  severity: z.enum(["none", "medium", "high"]),
  headline: z.string().min(1),
  summary: z.string().min(1),
  recommendedActions: z.array(z.string().min(1)),
});
export type DocumentHealthSummary = z.infer<typeof DocumentHealthSummarySchema>;

export const FinalAuditResultSchema = z.strictObject({
  loanId: z.string().min(1),
  overallStatus: DocumentHealthStatusSchema,
  documentHealth: z.strictObject({
    result: DocumentHealthResultSchema,
    summary: DocumentHealthSummarySchema,
  }),
});
export type FinalAuditResult = z.infer<typeof FinalAuditResultSchema>;
