# 02 - Journeys: status machine, role views, spec 4.2.1, dead ends

Read-only mapping of the code as of commit 743279d (branch main). Every claim cites file:line. "not found" means a search of `app/`, `server/`, `shared/` found nothing. Nothing was run or clicked; this is a code read, not a test of the live site.

## Summary of what matters most

1. Revised manuscripts get stuck. After an author resubmits, the status becomes `pending` and no editor action accepts `pending` (section 1.3, D1).
2. The "Approve manuscript" button can never succeed. It only shows at `reviewed`, where fewer than 3 reviews are complete, and the server demands 3 (D2).
3. The editor page disables "assign reviewers" once 3 reviewers exist, even if one declined, so the replacement that the page itself asks for is impossible from the UI (D3).
4. Approved manuscripts are public before the copy desk publishes them, which contradicts the owners' rule "nothing appears publicly until published" (spec item 4).
5. The author "update" endpoint has no status guard and can set any of the author's manuscripts back to `in-progress` (D5).
6. Review quorum is 3 (journalWorkflow.ts:23), but the owners decided "at least two approvals". Two matching accept or reject reviews do auto-decide (journalWorkflow.ts:105-119), but the manual path needs 3 (editorDecision.ts:64).
7. Lead check: ping is NOT only under `server/api/copy-desk/`. It also exists as `server/api/editor/journals/[uuid]/ping.post.ts` with a menu on the editor manuscript page (`app/pages/editor/journals/[uuid].vue:417`).

---

## 1. Manuscript status machine

### 1.1 Statuses and allowed edges

Statuses are defined at `shared/constants/manuscriptStatus.ts:1-13` and as a Postgres enum at `server/db/schema/journals.ts:24-36`. The allowed-transition table is `shared/constants/manuscriptStatus.ts:71-128`. Public statuses are `approved`, `approved_with_comment` and `published` (`manuscriptStatus.ts:51-55`).

Two statuses are not written by any code (D6). Fresh submissions start at `in-progress`, not `pending` (`server/api/journals/index.post.ts:102`).

