SELECT
 (SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename='tla_business_profiles') AS profiles_rls,
 has_table_privilege('anon','public.tla_business_profiles','SELECT') AS anon_table_read,
 has_function_privilege('anon','public.tla_v81_public_branding_identity()','EXECUTE') AS public_identity,
 public.tla_v81_public_branding_identity() ?| ARRAY['paybill','account_number'] AS public_payment_details,
 (SELECT count(*) FROM pg_trigger WHERE tgname='tla_v81_issuer' AND NOT tgisinternal AND tgenabled IN ('O','A')) AS issuer_triggers,
 (SELECT count(*) FROM public.tla_business_profiles WHERE id='hometime') AS hometime_profiles;
