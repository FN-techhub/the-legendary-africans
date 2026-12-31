-- Apply once after v5.1, database backup, and explicit admin smoke test.
-- No UID replacement. Existing order/payment/signup policies are unchanged.
BEGIN;
DO $$ BEGIN
  IF to_regprocedure('public.tla_is_admin()') IS NULL OR to_regclass('public.tla_admin_members') IS NULL THEN
    RAISE EXCEPTION 'Install v5.1 first';
  END IF;
  IF EXISTS(SELECT 1 FROM storage.buckets WHERE id='tla-private-branding') THEN RAISE EXCEPTION 'Bucket already exists; inspect before proceeding'; END IF;
END $$;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('tla-private-branding','tla-private-branding',false,2500000,ARRAY['image/jpeg','application/json']);
-- Restrictive policies protect this bucket even if another permissive policy is broad.
CREATE POLICY tla_v6_artwork_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (bucket_id<>'tla-private-branding' OR (SELECT public.tla_is_admin()));
CREATE POLICY tla_v6_artwork_anon_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO anon
  USING (bucket_id<>'tla-private-branding');
CREATE POLICY tla_v6_artwork_admin_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='tla-private-branding' AND (SELECT public.tla_is_admin()));
CREATE POLICY tla_v6_artwork_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO anon,authenticated
  WITH CHECK (bucket_id<>'tla-private-branding');
CREATE POLICY tla_v6_artwork_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon,authenticated
  USING (bucket_id<>'tla-private-branding') WITH CHECK (bucket_id<>'tla-private-branding');
CREATE POLICY tla_v6_artwork_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO anon,authenticated
  USING (bucket_id<>'tla-private-branding');

CREATE TABLE public.tla_quote_specs (
  quote_id bigint PRIMARY KEY REFERENCES public.branding_quotes(id) ON DELETE RESTRICT,
  spec jsonb NOT NULL,
  folder uuid NOT NULL UNIQUE,
  has_project boolean NOT NULL DEFAULT false
);
ALTER TABLE public.tla_quote_specs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_quote_specs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tla_quote_specs TO authenticated;
GRANT SELECT,INSERT ON public.tla_quote_specs TO service_role;
CREATE POLICY tla_v6_specs_admin ON public.tla_quote_specs FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));

