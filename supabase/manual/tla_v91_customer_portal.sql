-- After v9.0. Private bearer links, one customer response per quotation, admin review.
-- No payment initiation, public table access, or direct conversion into orders.
BEGIN;
CREATE TABLE public.tla_customer_links(
 quote_id bigint PRIMARY KEY REFERENCES public.branding_quotes(id) ON DELETE RESTRICT,
 token_hash bytea NOT NULL UNIQUE CHECK(octet_length(token_hash)=32),
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 revoked_at timestamptz,
 decision_enabled boolean NOT NULL,
 CHECK(expires_at>created_at)
);
CREATE TABLE public.tla_customer_responses(
 quote_id bigint PRIMARY KEY REFERENCES public.branding_quotes(id) ON DELETE RESTRICT,
 decision text NOT NULL CHECK(decision IN ('accepted','rejected')),
 respondent text NOT NULL CHECK(length(btrim(respondent)) BETWEEN 2 AND 120),
 note text NOT NULL CHECK(length(note)<=500),
 confirmed_total bigint NOT NULL CHECK(confirmed_total>0),
 submitted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tla_customer_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tla_customer_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_customer_links,public.tla_customer_responses FROM PUBLIC,anon,authenticated,service_role;
-- Administrators may view link metadata, not the hash; response is private.
GRANT SELECT(quote_id,expires_at,created_at,revoked_at,decision_enabled) ON public.tla_customer_links TO authenticated;
GRANT SELECT ON public.tla_customer_responses TO authenticated;
CREATE POLICY tla_v91_links_admin ON public.tla_customer_links FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));
CREATE POLICY tla_v91_responses_admin ON public.tla_customer_responses FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));

-- Internal whitelist projection: no customer contacts, private storage paths, payment references, costs, or internal notes.
CREATE FUNCTION public.tla_v91_quote_view(p_quote_id bigint) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.tla_issued_bundle_quotes%ROWTYPE; s public.tla_issued_quotes%ROWTYPE;
 r public.branding_quotes%ROWTYPE; o public.tla_commercial_orders%ROWTYPE; d text; response text;
 design jsonb; items jsonb; terms jsonb; totals jsonb; issued timestamptz; validity timestamptz; issuer jsonb; amount bigint; kind text;
BEGIN
 SELECT * INTO r FROM public.branding_quotes WHERE id=p_quote_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO b FROM public.tla_issued_bundle_quotes WHERE quote_id=p_quote_id;
 IF FOUND THEN
  IF b.business_id IS DISTINCT FROM 'hometime' OR b.issuer_snapshot IS NULL THEN RETURN NULL; END IF;
  kind:='collection'; issuer:=b.issuer_snapshot; amount:=b.total; issued:=b.issued_at; validity:=b.issued_at+make_interval(days=>(b.terms->>'validDays')::integer);
  SELECT coalesce(jsonb_agg(jsonb_build_object('label',l->>'label','quantity',l->'source'->'quantity','method',l->>'method','total',l->'total') ORDER BY idx),'[]'::jsonb) INTO items FROM jsonb_array_elements(b.lines) WITH ORDINALITY AS x(l,idx);
  terms:=jsonb_build_object('leadDays',b.terms->'leadDays','notes',b.terms->>'notes');
  totals:=jsonb_build_object('merchandise',b.totals->'merchandise','branding',b.totals->'branding','setup',b.totals->'setup','lineDiscount',b.totals->'lineDiscount','packageDiscount',b.totals->'packageDiscount','delivery',b.totals->'delivery','tax',b.totals->'tax');
 ELSE
  SELECT * INTO s FROM public.tla_issued_quotes WHERE quote_id=p_quote_id;
  IF NOT FOUND OR s.business_id IS DISTINCT FROM 'hometime' OR s.issuer_snapshot IS NULL THEN RETURN NULL; END IF;
  kind:='single'; issuer:=s.issuer_snapshot; amount:=s.total; issued:=s.issued_at;
  SELECT spec INTO design FROM public.tla_quote_specs WHERE quote_id=p_quote_id;
  IF design IS NULL THEN RETURN NULL; END IF;
  items:=jsonb_build_array(jsonb_build_object('label',design->>'product','quantity',s.quantity,'method',s.front_method||' / '||s.back_method,'total',s.total,'color',design->>'color','sizes',design->'sizes'));
  totals:=jsonb_build_object('merchandise',s.garment,'frontBranding',s.front_total,'backBranding',s.back_total,'setup',s.setup,'lineDiscount',s.discount);
 END IF;
 SELECT decision INTO d FROM public.tla_commercial_decisions WHERE quote_id=p_quote_id;
 SELECT decision INTO response FROM public.tla_customer_responses WHERE quote_id=p_quote_id;
 SELECT * INTO o FROM public.tla_commercial_orders WHERE quote_id=p_quote_id;
 IF r.status IS DISTINCT FROM 'quoted' AND o.quote_id IS NULL AND d IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('quoteId',p_quote_id,'kind',kind,'issuedAt',issued,'validUntil',validity,'total',amount,
 'issuer',jsonb_build_object('registeredName',issuer->>'registeredName','phone',issuer->>'phone','email',issuer->>'email','logoKey',issuer->>'logoKey'),
 'items',items,'totals',totals,'terms',terms,'customerResponse',response,'adminDecision',d,
 'order',CASE WHEN o.quote_id IS NOT NULL THEN jsonb_build_object('reference','HBG-'||o.quote_id,'stage',o.stage,'total',o.total,'paid',o.paid,'balance',o.total-o.paid) ELSE NULL END,
 'open',r.status='quoted' AND d IS NULL AND response IS NULL AND (validity IS NULL OR validity>=now()));
