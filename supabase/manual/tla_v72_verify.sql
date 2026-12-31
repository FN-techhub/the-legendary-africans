SELECT (SELECT NOT public FROM storage.buckets WHERE id='tla-private-branding') AS bucket_private,
 (SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename='tla_bundle_artwork') AS artwork_rls,
 has_table_privilege('anon','public.tla_bundle_artwork','SELECT') AS anon_can_read,
 has_table_privilege('authenticated','public.tla_bundle_artwork','UPDATE') AS authenticated_can_edit,
 has_function_privilege('anon','public.tla_v72_create_bundle(jsonb,text,jsonb,uuid,jsonb)','EXECUTE') AS anon_can_create_direct,
 has_function_privilege('authenticated','public.tla_v72_create_bundle(jsonb,text,jsonb,uuid,jsonb)','EXECUTE') AS authenticated_can_create_direct;
