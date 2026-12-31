-- Apply once after v6, database backup and successful local build.
BEGIN;
DO $$ BEGIN IF to_regprocedure('public.tla_v6_reserve_upload(text)') IS NULL THEN RAISE EXCEPTION 'Install v6 first'; END IF; END $$;
CREATE TABLE public.tla_bundle_specs (
  quote_id bigint PRIMARY KEY REFERENCES public.branding_quotes(id) ON DELETE RESTRICT,
  collection text NOT NULL CHECK(collection IN ('schools','birthdays','corporate','events','sports','weddings','hospitality','creators')),
  lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines) BETWEEN 1 AND 24)
);
ALTER TABLE public.tla_bundle_specs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_bundle_specs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tla_bundle_specs TO authenticated;
GRANT SELECT,INSERT ON public.tla_bundle_specs TO service_role;
CREATE POLICY tla_v71_bundle_admin ON public.tla_bundle_specs FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));
CREATE FUNCTION public.tla_v71_create_bundle(p_request jsonb,p_collection text,p_lines jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE q bigint;
BEGIN
  INSERT INTO public.branding_quotes(name,email,phone,service_type,quantity,details,status)
  VALUES(p_request->>'name',p_request->>'email',p_request->>'phone',p_request->>'service_type',p_request->>'quantity',p_request->>'details','new') RETURNING id INTO q;
  INSERT INTO public.tla_bundle_specs(quote_id,collection,lines) VALUES(q,p_collection,p_lines);
  RETURN q;
END $$;
REVOKE ALL ON FUNCTION public.tla_v71_create_bundle(jsonb,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v71_create_bundle(jsonb,text,jsonb) TO service_role;
COMMIT;