END $$;
REVOKE ALL ON FUNCTION public.tla_v91_quote_view(bigint) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.tla_v91_create_link(p_quote_id bigint,p_token text,p_days integer,p_enable_decision boolean)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v jsonb; expiry timestamptz;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' OR p_days IS NULL OR p_days NOT BETWEEN 1 AND 90 OR p_enable_decision IS NULL THEN RAISE EXCEPTION 'Invalid link parameters'; END IF;
 PERFORM 1 FROM public.branding_quotes WHERE id=p_quote_id FOR UPDATE;
 v:=public.tla_v91_quote_view(p_quote_id);
 IF v IS NULL THEN RAISE EXCEPTION 'Eligible Hometime quotation required'; END IF;
 IF p_enable_decision AND (v->>'open') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Quotation is not open for response'; END IF;
 expiry:=now()+make_interval(days=>p_days);
 INSERT INTO public.tla_customer_links(quote_id,token_hash,expires_at,created_by,decision_enabled)
 VALUES(p_quote_id,sha256(convert_to(p_token,'UTF8')),expiry,auth.uid(),p_enable_decision)
 ON CONFLICT(quote_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_at=now(),created_by=excluded.created_by,revoked_at=NULL,decision_enabled=excluded.decision_enabled;
 RETURN expiry;
END $$;
CREATE FUNCTION public.tla_v91_revoke_link(p_quote_id bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 PERFORM 1 FROM public.branding_quotes WHERE id=p_quote_id FOR UPDATE;
 UPDATE public.tla_customer_links SET revoked_at=now() WHERE quote_id=p_quote_id AND revoked_at IS NULL;
END $$;
CREATE FUNCTION public.tla_v91_read(p_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE l public.tla_customer_links%ROWTYPE; v jsonb;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO l FROM public.tla_customer_links WHERE token_hash=sha256(convert_to(p_token,'UTF8')) AND revoked_at IS NULL AND expires_at>now();
 IF NOT FOUND THEN RETURN NULL; END IF;
 v:=public.tla_v91_quote_view(l.quote_id);
 IF v IS NULL THEN RETURN NULL; END IF;
 RETURN v||jsonb_build_object('canRespond',l.decision_enabled AND (v->>'open')='true','linkExpiresAt',l.expires_at);
END $$;
CREATE FUNCTION public.tla_v91_respond(p_token text,p_decision text,p_name text,p_note text,p_total bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q bigint; l public.tla_customer_links%ROWTYPE; v jsonb;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Link unavailable'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('accepted','rejected') OR length(btrim(coalesce(p_name,''))) NOT BETWEEN 2 AND 120 OR length(coalesce(p_note,''))>500 THEN RAISE EXCEPTION 'Invalid response'; END IF;
 SELECT quote_id INTO q FROM public.tla_customer_links WHERE token_hash=sha256(convert_to(p_token,'UTF8'));
 IF NOT FOUND THEN RAISE EXCEPTION 'Link unavailable'; END IF;
 -- Same lock ordering as link creation, revocation and v9.0 admin decision.
 PERFORM 1 FROM public.branding_quotes WHERE id=q FOR UPDATE;
 SELECT * INTO l FROM public.tla_customer_links WHERE quote_id=q FOR UPDATE;
 IF NOT FOUND OR l.token_hash<>sha256(convert_to(p_token,'UTF8')) OR l.revoked_at IS NOT NULL OR l.expires_at<=now() OR NOT l.decision_enabled THEN RAISE EXCEPTION 'Link unavailable'; END IF;
 v:=public.tla_v91_quote_view(q);
 IF v IS NULL OR (v->>'open') IS DISTINCT FROM 'true' OR p_total IS DISTINCT FROM (v->>'total')::bigint THEN RAISE EXCEPTION 'Quotation cannot accept a response'; END IF;
 INSERT INTO public.tla_customer_responses(quote_id,decision,respondent,note,confirmed_total) VALUES(q,p_decision,btrim(p_name),btrim(coalesce(p_note,'')),p_total);
END $$;
REVOKE ALL ON FUNCTION public.tla_v91_create_link(bigint,text,integer,boolean),public.tla_v91_revoke_link(bigint),public.tla_v91_read(text),public.tla_v91_respond(text,text,text,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.tla_v91_create_link(bigint,text,integer,boolean),public.tla_v91_revoke_link(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v91_read(text),public.tla_v91_respond(text,text,text,text,bigint) TO anon,authenticated;
COMMIT;
