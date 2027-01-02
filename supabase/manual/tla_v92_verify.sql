SELECT
 (SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename='tla_order_deliveries') AS delivery_rls,
 has_table_privilege('anon','public.tla_order_deliveries','SELECT') AS anon_read,
 has_table_privilege('authenticated','public.tla_order_deliveries','INSERT,UPDATE,DELETE') AS direct_write,
 has_function_privilege('anon','public.tla_v92_save_delivery(bigint,text,text,text,text,text,boolean)','EXECUTE') AS anon_save,
 has_function_privilege('anon','public.tla_v92_delivery_event(bigint,text,text)','EXECUTE') AS anon_dispatch,
 has_function_privilege('anon','public.tla_v92_read(text)','EXECUTE') AS token_read;
