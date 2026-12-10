# Authenticator verification restored

The temporary password-only review feature has been withdrawn at the owner’s request. Super Admin login again requires the existing password and TOTP authenticator on both local and hosted applications. Merchant MFA behavior is unchanged. The account password, role, enrolled factor and encryption keys have not been reset or replaced.

The two STAGING_ADMIN_REVIEW_* hosting variables are removed. The bypass policy, login/session branches, frontend exception and test-only override are removed from application code. Historical sessions with null mfaKind cannot authenticate or refresh.

The already-applied 202612100001_staging_admin_review migration is retained unchanged in version control. Session.mfaKind remains nullable for compatibility and historical records, while application authentication rejects null. No fake factor is assigned, historical session is deleted, applied migration rewritten, or production database modified to undo the temporary feature.
