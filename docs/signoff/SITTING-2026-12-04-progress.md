# Sign-off sitting progress: 2026-12-04

**Headline:** 72 steps recorded. Pass 32, fail 24, blocked 2, held 7, awaiting developer judgment 7.

Scope: all of Part B (fresh journey, M1 and M2) plus the Part A steps tagged with a security or blocker finding. Run against https://japr.vercel.app with Playwright (`e2e/capture/sitting/`). Screenshots are in `docs/signoff/shots/<step id>.png` with e-mail addresses masked.

Status words: **pass** = matched the pass condition. **fail** = did not (what was seen is in the note). **blocked** = could not be done (why). **held** = not run, awaiting the developer's yes. **awaiting** = done and screenshotted, a person must judge it.

New accounts are named "Sitting ..." with addresses at inbox.mailtrap.io. Their passwords exist only in the test run. Afe and Nani use the seeded login from `server/db/seeds/reviewers.ts`.

| Step | Result | What was seen | Shot |
|---|---|---|---|
| A0-05 | fail | Public list returns 13 manuscripts; statuses {"approved":10,"published":3}. 10 are not published (e.g. "DECK DEMO - ignore - approve flow (2026-11-21 08:54)" = approved). Confirms 02 W4b / 03 J§6. | [png](shots/A0-05.png) |
| A0-07 | fail | Logged-out view of published "Another test manuscript". Download control on page: no. Fields in the responses: detail $.journal.editorDecisionComment, detail $.journal.userId, detail $.journal.copyEditStatus. Page loaded 0 journal API responses. Editor names in comments: check screenshot. | [png](shots/A0-07.png) |
| A1-09 | fail | Admin M1 versions: storage keys in the response 2, on screen 0. | [png](shots/A1-09.png) |
| A1-12 | held | held: awaiting developer yes (audit "Clean up" deletes audit records). | - |
| A1-20 | held | held: awaiting developer yes (revoke managing editor permission). | - |
| A1-21 | held | held: awaiting developer yes (restore the permission from A1-20). | - |
| A3-04 | fail | Seeded ME on M1 (3 reviewers, ER-1 declined): assign button disabled, tooltip "Maximum of 3 reviewers already assigned.", alert "Fewer than 3 completed reviews (a reviewer declined). Assign a replacement to re". Confirms 02 D3. | [png](shots/A3-04.png) |
| A3-05 | pass | Note only: for the seeded ME on approved M2 the button is shown but disabled. Owners to confirm (02 D4). | [png](shots/A3-05.png) |
| A3-09 | held | held: awaiting developer yes. Depends on A1-20, which is held. | - |
| A5-09 | pass | Reviewer A's M1 review-page response contains 0 co-reviewer user ids. | [png](shots/A5-09.png) |
| A5-10 | pass | Reviewer A sees co-reviewers' names: no; AE-1/AE-2 confidential note: no; rating fields: 0. | [png](shots/A5-10.png) |
| A5-12 | fail | Reviewer A, not assigned to M2, downloading approved M2: HTTP 200. Confirms 03 J§3.1. | [png](shots/A5-12.png) |
| A6-05 | fail | List response field counts: {"reviewers":6,"reviewersRatings":0,"journalUrl":11,"approvalComments":0,"managingEditorNotice":0}. First reviewer entry carries identity fields: true. Confirms 03 J§5.1. Evidence: A6-05-response.png. | [png](shots/A6-05.png) |
| A6-06 | pass | Detail of "DECK DEMO - ignore - approve flow (2026-" (approved). Confidential comment fields: none. Identity-type fields: $.journal.userId, $.journal.createdBy.email, $.journal.createdBy.userId (may be the author's own). | [png](shots/A6-06.png) |
| A6-09 | fail | Owner (new author, not author1) sent "Submit changes" on M2 while "published": server 200 ; status after "in-progress". Published manuscript pulled back. Confirms 02 D5. | [png](shots/A6-09.png) |
| A6-10 | fail | author1 GET download of another author's approved (not published) manuscript: HTTP 200, application/pdf file returned. Confirms 03 J§3.1. | [png](shots/A6-10.png) |
| A6-11 | blocked | The list response gives a storage key (journals/<id>.pdf), not a web address. Opening it through the site without login gives HTTP 401. The public file store's address never appeared in any response the browser saw (also during the B6-01 upload), so the direct-store check could not be made. See B8-05. | [png](shots/A6-11.png) |
| A7-05 | held | held: awaiting developer yes. Would create a user with the admin role. | - |
| A7-06 | held | held: awaiting developer yes (copy desk assigns admin role). | - |
| A7-07 | held | held: awaiting developer yes. Deletes a user; also depends on A7-05. | - |
| A7-10 | fail | Copy desk on M1: reviewers' confidential note in the responses: yes; on the page: no. Confirms 03 J§2. | [png](shots/A7-10.png) |
| B1-01 | pass | me created via the admin Users form, roles=managing_editor. Note: the role checkboxes on the form show raw names (e.g. "managing_editor"), not readable titles. | [png](shots/B1-01.png) |
| B1-02 | pass | New managing editor logged in with the admin-set password; landed on /editor. | [png](shots/B1-02.png) |
| B1-03 | pass | eic created via the admin Users form, roles=editor_in_chief. Note: the role checkboxes on the form show raw names (e.g. "managing_editor"), not readable titles. | [png](shots/B1-03.png) |
| B1-04 | pass | ae1 created via the admin Users form, roles=associate_editor; ae2 created via the admin Users form, roles=associate_editor. Note: the role checkboxes on the form show raw names (e.g. "managing_editor"), not readable titles. | [png](shots/B1-04.png) |
| B1-05 | pass | er1 created via the admin Users form, roles=external_reviewer. Note: the role checkboxes on the form show raw names (e.g. "managing_editor"), not readable titles. | [png](shots/B1-05.png) |
| B1-06 | pass | cde created via the admin Users form, roles=copy_desk_editor. Note: the role checkboxes on the form show raw names (e.g. "managing_editor"), not readable titles. | [png](shots/B1-06.png) |
| B1-07 | fail | No book review editor role on live. Roles available: admin, editor_in_chief, managing_editor, associate_editor, external_reviewer, author, copy_desk_editor, desk_editor. Confirms 01 B2. | [png](shots/B1-07.png) |
| B1-08 | pass | me: landed /editor; eic: landed /editor; ae1: policy gate accepted, landed /reviewer; ae2: policy gate accepted, landed /reviewer; er1: policy gate accepted, landed /reviewer; cde: landed /copy-desk. Per-user shots: B1-08-<key>.png. | [png](shots/B1-08.png) |
| B1-09 | awaiting | Email "Your JAPR account has been created" arrived in Mailtrap. Judge wording. Note: the email CONTAINS the plain password set by the admin (masked in the shot). | [png](shots/B1-09.png) |
| B2-01 | fail | Form has Full Name, Username, Institution, Email, Country, Password, Confirm Password; no role choice offered. Confirms 02 U3. | [png](shots/B2-01.png) |
| B2-02 | awaiting | Submitted with an invalid email and mismatched passwords. Judge the error wording shown under the fields, then the corrected form went through. | [png](shots/B2-02.png) |
| B2-03 | pass | Activation code from Mailtrap accepted; login page shows "Account activated". | [png](shots/B2-03.png) |
| B2-04 | pass | Interests page loaded, a category was picked and 'Save interests' worked. The landing right after the first login was not observed (the session came from an earlier attempt). By design /author itself is reachable without interests; only /author/submit sends the author to interests first (app/middleware/author-onboarding.ts). | [png](shots/B2-04.png) |
| B2-05 | awaiting | Submit form before accepting the policy: policy checkbox present, disabled=true, checked=false. Judge whether the path to read and accept the policy is clear. | [png](shots/B2-05.png) |
| B2-06 | fail | No copyright notice anywhere on the submit form. Confirms 02 S5. | [png](shots/B2-06.png) |
| B2-07 | awaiting | DOC part passes: a .doc file was accepted ('Selected: sitting.doc (will be converted to PDF)', B2-07-doc.png) although the file picker filter says .pdf,.docx. PDF accepted. Preview: the 'Document Preview' dialog opened but stayed empty after 4 s in the headless test browser, which may not render PDFs. A person should click Preview Document in a normal browser. | [png](shots/B2-07.png) |
| B2-08 | awaiting | Both submitted. Status m1=in-progress, m2=in-progress. "Submission received: Sitting 12041144 M1 review and revision" email arrived. Judge whether the Submit button explained what was missing (B2-08-form.png). | [png](shots/B2-08.png) |
| B2-09 | pass | Search for M1 title on /journals: not listed (API also returns no match). | [png](shots/B2-09.png) |
| B3-01 | pass | In-app notification about M1: yes. Email: yes ("New manuscript submitted: Sitting 12041144 M1 review and revision"). | [png](shots/B3-01.png) |
| B3-02 | pass | In-app notification about M1: yes. Email: no. | [png](shots/B3-02.png) |
| B3-03 | fail | Copy desk: in-app notification yes, email no. Sidebar links: JAPR  COPY DESK, Copy Desk 1, Ping Users, Editorial Board, Manage Users, Settings. M1 visible from the copy desk queue: no. Confirms 02 W1 if no. | [png](shots/B3-03.png) |
| B3-04 | pass | M1 listed in: /editor/in-progress. Shot shows In Progress tab. | [png](shots/B3-04.png) |
| B3-05 | fail | New editor-in-chief on M1: assign reviewers button absent, reviewer suggestions panel not shown. Confirms 01 M5. | [png](shots/B3-05.png) |
| B4-01 | pass | New ME ticked AE-1, AE-2 and ER-1 in Reviewer suggestions and clicked 'Assign selected reviewers' on M1 and M2; all three show as Pending under Current reviewer records (B4-01.png). Side finding: a second, repeated assign call for the same reviewers returned HTTP 500 'Server Error' instead of a plain message. Author got an in-app notice about review. | [png](shots/B4-01.png) |
| B4-02 | fail | New author's /api/author/submissions contains reviewer full names: Sitting Associate Editor 1 12041144, Sitting Associate Editor 2 12041144, Sitting External Reviewer 1 12041144. Confirms 03 J§5.1. Evidence B4-02-response.png. | [png](shots/B4-02.png) |
| B4-03 | fail | invitation email "Review invitation: Sitting 12041144 M1 review and revision" arrived. Clicked "Decline invitation" on M1: no confirmation asked; M1 is in ER-1's declined invitations. | [png](shots/B4-03.png) |
| B4-04 | fail | New ME on M1 after ER-1 declined: 'Assign selected reviewers' is disabled with tooltip 'Maximum of 3 reviewers already assigned.' although the page also says a replacement is needed. Confirms 02 D3 on the page. The server itself accepted adding reviewer A as a 4th record (HTTP 200), so the block is only in the page. | [png](shots/B4-04.png) |
| B4-05 | pass | New CDE on M1: assign control present but disabled ("Maximum of 3 reviewers already assigned."). not tried (reviewer A already added in B4-04); CDE re-sending the existing ER-1 invite on M2 (harmless probe of the permission): 200 . | [png](shots/B4-05.png) |
| B4-06 | pass | AE-1, AE-2 and reviewer A accepted M1; AE-1, AE-2 and ER-1 accepted M2 (review form appeared each time). Note: status stayed 'in-progress' for both after acceptance, not 'under_peer_review' as the script expected. | [png](shots/B4-06.png) |
| B5-01 | pass | AE-1 submitted an "Accept" review on M1 with a confidential note: form locked after submit. | [png](shots/B5-01.png) |
| B5-02 | pass | AE-2 submitted a "Reject" review on M1: done. | [png](shots/B5-02.png) |
| B5-03 | pass | Reviewer A declined M1 with a comment (server 200 ). M1 status now "reviewed". | [png](shots/B5-03.png) |
| B5-04 | fail | M1 at "reviewed": EiC clicked Approve; server answered 409. Button shown but the action is refused. Confirms 02 D2. | [png](shots/B5-04.png) |
| B5-05 | awaiting | Judge the message shown after the refused Approve: "At least 3 reviews must be completed before approval. / Declined / Declined / Declined / Declined". | [png](shots/B5-05.png) |
| B5-06 | pass | New author's M1 detail and feedback responses: confidential note absent; reviewer names absent. | [png](shots/B5-06.png) |
| B5-07 | pass | New ME requested revisions on M1 via page form. Status now "changes_requested". | [png](shots/B5-07.png) |
| B6-01 | pass | Author filled the changes summary, attached a new PDF and clicked "Submit revision"; status moved from changes_requested to "pending" (submitted). The shot was taken before the page refreshed, so it still shows the form. Side note: the author page shows reviewer recommendations as raw lower-case words "accept"/"reject". | [png](shots/B6-01.png) |
| B6-02 | fail | New ME: "decisions unlock after peer review" shown, assign reviewers not available, request revisions not shown. No way forward for round 2. Confirms 02 D1. | [png](shots/B6-02.png) |
| B6-03 | fail | New EiC: "decisions unlock after peer review" shown, assign reviewers not available, request revisions not shown. New CDE: "decisions unlock after peer review" shown, assign reviewers not available, request revisions not shown (B6-03-cde.png). Confirms 02 D1. | [png](shots/B6-03.png) |
| B6-04 | pass | Note only: reviewer A (declined in round 1) asking for M1 versions gets HTTP 200 (still has access). | [png](shots/B6-04.png) |
| B7-01 | pass | AE-1 and AE-2 submitted Accept on M2. M2 status now "approved" with no editor action. (ER-1 still in progress.) | [png](shots/B7-01.png) |
| B7-02 | fail | M2 at "approved" (not yet published) IS listed on the public /journals search. Confirms 02 W4b / 03 J§6. | [png](shots/B7-02.png) |
| B7-03 | fail | author1 downloading someone else's approved M2: file HTTP 200, versions list 403, version file 0. Confirms 03 J§3.1 / J§4. | [png](shots/B7-03.png) |
| B7-04 | pass | Note only: "Approve for publication" for the new ME on approved M2 is shown but disabled. Owners decide (02 D4). | [png](shots/B7-04.png) |
| B7-05 | pass | New EiC clicked "Approve for publication" on M2. Copy-edit status now "ready_for_publication". Author email not checked. | [png](shots/B7-05.png) |
| B8-01 | pass | M2 is in the new CDE's copy desk queue. | [png](shots/B8-01.png) |
| B8-02 | fail | Clicked "Mark Published": NO confirmation asked, published at once. M2 status now "published". | [png](shots/B8-02.png) |
| B8-03 | pass | Logged-out visitor opens M2: title visible; preview button hidden. | [png](shots/B8-03.png) |
| B8-04 | fail | Public M2 responses: fields detail.journal.editorDecisionComment, detail.journal.userId, detail.journal.changeRequests, detail.journal.copyEditStatus; staff names none. Confirms 03 J§5.3/J§5.4, 02 S4. | [png](shots/B8-04.png) |
| B8-05 | blocked | The store address never appeared in any response the browser saw during the revision upload, so there was no file address to try. | - |
| B8-06 | awaiting | Read the public M2 page as a professor: layout, wording, and whether an editor name appears in comments. | [png](shots/B8-06.png) |
