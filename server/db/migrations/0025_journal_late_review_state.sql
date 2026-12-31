-- Late review after approval (docs/tasks/20261231_late-review-after-approval):
-- NULL = nothing waiting; 'pending' = a late reviewer concern waits for the editor;
-- 'with_author' = the editor sent the correction to the author.
ALTER TABLE "journals" ADD COLUMN IF NOT EXISTS "late_review_state" text;
