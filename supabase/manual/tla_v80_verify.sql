SELECT
 (SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename='tla_issued_bundle_quotes') AS quote_rls,
 has_table_privilege('anon','public.tla_issued_bundle_quotes','SELECT') AS anon_read,
 has_table_privilege('authenticated','public.tla_issued_bundle_quotes','INSERT,UPDATE,DELETE') AS direct_write,
 has_function_privilege('anon','public.tla_v80_issue_bundle(bigint,jsonb,jsonb,bigint)','EXECUTE') AS anon_issue,
 has_function_privilege('authenticated','public.tla_v80_issue_bundle(bigint,jsonb,jsonb,bigint)','EXECUTE') AS auth_rpc,
 EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.branding_quotes'::regclass AND tgname='tla_v80_bundle_status' AND tgenabled<>'D') AS status_guard,
 (SELECT NOT public FROM storage.buckets WHERE id='tla-private-branding') AS bucket_private;
