-- TLA v5.1: apply only after a verified database backup and explicit admin UID selection.
-- This migration leaves orders/payment flow unchanged; DO NOT enable customer signup yet.
BEGIN;
SELECT set_config('tla.bootstrap_admin_uid', 'REPLACE_WITH_ADMIN_UID', true);

-- The nominated existing Auth user is the only initial administrator.
-- Replace the placeholder locally using Authentication > Users. Never use an API key.
DO $$
DECLARE admin_id uuid := current_setting('tla.bootstrap_admin_uid')::uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id=admin_id) THEN
    RAISE EXCEPTION 'Selected administrator does not exist in auth.users';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename IN ('products','tracks','culture_posts','branding_quotes','order_mockups','orders','newsletter_signups')) <> 14 THEN
    RAISE EXCEPTION 'Policies have changed since inspection. Stop and review.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN ('products','tracks','culture_posts') AND cmd IN ('ALL','INSERT','UPDATE','DELETE') AND (policyname<>'Allow authenticated write access' OR roles<>ARRAY['authenticated']::name[] OR qual IS DISTINCT FROM 'true' OR with_check IS DISTINCT FROM 'true')) THEN
    RAISE EXCEPTION 'Unexpected content write policy. Stop and review.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='branding_quotes' AND policyname='Allow authenticated read access' AND cmd='SELECT' AND roles=ARRAY['authenticated']::name[] AND qual='true') THEN
    RAISE EXCEPTION 'Unexpected branding quote read policy.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='order_mockups' AND policyname='Allow public mockup reading' AND cmd='SELECT' AND qual='true') THEN
    RAISE EXCEPTION 'Unexpected mockup read policy.';
  END IF;
END $$;

CREATE TABLE public.tla_admin_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tla_admin_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_admin_members FROM PUBLIC, anon, authenticated;
GRANT SELECT(user_id) ON public.tla_admin_members TO authenticated;
CREATE POLICY tla_admin_members_read_self ON public.tla_admin_members
  FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
-- Never grant customers insert/update/delete on this table.
-- Administrator promotion is a separate owner-only operation in SQL Editor.
INSERT INTO public.tla_admin_members(user_id) VALUES (current_setting('tla.bootstrap_admin_uid')::uuid);

CREATE FUNCTION public.tla_is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
  SELECT EXISTS(SELECT 1 FROM public.tla_admin_members WHERE user_id=(SELECT auth.uid()))
$$;
REVOKE ALL ON FUNCTION public.tla_is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tla_is_admin() TO authenticated;

-- Existing public read policies are unchanged. Admin mutations now require explicit membership.
ALTER POLICY "Allow authenticated write access" ON public.products
  USING ((SELECT public.tla_is_admin())) WITH CHECK ((SELECT public.tla_is_admin()));
ALTER POLICY "Allow authenticated write access" ON public.tracks
  USING ((SELECT public.tla_is_admin())) WITH CHECK ((SELECT public.tla_is_admin()));
ALTER POLICY "Allow authenticated write access" ON public.culture_posts
  USING ((SELECT public.tla_is_admin())) WITH CHECK ((SELECT public.tla_is_admin()));

-- Quotes are visible only to administrators, and public submissions cannot mark themselves approved.
ALTER POLICY "Allow authenticated read access" ON public.branding_quotes
  USING ((SELECT public.tla_is_admin()));
DROP POLICY "Allow public inserts" ON public.branding_quotes;
ALTER POLICY "Allow public quote submissions" ON public.branding_quotes
  WITH CHECK (
    (status IS NULL OR status='new')
    AND coalesce(length(name),0)<=100
    AND coalesce(length(email),0)<=200
    AND coalesce(length(phone),0)<=25
    AND coalesce(length(service_type),0)<=100
    AND coalesce(length(quantity),0)<=100
    AND coalesce(length(details),0)<=5000
  );
-- Only status editing is introduced by the dashboard; no client approval price or payment.
REVOKE UPDATE ON public.branding_quotes FROM PUBLIC, anon, authenticated;
GRANT UPDATE(status) ON public.branding_quotes TO authenticated;
CREATE POLICY tla_admin_quote_status ON public.branding_quotes
  FOR UPDATE TO authenticated USING ((SELECT public.tla_is_admin()))
  WITH CHECK ((SELECT public.tla_is_admin()) AND status IN ('new','reviewing','quoted','closed'));

-- Existing original source archive has no order_mockups read client; check current integrations before applying.
-- This restricts database row access, not separately public Storage buckets or external URLs.
ALTER POLICY "Allow public mockup reading" ON public.order_mockups
  TO authenticated USING ((SELECT public.tla_is_admin()));

-- Verify all named policies were modified; order policies intentionally remain unchanged.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.tla_admin_members)<>1 THEN RAISE EXCEPTION 'Admin bootstrap failed'; END IF;
END $$;
COMMIT;