| Status | Written by (route:line) | Who can trigger (permission / role) | Button | Author notified | Other notifications and emails |
|---|---|---|---|---|---|
| `in-progress` (new) | `server/api/journals/index.post.ts:102` | Author (`journal:create`, own; requires research interests, `index.post.ts:35-44`, and review-policy acceptance, `:53-58`) | "Submit" on `app/pages/author/submit.vue` (POST at `:365`) | Email "submission received" (`index.post.ts:129-135`) and in-app "Manuscript received" (`:143-152`) | All editor-role users get in-app "New manuscript submitted" (`:160-191`) plus an email (`:199`). `EDITOR_ROLES` = admin, EiC, ME, CDE (`shared/constants/roles.ts:13`) |
| `in-progress` / `under_peer_review` / `reviewed` / `ready_for_managing_editor_notice` (auto) | `syncJournalReviewStatus`, `server/utils/journalWorkflow.ts:278-335`; computation at `:227-241` | Nobody directly. Runs after assign-reviewers (`assign-reviewers.post.ts:48`), reviewer decline (`decline.post.ts:43`, `decline-with-comment.post.ts:71`) and review submit (`submit-review.post.ts:66`) | none | In-app "Manuscript status updated" plus email on a real change (`manuscriptStatusNotifications.ts:11-47`, called at `journalWorkflow.ts:334`) | When ready or all complete: editors notified (`submit-review.post.ts:68-70` calling `editorNotifications.ts:111`) |
| `approved` / `declined` (auto, early consensus) | `finalizeByReviewerConsensus`, `journalWorkflow.ts:128-225`; trigger `:302-308`, rule `:105-119` | Nobody (2 matching accept or 2 matching reject among completed reviews in the current round, only from a review-stage status) | none | Decision email (`:149-156`) and in-app (`:163-175`) | Reviewers who completed get a decision notice (`:179`). All editors get "auto-approved/declined" (`:187-211`). Audit row with null user (`:213-224`) |
| `approved` or `approved_with_comment` (manual) | `approveManuscript`, `server/utils/editorDecision.ts:48-120` | `journal:approve` (EiC, CDE, admin: `shared/constants/permissions.ts:36,61,124`) via `approve.post.ts:14`, from `reviewed` or `ready_for_managing_editor_notice` (`:35`). Or `journal:send_approval_notice` (ME, CDE, admin) via `send-approval-notice.post.ts:14`, from `ready_for_managing_editor_notice` only (`:35`) | Editor page: "Approve manuscript" (shown at `reviewed`, `[uuid].vue:707-720`) and "Send approval notice" (shown at `ready_for_managing_editor_notice`, `[uuid].vue:651-672`) | Email (`editorDecision.ts:98-100`) plus in-app "Manuscript approved" (`:106-115`). A comment makes the status `approved_with_comment` (`:71`) | Reviewers notified (`:118`); audit `manuscript_approved` (`approve.post.ts:40`) or `notice_sent` (`send-approval-notice.post.ts:40`) |
| `declined` (manual) | `decline.post.ts:43` | `journal:reject` (EiC, CDE, admin: `permissions.ts:37,62,125`), from `reviewed` or `ready_for_managing_editor_notice` (`decline.post.ts:34-37`) | "Decline manuscript" (`[uuid].vue:742-753`, shown at `reviewed`) | Email (`:58-70`) plus in-app (`:72-82`) | Reviewers (`:84`); audit (`:86`) |
| `declined` (notice) | `send-decline-notice.post.ts:43` | `journal:send_decline_notice` (ME, CDE, admin), from `ready_for_managing_editor_notice` only (`:34-37`) | "Send decline notice" (`[uuid].vue:675-686`) | Email (`:64-73`) plus in-app (`:75-85`) | Reviewers (`:87`); audit `notice_sent` (`:89`) |
| `changes_requested` | `request-revisions.post.ts:52` | `journal:request_revisions` (EiC, ME, CDE, AE, admin: `permissions.ts:30,64,77,89,132`), from `in-progress`, `under_peer_review`, `ready_for_managing_editor_notice` or `reviewed` (`:33-41`) | "Request revisions" (`[uuid].vue:690-702` and `:725-737`) | Email (`:68-79`) plus in-app "Revisions requested" (`:82-91`) | Audit (`:93`). A reviewer's "suggest changes" does NOT move status (`reviewer/journals/request-change.post.ts:109-116`); it only notifies editors (`:121`) |
| `pending` | `author/submissions/[id]/revision.post.ts:66` | Author (own), only from `changes_requested` (`:42-46`) | "Submit a revision" form (`app/pages/author/submissions/[id].vue:377-382`, POST at `:169`) | In-app "Revision uploaded" to the author (`revision.post.ts:101-110`) | Editors get in-app plus email (`:112`, `editorNotifications.ts:191-226`); review round +1 (`:76`); audit (`:114`) |
| `in-progress` (from revision) | `author/submissions/[id]/author-update.post.ts:65` | Author (own). No status check (`:25-32`) | "Submit changes" (`[id].vue:345`, POST at `:204`) | none | Editors notified (`:72`) |
| `approved` stays; `copyEditStatus` becomes `ready_for_publication` | `approve-for-publication.post.ts:43` | `journal:publish` (EiC, CDE, admin: `permissions.ts:38,62,126`), from `approved` or `approved_with_comment` (`:30-34`) | "Approve for publication" (`[uuid].vue:598-619`) | Deliberately none (`:48-53`) | Audit (`:55`) |
| `published` | `mark-published.post.ts:41` | `journal:publish`, from `approved`/`approved_with_comment` (`:24-26`) and only if `copyEditStatus` is `ready_for_publication` (`:33-36`) | "Mark Published" (`app/pages/copy-desk/index.vue:41-49`, POST at `:25`) | `notifyAuthorOfManuscriptStatus` (`mark-published.post.ts:47`) | Audit (`:49`) |
| `desk_review` | never written (comment at `manuscriptStatus.ts:72`: "legacy") | none | none | none | none |

