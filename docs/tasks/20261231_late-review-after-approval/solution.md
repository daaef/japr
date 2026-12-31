# Late review after approval — solution

- Rule logic lives in pure functions in `server/utils/lateReview.ts` (testable without a database).
- Routes call those functions; status changes still go through `ALLOWED_MANUSCRIPT_TRANSITIONS`, which gains APPROVED / APPROVED_WITH_COMMENT → CHANGES_REQUESTED.
- The revision request side effects (email, notification, change-request entry) move into one shared helper used by both `request-revisions` and the new editor action, so the author gets the same message either way.
- Editor page: a notice with the late review and two buttons; publish buttons hidden while flagged; approve button opens for the stand-in and corrected-version cases.
