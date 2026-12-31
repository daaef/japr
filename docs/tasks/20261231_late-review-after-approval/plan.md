# Late review after approval — plan

Owner decisions, 2026-12-31: approve automatically on 2 accepts; editor may stand in for a reviewer who is late; a late concern after approval goes to the editor, who decides.

## Rules
1. **Late concern flag.** Manuscript approved but not published, and the third reviewer either submits a review that is not "accept", or sends change suggestions. Result: the manuscript stays approved, is marked *late review waiting for the editor*, and editors are notified.
2. **No publishing while flagged.** Hand-off to the copy desk and publishing are both refused, and a flagged manuscript leaves the copy desk queue.
3. **Editor decides** (new action):
   - *Send to the author:* status becomes "changes requested", the author is emailed (same as a normal revision request), the flag becomes *with author*.
   - *Keep approved:* flag removed, review kept on record, publishing continues where it was.
4. **Corrected version.** After the author submits it, the editor may approve it directly; the two accepts from before still count. Nothing else changes for ordinary revisions.
5. **Stand-in decision.** With at least 1 completed review and every other unfinished reviewer past their deadline, the editor may approve or decline as if the missing review were theirs.
6. **After publication:** unchanged; corrections to published articles are a later feature.

## Pieces
- One new column `journals.late_review_state` (empty / `pending` / `with_author`) and migration 0025.
- `submit-review`, `request-change` (reviewer), `approve-for-publication`, `mark-published`, `copy-desk.get`, `approveManuscript`, new `late-review.post.ts`, editor manuscript page.
- Unit tests for the rules that need no database.

## Risks
- Touches reviewer routes and status changes (S6): second reviewer required.
- Migration must run on both databases before deploy (needs owner's yes).
