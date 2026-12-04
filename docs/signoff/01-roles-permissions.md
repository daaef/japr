# Sign-off 01: Roles and permissions audit

**Headline:** Two of the nine roles do not exist in code, the copy desk editor can make anyone (including themselves) an administrator, and most page and server checks use role names rather than the permissions the admin is supposed to control.

Audit date: 2026-12-04, branch `main` at 743279d. Read-only. Nothing was run against a database; findings come from reading code.

Terms used:
- **Permission**: a named right such as `publish-manuscript`, stored as `resource:action` (for example `journal:publish`).
- **Role-name check**: code that asks "is this user called `admin`?" instead of "does this user have the right?". Role-name checks ignore what the admin grants or revokes in the Roles screen.
- **[S6]**: security finding; needs the owner's yes and a second reviewer before any fix.

Sources: spec `academic-journal-spec.md:175-283` (4.2 and 4.2.1), seed `server/db/seeds/system.ts` which takes roles from `shared/constants/permissions.ts:49-146` and `shared/constants/roles.ts:1-9`.

---

## 1. Findings, ranked

### Blocker

**B1 [S6] Copy desk editor can grant themselves (or anyone) the admin role.**
- CDE holds `create-users`, `edit-users`, `delete-users` (`shared/constants/permissions.ts:141-143`).
- `POST /api/users/:id/roles` only checks `user:update` and inserts any `roleId`, with no restriction on `admin` or on self-assignment (`server/api/users/[id]/roles.post.ts:13,21-24`).
- `POST /api/users` accepts arbitrary `roleIds` under `user:create` (`server/api/users/index.post.ts:12,44-47`).
- `DELETE /api/users/:id` under `user:delete` has no guard against removing the admin (`server/api/users/[id].delete.ts:8`).
- The spec gives CDE only `set-user-passwords (backup)` (`academic-journal-spec.md:213`, `:271`), not create/edit/delete users.
- Effect: one copy desk account can take over the whole platform.

**B2 `book_review_editor` role does not exist.** Spec adds it (`academic-journal-spec.md:214,217,274`). Not found in `shared/constants/roles.ts:1-9`, `shared/constants/permissions.ts:49-146`, or the seed. Its permissions are also "to be defined" in the spec (`:214`), so the owners must decide them before this can be built.

### Major

**M1 [S6] CDE has more rights than the spec gives.** The seed adds `final-approve-manuscript`, `final-reject-manuscript`, `send-approval-notice`, `send-decline-notice`, `request-revisions`, `manage-editorial-board` (`shared/constants/permissions.ts:124-140`). The spec lists none of these for CDE (`academic-journal-spec.md:213`). Because approve and reject are final decisions, this also weakens the "at least two approvals" rule (`:261`). Two-approval enforcement was not checked.

**M2 [S6] Most pages and API routes check role names, so revoking a permission in the Roles screen does nothing.** The spec says admin grants and revokes permissions on roles (`academic-journal-spec.md:264`). But:
- every protected page uses `requiredRoles` (role names) through `app/middleware/role.ts:4,19`;
- `requireAdmin`, `requireEditor`, `requireReviewer` and `requireAuthor` are role-name checks (`server/utils/permissions.ts:103-143`) and guard about 80 routes (see section 3);
- inline role-name checks exist in `server/api/categories/index.get.ts:12`, `server/api/doc-preview/[uuid].get.ts:51`, `server/api/journals/[id]/download.get.ts:39`, `server/api/users/[id]/settings.patch.ts:125`.

**M3 These seeded permissions are never checked on the server:** `copy-edit-manuscript`, `final-edit-manuscript`, `prepare-for-publication`, `manage-review-process`, `coordinate-reviews`, `upload-revision`, `read-notifications`. A grep for `requirePermission` and `checkUserPermission` found no matching resource:action. The revision upload uses `requireAuthor` instead of `upload-revision` (`server/api/author/submissions/[id]/revision.post.ts:26`).

**M4 Spec permissions that are missing from the code:** `assign-associate-editors`, `set-user-passwords` and `ping-editors` were not found in `shared/constants/permissions.ts:20-47`. The code uses `assign-reviewers` (described as "reviewers and associate editors", `:28`) and `send-ping` (`:45`) in their place. The owners need to confirm that these substitutes are what they meant.

**M5 The editor-in-chief cannot assign anyone.** The spec gives EiC `assign-associate-editors` (`academic-journal-spec.md:207,228`). The seeded EiC has no `assign-reviewers` (`shared/constants/permissions.ts:60-67`), so `POST /api/editor/journals/:uuid/assign-reviewers` returns 403 for EiC (`server/api/editor/journals/[uuid]/assign-reviewers.post.ts:19`).

