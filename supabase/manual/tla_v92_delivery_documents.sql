-- After v9.1. Structured delivery details and private customer tracking.
-- Existing order totals, payments and issued quotations are unchanged.
BEGIN;
CREATE TABLE public.tla_order_deliveries(
 quote_id bigint PRIMARY KEY REFERENCES public.tla_commercial_orders(quote_id) ON DELETE RESTRICT,
 recipient text NOT NULL CHECK(length(btrim(recipient)) BETWEEN 2 AND 120),
 phone text NOT NULL CHECK(phone ~ '^[+0-9 ()-]{9,24}$' AND length(regexp_replace(phone,'[^0-9]','','g')) BETWEEN 9 AND 15),
 destination text NOT NULL CHECK(length(btrim(destination)) BETWEEN 3 AND 300),
 courier text NOT NULL CHECK(length(btrim(courier)) BETWEEN 2 AND 100),
 tracking_reference text NOT NULL CHECK(length(tracking_reference)<=80),
 share_tracking boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid NOT NULL REFERENCES auth.users(id),
 dispatched_at timestamptz,
 delivered_at timestamptz,
 CHECK(delivered_at IS NULL OR (dispatched_at IS NOT NULL AND delivered_at>=dispatched_at)),
 CHECK(NOT share_tracking OR length(btrim(tracking_reference))>=3)
);
ALTER TABLE public.tla_order_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_order_deliveries FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.tla_order_deliveries TO authenticated;
CREATE POLICY tla_v92_delivery_admin ON public.tla_order_deliveries FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));

CREATE FUNCTION public.tla_v92_save_delivery(p_quote_id bigint,p_recipient text,p_phone text,p_destination text,p_courier text,p_tracking text,p_share boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.tla_commercial_orders%ROWTYPE;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT * INTO o FROM public.tla_commercial_orders WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND OR o.business_id IS DISTINCT FROM 'hometime' THEN RAISE EXCEPTION 'Hometime order required'; END IF;
 IF o.stage IN ('dispatched','delivered') THEN RAISE EXCEPTION 'Delivery details locked after dispatch'; END IF;
 INSERT INTO public.tla_order_deliveries(quote_id,recipient,phone,destination,courier,tracking_reference,share_tracking,updated_by)
 VALUES(p_quote_id,btrim(p_recipient),btrim(p_phone),btrim(p_destination),btrim(p_courier),btrim(coalesce(p_tracking,'')),p_share,auth.uid())
 ON CONFLICT(quote_id) DO UPDATE SET recipient=excluded.recipient,phone=excluded.phone,destination=excluded.destination,courier=excluded.courier,tracking_reference=excluded.tracking_reference,share_tracking=excluded.share_tracking,updated_at=now(),updated_by=auth.uid();
 INSERT INTO public.tla_commercial_events(quote_id,event,note,recorded_by) VALUES(p_quote_id,'delivery_details_saved','Delivery details saved',auth.uid());
END $$;

CREATE FUNCTION public.tla_v92_delivery_event(p_quote_id bigint,p_next text,p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.tla_commercial_orders%ROWTYPE; d public.tla_order_deliveries%ROWTYPE;
BEGIN
 IF public.tla_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT * INTO o FROM public.tla_commercial_orders WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND OR o.business_id IS DISTINCT FROM 'hometime' THEN RAISE EXCEPTION 'Hometime order required'; END IF;
 IF p_next IS NULL OR p_next NOT IN ('dispatched','delivered') THEN RAISE EXCEPTION 'Invalid delivery milestone'; END IF;
 SELECT * INTO d FROM public.tla_order_deliveries WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Save delivery details first'; END IF;
 IF p_next='delivered' AND d.dispatched_at IS NULL THEN RAISE EXCEPTION 'Dispatch record required'; END IF;
 -- Update the structured record and advance the existing stage atomically.
 IF p_next='dispatched' THEN UPDATE public.tla_order_deliveries SET dispatched_at=now() WHERE quote_id=p_quote_id;
 ELSE UPDATE public.tla_order_deliveries SET delivered_at=now() WHERE quote_id=p_quote_id; END IF;
 PERFORM public.tla_v90_advance(p_quote_id,p_next,p_note);
END $$;

-- Once a structured record exists, prevent the legacy RPC from bypassing it.
-- Old orders without a record retain their original v9 workflow.
CREATE FUNCTION public.tla_v92_stage_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d public.tla_order_deliveries%ROWTYPE;
BEGIN
 IF NEW.stage IS DISTINCT FROM OLD.stage AND NEW.stage IN ('dispatched','delivered') THEN
  SELECT * INTO d FROM public.tla_order_deliveries WHERE quote_id=NEW.quote_id;
  IF FOUND AND ((NEW.stage='dispatched' AND d.dispatched_at IS NULL) OR (NEW.stage='delivered' AND d.delivered_at IS NULL)) THEN
   RAISE EXCEPTION 'Use structured delivery milestone';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tla_v92_stage_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tla_v92_stage_guard BEFORE UPDATE OF stage ON public.tla_commercial_orders FOR EACH ROW EXECUTE FUNCTION public.tla_v92_stage_guard();

-- The existing v9.1 access check runs first. Do not expose recipient/contact/address or evidence.
CREATE FUNCTION public.tla_v92_read(p_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v jsonb; d public.tla_order_deliveries%ROWTYPE;
BEGIN
 v:=public.tla_v91_read(p_token);
 IF v IS NULL THEN RETURN NULL; END IF;
 IF v->'order' IS NULL OR v->'order'='null'::jsonb THEN RETURN v; END IF;
 SELECT * INTO d FROM public.tla_order_deliveries WHERE quote_id=(v->>'quoteId')::bigint AND dispatched_at IS NOT NULL;
 IF NOT FOUND THEN RETURN v; END IF;
 RETURN v||jsonb_build_object('delivery',jsonb_build_object(
 'dispatchedAt',d.dispatched_at,'deliveredAt',d.delivered_at,
 'courier',CASE WHEN d.share_tracking THEN d.courier ELSE NULL END,
 'trackingReference',CASE WHEN d.share_tracking THEN d.tracking_reference ELSE NULL END));
END $$;
REVOKE ALL ON FUNCTION public.tla_v92_save_delivery(bigint,text,text,text,text,text,boolean),public.tla_v92_delivery_event(bigint,text,text),public.tla_v92_read(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.tla_v92_save_delivery(bigint,text,text,text,text,text,boolean),public.tla_v92_delivery_event(bigint,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v92_read(text) TO anon,authenticated;
COMMIT;
