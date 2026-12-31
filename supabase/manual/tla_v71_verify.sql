SELECT (SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename='tla_bundle_specs') AS bundle_rls,
  has_table_privilege('anon','public.tla_bundle_specs','SELECT') AS anon_can_read,
  has_function_privilege('anon','public.tla_v71_create_bundle(jsonb,text,jsonb)','EXECUTE') AS anon_can_create_direct,
  has_table_privilege('authenticated','public.tla_bundle_specs','UPDATE') AS authenticated_can_modify;
