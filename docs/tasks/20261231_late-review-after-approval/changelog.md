# Late review after approval — changelog (2026-12-31)

- New column `journals.late_review_state` (migration 0025, additive).
- Late non-accept review or change suggestion on an approved, unpublished manuscript → flagged `pending`, editors notified; hand-off, publishing and the copy desk queue wait.
- Editor action `POST /api/editor/journals/[uuid]/late-review`: send to author (→ changes requested, `with_author`) or keep approved (suggestions dismissed).
- Corrected version may be approved or declined directly by an editor; the automatic 2-of-3 check never approves it.
- Editor may approve/decline with 1 review when every other reviewer is past their deadline or declined.
- Author doesn't see late suggestions while the editor decides.
- Second review (Opus): 1 blocking + 6 should-fix found, all fixed; re-check clean.
- Migration 0025 applied to the test and live databases; deployed with b339215.
- Related fix 7768e7c: Decline works at the two-review stage (the page offered it; the server refused it).
- Click-through on the local test site (`e2e/capture/sitting/zz-late-review.spec.ts`, `zz-decline-two.spec.ts`): hold, copy desk refused and queue hidden, keep approved, send to author, corrected version approved by the editor (not automatically), decline at 2 of 3 reviews — all pass.
- Found while testing: a reviewer who already sent their review cannot add suggestions afterwards (existing rule), so only a late *review* can raise the hold for them. The refusal message shows a raw status ("Current status: reviewed").
