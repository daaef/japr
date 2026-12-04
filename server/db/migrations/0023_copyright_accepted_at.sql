-- Sign-off: record when the author accepted the copyright and licensing notice at submission.
-- Hand-trimmed: drizzle-kit also emitted objects that 0020-0022 already create (stale snapshot).
ALTER TABLE "journals" ADD COLUMN IF NOT EXISTS "copyright_accepted_at" timestamp with time zone;
