-- Test accounts: admins can delete them (and everything they own) in one go.
-- Seeded demo accounts (example.com) and Mailtrap test inboxes are marked automatically.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_test_account" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "users" SET "is_test_account" = true
WHERE lower("email") ~ '@([a-z0-9-]+\.)*(example\.(com|org|net)|example|test|invalid|localhost)$'
   OR lower("email") LIKE '%@inbox.mailtrap.io';
