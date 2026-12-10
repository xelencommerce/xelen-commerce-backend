-- Additive capabilities only. No account, table, policy, role or key changes.
ALTER TYPE "TokenPurpose" ADD VALUE 'ADMIN_INVITATION';
ALTER TYPE "TokenPurpose" ADD VALUE 'ADMIN_MFA_RESET';
ALTER TYPE "ChallengePurpose" ADD VALUE 'ADMIN_SETUP';
