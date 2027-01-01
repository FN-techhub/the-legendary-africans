-- v9 commercial operations: administrator-recorded approvals and manually reconciled payments.
-- No public write routes, payment initiation, callbacks, or tax invoice integration.
BEGIN;
CREATE TABLE public.tla_commercial_decisions(
 quote_id bigint PRIMARY KEY REFERENCES public.branding_quotes(id) ON DELETE RESTRICT,
 decision text NOT NULL CHECK(decision IN ('accepted','rejected')),
 evidence text NOT NULL CHECK(length(btrim(evidence)) BETWEEN 3 AND 1000),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 recorded_by uuid NOT NULL REFERENCES auth.users(id)
);
CREATE TABLE public.tla_commercial_orders(
 quote_id bigint PRIMARY KEY REFERENCES public.tla_commercial_decisions(quote_id),
 business_id text NOT NULL REFERENCES public.tla_business_profiles(id),
 kind text NOT NULL CHECK(kind IN ('single','collection')),
 issuer jsonb NOT NULL, customer jsonb NOT NULL, specification jsonb NOT NULL,
 total bigint NOT NULL CHECK(total BETWEEN 1 AND 5000000000000),
 paid bigint NOT NULL DEFAULT 0 CHECK(paid BETWEEN 0 AND total),
 cost bigint NOT NULL DEFAULT 0 CHECK(cost BETWEEN 0 AND 5000000000000),
 stage text NOT NULL DEFAULT 'accepted' CHECK(stage IN ('accepted','artwork_approved','production','quality_checked','dispatched','delivered')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.tla_commercial_payments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quote_id bigint NOT NULL REFERENCES public.tla_commercial_orders(quote_id),
 reference text NOT NULL UNIQUE CHECK(reference ~ '^[A-Z0-9]{6,32}$'),
 amount bigint NOT NULL CHECK(amount BETWEEN 1 AND 5000000000000),
 received_on date NOT NULL,
 evidence text NOT NULL CHECK(length(btrim(evidence)) BETWEEN 3 AND 500),
 recorded_at timestamptz NOT NULL DEFAULT now(), recorded_by uuid NOT NULL REFERENCES auth.users(id),
 reversed_at timestamptz, reversed_by uuid REFERENCES auth.users(id), reversal_reason text
);
CREATE TABLE public.tla_commercial_expenses(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quote_id bigint NOT NULL REFERENCES public.tla_commercial_orders(quote_id),
 reference text NOT NULL UNIQUE CHECK(length(reference) BETWEEN 3 AND 80),
 label text NOT NULL CHECK(length(btrim(label)) BETWEEN 3 AND 200),
 amount bigint NOT NULL CHECK(amount BETWEEN 1 AND 5000000000000),
 incurred_on date NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(), recorded_by uuid NOT NULL REFERENCES auth.users(id),
 reversed_at timestamptz, reversed_by uuid REFERENCES auth.users(id), reversal_reason text
);
CREATE TABLE public.tla_commercial_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quote_id bigint NOT NULL REFERENCES public.tla_commercial_orders(quote_id),
 event text NOT NULL, note text NOT NULL CHECK(length(btrim(note)) BETWEEN 3 AND 1000),
 recorded_at timestamptz NOT NULL DEFAULT now(), recorded_by uuid NOT NULL REFERENCES auth.users(id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['tla_commercial_decisions','tla_commercial_orders','tla_commercial_payments','tla_commercial_expenses','tla_commercial_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY commercial_admin_read ON public.%I FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()))',t);
 END LOOP;
END $$;

CREATE FUNCTION public.tla_v90_decide(p_quote_id bigint,p_decision text,p_evidence text,p_confirm_total bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.branding_quotes%ROWTYPE; b public.tla_issued_bundle_quotes%ROWTYPE; s public.tla_issued_quotes%ROWTYPE;
 k text; issuer_data jsonb; cust jsonb; spec jsonb; amount bigint; issued_business text;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('accepted','rejected') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
 SELECT * INTO r FROM public.branding_quotes WHERE id=p_quote_id FOR UPDATE;
 IF NOT FOUND OR r.status IS DISTINCT FROM 'quoted' THEN RAISE EXCEPTION 'An issued, open quotation is required'; END IF;
 SELECT * INTO b FROM public.tla_issued_bundle_quotes WHERE quote_id=p_quote_id;
 IF FOUND THEN
  k:='collection'; issuer_data:=b.issuer_snapshot; issued_business:=b.business_id; cust:=b.customer; amount:=b.total;
  spec:=jsonb_build_object('collection',b.collection,'lines',b.lines,'terms',b.terms,'totals',b.totals);
  IF p_decision='accepted' AND now()>b.issued_at+make_interval(days=>(b.terms->>'validDays')::integer) THEN RAISE EXCEPTION 'Quotation expired'; END IF;
 ELSE
  SELECT * INTO s FROM public.tla_issued_quotes WHERE quote_id=p_quote_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Issued quotation required'; END IF;
  k:='single'; issuer_data:=s.issuer_snapshot; issued_business:=s.business_id; amount:=s.total;
  cust:=jsonb_build_object('name',coalesce(r.name,''),'email',coalesce(r.email,''),'phone',coalesce(r.phone,''));
  SELECT jsonb_build_object('design',q.spec,'front_method',s.front_method,'back_method',s.back_method,'quantity',s.quantity,'garment',s.garment,'front_total',s.front_total,'back_total',s.back_total,'setup',s.setup,'discount',s.discount) INTO spec FROM public.tla_quote_specs q WHERE q.quote_id=p_quote_id;
 END IF;
 IF issued_business IS DISTINCT FROM 'hometime' OR issuer_data IS NULL OR spec IS NULL THEN RAISE EXCEPTION 'Only Hometime issued quotations are eligible'; END IF;
 IF p_confirm_total IS DISTINCT FROM amount THEN RAISE EXCEPTION 'Confirm the locked total'; END IF;
 INSERT INTO public.tla_commercial_decisions VALUES(p_quote_id,p_decision,btrim(p_evidence),now(),auth.uid());
 IF p_decision='accepted' THEN
  INSERT INTO public.tla_commercial_orders(quote_id,business_id,kind,issuer,customer,specification,total) VALUES(p_quote_id,issued_business,k,issuer_data,cust,spec,amount);
  INSERT INTO public.tla_commercial_events(quote_id,event,note,recorded_by) VALUES(p_quote_id,'accepted',btrim(p_evidence),auth.uid());
 END IF;
END $$;

CREATE FUNCTION public.tla_v90_record_payment(p_quote_id bigint,p_reference text,p_amount bigint,p_received_on date,p_evidence text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.tla_commercial_orders%ROWTYPE; payment_id uuid;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT * INTO o FROM public.tla_commercial_orders WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Accepted order required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tla_business_profiles WHERE id=o.business_id AND paybill IS NOT NULL AND account_number IS NOT NULL) THEN RAISE EXCEPTION 'Configure confirmed private receiving account first'; END IF;
 IF p_amount IS NULL OR p_amount<=0 OR p_amount>o.total-o.paid THEN RAISE EXCEPTION 'Amount exceeds remaining balance or is invalid'; END IF;
 IF p_received_on IS NULL OR p_received_on>(now() AT TIME ZONE 'Africa/Nairobi')::date THEN RAISE EXCEPTION 'Invalid received date'; END IF;
 INSERT INTO public.tla_commercial_payments(quote_id,reference,amount,received_on,evidence,recorded_by)
 VALUES(p_quote_id,upper(btrim(p_reference)),p_amount,p_received_on,btrim(p_evidence),auth.uid()) RETURNING id INTO payment_id;
 UPDATE public.tla_commercial_orders SET paid=paid+p_amount WHERE quote_id=p_quote_id;
 INSERT INTO public.tla_commercial_events(quote_id,event,note,recorded_by) VALUES(p_quote_id,'payment_recorded','Manually reconciled payment '||upper(btrim(p_reference)),auth.uid());
 RETURN payment_id;
END $$;
CREATE FUNCTION public.tla_v90_reverse_payment(p_payment uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q bigint; o public.tla_commercial_orders%ROWTYPE; p public.tla_commercial_payments%ROWTYPE;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT quote_id INTO q FROM public.tla_commercial_payments WHERE id=p_payment;
 SELECT * INTO o FROM public.tla_commercial_orders WHERE quote_id=q FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
 SELECT * INTO p FROM public.tla_commercial_payments WHERE id=p_payment FOR UPDATE;
 IF p.reversed_at IS NOT NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Invalid reversal'; END IF;
 UPDATE public.tla_commercial_payments SET reversed_at=now(),reversed_by=auth.uid(),reversal_reason=btrim(p_reason) WHERE id=p_payment;
 UPDATE public.tla_commercial_orders SET paid=paid-p.amount WHERE quote_id=q;
 INSERT INTO public.tla_commercial_events(quote_id,event,note,recorded_by) VALUES(q,'payment_reversed',btrim(p_reason),auth.uid());
END $$;
CREATE FUNCTION public.tla_v90_record_expense(p_quote_id bigint,p_reference text,p_label text,p_amount bigint,p_incurred_on date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 PERFORM 1 FROM public.tla_commercial_orders WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Accepted order required'; END IF;
 IF p_incurred_on IS NULL OR p_incurred_on>(now() AT TIME ZONE 'Africa/Nairobi')::date THEN RAISE EXCEPTION 'Invalid expense date'; END IF;
 INSERT INTO public.tla_commercial_expenses(quote_id,reference,label,amount,incurred_on,recorded_by)
 VALUES(p_quote_id,upper(btrim(p_reference)),btrim(p_label),p_amount,p_incurred_on,auth.uid());
 UPDATE public.tla_commercial_orders SET cost=cost+p_amount WHERE quote_id=p_quote_id;
END $$;
CREATE FUNCTION public.tla_v90_reverse_expense(p_expense uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q bigint; e public.tla_commercial_expenses%ROWTYPE;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT quote_id INTO q FROM public.tla_commercial_expenses WHERE id=p_expense;
 PERFORM 1 FROM public.tla_commercial_orders WHERE quote_id=q FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found'; END IF;
 SELECT * INTO e FROM public.tla_commercial_expenses WHERE id=p_expense FOR UPDATE;
 IF e.reversed_at IS NOT NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Invalid reversal'; END IF;
 UPDATE public.tla_commercial_expenses SET reversed_at=now(),reversed_by=auth.uid(),reversal_reason=btrim(p_reason) WHERE id=p_expense;
 UPDATE public.tla_commercial_orders SET cost=cost-e.amount WHERE quote_id=q;
 INSERT INTO public.tla_commercial_events(quote_id,event,note,recorded_by) VALUES(q,'expense_reversed',btrim(p_reason),auth.uid());
END $$;
CREATE FUNCTION public.tla_v90_advance(p_quote_id bigint,p_next text,p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.tla_commercial_orders%ROWTYPE; expected text;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT * INTO o FROM public.tla_commercial_orders WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Accepted order required'; END IF;
 expected:=CASE o.stage WHEN 'accepted' THEN 'artwork_approved' WHEN 'artwork_approved' THEN 'production' WHEN 'production' THEN 'quality_checked' WHEN 'quality_checked' THEN 'dispatched' WHEN 'dispatched' THEN 'delivered' END;
 IF expected IS NULL OR p_next IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Invalid production transition'; END IF;
 IF p_next='dispatched' AND o.paid<>o.total THEN RAISE EXCEPTION 'Full payment required before dispatch'; END IF;
 UPDATE public.tla_commercial_orders SET stage=p_next WHERE quote_id=p_quote_id;
 INSERT INTO public.tla_commercial_events(quote_id,event,note,recorded_by) VALUES(p_quote_id,p_next,btrim(p_note),auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.tla_v90_decide(bigint,text,text,bigint),public.tla_v90_record_payment(bigint,text,bigint,date,text),public.tla_v90_reverse_payment(uuid,text),public.tla_v90_record_expense(bigint,text,text,bigint,date),public.tla_v90_reverse_expense(uuid,text),public.tla_v90_advance(bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.tla_v90_decide(bigint,text,text,bigint),public.tla_v90_record_payment(bigint,text,bigint,date,text),public.tla_v90_reverse_payment(uuid,text),public.tla_v90_record_expense(bigint,text,text,bigint,date),public.tla_v90_reverse_expense(uuid,text),public.tla_v90_advance(bigint,text,text) TO authenticated;
COMMIT;
