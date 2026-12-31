-- Apply once, after v8.0; take a verified backup first.
BEGIN;
CREATE TABLE public.tla_business_profiles (
 id text PRIMARY KEY CHECK(id ~ '^[a-z][a-z0-9-]{1,48}$'),
 display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 120),
 registered_name text NOT NULL CHECK(length(registered_name) BETWEEN 1 AND 120),
 phone text NOT NULL CHECK(phone ~ '^[+]?[0-9]{9,15}$'),
 email text NOT NULL CHECK(length(email)<=160 AND email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 logo_key text NOT NULL,
 delivery_only boolean NOT NULL DEFAULT true,
 paybill text CHECK(paybill ~ '^[0-9]{5,10}$'),
 account_number text CHECK(account_number ~ '^[0-9]{1,30}$'),
 CHECK ((paybill IS NULL)=(account_number IS NULL))
);
INSERT INTO public.tla_business_profiles(id,display_name,registered_name,phone,email,logo_key)
VALUES('hometime','Hometime Branding Garage','Hometime Branding Garage','0708403952','hometimebranding@gmail.com','hometime-v1');
ALTER TABLE public.tla_business_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_business_profiles FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.tla_business_profiles TO authenticated;
GRANT UPDATE(phone,email,paybill,account_number) ON public.tla_business_profiles TO authenticated;
CREATE POLICY tla_v81_profile_read ON public.tla_business_profiles FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));
CREATE POLICY tla_v81_profile_update ON public.tla_business_profiles FOR UPDATE TO authenticated USING (id='hometime' AND (SELECT public.tla_is_admin())) WITH CHECK(id='hometime' AND (SELECT public.tla_is_admin()));
CREATE FUNCTION public.tla_v81_public_branding_identity() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',id,'displayName',display_name,'registeredName',registered_name,'phone',phone,'email',email,'logoKey',logo_key,'deliveryOnly',delivery_only)
 FROM public.tla_business_profiles WHERE id='hometime'
$$;
REVOKE ALL ON FUNCTION public.tla_v81_public_branding_identity() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.tla_v81_public_branding_identity() TO anon,authenticated;
ALTER TABLE public.tla_issued_quotes ADD COLUMN business_id text REFERENCES public.tla_business_profiles(id), ADD COLUMN issuer_snapshot jsonb;
ALTER TABLE public.tla_issued_bundle_quotes ADD COLUMN business_id text REFERENCES public.tla_business_profiles(id), ADD COLUMN issuer_snapshot jsonb;
CREATE FUNCTION public.tla_v81_snapshot_issuer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 NEW.issuer_snapshot:=public.tla_v81_public_branding_identity();
 IF NEW.issuer_snapshot IS NULL THEN RAISE EXCEPTION 'Branding issuer not configured'; END IF;
 NEW.business_id:='hometime';
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tla_v81_snapshot_issuer() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tla_v81_issuer BEFORE INSERT ON public.tla_issued_quotes FOR EACH ROW EXECUTE FUNCTION public.tla_v81_snapshot_issuer();
CREATE TRIGGER tla_v81_issuer BEFORE INSERT ON public.tla_issued_bundle_quotes FOR EACH ROW EXECUTE FUNCTION public.tla_v81_snapshot_issuer();
COMMIT;