-- Shared server-side quota: 20 submissions / ten minutes and 3 per email.
-- Not a replacement for production edge bot protection.
CREATE TABLE public.tla_upload_reservations (created_at timestamptz NOT NULL DEFAULT now(), email_hash text NOT NULL);
ALTER TABLE public.tla_upload_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_upload_reservations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.tla_upload_reservations TO service_role;
CREATE FUNCTION public.tla_v6_reserve_upload(p_key text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF p_key IS NULL OR p_key !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(2026123106);
  DELETE FROM public.tla_upload_reservations WHERE created_at<now()-interval '10 minutes';
  IF (SELECT count(*) FROM public.tla_upload_reservations)>=20 OR
     (SELECT count(*) FROM public.tla_upload_reservations WHERE email_hash=p_key)>=3 THEN RETURN false; END IF;
  INSERT INTO public.tla_upload_reservations(email_hash) VALUES(p_key);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.tla_v6_reserve_upload(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v6_reserve_upload(text) TO service_role;

-- One atomic DB transaction ties a new quote to its private attachment folder.
CREATE FUNCTION public.tla_v6_create_request(p_request jsonb,p_spec jsonb,p_folder uuid,p_project boolean)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE q bigint;
BEGIN
  INSERT INTO public.branding_quotes(name,email,phone,service_type,quantity,details,status)
  VALUES(p_request->>'name',p_request->>'email',p_request->>'phone',p_request->>'service_type',p_request->>'quantity',p_request->>'details','new') RETURNING id INTO q;
  INSERT INTO public.tla_quote_specs VALUES(q,p_spec,p_folder,p_project);
  RETURN q;
END $$;
REVOKE ALL ON FUNCTION public.tla_v6_create_request(jsonb,jsonb,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v6_create_request(jsonb,jsonb,uuid,boolean) TO service_role;

CREATE TABLE public.tla_rate_cards (
  product text PRIMARY KEY CHECK(product IN ('Oversized cotton T-shirt','Pullover hoodie','Zip hoodie','Polo shirt','Crewneck sweatshirt','Classic cap','Canvas tote bag')),
  garment integer NOT NULL CHECK(garment BETWEEN 0 AND 100000000),
  dtf integer NOT NULL CHECK(dtf BETWEEN 0 AND 100000000),
  screen integer NOT NULL CHECK(screen BETWEEN 0 AND 100000000),
  embroidery integer NOT NULL CHECK(embroidery BETWEEN 0 AND 100000000),
  heat integer NOT NULL CHECK(heat BETWEEN 0 AND 100000000),
  setup integer NOT NULL CHECK(setup BETWEEN 0 AND 100000000),
  bulk_min integer NOT NULL CHECK(bulk_min BETWEEN 1 AND 10000),
  discount_bps integer NOT NULL CHECK(discount_bps BETWEEN 0 AND 10000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tla_rate_cards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_rate_cards FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.tla_rate_cards TO authenticated;
CREATE POLICY tla_v6_rates_admin ON public.tla_rate_cards FOR ALL TO authenticated USING ((SELECT public.tla_is_admin())) WITH CHECK ((SELECT public.tla_is_admin()));

CREATE TABLE public.tla_issued_quotes (
  quote_id bigint PRIMARY KEY REFERENCES public.branding_quotes(id) ON DELETE RESTRICT,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  front_method text NOT NULL, back_method text NOT NULL,
  quantity integer NOT NULL, rate_snapshot jsonb NOT NULL,
  garment bigint NOT NULL, front_total bigint NOT NULL, back_total bigint NOT NULL,
  setup bigint NOT NULL, discount bigint NOT NULL, total bigint NOT NULL,
  CHECK(total=garment+front_total+back_total+setup-discount AND total>=0)
);
ALTER TABLE public.tla_issued_quotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_issued_quotes FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tla_issued_quotes TO authenticated;
CREATE POLICY tla_v6_issued_admin ON public.tla_issued_quotes FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));

-- Admin-only immutable pricing snapshot; all rates and quantities read from the DB.
CREATE FUNCTION public.tla_v6_issue_quote(p_quote_id bigint,p_front text,p_back text,p_expected_total bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.tla_rate_cards%ROWTYPE; s jsonb; q integer; current_status text;
  gf bigint; ff bigint; bf bigint; sf bigint; d bigint; t bigint;
BEGIN
  IF NOT public.tla_is_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
  SELECT status INTO current_status FROM public.branding_quotes WHERE id=p_quote_id FOR UPDATE;
  IF NOT FOUND OR coalesce(current_status,'new') NOT IN ('new','reviewing') THEN RAISE EXCEPTION 'Request is not ready for quotation'; END IF;
  SELECT spec INTO s FROM public.tla_quote_specs WHERE quote_id=p_quote_id;
  IF s IS NULL THEN RAISE EXCEPTION 'Legacy request: no structured specification'; END IF;
  IF p_front IS NULL OR p_back IS NULL OR p_front NOT IN ('Unbranded','DTF transfer','Screen printing','Embroidery','Heat transfer') OR p_back NOT IN ('Unbranded','DTF transfer','Screen printing','Embroidery','Heat transfer') THEN RAISE EXCEPTION 'Confirm printing methods'; END IF;
  IF (s->>'frontMethod'='Unbranded') IS DISTINCT FROM (p_front='Unbranded') OR (s->>'backMethod'='Unbranded') IS DISTINCT FROM (p_back='Unbranded') THEN RAISE EXCEPTION 'Cannot add or remove branded sides'; END IF;
  SELECT sum((v->>'quantity')::integer)::integer INTO q FROM jsonb_array_elements(s->'sizes') v;
  IF q IS NULL OR q<1 OR q>10000 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT * INTO r FROM public.tla_rate_cards WHERE product=s->>'product';
  IF NOT FOUND THEN RAISE EXCEPTION 'Save a rate card for this garment first'; END IF;
  gf:=q::bigint*r.garment;
  ff:=q::bigint*(CASE p_front WHEN 'DTF transfer' THEN r.dtf WHEN 'Screen printing' THEN r.screen WHEN 'Embroidery' THEN r.embroidery WHEN 'Heat transfer' THEN r.heat ELSE 0 END);
  bf:=q::bigint*(CASE p_back WHEN 'DTF transfer' THEN r.dtf WHEN 'Screen printing' THEN r.screen WHEN 'Embroidery' THEN r.embroidery WHEN 'Heat transfer' THEN r.heat ELSE 0 END);
  sf:=CASE WHEN p_front='Unbranded' AND p_back='Unbranded' THEN 0 ELSE r.setup END;
  d:=CASE WHEN q>=r.bulk_min THEN ((gf+ff+bf)*r.discount_bps+5000)/10000 ELSE 0 END;
  t:=gf+ff+bf+sf-d;
  IF p_expected_total IS DISTINCT FROM t THEN RAISE EXCEPTION 'Rates changed; refresh before issuing'; END IF;
  INSERT INTO public.tla_issued_quotes(quote_id,issued_by,front_method,back_method,quantity,rate_snapshot,garment,front_total,back_total,setup,discount,total)
  VALUES(p_quote_id,auth.uid(),p_front,p_back,q,to_jsonb(r),gf,ff,bf,sf,d,t);
  UPDATE public.branding_quotes SET status='quoted' WHERE id=p_quote_id;
  RETURN t;
END $$;
REVOKE ALL ON FUNCTION public.tla_v6_issue_quote(bigint,text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v6_issue_quote(bigint,text,text,bigint) TO authenticated;
COMMIT;
