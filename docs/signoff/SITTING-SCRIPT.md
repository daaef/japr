# japr sign-off sitting: the script

**Headline:** 168 numbered steps. Part A checks every page and button for each role using the accounts already on live. Part B follows two new manuscripts from a new author's registration through review, revision and publication. Each step that would show a known finding from reports 01–04 on live is tagged with that finding's id.

How to read a step:
- **Who**: the account that does the step (see the login map below).
- **Do**: what to do on the page.
- **Look for**: what to check on screen, or in the browser's network tab (the list of data the page loads).
- **Pass**: what must be true for the step to pass.
- **Mode**: `auto` means Playwright (the browser robot) can do and check it. `human` means a person has to judge it, for example wording or layout. `auto+human` means the robot does it and a person judges the screenshot (counted as human).
- **Finding**: the id from the reports. 01 = `01-roles-permissions.md` (B1, M1–M7, m1–m5). 02 = `02-journeys.md` (D1–D7, W/U/P/S items). 03 = `03-journals.md` (J§n.n, meaning that report's section n, item n). 04 = `04-ux.md` (UX:page).

If a step tagged with a finding fails, the finding is confirmed on live. If it passes, the finding is not seen on live. Either way, write down what you saw.

Rules for the sitting: live data can be thrown away; never fix anything on live; credentials come from environment variables only; save each screenshot as `docs/signoff/shots/<step id>.png`.

---

## Step counts

| Group | Steps | auto | human |
|---|---|---|---|
| A0 Public visitor (not logged in) | 14 | 10 | 4 |
| A1 Admin | 30 | 25 | 5 |
| A2 Editor-in-chief | 13 | 12 | 1 |
| A3 Managing editor | 12 | 10 | 2 |
| A4 Associate editor (Afe, Nani) | 8 | 7 | 1 |
| A5 External reviewer | 14 | 12 | 2 |
| A6 Author (existing) | 13 | 10 | 3 |
| A7 Copy desk editor | 12 | 11 | 1 |
| A8 Book review editor | 1 | 1 | 0 |
| B1 Admin sets up new people | 9 | 8 | 1 |
| B2 New author registers and submits | 9 | 6 | 3 |
| B3 Desk receives it | 5 | 5 | 0 |
| B4 Reviewers assigned and respond | 6 | 6 | 0 |
| B5 Reviews and decision | 7 | 6 | 1 |
| B6 Revision round | 4 | 4 | 0 |
| B7 Approval path (second manuscript) | 5 | 5 | 0 |
| B8 Copy desk publishes, public check | 6 | 5 | 1 |
| **Total** | **168** | **143** | **25** |

Estimated time: about 5 to 6 hours. Automated steps take about 1 to 1.5 minutes each, including the screenshot and looking at it (about 3 to 3.5 hours). Steps needing a person (`human` or `auto+human`, counted as human) take about 3 to 5 minutes each (about 1.5 to 2 hours). Allow 30 minutes for setup and writing up.

---

## Login map

Logins come from the variable names in `e2e/helpers/env.ts`. Never print or save their values.

| Role | Login variables | Note |
|---|---|---|
| admin | `E2E_ADMIN_EMAIL` / `_PASSWORD` | |
| editor_in_chief | `E2E_EIC_EMAIL` / `_PASSWORD` | |
| managing_editor | `E2E_ME_EMAIL` / `_PASSWORD` | |
| associate_editor | **none** | Afe (`afe_editor`) and Nani (`nani`) are seeded as associate editors (`server/db/seeds/reviewers.ts:12-13`) but have no login variables. Add `E2E_AE_AFE_*` and `E2E_AE_NANI_*`, or mark A4 as blocked. |
| external_reviewer | `E2E_REVIEWER_A/B/C_EMAIL` / `_PASSWORD` | The role these accounts hold on live is not confirmed. Check in A1-12. |
| author | `E2E_AUTHOR1_*`, `E2E_AUTHOR2_*` | The brief said the author has no login variables, but `env.ts` does define author1 and author2. Use AUTHOR1. Part B uses a newly registered author. |
| copy_desk_editor | `E2E_COPY_DESK_EMAIL` / `_PASSWORD` | |
| book_review_editor | none | This role does not exist in the code (01 B2). |
| Mail (activation codes) | `MAILTRAP_API_TOKEN`, `MAILTRAP_ACCOUNT_ID`, `MAILTRAP_INBOX_ID` | Needed for Part B registration and to check emails. |
| New Part B users | made up during the run | Keep the passwords in the runner's memory only. Never write them to a file. |

Base address: `E2E_BASE_URL` (default `https://japr.vercel.app`).

---

# Part A: existing accounts

## A0 Public visitor (14 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A0-01 | visitor | Open `/` | Hero section, editorial board cards, latest manuscripts | Page loads. Board roles read as titles (not `copy_desk_editor`). | auto+human | 04 UX:/ |
| A0-02 | visitor | Open `/journals` | List, filter panel, country filter | List loads and filters change the results | auto | |
| A0-03 | visitor | Look at the country filter | Grouped by region with Africa kept apart, or one flat A-Z list? | Regional, with Africa separate | human | 02 S2, 03 J§6 |
| A0-04 | visitor | Look at the journal filter | Disabled journals shown greyed out | Disabled items are greyed out, not hidden | human | 02 S1 |
| A0-05 | visitor | Open one listed manuscript `/journals/[slug]` | Status, title, authors, buttons | Only published manuscripts are listed. Any `approved` one listed = fail. | auto | 02 W4b, 03 J§6 |
| A0-06 | visitor | On that page, click "Preview document" | Preview opens, or an error | Preview opens, or the button is hidden | auto | 03 J§3 (preview button) |
| A0-07 | visitor | Same page: check that Download is missing, then look at the comments area and the comments response in the network tab | Editor names in comments; `changeRequests`, `approvalComments`, `managingEditorNotice`, `userId` in the detail response | No editor name is shown, and none of those fields are in the response | auto | 03 J§5.3, J§5.4, 02 S4 |
| A0-08 | visitor | Open `/editorial` | Board listing | Loads, and has an empty state if there is no data | auto | 04 UX:/editorial |
| A0-09 | visitor | Open `/contact` and send an empty form, then a valid one | Validation message, success message | Clear messages with no raw error text | auto | 04 UX:/contact |
| A0-10 | visitor | Open `/terms` and `/privacy` | Static text | Both load | auto | |
| A0-11 | visitor | Open `/journals/[slug]/versions` | Login prompt or a polite refusal | No raw error. Note what is shown. | auto | 01 §3 (versions not checked) |
| A0-12 | visitor | Open `/mail` | Developer mail inbox | Not reachable on live (404 or login) | auto | 04 UX:/mail, 01 §4 dev/mail |
| A0-13 | visitor | Open `/admin`, `/editor`, `/copy-desk`, `/reviewer`, `/author` | Redirect to login | All five redirect to login | auto | |
| A0-14 | visitor | Read all public pages as a professor would | Jargon, raw values, broken layout | Nothing a professor would find odd | human | 04 cross-cutting |

## A1 Admin (30 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A1-01 | admin | `/auth/login` with a wrong password | Error text | Plain message, not raw library text | auto | 04 UX:auth login |
| A1-02 | admin | Log in | Lands on `/admin` | Lands on `/admin` | auto | |
| A1-03 | admin | Dashboard: click "Send test email" | Success or error | Success message, and the email arrives in Mailtrap | auto | 04 UX:admin index |
| A1-04 | admin | Dashboard: click each link (Audit, Users, Roles, Permissions, Categories) | Each page opens | All five open | auto | |
| A1-05 | admin | `/admin/categories`: add a category, subcategory and third-level category, then edit and delete each | Confirm dialogs, wording "Sub-subcategory" | All actions work. The top-level delete asks for confirmation. | auto+human | 04 UX:categories |
| A1-06 | admin | `/admin/editorial-board`: add, edit, hide and delete a member | Confirm on delete, "Hidden" badge | All four work | auto | |
| A1-07 | admin | `/admin/journals`: list loads, then open one | Tabs: overview, versions, comments, audit | All tabs load. Has an empty state and a loading state. | auto | 04 UX:admin journals |
| A1-08 | admin | Journal detail: click "Deactivate" and cancel, then confirm on a throwaway manuscript | Confirm wording "journal" or "manuscript" | Works. Wording says manuscript. | auto+human | 04 UX:admin journals/[id] |
| A1-09 | admin | Journal detail versions tab | Raw storage keys shown? | No storage keys or file paths on screen or in the response | auto | 03 J§4 (storage keys) |
| A1-10 | admin | `/admin/audit/dashboard` | Charts and counts | Loads | auto | |
| A1-11 | admin | `/admin/audit`: filter by Action and Resource, page with Previous/Next, open one row | Filter labels, raw ids in rows, raw JSON in the detail | Readable labels, no ids, no raw JSON | auto+human | 04 UX:audit |
| A1-12 | admin | `/admin/audit`: click "Clean up" with a high days value | Confirmation dialog | A confirmation appears before anything is deleted | auto | 04 UX:audit clean up |
| A1-13 | admin | Audit "Export" | File download | A file downloads | auto | |
| A1-14 | admin | `/admin/users`: list, search, check each test account's role | Role names | Readable role names (not `copy_desk_editor`). Record the reviewer A/B/C roles. | auto | 04 UX:users/roles |
| A1-15 | admin | Open a user, untick "Active account", save, then re-tick | "User updated." | Saves | auto | |
| A1-16 | admin | User detail: add a role, then remove it | Confirmation on remove, error handling | Both work and remove asks first | auto | 04 UX:users/[id] |
| A1-17 | admin | User detail: look for a way to set or reset this user's password | Set-password control | It exists (spec: admin sets passwords) | auto | 02 U1b |
| A1-18 | admin | `/admin/roles`: list, create a throwaway role, delete it | Raw role names | Works, and names are readable | auto | 04 UX:roles |
| A1-19 | admin | `/admin/roles` list | Is there a Book review editor role? | Present | auto | 01 B2, 02 U4 |
| A1-20 | admin | `/admin/roles/[id]` for managing editor: remove `send-approval-notice`, save | Saved | Saves | auto | 02 W6 |
| A1-21 | admin | (After A3-09) Restore the permission removed in A1-20 | Saved | Restored | auto | 02 W6 |
| A1-22 | admin | `/admin/permissions` | Column words "Resource", "Action", "Scope" | Words an academic would understand | human | 04 UX:permissions |
| A1-23 | admin | `/admin/roles/[id]` for copy desk editor: read its permission list | create/edit/delete users, final approve/reject, manage board | Only what the spec gives the copy desk (copy edit, publish, assign reviewers backup, set passwords backup) | auto | 01 M1, 02 U2 |
| A1-24 | admin | Notifications `/notifications`: mark read, delete one | Raw type codes, "—" | Readable titles | auto | 04 UX:notifications |
| A1-25 | admin | Notification preferences: change one and save | Saved | Saves | auto | |
| A1-26 | admin | `/admin/settings`: save the profile; change the password field | "Update Account" label; password section | Saves. Password section clearly optional. | human | 04 UX:settings |
| A1-27 | admin | Settings: degree and specialization fields | Free text or list | A list (dropdown) for each | auto | 02 P2, P3, 04 |
| A1-28 | admin | Settings: type 600 words in biography | Counter, blocking | Stops or warns before save | auto | 02 P1, 04 |
| A1-29 | admin | Sidebar "Mail" `/mail` | Developer outbox | Hidden or harmless on live | auto | 04 UX:/mail |
| A1-30 | admin | Open `/copy-desk` | Access denied | Admin can reach it, or the link is hidden. Note which. | auto | 02 §2.6, follow-up "no permission" |

## A2 Editor-in-chief (13 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A2-01 | EiC | Log in | Lands on `/editor` | Lands on `/editor` | auto | |
| A2-02 | EiC | Dashboard: click each call-to-action card | Destination pages | Each one opens a page the EiC can use | auto | |
| A2-03 | EiC | Click every sidebar tab: Pending Review, Under Peer Review, In Progress, Reviewed, Ready for Notice, Approved, Published, Revision Requested, Declined | Lists and empty states | All load, with no raw status words | auto | 04 UX:editor |
| A2-04 | EiC | Sidebar "Copy Desk" | Page or "access denied" | Opens a working page | auto | 02 §4.2, open follow-up |
| A2-05 | EiC | Open a manuscript `/editor/journals/[uuid]` | Assign reviewers control | EiC can assign (spec gives EiC assign-associate-editors) | auto | 01 M5, M4 |
| A2-06 | EiC | Same page: Ping menu, send a template ping to ME | Sent message, cooldown | Sent, and ME receives it (check in A3-08) | auto | 02 W5 |
| A2-07 | EiC | Manuscript at `ready_for_managing_editor_notice` | Which buttons are shown | Note it. Only "Request revisions" is expected for EiC. | auto | 02 §2.2 |
| A2-08 | EiC | Manuscript page: reviewer list | Reviewer names and confidential comments | Visible to EiC (expected) | auto | 03 J§2 |
| A2-09 | EiC | Open `/admin/users` and `/admin/editorial-board` | Allowed or refused; does the menu show them? | Menu and page agree | auto | 01 M6, m1 |
| A2-10 | EiC | Fetch `/api/copy-desk/users` while logged in (network) | Staff list returned | Refused (page is copy desk only) | auto | 01 m3 |
| A2-11 | EiC | Notifications and preferences pages | Load | Load | auto | |
| A2-12 | EiC | `/editor/settings`: re-check account settings and save | Saves; fields correct | Saves | auto | open follow-up "EiC settings" |
| A2-13 | EiC | Read the editor pages as a professor would | Wording, "Sub-subcategory", missing confirmations | Readable | human | 04 UX:editor |

## A3 Managing editor (12 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A3-01 | ME | Log in | Lands on `/editor` | Lands on `/editor` | auto | |
| A3-02 | ME | Click every sidebar tab | Lists load | All load | auto | |
| A3-03 | ME | Open an `in-progress` manuscript | Assign reviewers enabled | Enabled | auto | 02 W2 |
| A3-04 | ME | Manuscript with 3 reviewers, one of whom declined | Assign button state; tooltip; alert asking for a replacement | Assign is enabled for the replacement | auto | 02 D3 |
| A3-05 | ME | Manuscript at `approved` | "Approve for publication" | Note it. ME cannot do this (expected by seed). Owners to confirm. | auto | 02 D4 |
| A3-06 | ME | Send decline notice with a reason under 5 characters | Disabled button with or without explanation | Explanation shown | human | 04 UX:editor [uuid] |
| A3-07 | ME | Ping menu: send ping to the copy desk | Sent | Sent | auto | 02 W5 |
| A3-08 | ME | Notifications: the ping from A2-06 | Readable title | Present and readable | auto | 04 UX:notifications |
| A3-09 | ME | (After A1-20) Open a ready-for-notice manuscript | "Send approval notice" button | Hidden or refused, because the permission was revoked | auto | 01 M2, 02 W6 |
| A3-10 | ME | Sidebar "Copy Desk" | Access denied? | Works or hidden | auto | 02 §4.2 |
| A3-11 | ME | Settings and notification preferences | Save | Save | auto | |
| A3-12 | ME | Read through the ME journey | Wording | Readable | human | 04 |

## A4 Associate editor: Afe and Nani (8 steps)

Blocked unless login variables are added (see the login map).

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A4-01 | Afe | Log in | Lands on `/reviewer`; review-policy gate if not yet accepted | Lands on `/reviewer` after accepting the policy | auto | |
| A4-02 | Afe | Dashboard buttons Pending, Notifications, Settings | Open | All open | auto | |
| A4-03 | Afe | Every sidebar tab (Pending, In Progress, Reviewed, Approved, Declined, Declined invitations, Notifications, Settings) | Lists and empty states | All load | auto | |
| A4-04 | Afe | Try `/editor/journals/[uuid]` for an assigned manuscript | Refused | Note it. AE has request-revisions but cannot reach it. | auto | 02 §2.4, §4.3 |
| A4-05 | Afe | Look for any assign-reviewers control | None | Owners decide (spec says yes in one place, no in another) | auto | 01 m4 |
| A4-06 | Nani | Log in, open Pending | Their queue | Loads, and shows only Nani's assignments | auto | 03 J§1 |
| A4-07 | Nani | Settings: degree and specialization | List or free text | List | auto | 02 P2, P3 |
| A4-08 | Afe | Read the reviewer workspace | Wording | Readable | human | 04 UX:reviewer |

## A5 External reviewer (14 steps)

Uses `E2E_REVIEWER_A`. Needs a manuscript where A has a pending invitation (otherwise do these in B4/B5).

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A5-01 | rev A | Log in | Policy gate, then `/reviewer` | Lands on `/reviewer` | auto | |
| A5-02 | rev A | `/review-policy`: accept | Message | Accepted, clear message | auto | 04 UX:review-policy |
| A5-03 | rev A | All sidebar tabs | Load | Load | auto | |
| A5-04 | rev A | Open an invitation link `/reviewer/invitations/respond` with an expired or other user's token | Error text | Plain message saying what to do next | auto | 04 UX:respond |
| A5-05 | rev A | Open review page: "Decline" | Confirmation | Asks first | auto | 04 UX:review |
| A5-06 | rev A | Review page: recommendation label | "minor revision" lower case, "unknown" | Proper labels | human | 04 UX:review |
| A5-07 | rev A | Suggest changes | Sent | Sent; manuscript status not changed | auto | 02 §1.1 |
| A5-08 | rev A | Request deadline extension | Sent | Sent; editor notified | auto | 02 §1.2 |
| A5-09 | rev A | Network: review page response | `changeRequests` with other reviewers' user ids | No co-reviewer ids | auto | 03 J§5.2 |
| A5-10 | rev A | Network: peers' reviews | Names, ratings, confidential comments | Comment and recommendation only | auto | 03 J§2 |
| A5-11 | rev A | Open a manuscript from a past round: versions and compare | Still accessible? | Note it (spec: access ends with the round?) | auto | 03 J§4 |
| A5-12 | rev A | Download a version of an approved manuscript not assigned to A | Download allowed | Refused | auto | 03 J§3.1, J§4 |
| A5-13 | rev A | Open `/editor`, `/admin`, `/author/submissions` | Refused | All refused | auto | |
| A5-14 | rev A | Read the review form | Wording, "Request changes" meaning | Clear | human | 04 UX:review |

## A6 Author, existing (13 steps)

Uses `E2E_AUTHOR1`.

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A6-01 | author1 | Log in | `/author` or `/author/interests` | Correct landing | auto | |
| A6-02 | author1 | `/author/interests`: add and remove a category, save | Saved | Saves | auto | 02 P4 |
| A6-03 | author1 | Dashboard: "Accept review policy" | Is the policy shown before accepting? | Policy is shown first | human | 04 UX:author index |
| A6-04 | author1 | Dashboard cards: Submit, My submissions, Browse journals | Open | All open | auto | |
| A6-05 | author1 | `/author/submissions` and the network response for the list | `reviewers` with real names, `reviewersRatings`, `journalUrl`, `approvalComments`, `managingEditorNotice` | None of these in the response | auto | **03 J§5.1 (Blocker)** |
| A6-06 | author1 | Open a submission detail | Reviewers shown as "Reviewer 1"; no confidential comments | Anonymised | auto | 03 J§2 |
| A6-07 | author1 | Detail: download file; version history; compare | Work | Work | auto | |
| A6-08 | author1 | Statuses on list and detail (`approved_with_comment`, `ready_for_managing_editor_notice`) | Raw words | Readable labels | human | 04 UX:author |
| A6-09 | author1 | Network: POST "Submit changes" (author-update) on an approved or published manuscript of theirs | Status changes to `in-progress` | Refused | auto | **02 D5 [S6]** |
| A6-10 | author1 | Log in and try to download another author's approved manuscript `/api/journals/[id]/download` | File returned | Refused unless published | auto | 03 J§3.1 |
| A6-11 | author1 | Copy the storage address of their own file (from A6-05 or the preview), then open it in a logged-out browser | File downloads | Not reachable without login | auto | 03 J§3.2 [S6] |
| A6-12 | author1 | Post a comment on a published article | Allowed? | Note it (owners decide) | auto | 03 J§5.5 |
| A6-13 | author1 | Settings form | Labels, biography counter, interests field looks dead | Readable | human | 04 UX:settings |

## A7 Copy desk editor (12 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A7-01 | CDE | Log in | Lands on `/copy-desk` | Lands there | auto | |
| A7-02 | CDE | Sidebar: Queue, Ping Users, Editorial board, Users, Settings | Open | All open (no "no permission granted") | auto | open follow-up |
| A7-03 | CDE | Look for links to new submissions or in-progress queues | Links | Present (spec: CDE gets new submissions too) | auto | 02 W1, W2 |
| A7-04 | CDE | Ping Users: send a preset ping, send again at once | Sent; cooldown message; word "Ping" | Works, and the cooldown message is plain | auto | 04 UX:copy desk |
| A7-05 | CDE | Users: create a throwaway user with role **admin** | Created with admin role | **Refused** | auto | **01 B1 [S6]** |
| A7-06 | CDE | Users: open own account, add role **admin** | Role added | **Refused**. If added, remove it at once (via admin). | auto | **01 B1 [S6]** |
| A7-07 | CDE | Users: delete the throwaway user from A7-05 (if it exists) | Deleted | Owners decide. Spec gives CDE no delete. | auto | 01 B1, M1 |
| A7-08 | CDE | Users: set another user's password | Control exists | Exists (spec backup) | auto | 02 U2, 01 M4 |
| A7-09 | CDE | Open a manuscript at `reviewed` or `ready_for_managing_editor_notice` | Approve, Decline buttons usable | Not shown (spec: CDE is not a final decider) | auto | 01 M1 |
| A7-10 | CDE | Same page: confidential reviewer comments | Visible | Hidden from copy desk | auto | 03 J§2 |
| A7-11 | CDE | Queue: "Mark Published" and cancel | Confirmation | Asks first | auto | 04 UX:copy desk |
| A7-12 | CDE | Read the copy desk pages | Wording | Readable | human | 04 |

## A8 Book review editor (1 step)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| A8-01 | admin | Users: try to give someone the Book review editor role | Role in the dropdown | Available | auto | 01 B2, 02 U4 |

---

# Part B: fresh journey

Use one throwaway naming prefix for the run, for example `signoff-<date>`. Two manuscripts: **M1** goes through review, revision and the resubmission. **M2** goes through approval to publication, so a D1 dead end on M1 does not block the publish check.

## B1 Admin sets up new people (9 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B1-01 | admin | Create a new managing editor (name, username, email, password, role) | Created; readable role list | Created | auto | 02 U1a |
| B1-02 | new ME | Log in with the set password | Lands on `/editor` | Works | auto | |
| B1-03 | admin | Create a new editor-in-chief | Created | Created | auto | |
| B1-04 | admin | Create two new associate editors (AE-1, AE-2) | Created | Created | auto | |
| B1-05 | admin | Create a new external reviewer (ER-1) | Created | Created | auto | |
| B1-06 | admin | Create a new copy desk editor | Created | Created | auto | |
| B1-07 | admin | Create a book review editor | Role available | Created | auto | 01 B2 |
| B1-08 | each new user | Log in once and accept the review policy if asked | Correct landing per role | Each lands in their workspace | auto | 02 §2.1 |
| B1-09 | admin | Look at the welcome or activation email in Mailtrap | Wording | Readable, no raw values | human | CLAUDE.md audience |

## B2 New author registers and submits (9 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B2-01 | new author | `/auth/register`: fill in name, username, email, country, institution | Role choice offered | Role field present (spec) | auto | 02 U3 |
| B2-02 | new author | Submit with a mistake, then correct it | Error wording, placeholders | Plain message saying what to fix | human | 04 UX:register |
| B2-03 | new author | `/auth/activate` with the code from Mailtrap | Success page | Activated | auto | |
| B2-04 | new author | Log in; set interests | `/author/interests` first | Correct order | auto | |
| B2-05 | new author | `/author/submit`: check the policy checkbox before accepting the policy | Disabled ticked-looking box | Clear path to read and accept the policy | human | 04 UX:submit |
| B2-06 | new author | Fill the form; look for a copyright notice | Copyright text | Present | auto | 02 S5 |
| B2-07 | new author | Upload a DOC file, then a PDF; preview | DOC accepted? Preview | DOC accepted (spec 6.1); preview works | auto | 03 J§3 types |
| B2-08 | new author | Submit **M1**, then **M2** | Submit button explains what is missing; confirmation email | Both at `in-progress`; "submission received" email in Mailtrap | auto+human | 02 §1.1, 04 UX:submit |
| B2-09 | public | Search `/journals` for M1 | Listed? | Not listed | auto | 02 W4b |

## B3 Desk receives it (5 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B3-01 | new ME | Notifications and email: "New manuscript submitted" | Received | Received | auto | 02 W1 |
| B3-02 | new EiC | Same | Received | Received | auto | 02 W1 |
| B3-03 | new CDE | Same, then open M1 from the copy desk sidebar (not the notification) | A way in from the sidebar | Reachable from a queue | auto | 02 W1 |
| B3-04 | new ME | Find M1 in the sidebar | Which tab: Pending Review or In Progress? | Listed in the queue where an editor expects new work | auto | 02 §1.1 (new = in-progress) |
| B3-05 | new EiC | Open M1 | Assign control | Present (spec) | auto | 01 M5 |

## B4 Reviewers assigned and respond (6 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B4-01 | new ME | Assign AE-1, AE-2, ER-1 to M1; assign AE-1, AE-2, ER-1 to M2 | Invites sent; author gets "Reviewers assigned" | Both done | auto | 02 §1.2 |
| B4-02 | new author | Network: `/author/submissions` list response | Reviewer names | No names | auto | **03 J§5.1** |
| B4-03 | ER-1 | Open the M1 invitation email link, decline | Decline confirmation; editors notified | Declined | auto | 04 UX:review |
| B4-04 | new ME | M1: assign a replacement reviewer (rev A) | Button disabled with "Maximum of 3" | Replacement can be assigned | auto | **02 D3** |
| B4-05 | new CDE | M1: assign reviewer as the backup (if B4-04 is blocked, try via the server as CDE) | Works | Works | auto | 02 W2 |
| B4-06 | AE-1, AE-2, rev A | Accept the M1 invitations; AE-1, AE-2, ER-1 accept M2 | Status `under_peer_review` | Accepted | auto | |

## B5 Reviews and decision on M1 (7 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B5-01 | AE-1 | Submit review on M1: "Accept", with confidential comment | Submitted | Submitted | auto | |
| B5-02 | AE-2 | Submit review on M1: "Reject" | Submitted | Submitted | auto | |
| B5-03 | rev A | Decline M1 after accepting (decline with comment) | Status becomes `reviewed` | `reviewed` | auto | 02 W3 |
| B5-04 | new EiC | M1 at `reviewed`: click "Approve manuscript" | Server refusal (409) and the message shown | Approve works, or the button is hidden | auto | **02 D2** |
| B5-05 | new EiC | M1: the error text from B5-04 | Raw code or plain words | Plain words | human | 04 cross-cutting |
| B5-06 | new author | Network: M1 detail | Confidential comment, real names | Absent | auto | 03 J§2 |
| B5-07 | new ME | M1: "Request revisions" with a note | Status `changes_requested`; author email | Done | auto | 02 §1.1 |

## B6 Revision round on M1 (4 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B6-01 | new author | M1 detail: "Submit a revision" with a new file | Status `pending`; round 2; editors notified | Submitted | auto | 02 §1.1 |
| B6-02 | new ME | Open M1 | "Editorial decisions unlock after peer review is complete"; assign and request revisions controls | A way forward (assign reviewers for round 2) | auto | **02 D1** |
| B6-03 | new EiC / new CDE | Open M1 | Same | A way forward for at least one of them | auto | **02 D1** |
| B6-04 | rev A (round 1) | Versions and compare on M1 | Still has access | Note it | auto | 03 J§4 |

## B7 Approval path on M2 (5 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B7-01 | AE-1, AE-2 | Submit "Accept" reviews on M2 | Auto decision after 2 matching | `approved` with no editor action; author and editors notified | auto | 02 W3 |
| B7-02 | visitor | `/journals`: is M2 listed? Open it | Listed before publishing | **Not** listed | auto | **02 W4b, 03 J§6** |
| B7-03 | another logged-in user (author1) | Download M2 and its old versions | File returned | Refused | auto | **03 J§3.1, J§4 [S6]** |
| B7-04 | new ME | M2 approved: "Approve for publication" | Button absent for ME | Note it (owners decide) | auto | 02 D4 |
| B7-05 | new EiC | M2: "Approve for publication" | Copy edit status `ready_for_publication`; no author email | Done | auto | 02 §1.1 |

## B8 Copy desk publishes; public check (6 steps)

| Id | Who | Do | Look for | Pass | Mode | Finding |
|---|---|---|---|---|---|---|
| B8-01 | new CDE | `/copy-desk`: M2 in the queue | Listed | Listed | auto | 02 W4a |
| B8-02 | new CDE | "Mark Published" | Confirmation; status `published`; author notified | Published after confirming | auto | 04 UX:copy desk, 02 W4a |
| B8-03 | visitor | `/journals/[slug]` for M2 | Visible; preview button; comments | Visible, and the preview works or is hidden | auto | 03 J§3 |
| B8-04 | visitor | Network: M2 detail and comments | Editor's name in comments; `changeRequests`, `managingEditorNotice`, `userId`, `copyEditStatus` | None present | auto | **03 J§5.3, J§5.4, 02 S4** |
| B8-05 | visitor | Fetch M2's file address directly, logged out | File | Note it (published: may be fine; check M1 file too, which must fail) | auto | 03 J§3.2 |
| B8-06 | human | Read M2's public page as a professor | Layout, wording, editor name | Reads like a journal article page | human | 04, 02 S4 |

---

## Findings to steps (cross-check)

| Finding | Steps |
|---|---|
| 01 B1 copy desk can make admins | A7-05, A7-06, A7-07 |
| 01 B2 / 02 U4 book review editor | A1-19, A8-01, B1-07 |
| 01 M1 copy desk extra rights | A1-23, A7-07, A7-09 |
| 01 M2 role-name checks | A3-09 (with A1-20) |
| 01 M3 unchecked permissions | A3-09 (indirect; most are code-only, not visible live) |
| 01 M4 missing permissions | A2-05, A7-08 |
| 01 M5 EiC cannot assign | A2-05, B3-05 |
| 01 M6 / m1 page vs server mismatch | A2-09 |
| 01 M7 weak default passwords | not tested on live (would mean logging in with seeded passwords; ask the owner first) |
| 01 m3 copy desk staff list | A2-10 |
| 01 m4 AE assign | A4-05 |
| 01 m5 dead middleware | code only, not visible |
| 02 D1 resubmission dead end | B6-02, B6-03 |
| 02 D2 Approve at reviewed | B5-04 |
| 02 D3 replacement reviewer | A3-04, B4-04 |
| 02 D4 approved one-way | A3-05, B7-04 |
| 02 D5 author-update has no guard | A6-09 |
| 02 W1–W6, U1–U3, P1–P3, S1–S5 | see the Finding column |
| 03 J§3.1 / J§4 approved download | A5-12, A6-10, B7-03 |
| 03 J§3.2 public file addresses | A6-11, B8-05 |
| 03 J§5.1 author list leaks reviewers | A6-05, B4-02 |
| 03 J§5.2 co-reviewer ids | A5-09 |
| 03 J§5.3 / J§5.4 public fields and editor name | A0-07, B8-04 |
| 03 J§6 approved shown publicly | A0-05, B2-09, B7-02 |
| 04 UX items | every `human` step plus the tagged auto steps |
