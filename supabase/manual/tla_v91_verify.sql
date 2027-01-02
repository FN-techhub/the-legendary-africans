SELECT
 (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('tla_customer_links','tla_customer_responses') AND rowsecurity) AS private_tables,
 has_table_privilege('anon','public.tla_customer_responses','SELECT,INSERT,UPDATE,DELETE') AS anon_table_access,
 has_column_privilege('authenticated','public.tla_customer_links','token_hash','SELECT') AS hash_read,
 has_function_privilege('anon','public.tla_v91_create_link(bigint,text,integer,boolean)','EXECUTE') AS anon_create_link,
 has_function_privilege('anon','public.tla_v91_read(text)','EXECUTE') AS token_read,
 has_function_privilege('anon','public.tla_v91_respond(text,text,text,text,bigint)','EXECUTE') AS token_response;
