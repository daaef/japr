# Word preview cleaner — changelog (2026-12-31)

**Problem:** the Word preview was cleaned with a block-list of known-bad tags (easy to slip past). Scripts were already stopped by the sandboxed frame, but a manuscript could still make the reader's browser load a picture or styling from an outside website, which could tell an author when a reviewer opened it and from what internet address (a risk to single-blind review).

**Fix:**
- `server/services/docPreview.ts` `sanitizePreviewHtml`: allow-list with `sanitize-html` (pure JS; pinned 2.17.1, see below). Keeps headings, paragraphs, emphasis, lists, tables (colspan/rowspan), footnote links (`#…` only) and pictures embedded in the file (`data:image/…`, SVG excluded). Everything else — scripts, handlers, styles, outside links and pictures, forms, frames, svg/math, srcset, background — is dropped.
- `wrapHtmlDocument`: Content-Security-Policy meta in the head — `default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'`.
- PDF preview unchanged.

**Verified:** 24 tests (`tests/docPreviewSanitize.test.ts`) incl. entity-encoded and early-end-of-page bypasses; 12 real .docx samples (mammoth test files + `tests/fixtures/sample.docx`, 41k chars) keep every paragraph, heading, list item, table cell, footnote link, embedded picture and character; real Chrome: an outside picture that skipped the cleaner was requested 1× without the rule and 0× with it (`e2e/capture/sitting/zz-preview-csp.spec.ts`). Second reviewer (Opus): 0 blocking; should-fix (bypass regression tests) done.

**Not checked:** Firefox/Safari; a real preview on the test site (its Word files are missing from storage).
**Known, not fixed (pre-existing):** clicking a footnote number in the preview blanks the frame; where Pandoc runs (not on Vercel) its pictures are dropped (they were already broken).

**Deployed 2027-01-01 — and an outage.** `38cfc58` went live and every page failed for about 15 minutes (`ERR_REQUIRE_ESM`). Cause: `sanitize-html` 2.18+ needs `htmlparser2` 12, which is ES-module only, and Vercel's Node refuses `require()` of an ES module (the laptop's Node allows it, so local tests passed). Fix `19e5ffd`: pin `sanitize-html` to exactly 2.17.1 (uses `htmlparser2` 8, CommonJS). Checked with a local Vercel build run under `--no-experimental-require-module`, then live: `/` 200, `/api/journals` 200, the removed Word file 404.
**Lesson:** a new server library must be checked in a Vercel build with `--no-experimental-require-module` before deploy; wait for the *production* deployment (`vercel inspect`), not the first green commit status (that can be the preview).