**M6 The page check and the server check for user management do not match.** The `/admin/users` and `/admin/users/:id` pages allow the role names `['admin','copy_desk_editor']` (`app/pages/admin/users.vue:7`, `app/pages/admin/users/[id].vue:7`). Their APIs check permissions (`server/api/users/index.get.ts:7`, `server/api/users/[id].get.ts:7`). The menus check permissions (`app/layouts/editor.vue:26-29`, `app/layouts/admin.vue:50-52`, `app/layouts/copy-desk.vue:14-17`). If user permissions are granted to another role, the menu link appears but the page refuses entry. If they are revoked from CDE, the page opens but its data calls fail. `/admin/editorial-board` has the same problem (`app/pages/admin/editorial-board.vue:8` uses role names; the API uses `editorial_board:manage` at `server/api/editorial-board/index.post.ts:9`).

**M7 [S6] Weak default passwords.** Seven default accounts use the password `password` (`server/db/seeds/system.ts:22-28`) and are created in a loop with no environment check (`server/db/seeds/system.ts:265`). Whether `scripts/seed.ts` runs against production was not checked.

### Minor

**m1 Menus check a permission that never exists.** The menus look for `user:edit` (`app/layouts/editor.vue:28`, `app/layouts/admin.vue:51`, `app/layouts/copy-desk.vue:16`), but the action is stored as `update` (`shared/constants/permissions.ts:23`). Hidden today only because the same check also accepts `user:create`.

**m2 `platform_admin` is not a role.** It is only the username of the bootstrap admin account, which gets the `admin` role (`server/db/seeds/system.ts:325,349-352`). In the matrix it equals admin.

**m3 Spec and seed disagree on who uses the copy desk staff list.** `/copy-desk/users` allows the role `copy_desk_editor` only (`app/pages/copy-desk/users.vue:9`). Its API allows anyone with `ping:send`, which includes EiC and ME (`server/api/copy-desk/users.get.ts:7`).

**m4 The spec contradicts itself on associate editors.** The spec matrix gives AE `assign-reviewers` (`academic-journal-spec.md:229`), but the AE role row (`:210`) and the seed (`shared/constants/permissions.ts:86-93`) do not. The owners need to say which is right.

**m5 `copy-desk-redirect` middleware does nothing** (`app/middleware/copy-desk-redirect.ts:4`), yet it is still attached to `app/pages/editor/index.vue:6`.

---

## 2. Role x permission matrix (spec vs seed)

Cell legend: `S` = spec only, `D` = seed only, `SD` = both, blank = neither. Spec = 4.2 table and matrix with 4.2.1 overrides (DE merged into CDE, ME assigns reviewers, CDE publishes). Seed = `shared/constants/permissions.ts:49-146`. Admin holds every permission through `superadmin` (`:21,54`). platform_admin = admin (m2). book_review_editor: role not found in the seed, and the spec says "to be defined".

| Permission | admin/platform_admin | EiC | ME | AE | ER | Author | CDE | BRE |
|---|---|---|---|---|---|---|---|---|
| create-users | SD | | | | | | D | |
| edit-users | SD | | | | | | D | |
| delete-users | SD | | | | | | D | |
| set-user-passwords | S (not in code) | | | | | | S (not in code) | |
| submit-manuscript | D | | | | | SD | | |
| edit-own-manuscript | D | | | | | SD | | |
| upload-revision | D | | | | | SD | | |
| assign-associate-editors | S (not in code) | S (not in code) | S (not in code) | | | | | |
| assign-reviewers | D | | SD | S | | | SD | |
| manage-review-process | D | | | SD | | | S | |
| request-revisions | D | D | D | SD | | | D | |
| coordinate-reviews | D | | | SD | | | S | |
| review-manuscript | D | | | SD | SD | | | |
| provide-feedback | D | | | SD | SD | | | |
| send-approval-notice | D | | SD | | | | D | |
| send-decline-notice | D | | SD | | | | D | |
| final-approve-manuscript | SD | SD | | | | | D | |
| final-reject-manuscript | SD | SD | | | | | D | |
| publish-manuscript | SD | SD | | | | | SD | |
| copy-edit-manuscript | D | | | | | | SD | |
| final-edit-manuscript | D | | | | | | SD | |
| prepare-for-publication | D | | | | | | SD | |
| ping-editors / send-ping | D | D | D | | | | SD | |
| manage-editorial-board | D | | | | | | D | |
| read-public-journals | D | D | D | D | D | D | D | |
| read-notifications | D | | | | | D | | |
| read-categories | D | | | | | D | | |
| superadmin | D | | | | | | | |

---

## 3. Pages (`app/pages/**`): what protects each one

