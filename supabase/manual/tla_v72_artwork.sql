-- Apply once after v7.1, validated build and verified database backup.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.tla_v71_create_bundle(jsonb,text,jsonb)') IS NULL THEN RAISE EXCEPTION 'Install v7.1 first'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='tla-private-branding' AND NOT public AND file_size_limit=2500000) THEN RAISE EXCEPTION 'Private artwork bucket changed. Review before proceeding.'; END IF;
END $$;
-- Retain existing JPEG and JSON; accept original brand files. Existing restrictive RLS remains.
UPDATE storage.buckets SET allowed_mime_types=ARRAY['image/jpeg','application/json','image/png','image/webp','application/pdf'] WHERE id='tla-private-branding';
CREATE TABLE public.tla_bundle_artwork (
 quote_id bigint PRIMARY KEY REFERENCES public.tla_bundle_specs(quote_id) ON DELETE RESTRICT,
 folder uuid NOT NULL UNIQUE,
 attachments jsonb NOT NULL CHECK(jsonb_typeof(attachments)='array' AND jsonb_array_length(attachments)<=12)
);
ALTER TABLE public.tla_bundle_artwork ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tla_bundle_artwork FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tla_bundle_artwork TO authenticated;
GRANT SELECT,INSERT ON public.tla_bundle_artwork TO service_role;
CREATE POLICY tla_v72_artwork_admin ON public.tla_bundle_artwork FOR SELECT TO authenticated USING ((SELECT public.tla_is_admin()));
CREATE FUNCTION public.tla_v72_create_bundle(p_request jsonb,p_collection text,p_lines jsonb,p_folder uuid,p_attachments jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE q bigint;
BEGIN
 q:=public.tla_v71_create_bundle(p_request,p_collection,p_lines);
 INSERT INTO public.tla_bundle_artwork VALUES(q,p_folder,p_attachments);
 RETURN q;
END $$;
REVOKE ALL ON FUNCTION public.tla_v72_create_bundle(jsonb,text,jsonb,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tla_v72_create_bundle(jsonb,text,jsonb,uuid,jsonb) TO service_role;
COMMIT;
