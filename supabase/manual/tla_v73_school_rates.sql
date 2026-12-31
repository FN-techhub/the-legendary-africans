-- Apply once after v7.2 and a verified DB backup. Rate cards remain empty for new products.
BEGIN;
DO $$ BEGIN
 IF to_regclass('public.tla_rate_cards') IS NULL OR to_regclass('public.tla_bundle_artwork') IS NULL THEN RAISE EXCEPTION 'Install v7.2 first'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.tla_rate_cards'::regclass AND conname='tla_rate_cards_product_check' AND contype='c') THEN RAISE EXCEPTION 'Expected rate-card constraint missing. Stop and inspect.'; END IF;
END $$;
ALTER TABLE public.tla_rate_cards DROP CONSTRAINT tla_rate_cards_product_check;
ALTER TABLE public.tla_rate_cards ADD CONSTRAINT tla_rate_cards_product_check CHECK(product IN ('Oversized cotton T-shirt','Pullover hoodie','Zip hoodie','Polo shirt','Crewneck sweatshirt','Classic cap','Canvas tote bag','College / varsity jacket','Embroidered school sweater'));
COMMIT;
