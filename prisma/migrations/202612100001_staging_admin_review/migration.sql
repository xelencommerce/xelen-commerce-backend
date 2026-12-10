-- Preserve every existing factor and session. Null means password-only staging UI review.
-- Platform guards and FORCE RLS policies continue to require a real TOTP session.
ALTER TABLE "Session" ALTER COLUMN "mfaKind" DROP NOT NULL;
