# LangGraph Audit Lab Fixtures

All records in this folder are synthetic test data.

Expected document-health outcomes:

- LOAN-1001: incomplete
  - missing income_verification
  - stale appraisal
  - borrower-name mismatch on bank statement
- LOAN-1002: pass
- LOAN-1003: review_required
  - application below minimum page count
  - bank statement unreadable

Optional PII-extension outcome:

- LOAN-1003 contains intentionally fake test values that should trigger a full-SSN pattern and a long-account-number pattern.
