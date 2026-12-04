# Sign-off 03 - Journals (manuscripts): access, files, versions, public site

Read-only audit, 2026-12-04. "Journal" in the code means a manuscript. Paths relative to repo root.
Severity: Blocker / Major / Minor. [S6] = leak or security-sensitive. Needs the reviewer's technical check before anyone calls it safe.

## 1. Who can list and open manuscripts

| Role | List | Open | Deciding query |
|---|---|---|---|
| Public | Active, non-draft, status approved / approved_with_comment / published | Same rule, else 404 | server/utils/journalQuery.ts:18-30; server/api/journals/[id].get.ts:15-26; server/utils/journal-visibility.ts:15-19; shared/constants/manuscriptStatus.ts:51-55 |
| Author | Own rows: `userId = session` (server/api/author/submissions.get.ts:9-12) | Own only, else 404 (server/api/author/submissions/[id].get.ts:15) | |
| External / associate reviewer | Own assignments (`reviewers.userId = me`), joined to journals (server/utils/reviewerQueue.ts:18,46-48); actionable queues are current round only (:28-30) | Assignment for current round, else 404 (server/api/reviewer/journals/[uuid]/enhanced-review.get.ts:24-41) | |
| Admin, EiC, managing editor, copy desk | All manuscripts, by status, no ownership filter (server/utils/journalQueue.ts:19-22; server/api/editor/journals/pending.get.ts:8) | All (server/api/editor/journals/[uuid].get.ts:7-14) | `requireEditor` = any of the four roles (shared/constants/roles.ts:10, :22; server/utils/permissions.ts:133-135) |

Role resolution for the shared view is server/utils/journal-viewer-role.ts:16-39 (editor, then owner, then assigned reviewer, else public).

## 2. Reviewer identity and confidential comments

- Editors (all four roles, incl. copy desk) see everything: full reviewer rows with names and `confidentialComments` (server/api/editor/journals/[uuid].get.ts:14,24-27; server/utils/submissions.ts:92-104). The spec gives the copy desk no review powers (academic-journal-spec.md:222-250), so this is wider than needed. Minor.
- Authors: detail endpoint anonymises ("Reviewer 1") and drops `confidentialComments` (server/utils/submissions.ts:20-30,42-67,138-141). Good.
- Reviewers: own full row only (enhanced-review.get.ts:43-47); peers' comment + recommendation only, no rating, no confidential text, no name (:49-53). Matches spec 8.10 (academic-journal-spec.md:1112). Good.
- Admin detail endpoint omits confidential text and tokens (server/api/admin/journals/[id].get.ts:28-44,55-63). Good.
- Public: `reviewers` column removed (server/utils/journal-visibility.ts:43-47).

## 3. Files

- Upload limit: 10 MB default, from env (server/utils/files.ts:24-27); enforced after the whole body is read (server/api/files/upload.post.ts:35-40) and in the Blob token (upload-token.post.ts:36). Matches spec 6.1 on size.
- Types: default allow-list is PDF and DOCX only (server/utils/files.ts:20). Spec 6.1 requires DOC too (academic-journal-spec.md:646-650). Minor. Check is on the browser-declared MIME type only, no content check (upload.post.ts:28). Minor.
- Upload needs only a login, not the `file:create` permission the spec shows (upload.post.ts:9 vs spec :656). Minor.
- Preview: owner, editors, assigned reviewers only (server/api/doc-preview/[uuid].get.ts:50-67). Word files get watermark (email + date) and CSS select/print block (server/services/docPreview.ts:60-100; used at doc-preview/[uuid].get.ts:110-113,134-137). Spec 6.3 asks for the text "JAPR Preview - Do Not Distribute" and disabled right-click; right-click is not blocked (no handler in docPreview.ts). Minor.
- PDFs get no watermark and no protection: the raw file is streamed inline (server/api/doc-preview/[uuid]/file.get.ts:46-67). Spec 6.3 lists watermark for previews generally. Major (spec gap, not a leak).
- Download: no watermark, any format (server/api/journals/[id]/download.get.ts:55-65). Not required by spec, noted.
- Public page shows a "Preview document" button to everyone (app/pages/journals/[slug].vue:268) but the preview endpoint refuses non-owner/editor/reviewer (doc-preview/[uuid].get.ts:62-67), so a visitor gets an error. Minor (broken feature).

### Findings
1. **Major [S6]** Any logged-in user can download the current file of any approved manuscript, and the old versions (see 4). Rule: `isApproved` alone grants access (download.get.ts:40,51-53). Spec 4.2.1 says nothing is public until published (academic-journal-spec.md:257-258).
2. **Major [S6]** Blob uploads are stored with `access: 'public'` (server/utils/files.ts:85-89). Anyone who has the file's address can fetch an unpublished manuscript without logging in. The address is not secret by design (key = `journals/<id>.<ext>`, no random suffix, files.ts:81,86; upload-token.post.ts:37). Only applies when STORAGE_DRIVER=blob (Vercel).
3. **Minor** Client picks the Blob pathname (upload-token.post.ts:28-33, `addRandomSuffix:false`), so one user could pick a path already used. Ownership row is `onConflictDoNothing` (server/utils/fileOwnership.ts:18-24). Needs reviewer check for overwrite.

## 4. Versions and revisions

| Role | See history | Open one version | Compare | Download a version | Revert |
|---|---|---|---|---|---|
| Author (own) | yes | yes | yes | yes | yes |
| Assigned reviewer | yes | yes | yes | yes | no |
| Editors + admin | yes | yes | yes | yes | yes |
| Others | 403 | 403 | 403 | see below | 403 |

