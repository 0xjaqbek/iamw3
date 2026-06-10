CREATE TABLE "nft_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chain" "chain" NOT NULL,
	"contract_address" text NOT NULL,
	"token_id" text NOT NULL,
	"name" text,
	"collection" text,
	"original_image_url" text NOT NULL,
	"cached_image_url" text,
	"metadata" text,
	"last_fetched" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