### 1.2 Reviewer-side status (not manuscript status)

Reviewer assignment statuses are enforced with `assertReviewerStatus` (`journalWorkflow.ts:~232` onward, in the same file's last function).

| Step | Route | Guard | Notifications |
|---|---|---|---|
| Invite | `editor/journals/[uuid]/assign-reviewers.post.ts:19` (`reviewer:assign`: ME, CDE, admin only) | Manuscript at `in-progress`, `under_peer_review` or `reviewed` (`:37-41`) | In-app invite with accept and decline links (`:52-64`), email (`:66-76`), author "Reviewers assigned" (`:84-93`) |
| Accept | `reviewer/journals/accept.post.ts:37` (needs `pending`). GET `accept.get.ts` only redirects to the confirm page (`:25-40`) | `pending` | Editors notified (`:48`) |
| Decline | `decline.post.ts:30` or `decline-with-comment.post.ts:53` | `pending` or `in-progress` | Editors notified (`decline.post.ts:44`) and status re-synced (`:43`) |
| Submit review | `submit-review.post.ts:38` (`review:submit`) | `in-progress` | Editors notified when all are complete (`:68-70`) |
| Request extension / approve | `reviewer/journals/[uuid]/request-extension.post.ts:47` / `editor/journals/[uuid]/approve-extension.post.ts:22` | | Editors notified / reviewer notified and emailed (`approve-extension.post.ts:74-86`) |
| Deadline reminders | `server/api/cron/reviewer-deadline-reminders.get.ts`, scheduled daily 08:00 (`vercel.json`) | | not read in detail |

### 1.3 The path as built (happy path and loops)

```
author submits -> in-progress
  -> ME/CDE assign reviewers -> (reviewers accept) -> under_peer_review (1+ review done)
  -> 2 matching accept/reject reviews  => auto approved / declined (no editor)
  -> 3 completed reviews               => ready_for_managing_editor_notice
       -> ME/CDE "Send approval notice" => approved(_with_comment)
       -> ME/CDE "Send decline notice"  => declined
       -> anyone with request_revisions => changes_requested
  -> all reviewers responded but <3 completed => reviewed
       -> EiC/CDE/admin Approve (always 409, see D2) / Decline / Request revisions
approved -> EiC/CDE/admin "Approve for publication" (copyEditStatus) -> CDE "Mark Published" -> published
changes_requested -> author "Submit a revision" -> pending (round +1) -> STUCK (see D1)
```

---

## 2. Per role: landing page and every control

### 2.1 Where each role lands

Landing is resolved by `resolveWorkspacePath` (`app/utils/workspace.ts:26-49`). The first match wins in this order:

| Roles held | Landing | Layout |
|---|---|---|
| admin | `/admin` (`workspace.ts:27`) | admin |
| copy_desk_editor | `/copy-desk` (`:31`) | copy-desk |
| editor_in_chief or managing_editor | `/editor` (`:35`) | editor |
| associate_editor or external_reviewer | `/reviewer` (`:39`) | reviewer |
| author | `/author`, or `/author/interests` if no interests (`:43-47`) | author |
| none | `/` | public |

The guest-only middleware does the redirect (`app/middleware/guest.ts`). The login page honours a `?redirect=` path that starts with `/` (`app/pages/auth/login.vue:55-56`). Multi-role users get only the highest-precedence workspace. Review-policy gate: `/author/submissions` and `/reviewer` need an accepted policy, otherwise redirect to `/review-policy` (`app/middleware/auth.ts`, the `requiresPolicyAcceptance` list).

Registration creates only the `author` role (`auth.ts:124-139`).

### 2.2 Editor workspace (EiC, ME): `app/layouts/editor.vue`

- Dashboard `/editor` (`app/pages/editor/index.vue`): summary cards and call-to-action buttons. Ready for notice (`:117-128`, senior roles only), approved (`:134-145`, needs `journal:publish`), copy desk (`:151-162`, needs `journal:copy_edit`), pending approval (`:168-179`, needs `journal:approve`), in progress (`:185-196`, needs `reviewer:assign`).
- Sidebar tabs (`editor.vue` lines 184-325): Pending Review (`/editor/submissions`, lists `pending`), Under Peer Review, In Progress, Reviewed (`/editor/reviews`), Ready for Notice (shown to EiC/ME only, `:15-18`), Approved, Published, Revision Requested, Declined, Copy Desk (`/copy-desk`, `:319`).
- Also links to Editorial board and Users (`:340,354`, gated by permission at `:20-28`), Notifications and preferences (`:395,404`), Settings (`:416`).
- Manuscript page `/editor/journals/[uuid]` (`app/pages/editor/journals/[uuid].vue`):
  - "Ping" menu (`:417`; shows if `ping:send`).
  - Assign reviewers (`:550`; needs `reviewer:assign`; ME only of EiC/ME).
  - Approve for publication (`:616`), shown at approved status.
  - Approve 7-day extension (`:643`).
  - Send approval notice (`:670`) and Send decline notice (`:684`), at ready_for_managing_editor_notice.
  - Request revisions (`:700`, `:735`).
  - Approve manuscript (`:718`) and Decline manuscript (`:751`), at reviewed.
  - Accept or decline individual reviewer suggestions at `:980-989` (not traced).
  - Link to version compare (`:991`).
- Per-role effect of the permission split (`shared/constants/permissions.ts:56-81`):
  - EiC has approve, reject, publish and request_revisions, but NOT `reviewer:assign`, `send_approval_notice` or `send_decline_notice`. At `ready_for_managing_editor_notice` an EiC sees only "Request revisions" (the two notice forms are gated at `[uuid].vue:660,675`).
  - ME has assign, both notices and request_revisions, but NOT approve, reject or publish. So an ME cannot do "Approve for publication".

### 2.3 Copy desk editor: `app/layouts/copy-desk.vue`

- Lands on `/copy-desk` (`app/pages/copy-desk/index.vue`, `requiredRoles` = `COPY_DESK_ROLES` at `:8`): queue of manuscripts with `copyEditStatus=ready_for_publication` (`server/api/editor/journals/copy-desk.get.ts`). One button per row: "Mark Published" (`:41-49`).
- Sidebar links only (`copy-desk.vue:122,144,158,172,186`): Copy Desk Queue, Ping Users (`/copy-desk/users`), Editorial board, Users, Settings. There is NO link to the editor queues (new submissions, in progress). CDE reaches `/editor/journals/[uuid]` only from the copy-desk queue (detail-path-prefix at `copy-desk/index.vue:~50`) or from a notification link.
- Ping Users (`app/pages/copy-desk/users.vue:73` posts to `server/api/copy-desk/ping.post.ts`): preset or custom message, 4-hour cooldown per sender and target (`ping.post.ts:14,43-66`).
- Users and Editorial board pages are also open to this role (`app/pages/admin/users.vue:7`, `editorial-board.vue:8`, `admin/users/[id].vue:7`), backed by `user:create/update/delete` and `editorial_board:manage` (`permissions.ts:141-143,140`).
- Seed grants CDE: approve, reject, publish, assign reviewers, both notices, request revisions, ping, users and board (`permissions.ts:119-145`).

### 2.4 Reviewer workspace (associate_editor, external_reviewer): `app/layouts/reviewer.vue`

- Dashboard `/reviewer` (`app/pages/reviewer/index.vue`; data from `/api/reviewer/dashboard/summary`, `:33`). Buttons: Pending (`:169`), Notifications (`:172`), Settings (`:175`).
- Sidebar tabs (`reviewer.vue:110-288`): Pending, In Progress, Reviewed, Approved, Declined (manuscripts the reviewer declined), Declined invitations, Notifications and preferences, Settings.
- Invitation confirm `/reviewer/invitations/respond` (`respond.vue:27`): "Accept invitation" or "Decline invitation".
- Review page `/reviewer/journals/[uuid]/review` (`review.vue`): Accept (`:196`) / Decline (`:217`) / Decline with comment (`:238`); suggest changes (`:286`); request deadline extension (`:321`); submit review form (`:341`, fields at `:471-522` including "Confidential comments to editor").
- Associate editors additionally hold `request_revisions` (`permissions.ts:89`), but the editor pages require `EDITOR_ROLES` (`[uuid].vue` `definePageMeta`), so an AE cannot reach them. The endpoint itself is reachable by API only.

### 2.5 Author workspace: `app/layouts/author.vue`

- Lands on `/author` (or `/author/interests` first). Nav: Dashboard, My submissions, Settings, "Submit" (`author.vue:63-113,143-167`).
- Dashboard buttons (`app/pages/author/index.vue`): review-policy accept (`:79`), spotlight submission links (`:216,219`), Submit / My submissions / Browse journals cards (`:316,329,342`).
- Submit manuscript (`submit.vue`): preview (`:490`), review-policy modal Accept/Decline (`:687-688`), submit (`:365`). Country must be African (`index.post.ts:46`).
- My submissions list and detail (`app/pages/author/submissions/index.vue:151,160`, `[id].vue`): download (`:249`), "Submit changes" for reviewer/editor field suggestions (`:345`), "Submit a revision" form shown at `changes_requested`, `revision_requested` or `pending` (`:218-220,377`), version history (`:445,483`).
- Interests `/author/interests` (`interests.vue:115`).

### 2.6 Admin workspace: `app/layouts/admin.vue`

- Dashboard `/admin` (`app/pages/admin/index.vue`): send test email (`:227`), links to Audit dashboard, Users, Roles, Permissions, Categories (`:231-243`).
- Sidebar (`admin.vue:100-330`): Dashboard, Categories (3 levels), Editorial board, Journals (`/admin/journals`), Audit (dashboard and log, with export and clean-up at `audit/index.vue:106,185`), Roles and Permissions (admin only: `roles.vue:7`, `permissions.vue:6`), Users, Notifications and preferences, Settings, Mail (`/mail`, dev outbox).
- Admin also holds every permission (`permissions.ts:54`) and `*:manage` bypasses all checks (`server/utils/permissions.ts:52-55`), and is in `EDITOR_ROLES`, so admin can use `/editor/journals/[uuid]` actions. Admin cannot open `/copy-desk` (`COPY_DESK_ROLES` excludes admin, `roles.ts:21`).
- Journals admin: tabs overview, versions, comments, audit and "deactivate" (`admin/journals/[id].vue:260-284,430`).
- Users admin: create user with role selection (`admin/users.vue:15-24,163`), role assign and remove (`users/[id]/roles.post.ts`, `roles/[roleId].delete.ts`).
- Role permissions: sync add/remove through one save (`roles/[id].vue:46` to `server/api/roles/[id]/permissions.post.ts:18-43`).

---

## 3. Spec section 4.2.1 checklist

Source: `academic-journal-spec.md:252-293` ("Decisions from the owners' meeting"). 20 bullets, scored as 22 checks.

| # | Item | Verdict | Evidence |
|---|---|---|---|
| W1 | New submission goes to ME, EiC and CDE at the same time | Partial | Notification and email go to every `EDITOR_ROLES` user (`index.post.ts:160-191,199`), and all four roles may open `/editor/journals/[uuid]` (`[uuid].vue` `requiredRoles`). But the CDE sidebar has no link to the submission queues (`copy-desk.vue:122-186`); CDE can only open the manuscript from the notification link. |
| W2 | ME assigns reviewers; CDE can too (backup) | Partial | Both hold `reviewer:assign` (`permissions.ts:74,128`); EiC does not. The CDE has no queue to find the manuscript (see W1), and the UI disables assignment at 3 reviewers even when one declined (`[uuid].vue:62,70-71`, D3). |
| W3 | At least two approvals before publication | Partial | Quorum is 3 (`journalWorkflow.ts:23`); the manual approve path requires 3 completed reviews (`editorDecision.ts:64-69`). Two matching accept reviews do auto-approve (`journalWorkflow.ts:105-119,302-308`), and two matching rejects auto-decline. Two minor-revision reviews wait for the 3rd (`:97-100`). A split such as 1 accept, 1 reject, 1 decline reaches `reviewed`, where Approve always fails (D2). |
| W4a | CDE publishes approved manuscripts | Done | `mark-published.post.ts:12,41`; button `copy-desk/index.vue:41-49`. Requires the editor hand-off first (`:33-36`). |
| W4b | Nothing appears publicly until published | Missing | `PUBLIC_MANUSCRIPT_STATUSES` includes `approved` and `approved_with_comment` (`manuscriptStatus.ts:51-55`). Public list uses it (`journalQuery.ts:26-29`), the detail visibility check uses it (`journal-visibility.ts:14-19`), as do facets (`journals/facets.get.ts:4`). So approved manuscripts are public before `published`. |
| W5 | Editors can ping colleagues about waiting manuscripts | Done | Two implementations. (a) `server/api/copy-desk/ping.post.ts` with UI `app/pages/copy-desk/users.vue:73`. (b) `server/api/editor/journals/[uuid]/ping.post.ts` and `ping-templates.get.ts`, UI `app/components/editor/PingMenu.vue:34,56` mounted at `[uuid].vue:417`. Granted to EiC, ME, CDE, admin only (`permissions.ts:66,79,138`). Template set in `shared/constants/pingTemplates.ts`. The lead "ping only under copy-desk" is wrong. |
| W6 | Admin can grant and revoke permissions on roles | Done | `roles/[id].vue:46` posts the full list; server adds and removes (`permissions.post.ts:18-43`), admin only (`:10`). Caveat: the seed removes permissions from system roles that are not in code on each run (`server/db/seeds/system.ts:117-128`), so admin edits to system roles can be undone on re-seed. |
| U1a | Admin creates users and assigns roles | Done | `users/index.post.ts:12,44`; `users/[id]/roles.post.ts:13`; form `admin/users.vue:15-24,163`. |
| U1b | Admin sets passwords | Partial | Password set only at creation (`users/index.post.ts:15,69`). No endpoint for resetting another user's password found (`users/[id].patch.ts` only redacts the hash, `:63-65`). |
| U2 | CDE can also set passwords (backup) | Missing | No `set-user-passwords` permission in `permissionDefinitions` (`permissions.ts:20-47`); CDE only has create, update, delete users (`:141-143`). The spec role table lists `set-user-passwords (backup)` in the CDE row (`academic-journal-spec.md`, Seeded System Roles table). |
| U3 | Registration asks name, username, email, country, institution and role | Partial | All except role (`app/pages/auth/register.vue:15-19`; `sign-up.post.ts:40-44`); role is forced to `author` (`auth.ts:124-139`). |
| U4 | Book review editor is a separate role | Missing | `roleKeys` has 7 roles, no `book_review_editor` (`roles.ts:1-9`). The string "book review" appears only in the editorial-board schema and page (`server/db/schema/editorialBoard.ts`, `app/pages/admin/editorial-board.vue`), not as a login role. |
| P1 | Biography and publications max 500 words | Done | `shared/validation/users.ts:29-30,37-38`; counters `SettingsForm.vue:31-32,51-52`. |
| P2 | Degree: primary only, from a list | Missing | Free-text input (`SettingsForm.vue:635-640`; `UInput` is the only input type in the 624-650 block); schema is a free string up to 120 characters (`users.ts:41`). |
| P3 | Specialization from a list, at most 10 words | Partial | The 10-word limit is enforced (`users.ts:33-34`) but it is free text, not a list (`SettingsForm.vue:624-631`). |
| P4 | Research interests stay as is | Done | `app/pages/author/interests.vue`, `server/api/author/interests.*`. |
| P5 | Profile form layout improved | Not verifiable | Subjective; no evidence in code either way. |
| S1 | Journal filter shows active journals; disabled ones greyed out | Partial | Facets count only `isActive` rows (`journals/facets.get.ts:22`). Greying exists only for facet options with zero results (`JournalFiltersPanel.vue:39,139`), not for disabled journals. Disabled journals are simply hidden by `isPubliclyVisibleJournal` (`journal-visibility.ts:15`). |
| S2 | Country filter becomes a regional list; Africa kept apart | Partial | `/api/countries` returns regions with countries and supports `scope=africa` (`countries.get.ts:6-18`). The public filter flattens regions into one country list (`app/pages/journals/index.vue:35-41`). |
| S3 | Country on registration is the author's location | Done | Stored on the user (`sign-up.post.ts:43`). The manuscript has its own country, which must be African (`index.post.ts:46`). |
| S4 | Published articles do not show the managing editor's name | Done (by absence) | No managing-editor name field on `journals` (`schema/journals.ts:88-89` has only notice JSON and timestamp); public projection strips editorial metadata (`journal-visibility.ts:41-45`). Not traced into the public page template. |
| S5 | Copyright notice appears during submission | Missing | No "copyright" text in `app/pages/author/submit.vue`; only a licence selector (`:138-139,560`) and review-policy checkbox (`:581-587`). Other "copyright" hits are page footers. |

Open follow-ups (list at spec lines 285-290), not scored above:
- Database mismatch on live: not found in code; ops item.
- EiC account settings re-check: not found.
- "No permission granted" on CDE link: still plausible. EiC, ME and admin see a "Copy Desk" sidebar link (`editor.vue:319`) that leads to a page only `copy_desk_editor` may open (`copy-desk/index.vue:8`; `roles.ts:21`), which redirects them to `/?accessDenied=1` (`app/middleware/role.ts`).
- Demonstration videos: Playwright specs exist in `e2e/flows/` and untracked `e2e/capture/`; no videos found.

**Score: 22 checks from the 20 bullets (two bullets split in two). Done 8 (W4a, W5, W6, U1a, P1, P4, S3, S4). Partial 8 (W1, W2, W3, U1b, U3, P3, S1, S2). Missing 5 (W4b, U2, U4, P2, S5). Not verifiable 1 (P5).**

---

## 4. Dead ends

### 4.1 Statuses and transitions

- **D1. `pending` after a revision cannot be moved by any role (high).**
  - `revision.post.ts:66` sets `pending` and opens a new review round (`:76`).
  - The editor-side routes reject it: assign-reviewers allows only in-progress, under peer review or reviewed (`assign-reviewers.post.ts:37-41`); request-revisions needs in-progress, under peer review, ready for notice or reviewed (`request-revisions.post.ts:33-41`); approve and decline need reviewed or ready for notice (`approve.post.ts:35`, `decline.post.ts:34-37`).
  - The manuscript page then shows "Editorial decisions unlock after peer review is complete" (`[uuid].vue:756-760`).
  - The only writer to `in-progress` is `author-update.post.ts:65`, which needs every change-request entry to be resolved (`:63`). But `request-revisions.post.ts:47-48` always pushes an entry with no `field` and no `status`. `author-update` skips entries with no `field` (`:41-43`), and such an entry is never `resolved`, so `allResolved` stays false.
  - Conclusion by code reading: a resubmitted manuscript sits in `pending` indefinitely. `ALLOWED_MANUSCRIPT_TRANSITIONS[pending]` allows `in-progress` and `declined` (`manuscriptStatus.ts:73-76`), but no route performs either. The e2e file `e2e/flows/j-revision-cycle.spec.ts` has no `pending` or assign step (grep found none). Not run.
- **D2. "Approve manuscript" at `reviewed` always fails (high).** `reviewed` is only computed when fewer than 3 reviews are completed (`journalWorkflow.ts:227-241`); `approveManuscript` throws 409 unless 3 are completed (`editorDecision.ts:64-69`). The button is shown at `reviewed` (`[uuid].vue:707-720`). Decline and Request revisions still work from `reviewed`. The only way out to `approved` from there is to recruit more reviewers (D3) and reach 3, or 2 matching accepts via auto-consensus.
- **D3. Replacement reviewer blocked in the UI (high).** `canAssignReviewersNow` requires `reviewers.length < 3` (`[uuid].vue:60-63`). `reviewers` is the whole current round including declined rows (`submissions.ts:114-125`). The tooltip says "Maximum of 3 reviewers already assigned" (`:70-71`), while the alert says to assign a replacement (`:592-594`). The server has no cap (`assign-reviewers.post.ts` has none), so the block is UI-only.
- **D4. Terminal and one-way statuses.**
  - `published` and `declined` have no outgoing transitions (`manuscriptStatus.ts:~121-122`). By design; no author appeal or reinstate route exists.
  - `approved` and `approved_with_comment` leave only via `published`. The path requires an editor with `journal:publish` to press "Approve for publication", then the CDE to press "Mark Published". ME cannot do the first step (`permissions.ts:69-81`). If no EiC, CDE or admin acts, the manuscript stays public as `approved` (W4b).
- **D5. `author-update.post.ts` has no status or transition guard.** It sets `in-progress` for any of the author's manuscripts whose change-request entries are all resolved (`:63-66`), including approved or published ones, and bypasses `canTransitionManuscriptStatus`. Security-sensitive path (S6 applies; flagged only, not fixed).
- **D6. Statuses nobody writes.** `desk_review` (legacy, `manuscriptStatus.ts:72`) and the `isDraft` state are never set by the current flow. The author page still checks the string `revision_requested` (`[id].vue:219`), which is not a real status.
- **D7. Reviewer-unreachable states.** A reviewer who has declined cannot suggest changes or submit. Re-invite resets the row (`assign-reviewers.post.ts:115-135`), but only if D3 does not disable the button.

### 4.2 Buttons and links with no working outcome

- Editor sidebar "Copy Desk" (`editor.vue:319`) and the dashboard "Copy Desk" call to action (`editor/index.vue:162`) for roles other than CDE lead to a page they cannot open (see Open follow-ups above).
- Sidebar "Ready for Notice" is hidden for CDE and admin (`editor.vue:15-18`), though both can send notices.
- "Approve manuscript" (D2).
- Assign reviewers when 3 rows exist (D3).
- Handlers present but not gated to the path they claim: none other found.

### 4.3 API routes with no caller in `app/` or `shared/`

Searched by URL pattern across `app/` and `shared/`.

| Route | Verdict |
|---|---|
| `DELETE /api/roles/[id]/permissions/[permId]` | No page calls it (the UI uses the sync POST, `roles/[id].vue:46`). |
| `GET /api/regions` | No caller found. |
| `POST /api/admin/files/cleanup` | No page calls it. The cron variant `GET /api/cron/cleanup-files` is scheduled in `vercel.json`. |
| `GET /api/cron/reviewer-deadline-reminders`, `GET /api/cron/cleanup-files` | Called by the Vercel schedule, not by pages (expected). |
| `GET /api/dev/mail/[id]` | Not called by `app/pages/mail/index.vue` (it fetches the list only, `:24`). |
| `GET /api/doc-preview/[uuid]/file` and `.../versions/[versionId]/file` | Not called from pages; the preview payload hands the URL to the client (`doc-preview/[uuid].get.ts:88`, `[versionId].get.ts:99`). Used indirectly. |
| `GET /api/reviewer/journals/accept` and `decline` (GET) | Used by emailed links, which then redirect to the confirm page (`accept.get.ts:25-40`). |
| Editor `reviewer` routes `request-revisions` for associate editors | Permission granted (`permissions.ts:89`) but no AE page reaches it (see 2.4). |

No other route in `server/api/` was found without a caller. The pattern check is loose (a prefix match can hide an unused route), so this list is a lower bound.

### 4.4 Other observations touching S6 (reported, not changed)

- `POST /api/users/[id]/roles` is guarded by `user:update` (`roles.post.ts:13`), which the CDE holds (`permissions.ts:142`). I did not find a check that stops a CDE assigning the `admin` role. Not tested. Needs a decision.
- `reviewer/journals/accept.get.ts` returns a 403 for another user's token (`:31-33`); fine.

