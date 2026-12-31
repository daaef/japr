# Word preview cleaner — changelog (2026-12-31)

**Problem:** the Word preview was cleaned with a block-list of known-bad tags (easy to slip past). Scripts were already stopped by the sandboxed frame, but a manuscript could still make the reader's browser load a picture or styling from an outside website, which could tell an author when a reviewer opened it and from what internet address (a risk to single-blind review).

**Fix:**
- `server/services/docPreview.ts` `sanitizePreviewHtml`: allow-list with `sanitize-html` 2.19.0 (pure JS). Keeps headings, paragraphs, emphasis, lists, tables (colspan/rowspan), footnote links (`#…` only) and pictures embedded in the file (`data:image/…`, SVG excluded). Everything else — scripts, handlers, styles, outside links and pictures, forms, frames, svg/math, srcset, background — is dropped.
- `wrapHtmlDocument`: Content-Security-Policy meta in the head — `default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'`.
- PDF preview unchanged.

**Verified:** 24 tests (`tests/docPreviewSanitize.test.ts`) incl. entity-encoded and early-end-of-page bypasses; 12 real .docx samples (mammoth test files + `tests/fixtures/sample.docx`, 41k chars) keep every paragraph, heading, list item, table cell, footnote link, embedded picture and character; real Chrome: an outside picture that skipped the cleaner was requested 1× without the rule and 0× with it (`e2e/capture/sitting/zz-preview-csp.spec.ts`). Second reviewer (Opus): 0 blocking; should-fix (bypass regression tests) done.

**Not checked:** Firefox/Safari; a real preview on the test site (its Word files are missing from storage).
**Known, not fixed (pre-existing):** clicking a footnote number in the preview blanks the frame; where Pandoc runs (not on Vercel) its pictures are dropped (they were already broken).