Page guards: `auth` (`app/middleware/auth.ts:6`) means logged in. `role` (`app/middleware/role.ts:19`) means one of the role names in `requiredRoles`. The role lists come from `shared/constants/roles.ts:18-22`: ADMIN = admin; AUTHOR = author, admin; EDITOR = admin, EiC, ME, CDE; COPY_DESK = CDE; REVIEWER = admin, AE, ER. All of these are role-name checks.

| Page(s) | Guard (file:line) |
|---|---|
| admin/audit/[id], admin/audit/dashboard | auth+role ADMIN (`:6-7`) |
| admin/audit/index | auth+role ADMIN (`:7-8`) |
| admin/categories, dev-mail, journals, notifications/index, notifications/preferences, permissions, roles/[id], settings | auth+role ADMIN (`:5-6`) |
| admin/index | auth+role ADMIN (`:8-9`) |
| admin/journals/[id] | auth+role ADMIN (`:9-10`) |
| admin/roles | auth+role ADMIN (`:6-7`) |
| admin/editorial-board | auth+role admin,CDE (`:5,8`) |
| admin/users, admin/users/[id] | auth+role admin,CDE (`:6-7`) |
| auth/activate, forgot-password, register, reset-password | guest (`:9`/`:10`) |
| auth/login | guest (`:11`) |
| auth/success-* (3 pages) | guest (`:4`) |
| author.vue (parent) | author-onboarding (`:4`), which is not an access check |
| author/index, interests, notifications/*, settings, submissions/[id] | auth+role AUTHOR (`:5-7`) |
| author/submissions/index | auth+role AUTHOR (`:17-18`) |
| author/submit | auth+role AUTHOR (`:11-12`) |
| copy-desk/index | auth+role COPY_DESK (`:7-8`) |
| copy-desk/settings | auth+role COPY_DESK (`:6-7`) |
| copy-desk/users | auth+role COPY_DESK (`:8-9`) |
| editor/* (13 pages) | auth+role EDITOR (`:5-6`; journals/[uuid] `:29-30`; index and copy-desk `:6-7`) |
| notifications/index, notifications/preferences | auth + role-layout (`:3`, `:8`) |
| review-policy | auth (`:4`) |
| reviewer/* (12 pages) | auth+role REVIEWER (`:5-6`; index `:6-7`; journals/[uuid]/review `:7-8`) |
| reviewer/invitations/respond | auth only (`:5`) |
| admin.vue, author.vue, editor.vue, reviewer.vue (parent layouts) | none on the parent; the child pages carry the guard |
| contact, editorial/index, index, journals, journals/index, journals/[slug], journals/[slug]/versions/*, privacy, terms | NONE (public pages) |
| mail/index | NONE on the page (`:12-14`); its API is gated by `assertMailViewerAccess` (`server/utils/devMail.ts:21-29`) |

Not checked: whether `journals/[slug]/versions/*` should be public. Their APIs require a login plus `assertVersionAccess` (`server/api/journals/[id]/versions/index.get.ts:13`).

---

## 4. API routes (`server/api/**`): what protects each one

Global: `server/middleware/auth.ts:70-77` requires a session for every `/api/*` path except the public list at `:32-68`. Role-name helpers: `server/utils/permissions.ts:129-143`. Permission check: `requirePermission`, `:84-101`.

**requireAdmin (role name `admin`)**, check at line 7-20 of each file: admin/audit/[id] `:7`, audit/cleanup `:14`, audit/export `:20`, audit/index `:20`, audit/stats `:11`, admin/dashboard/summary `:8`, dashboard/test-email `:6`, admin/files/cleanup `:11`, admin/journals/[id] `:14`, categories POST `:10`, categories/[id] DELETE `:8` and PATCH `:11`, categories/[id]/subcategories POST `:10`, subcategories/[id] DELETE `:8` and PATCH `:11`, subcategories/[id]/sub-subcategories POST `:10`, sub-subcategories/[id] DELETE `:8` and PATCH `:11`, journals/[id] DELETE `:7`, permissions GET `:5`, roles GET `:7`, roles POST `:9`, roles/[id] DELETE `:8` and PATCH `:10`, roles/[id]/permissions POST `:10`, roles/[id]/permissions/[permId] DELETE `:7`.

**requireEditor (role names admin, EiC, ME, CDE):** editor/dashboard/summary `:7`, editor/journals/[uuid] GET `:7`, enhanced-review `:7`, regional-assignment `:6`, journals/copy-desk `:13`, approved `:10`, declined, in-progress, pending, published, ready-for-notice, reviewed, revision-requested, under-peer-review (all `:8`).

**requireReviewer (role names admin, AE, ER):** reviewer/dashboard/summary `:9`, reviewer/journals/[uuid]/enhanced-review `:7`, request-extension `:16`, approved, declined, declined-invitations, in-progress, pending, reviewed (all `:10`), decline-with-comment `:19`; request-change `:40` plus `review:feedback` `:41`; submit-review `:14` plus `review:submit` `:15`.

**requireAuthor (role names author, admin):** author/interests GET `:5`, POST `:13`; author/submissions GET `:7`; submissions/[id] GET `:6`; revision POST `:26`.

**requirePermission (permission-based):**
- users GET and POST: `user:create` (`:7`, `:12`)
- users/[id] GET and PATCH: `user:update` (`:7`, `:10`)
- users/[id] DELETE: `user:delete` (`:8`)
- users/[id]/roles POST: `user:update` (`:13`)
- users/[id]/roles/[roleId] DELETE: `user:update` (`:8`)
- editorial-board POST, PATCH, DELETE: `editorial_board:manage` (`:9`, `:10`, `:8`); GET checks the same permission inline (`index.get.ts:17`)
- editor approve: `journal:approve` (`:14`)
- decline: `journal:reject` (`:21`)
- approve-for-publication: `journal:publish` (`:17`)
- mark-published: `journal:publish` (`:12`)
- assign-reviewers: `reviewer:assign` (`:19`)
- approve-extension: `reviewer:assign` (`:22`)
- request-revisions: `journal:request_revisions` (`:20`)
- send-approval-notice (`:14`) and send-decline-notice (`:21`)
- ping and ping-templates: `ping:send` (`:23`, `:10`)
- copy-desk/ping and copy-desk/users: `ping:send` (`:22`, `:7`)
- journals POST: `journal:create` own (`index.post.ts:21`)
- journals/[id] PATCH: owner or `journal:update` (`[id].patch.ts:38-39`)

**Session plus ownership or assignment check in the handler:**
- author-update: owner check `:30`
- feedback: owner check `:17`
- versions/index, [versionId], compare: `assertVersionAccess` (`:13`, `:15`, `:16`)
- versions/revert: `assertVersionWriteAccess` `:15`
- reviewer accept POST and decline POST: invitation tied to the session user (`:26`, `:17`)
- notification-preferences PATCH: self check `:18-24`
- settings PATCH: self or role-name admin `:119-131`
- journals/[id]/download and versions/[versionId]/download: owner, editor role, or assigned reviewer (`download.get.ts:38-51`)
- doc-preview/* (4 routes): `getCurrentUserContext` plus an editor role-name check (`[uuid].get.ts:51`, `file.get.ts:32`, `versions/[versionId].get.ts:64`, `versions/[versionId]/file.get.ts:45`)
- journals/[id] GET and comments GET: `resolveJournalViewerRole` (`:19`, `:21`)
- comments POST: session `:11` plus viewer role `:25`

**Session only (any logged-in user, by design or not checked further):** auth/review-policy/accept `:9`, like `:7`, dislike `:7`, files/preview `:18`, files/upload `:9`, files/upload-token (session inside `onBeforeGenerateToken`, `:29`), notifications/* (9 routes, each scoped to `session.user.id`; the scoping was only spot-checked), reviewer/journals/accept GET `:16`, decline GET `:16`, me GET `:9`.

**Cron:** cron/cleanup-files `:6`, cron/reviewer-deadline-reminders `:5`, both via `assertCronRequest`.

**NONE (public by design per `server/middleware/auth.ts`):** auth/[...all], auth/activate, auth/resend-activation, auth/sign-up (`:32`), contact (`:54`), countries, regions, stats (`:6-11`), journals GET, facets, search (`:13-23`), categories GET (public, but the inactive list is gated to the role name admin at `categories/index.get.ts:12`).

**dev/mail and dev/mail/[id]:** login required (global), plus `assertMailViewerAccess`, which returns 404 in production (`server/utils/devMail.ts:27`). Any logged-in user can read every captured email when the viewer is enabled outside production [S6, Minor].

---

## 5. Mismatch checklist (the four requested categories)

1. **Menu hidden but route open:** CDE's `/copy-desk/users` API is open to EiC and ME through `ping:send` (m3). The user-management APIs are open to anyone granted `user:*` even where the menu or page hides them (M6). Dev mail is open to any logged-in user when enabled (section 4).
2. **Spec says yes, seed says no:** book_review_editor (B2); EiC assign (M5); CDE manage-review-process and coordinate-reviews; AE assign-reviewers (m4); set-user-passwords, ping-editors and assign-associate-editors (M4).
3. **Route checks role name instead of permission:** see M2 and every `requireAdmin`, `requireEditor`, `requireReviewer` and `requireAuthor` route in section 4.
4. **Page and route checks differ:** /admin/users and /admin/editorial-board (M6); /copy-desk/users (m3).

## What is not proven
- Nothing was run. Every finding comes from reading code.
- Two-approval enforcement was not checked.
- Notification route scoping was only spot-checked.
- Whether the seed runs in production was not checked.
