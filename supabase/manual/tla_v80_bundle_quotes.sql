-- Apply once after v7.4 and a verified DB backup. No pricing defaults, payments or storage changes.
BEGIN;
DO $$ BEGIN
 IF to_regclass('public.tla_bundle_specs') IS NULL OR to_regclass('public.tla_bundle_artwork') IS NULL OR to_regclass('public.tla_issued_quotes') IS NULL OR to_regprocedure('public.tla_is_admin()') IS NULL THEN RAISE EXCEPTION 'Install prior branding migrations first'; END IF;
END $$;
CREATE TABLE public.tla_issued_bundle_quotes(
 quote_id bigint PRIMARY KEY REFERENCES public.tla_bundle_specs(quote_id) ON DELETE RESTRICT,
 issued_at timestamptz NOT NULL DEFAULT now(),
 issued_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 collection text NOT NULL,
 customer jsonb NOT NULL,
 lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines) BETWEEN 1 AND 24),
 terms jsonb NOT NULL,
 totals jsonb NOT NULL,
 total bigint NOT NULL CHECK(total>0 AND total=(totals->>'total')::bigint)
);
ALTER TABLE public.tla_issued_bundle_quotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_issued_bundle_quotes FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.tla_issued_bundle_quotes TO authenticated;
CREATE POLICY tla_v80_issued_admin ON public.tla_issued_bundle_quotes FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));

-- Internal numeric parser: reject missing, string, fractional, negative or over-limit cents.
CREATE FUNCTION public.tla_v80_amount(p jsonb) RETURNS bigint
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'number' OR p::text !~ '^[0-9]{1,9}$' OR (p::text)::numeric>100000000 THEN RAISE EXCEPTION 'Invalid amount'; END IF;
 RETURN (p::text)::bigint;
