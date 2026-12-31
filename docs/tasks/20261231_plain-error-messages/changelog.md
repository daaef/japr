# Plain error messages — changelog (2026-12-31)

**Problem:** some failures showed academics a "500", raw stage values (`under_peer_review`), validation dumps, or developer wording ("Journal not found."). A malformed manuscript address in the editor area returned a server error carrying database query text.

**Fix (three sources, one screen helper):**
- 13 routes now read their form data with `readValidatedBody`, so a too-short or missing field is a 400 with the problem list, not a 500.
- `assertManuscriptStatus` / `assertReviewerStatus` use plain refusals (`shared/constants/statusMessages.ts`): stage label, what isn't possible, what to do.
- `getJournalById` and the two document-preview version routes answer "not found" for an address that isn't a valid id, before any database query.
- Common not-found wording now says "manuscript"/"submission"; the edit-refused message uses the stage label.
- Decline at Under Peer Review with too few reviews explains the two-review requirement (as approval does).
- `app/utils/extractApiErrorMessage.ts`: library-default validation messages become sentences with form labels; messages the forms already define are shown as written; internal reference fields are never named; server faults (5xx) show the page's own friendly message; short internal phrases ("Forbidden.", "Missing journal id.") become what-to-do-next sentences. `author/submit.vue` uses the same helper.

**Verified:** 157 tests pass (12 new in `tests/errorMessages.test.ts`), typecheck 0, lint 0 errors. Probe on the local test site (`e2e/capture/sitting/zz-error-probe.spec.ts`): all 7 cases plain. Second reviewer (Opus): 0 blocking, 4 should-fix — all fixed; re-check clean. All existing manuscript/version ids in both databases pass the stricter id check.

**Not done (reported):** some other routes still pass unchecked ids to the database (journal delete/like/dislike/patch, enhanced-review, versions service, download); the client now hides those server errors behind a friendly message, but the server still logs a 500.
