-- Read only; verify schema/policies after applying the foundation migration.
SELECT tablename,policyname,roles,cmd,qual,with_check
FROM pg_policies
WHERE schemaname='public'
ORDER BY tablename,policyname;

-- Simulate ordinary authenticated user with no admin membership.
-- No rows are changed; the transaction rolls back.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
SELECT public.tla_is_admin() AS ordinary_user_is_admin;
ROLLBACK;
-- Expect false. Verify actual administrator via /admin/login using the nominated existing account.
