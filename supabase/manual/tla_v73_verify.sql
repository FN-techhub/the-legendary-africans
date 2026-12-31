SELECT pg_get_constraintdef(oid) AS allowed_rate_products FROM pg_constraint WHERE conrelid='public.tla_rate_cards'::regclass AND conname='tla_rate_cards_product_check';