Source: server/services/versions.ts:25-47 (read), :54-66 (write); routes in server/api/journals/[id]/versions/*.ts. Matches spec 12.6 (academic-journal-spec.md:1306). The diff is HTML-escaped (versions.ts:79-84).

- **Major [S6]** Version file download uses the same `isApproved` shortcut (server/api/journals/[id]/versions/[versionId]/download.get.ts:54,65-67). Once a manuscript is approved, any logged-in user can download every earlier draft, including versions that peer reviewers rejected.
- **Minor** The version lookup there matches `journalId = param` (download.get.ts:36-37), but the journal is found by uuid or slug (:33). With a slug the version is never found, so the download 404s.
- **Minor** A reviewer assigned in round 1 keeps read access to all versions and diffs after the round ends (versions.ts:36-44 checks only that a row exists, any round).
- **Minor** Author and admin detail views return raw version rows, including storage keys (server/utils/submissions.ts:139; admin/journals/[id].get.ts:54).

## 5. Leaks in lists and projections [S6]

1. **Blocker [S6]** Author "my submissions" list returns the raw database row (`...journal`, server/api/author/submissions.get.ts:28-32). That row has `reviewers` = real reviewer names and user ids (written at server/api/editor/journals/[uuid]/assign-reviewers.post.ts:177-181), plus `reviewersRatings`, `journalUrl` storage key, `approvalComments`, `managingEditorNotice`. The detail endpoint anonymises (submissions.ts:42-67) but this list does not, so any author can read who is reviewing their paper. Breaks the anonymity rule at server/utils/journal-visibility.ts:21-26.
2. **Major [S6]** Reviewer view keeps `changeRequests` untouched (server/utils/journal-visibility.ts:29-38). Each entry carries the acting reviewer's user id (the author view strips it, submissions.ts:48-58). A reviewer can therefore see which co-reviewer suggested what. Also `editorDecisionComment` and `userId`/`author` remain visible to reviewers (spec 8.9 shows author on reviewer cards, so author name is accepted).
3. **Major [S6]** Public projection only removes nine columns (journal-visibility.ts:43-47). Still public on every published article: `changeRequests` (with reviewer ids), `approvalComments`, `managingEditorNotice`, `editorDecisionComment`, `userId`, `copyEditStatus`. All defined at server/db/schema/journals.ts:62-72,86-94. Switch to an allow-list.
4. **Major [S6]** Comments endpoint is open to the public for published articles and prints the commenter's full name (server/api/journals/[id]/comments/index.get.ts:27-36). The approval step inserts a comment authored by the approving editor (server/utils/editorDecision.ts:85-89), so that editor's name and the decision comment appear on the public page. This breaks 4.2.1 "Published articles do not show the managing editor's name" (academic-journal-spec.md:274). The decline notice does the same, though declined manuscripts are not public (send-decline-notice.post.ts:52).
5. **Minor** Any logged-in user can post a comment on a published article (comments/index.post.ts:11,27-35). Not a leak, but the comment stores `journalId: id` (the raw param) rather than `journal.id` (:33), so a slug would break the foreign key.

## 6. Public site (spec 4.2.1)

- Unpublished never visible: **Blocker vs spec.** The public rule includes `approved` and `approved_with_comment` (manuscriptStatus.ts:51-55), used by list (journalQuery.ts:26-29), detail ([id].get.ts:24), facets (server/api/journals/facets.get.ts:24), comments and download. Spec says nothing appears until the copy desk publishes (academic-journal-spec.md:258). The copy desk step (`mark-published.post.ts:41-45`) therefore has no effect on visibility; a manuscript goes public as soon as it is approved, before copy editing. Drafts, desk review, peer review and declined are correctly hidden (journalQuery.ts:19-20; [id].get.ts:24).
- Managing editor name hidden: `approvedBy`/`declinedBy`/`createdBy` are removed (journal-visibility.ts:43-47), but see 5.4: the name still leaks through comments. **Major.**
- "Active journals, disabled greyed out" (academic-journal-spec.md:270): not implemented as written. There is no journal-level entity; the filter panel greys a option only when its count is zero (app/components/JournalFiltersPanel.vue:149,230,283-291), and inactive manuscripts are hidden, not greyed (journalQuery.ts:19; facets.get.ts:22). **Major (spec gap)**, needs the owners' definition of "disabled journal".
- Regional country list: country filter is a flat A-Z-by-count list (JournalFiltersPanel.vue:73,268-291; app/pages/journals/index.vue:40-42 flattens the regions). The regions API exists (server/api/countries.get.ts:4-16, with `scope=africa`) but the page ignores grouping and the Africa/global split. Manuscript country must be African (server/api/journals/[id].patch.ts:21-26, server/db/migrations/0021_africa_only_manuscript_country.sql). **Major (spec gap).**
- Visitors see a Download button only when logged in (app/pages/journals/[slug].vue:262-266); the API enforces login (download.get.ts:21-23).

## 7. Summary by role

- Public: published and approved-not-yet-published listed; names leak through comments; stored-file address public on Blob.
- Author: own manuscripts; list endpoint leaks reviewer names (Blocker); detail is safe.
- Reviewer: assigned only; co-reviewer ids visible via changeRequests; version access persists across rounds.
- Editors (incl. copy desk): all manuscripts and all confidential comments; copy desk wider than spec.
- Admin: all; detail view hides confidential text.

## 8. Not checked
Live behaviour (nothing was run), UI pages beyond the ones cited, rate limits, the admin files cleanup route, notification emails, tests under tests/.
