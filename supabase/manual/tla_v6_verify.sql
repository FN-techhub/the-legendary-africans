-- Read only. Expected: private bucket, RLS true on four tables, all privilege checks false.
SELECT
 (SELECT NOT public FROM storage.buckets WHERE id='tla-private-branding') AS bucket_private,
 (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('tla_quote_specs','tla_upload_reservations','tla_rate_cards','tla_issued_quotes') AND rowsecurity) AS protected_tables,
 has_table_privilege('anon','public.tla_quote_specs','SELECT') AS anon_can_read_specs,
 has_function_privilege('anon','public.tla_v6_create_request(jsonb,jsonb,uuid,boolean)','EXECUTE') AS anon_can_create_direct,
 has_function_privilege('authenticated','public.tla_v6_reserve_upload(text)','EXECUTE') AS user_can_reserve,
 has_function_privilege('anon','public.tla_v6_issue_quote(bigint,text,text,bigint)','EXECUTE') AS anon_can_price,
 has_table_privilege('authenticated','public.tla_issued_quotes','INSERT') AS user_can_write_prices_direct;
