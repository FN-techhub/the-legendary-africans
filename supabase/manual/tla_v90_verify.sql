SELECT
 (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('tla_commercial_decisions','tla_commercial_orders','tla_commercial_payments','tla_commercial_expenses','tla_commercial_events') AND rowsecurity) AS private_tables,
 has_table_privilege('anon','public.tla_commercial_orders','SELECT') AS anon_read,
 has_table_privilege('authenticated','public.tla_commercial_payments','INSERT,UPDATE,DELETE') AS direct_write,
 has_function_privilege('anon','public.tla_v90_record_payment(bigint,text,bigint,date,text)','EXECUTE') AS anon_record_payment,
 has_function_privilege('authenticated','public.tla_v90_decide(bigint,text,text,bigint)','EXECUTE') AS admin_rpc_available;
