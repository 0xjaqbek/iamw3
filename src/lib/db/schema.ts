import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  uuid,
  pgEnum,
} from "drizzle-orm/pg-core";

export const chainEnum = pgEnum("chain", [
  "ethereum",
  "polygon",
  "arbitrum",
  "optimism",
  "base",
  "solana",
  "bitcoin",
  "ton",
]);

export const overlayModeEnum = pgEnum("overlay_mode", [
  "full_overlay",
  "contoured",
  "cutout",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  email: text("email"),
  premiumUntil: timestamp("premium_until"),
  dailyRenderCount: integer("daily_render_count").default(0).notNull(),
  dailyRenderDate: text("daily_render_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const wallets = pgTable("wallets", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  chain: chainEnum("chain").notNull(),
  address: text("address").notNull(),
  isPrimary: boolean("is_primary").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const galleryPosts = pgTable("gallery_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  imageUrl: text("image_url").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  nftsUsed: text("nfts_used").notNull(), // JSON string of NFT metadata
  overlayMode: overlayModeEnum("overlay_mode").default("full_overlay").notNull(),
  faceCount: integer("face_count").default(1).notNull(),
  isPublic: boolean("is_public").default(true).notNull(),
  isFlagged: boolean("is_flagged").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const reports = pgTable("reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id")
    .references(() => galleryPosts.id, { onDelete: "cascade" })
    .notNull(),
  reporterUserId: uuid("reporter_user_id").references(() => users.id),
  reason: text("reason").notNull(),
  resolved: boolean("resolved").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const payments = pgTable("payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  chain: chainEnum("chain").notNull(),
  txHash: text("tx_hash").notNull(),
  amount: text("amount").notNull(),
  currency: text("currency").notNull(),
  discountCode: text("discount_code"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const discountCodes = pgTable("discount_codes", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  discountType: text("discount_type").notNull(), // "percentage" | "fixed"
  discountValue: integer("discount_value").notNull(), // percentage (0-100) or cents
  maxUses: integer("max_uses"),
  currentUses: integer("current_uses").default(0).notNull(),
  expiresAt: timestamp("expires_at"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const nftCache = pgTable("nft_cache", {
  id: uuid("id").defaultRandom().primaryKey(),
  chain: chainEnum("chain").notNull(),
  contractAddress: text("contract_address").notNull(),
  tokenId: text("token_id").notNull(),
  name: text("name"),
  collection: text("collection"),
  originalImageUrl: text("original_image_url").notNull(),
  cachedImageUrl: text("cached_image_url"),
  metadata: text("metadata"), // JSON string of additional metadata
  lastFetched: timestamp("last_fetched").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Type exports for use across the app
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Wallet = typeof wallets.$inferSelect;
export type GalleryPost = typeof galleryPosts.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type DiscountCode = typeof discountCodes.$inferSelect;
export type NftCacheEntry = typeof nftCache.$inferSelect;
export type NewNftCacheEntry = typeof nftCache.$inferInsert;