END $$;
REVOKE ALL ON FUNCTION public.tla_v80_amount(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.tla_v80_issue_bundle(p_quote_id bigint,p_prices jsonb,p_terms jsonb,p_expected_total bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE request_row public.branding_quotes%ROWTYPE; bundle public.tla_bundle_specs%ROWTYPE;
 s jsonb; p jsonb; snapshot jsonb:='[]'::jsonb; qty bigint; units bigint:=0; n integer;
 u bigint; b bigint; setup bigint; d bigint; m bigint; br bigint;
 sum_m bigint:=0; sum_b bigint:=0; sum_s bigint:=0; sum_d bigint:=0;
 pkg bigint; delivery bigint; tax bigint; lead_days bigint; valid_days bigint; total bigint; ts jsonb; terms_snapshot jsonb;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT * INTO request_row FROM public.branding_quotes WHERE id=p_quote_id FOR UPDATE;
 IF NOT FOUND OR coalesce(request_row.status,'new') NOT IN ('new','reviewing') THEN RAISE EXCEPTION 'Request is not ready for quotation'; END IF;
 SELECT * INTO bundle FROM public.tla_bundle_specs WHERE quote_id=p_quote_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Structured collection required'; END IF;
 IF EXISTS(SELECT 1 FROM public.tla_issued_bundle_quotes WHERE quote_id=p_quote_id) OR EXISTS(SELECT 1 FROM public.tla_issued_quotes WHERE quote_id=p_quote_id) THEN RAISE EXCEPTION 'Quotation already issued'; END IF;
 IF p_prices IS NULL OR jsonb_typeof(p_prices)<>'array' OR jsonb_array_length(p_prices)<>jsonb_array_length(bundle.lines) OR p_terms IS NULL OR jsonb_typeof(p_terms)<>'object' THEN RAISE EXCEPTION 'Price every requested product'; END IF;
 IF (SELECT count(DISTINCT x->>'item') FROM jsonb_array_elements(bundle.lines) x)<>jsonb_array_length(bundle.lines) THEN RAISE EXCEPTION 'Invalid source items'; END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(bundle.lines) LOOP
  IF s->>'item' IS NULL OR jsonb_typeof(s->'quantity') IS DISTINCT FROM 'number' OR s->>'quantity' !~ '^[0-9]{1,5}$' THEN RAISE EXCEPTION 'Invalid source quantity'; END IF;
  qty:=(s->>'quantity')::bigint; units:=units+qty;
  IF qty<1 OR qty>10000 OR units>10000 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT count(*) INTO n FROM jsonb_array_elements(p_prices) x WHERE x->>'item'=s->>'item';
  IF n<>1 THEN RAISE EXCEPTION 'Price every requested product exactly once'; END IF;
  SELECT value INTO p FROM jsonb_array_elements(p_prices) WHERE value->>'item'=s->>'item';
  IF jsonb_typeof(p->'label') IS DISTINCT FROM 'string' OR length(trim(p->>'label')) NOT BETWEEN 1 AND 100 OR jsonb_typeof(p->'method') IS DISTINCT FROM 'string' OR p->>'method' NOT IN ('Unbranded','Embroidery','DTF transfer','Screen printing','Heat transfer','Sublimation','UV printing','Laser engraving','Digital printing','Vinyl / vehicle branding','Other confirmed method') THEN RAISE EXCEPTION 'Confirm product labels and branding methods'; END IF;
  u:=public.tla_v80_amount(p->'unit');b:=public.tla_v80_amount(p->'branding');setup:=public.tla_v80_amount(p->'setup');d:=public.tla_v80_amount(p->'discount');
  m:=qty*u; br:=qty*b;
  IF p->>'method'='Unbranded' AND (b<>0 OR setup<>0) THEN RAISE EXCEPTION 'Unbranded items cannot have branding charges'; END IF;
  IF d>m+br THEN RAISE EXCEPTION 'Line discount exceeds charges'; END IF;
  sum_m:=sum_m+m;sum_b:=sum_b+br;sum_s:=sum_s+setup;sum_d:=sum_d+d;
  snapshot:=snapshot||jsonb_build_array(jsonb_build_object('item',s->>'item','label',p->>'label','method',p->>'method','unit',u,'branding',b,'setup',setup,'discount',d,'source',s,'merchandise',m,'brandingTotal',br,'total',m+br+setup-d));
 END LOOP;
 pkg:=public.tla_v80_amount(p_terms->'packageDiscount');delivery:=public.tla_v80_amount(p_terms->'delivery');tax:=public.tla_v80_amount(p_terms->'tax');
 lead_days:=public.tla_v80_amount(p_terms->'leadDays');valid_days:=public.tla_v80_amount(p_terms->'validDays');
 IF lead_days NOT BETWEEN 1 AND 365 OR valid_days NOT BETWEEN 1 AND 365 OR jsonb_typeof(p_terms->'notes') IS DISTINCT FROM 'string' OR length(p_terms->>'notes')>1000 THEN RAISE EXCEPTION 'Invalid quotation terms'; END IF;
 IF pkg>sum_m+sum_b-sum_d THEN RAISE EXCEPTION 'Package discount exceeds remaining charges'; END IF;
 total:=sum_m+sum_b+sum_s-sum_d-pkg+delivery+tax;
 IF total<=0 OR total IS DISTINCT FROM p_expected_total THEN RAISE EXCEPTION 'Total mismatch; review pricing'; END IF;
 ts:=jsonb_build_object('merchandise',sum_m,'branding',sum_b,'setup',sum_s,'lineDiscount',sum_d,'packageDiscount',pkg,'delivery',delivery,'tax',tax,'total',total);
 terms_snapshot:=jsonb_build_object('packageDiscount',pkg,'delivery',delivery,'tax',tax,'leadDays',lead_days,'validDays',valid_days,'notes',p_terms->>'notes');
 INSERT INTO public.tla_issued_bundle_quotes(quote_id,issued_by,collection,customer,lines,terms,totals,total)
 VALUES(p_quote_id,auth.uid(),bundle.collection,jsonb_build_object('name',coalesce(request_row.name,''),'email',coalesce(request_row.email,''),'phone',coalesce(request_row.phone,'')),snapshot,terms_snapshot,ts,total);
 UPDATE public.branding_quotes SET status='quoted' WHERE id=p_quote_id;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.tla_v80_issue_bundle(bigint,jsonb,jsonb,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.tla_v80_issue_bundle(bigint,jsonb,jsonb,bigint) TO authenticated;

-- Status is not a substitute for issuance; existing single-item and legacy requests are unaffected.
CREATE FUNCTION public.tla_v80_bundle_status_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND EXISTS(SELECT 1 FROM public.tla_bundle_specs WHERE quote_id=NEW.id) THEN
  IF NEW.status='quoted' AND NOT EXISTS(SELECT 1 FROM public.tla_issued_bundle_quotes WHERE quote_id=NEW.id) THEN RAISE EXCEPTION 'Issue a collection quotation first'; END IF;
  IF EXISTS(SELECT 1 FROM public.tla_issued_bundle_quotes WHERE quote_id=NEW.id) AND coalesce(NEW.status,'new') NOT IN ('quoted','closed') THEN RAISE EXCEPTION 'Issued collection quotation is locked'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tla_v80_bundle_status_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tla_v80_bundle_status BEFORE UPDATE OF status ON public.branding_quotes FOR EACH ROW EXECUTE FUNCTION public.tla_v80_bundle_status_guard();
COMMIT;
