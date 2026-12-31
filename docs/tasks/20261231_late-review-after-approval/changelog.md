# Late review after approval — changelog (2026-12-31)

- New column `journals.late_review_state` (migration 0025, additive).
- Late non-accept review or change suggestion on an approved, unpublished manuscript → flagged `pending`, editors notified; hand-off, publishing and the copy desk queue wait.
- Editor action `POST /api/editor/journals/[uuid]/late-review`: send to author (→ changes requested, `with_author`) or keep approved (suggestions dismissed).
- Corrected version may be approved or declined directly by an editor; the automatic 2-of-3 check never approves it.
- Editor may approve/decline with 1 review when every other reviewer is past their deadline or declined.
- Author doesn't see late suggestions while the editor decides.
- Second review (Opus): 1 blocking + 6 should-fix found, all fixed; re-check clean.
