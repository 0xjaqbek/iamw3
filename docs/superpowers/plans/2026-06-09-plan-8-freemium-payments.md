# Plan 8: Freemium & Crypto Payments

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a freemium model with crypto-only annual payments ($10 USD) across EVM, Solana, Bitcoin Lightning, and TON chains, including discount codes, daily render limits, and premium feature gating.

**Architecture:** Client-side premium gating hides/disables premium UI and shows upgrade prompts; server-side validation enforces premium status before processing premium features. Payment flows initiate on the client (wallet transaction or Lightning invoice), then the backend verifies on-chain/off-chain and records the payment. Premium status is stored in Postgres with an expiry timestamp (purchase date + 365 days + 3-day grace period). Anonymous users are tracked via device fingerprint (IndexedDB) with IP fallback for daily render counting.

**Tech Stack:** Next.js 16 App Router, Drizzle ORM, Neon Postgres, wagmi/viem (EVM payments), @solana/web3.js (Solana payments), LNBits API (Bitcoin Lightning), TON Connect + TONAPI (TON payments), Zustand, shadcn/ui

---

## File Structure

```
src/
├── app/
│   ├── premium/
│   │   └── page.tsx                          # Full premium upgrade page
│   ├── api/
│   │   ├── payments/
│   │   │   ├── initiate/
│   │   │   │   └── route.ts                  # Start payment flow, generate payment details
│   │   │   ├── verify/
│   │   │   │   └── route.ts                  # Verify on-chain payment
│   │   │   └── discount/
│   │   │       └── route.ts                  # Validate discount code
│   │   └── admin/
│   │       └── discounts/
│   │           └── route.ts                  # Admin CRUD for discount codes
│   ├── middleware.ts                          # Rate limiting for render API
├── components/
│   └── premium/
│       ├── pricing-card.tsx                   # Premium feature showcase card
│       ├── chain-selector.tsx                 # Payment chain/token picker
│       ├── payment-flow.tsx                   # Step-by-step payment process
│       └── discount-input.tsx                 # Discount code input field
├── hooks/
│   └── use-premium.ts                        # Premium status hook
├── lib/
│   ├── payments/
│   │   ├── evm.ts                            # EVM payment verification (USDC/USDT)
│   │   ├── solana.ts                         # Solana payment verification (SOL/USDC)
│   │   ├── bitcoin.ts                        # Lightning payment via LNBits
│   │   ├── ton.ts                            # TON payment verification
│   │   └── price.ts                          # Price calculation with discount codes
│   └── premium.ts                            # Premium status checking utilities
```

---

### Task 1: Database Schema Extensions for Payments & Premium

**Files:**
- Modify: `src/lib/db/schema.ts`

This task extends the existing Drizzle schema from Plan 1 with the `payments` and `discountCodes` tables (already defined in Plan 1's schema) and adds a `paymentStatus` enum and a `paymentSessions` table for tracking in-progress payment flows.

- [ ] **Step 1: Add payment session table and status enum to schema**

The Plan 1 schema already includes `users` (with `premiumUntil`, `dailyRenderCount`, `dailyRenderDate`), `payments`, and `discountCodes` tables. Add a `paymentSessions` table to track in-progress payment flows before verification, and a `paymentChain` enum scoped to payment-supported chains.

Update `src/lib/db/schema.ts` — add the following after the existing `discountCodes` table definition:

```ts
export const paymentChainEnum = pgEnum("payment_chain", [
  "ethereum",
  "base",
  "polygon",
  "solana",
  "bitcoin",
  "ton",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "verifying",
  "confirmed",
  "failed",
  "expired",
]);

export const paymentSessions = pgTable("payment_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  chain: paymentChainEnum("chain").notNull(),
  currency: text("currency").notNull(), // "USDC", "USDT", "SOL", "BTC", "TON"
  amountUsd: integer("amount_usd").notNull(), // in cents (e.g. 1000 = $10.00)
  amountCrypto: text("amount_crypto").notNull(), // actual crypto amount as string
  discountCode: text("discount_code"),
  recipientAddress: text("recipient_address").notNull(),
  txHash: text("tx_hash"),
  lightningInvoice: text("lightning_invoice"), // only for Bitcoin Lightning
  lightningPaymentHash: text("lightning_payment_hash"), // only for Bitcoin Lightning
  status: paymentStatusEnum("status").default("pending").notNull(),
  expiresAt: timestamp("expires_at").notNull(), // session expiry (30 min)
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const anonymousRenderTracking = pgTable("anonymous_render_tracking", {
  id: uuid("id").defaultRandom().primaryKey(),
  deviceFingerprint: text("device_fingerprint").notNull(),
  ipAddress: text("ip_address"),
  dailyRenderCount: integer("daily_render_count").default(0).notNull(),
  dailyRenderDate: text("daily_render_date").notNull(), // "YYYY-MM-DD"
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Type exports
export type PaymentSession = typeof paymentSessions.$inferSelect;
export type NewPaymentSession = typeof paymentSessions.$inferInsert;
export type AnonymousRenderTracking = typeof anonymousRenderTracking.$inferSelect;
```

- [ ] **Step 2: Generate migration**

Run:
```bash
npx drizzle-kit generate
```

Expected: New migration SQL file generated in `drizzle/` directory covering `payment_sessions` and `anonymous_render_tracking` tables plus new enums.

- [ ] **Step 3: Apply migration**

Run:
```bash
npx drizzle-kit push
```

Expected: Tables created in Neon Postgres.

- [ ] **Step 4: Verify schema compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/db/schema.ts drizzle/
git commit -m "feat(payments): add payment_sessions and anonymous_render_tracking tables"
```

---

### Task 2: Price Calculation & Discount Code Logic

**Files:**
- Create: `src/lib/payments/price.ts`

- [ ] **Step 1: Add environment variables**

Append to `.env.local`:
```env
PAYMENT_RECIPIENT_EVM=0xYOUR_EVM_WALLET_ADDRESS
PAYMENT_RECIPIENT_SOLANA=YOUR_SOLANA_WALLET_ADDRESS
PAYMENT_RECIPIENT_TON=YOUR_TON_WALLET_ADDRESS
LNBITS_URL=https://your-lnbits-instance.com
LNBITS_API_KEY=your-lnbits-admin-api-key
LNBITS_WALLET_ID=your-lnbits-wallet-id
PREMIUM_PRICE_USD_CENTS=1000
```

- [ ] **Step 2: Create price calculation module**

Create `src/lib/payments/price.ts`:

```ts
import { db } from "@/lib/db";
import { discountCodes } from "@/lib/db/schema";
import { eq, and, gt, or, isNull } from "drizzle-orm";

// Base price in USD cents
const BASE_PRICE_CENTS = parseInt(
  process.env.PREMIUM_PRICE_USD_CENTS ?? "1000",
  10
);

// Supported payment currencies with their chain mappings
export const SUPPORTED_CURRENCIES = {
  ethereum: ["USDC", "USDT"],
  base: ["USDC", "USDT"],
  polygon: ["USDC", "USDT"],
  solana: ["SOL", "USDC"],
  bitcoin: ["BTC"],
  ton: ["TON", "USDT"],
} as const;

export type PaymentChain = keyof typeof SUPPORTED_CURRENCIES;
export type PaymentCurrency =
  (typeof SUPPORTED_CURRENCIES)[PaymentChain][number];

// EVM token contract addresses per chain
export const EVM_TOKEN_ADDRESSES: Record<
  string,
  Record<string, `0x${string}`>
> = {
  ethereum: {
    USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  },
  base: {
    USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    USDT: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2",
  },
  polygon: {
    USDC: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
    USDT: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
  },
};

// EVM chain IDs
export const EVM_CHAIN_IDS: Record<string, number> = {
  ethereum: 1,
  base: 8453,
  polygon: 137,
};

// Solana token mints
export const SOLANA_TOKEN_MINTS: Record<string, string> = {
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
};

// Recipient addresses
export function getRecipientAddress(chain: PaymentChain): string {
  switch (chain) {
    case "ethereum":
    case "base":
    case "polygon":
      return process.env.PAYMENT_RECIPIENT_EVM!;
    case "solana":
      return process.env.PAYMENT_RECIPIENT_SOLANA!;
    case "ton":
      return process.env.PAYMENT_RECIPIENT_TON!;
    case "bitcoin":
      return "lightning"; // Lightning uses invoices, not addresses
    default:
      throw new Error(`Unsupported chain: ${chain}`);
  }
}

export interface DiscountValidation {
  valid: boolean;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  errorMessage?: string;
}

export interface PriceCalculation {
  basePriceCents: number;
  discountCents: number;
  finalPriceCents: number;
  discountCode: string | null;
}

/**
 * Validate a discount code against the database.
 * Checks: exists, active, not expired, under usage limit.
 */
export async function validateDiscountCode(
  code: string
): Promise<DiscountValidation> {
  const normalizedCode = code.trim().toUpperCase();

  const [discount] = await db
    .select()
    .from(discountCodes)
    .where(
      and(
        eq(discountCodes.code, normalizedCode),
        eq(discountCodes.isActive, true)
      )
    )
    .limit(1);

  if (!discount) {
    return {
      valid: false,
      code: normalizedCode,
      discountType: "percentage",
      discountValue: 0,
      errorMessage: "Invalid discount code",
    };
  }

  // Check expiry
  if (discount.expiresAt && new Date(discount.expiresAt) < new Date()) {
    return {
      valid: false,
      code: normalizedCode,
      discountType: discount.discountType as "percentage" | "fixed",
      discountValue: discount.discountValue,
      errorMessage: "This discount code has expired",
    };
  }

  // Check usage limit
  if (discount.maxUses && discount.currentUses >= discount.maxUses) {
    return {
      valid: false,
      code: normalizedCode,
      discountType: discount.discountType as "percentage" | "fixed",
      discountValue: discount.discountValue,
      errorMessage: "This discount code has reached its usage limit",
    };
  }

  return {
    valid: true,
    code: normalizedCode,
    discountType: discount.discountType as "percentage" | "fixed",
    discountValue: discount.discountValue,
  };
}

/**
 * Calculate final price after applying an optional discount code.
 */
export async function calculatePrice(
  discountCode?: string
): Promise<PriceCalculation> {
  let discountCents = 0;
  let validatedCode: string | null = null;

  if (discountCode) {
    const validation = await validateDiscountCode(discountCode);
    if (validation.valid) {
      validatedCode = validation.code;
      if (validation.discountType === "percentage") {
        discountCents = Math.round(
          (BASE_PRICE_CENTS * validation.discountValue) / 100
        );
      } else {
        // Fixed discount in cents
        discountCents = Math.min(validation.discountValue, BASE_PRICE_CENTS);
      }
    }
  }

  const finalPriceCents = Math.max(0, BASE_PRICE_CENTS - discountCents);

  return {
    basePriceCents: BASE_PRICE_CENTS,
    discountCents,
    finalPriceCents,
    discountCode: validatedCode,
  };
}

/**
 * Increment the usage counter for a discount code after successful payment.
 */
export async function incrementDiscountUsage(code: string): Promise<void> {
  const normalizedCode = code.trim().toUpperCase();
  const [discount] = await db
    .select()
    .from(discountCodes)
    .where(eq(discountCodes.code, normalizedCode))
    .limit(1);

  if (discount) {
    await db
      .update(discountCodes)
      .set({ currentUses: discount.currentUses + 1 })
      .where(eq(discountCodes.id, discount.id));
  }
}

/**
 * Fetch a live crypto price quote in USD.
 * Uses CoinGecko free API for SOL, BTC, TON prices.
 * USDC/USDT are pegged 1:1 to USD.
 */
export async function getCryptoPrice(
  currency: string
): Promise<number> {
  // Stablecoins are 1:1 with USD
  if (currency === "USDC" || currency === "USDT") {
    return 1.0;
  }

  const coinIds: Record<string, string> = {
    SOL: "solana",
    BTC: "bitcoin",
    TON: "the-open-network",
  };

  const coinId = coinIds[currency];
  if (!coinId) {
    throw new Error(`Unsupported currency for price lookup: ${currency}`);
  }

  try {
    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 60 }, // Cache for 60 seconds
      }
    );

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status}`);
    }

    const data = await response.json();
    const price = data[coinId]?.usd;

    if (typeof price !== "number" || price <= 0) {
      throw new Error(`Invalid price data for ${currency}`);
    }

    return price;
  } catch (error) {
    console.error(`Failed to fetch ${currency} price:`, error);
    throw new Error(
      `Unable to fetch current ${currency} price. Please try again.`
    );
  }
}

/**
 * Convert USD cents to a crypto amount string with appropriate precision.
 */
export async function convertUsdToCrypto(
  usdCents: number,
  currency: string
): Promise<string> {
  const usd = usdCents / 100;
  const cryptoPrice = await getCryptoPrice(currency);
  const cryptoAmount = usd / cryptoPrice;

  // Set precision based on currency
  switch (currency) {
    case "USDC":
    case "USDT":
      return cryptoAmount.toFixed(2); // 2 decimals for stablecoins
    case "SOL":
      return cryptoAmount.toFixed(6); // 6 decimals for SOL
    case "BTC":
      return cryptoAmount.toFixed(8); // 8 decimals for BTC (satoshi precision)
    case "TON":
      return cryptoAmount.toFixed(4); // 4 decimals for TON
    default:
      return cryptoAmount.toFixed(6);
  }
}
```

- [ ] **Step 3: Verify it compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/payments/price.ts
git commit -m "feat(payments): add price calculation with discount codes and crypto conversion"
```

---

### Task 3: Premium Status Utilities

**Files:**
- Create: `src/lib/premium.ts`
- Create: `src/hooks/use-premium.ts`

- [ ] **Step 1: Create server-side premium checking utilities**

Create `src/lib/premium.ts`:

```ts
import { db } from "@/lib/db";
import { users, anonymousRenderTracking } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

const FREE_DAILY_RENDER_LIMIT = 5;
const GRACE_PERIOD_DAYS = 3;

export interface PremiumStatus {
  isPremium: boolean;
  premiumUntil: Date | null;
  isInGracePeriod: boolean;
  daysRemaining: number | null;
}

/**
 * Check if a user currently has premium access.
 * Includes 3-day grace period after expiry.
 */
export async function checkPremiumStatus(
  userId: string
): Promise<PremiumStatus> {
  const [user] = await db
    .select({
      premiumUntil: users.premiumUntil,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user || !user.premiumUntil) {
    return {
      isPremium: false,
      premiumUntil: null,
      isInGracePeriod: false,
      daysRemaining: null,
    };
  }

  const now = new Date();
  const expiryDate = new Date(user.premiumUntil);
  const graceDate = new Date(expiryDate);
  graceDate.setDate(graceDate.getDate() + GRACE_PERIOD_DAYS);

  if (now <= expiryDate) {
    // Active premium
    const daysRemaining = Math.ceil(
      (expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    );
    return {
      isPremium: true,
      premiumUntil: expiryDate,
      isInGracePeriod: false,
      daysRemaining,
    };
  }

  if (now <= graceDate) {
    // In grace period
    const daysRemaining = Math.ceil(
      (graceDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    );
    return {
      isPremium: true,
      premiumUntil: expiryDate,
      isInGracePeriod: true,
      daysRemaining,
    };
  }

  // Expired past grace period
  return {
    isPremium: false,
    premiumUntil: expiryDate,
    isInGracePeriod: false,
    daysRemaining: null,
  };
}

/**
 * Grant premium to a user for 365 days from now.
 */
export async function grantPremium(userId: string): Promise<Date> {
  const premiumUntil = new Date();
  premiumUntil.setDate(premiumUntil.getDate() + 365);

  await db
    .update(users)
    .set({
      premiumUntil,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  return premiumUntil;
}

/**
 * Check and update daily render count for an authenticated user.
 * Returns true if the render is allowed.
 */
export async function checkRenderLimit(userId: string): Promise<{
  allowed: boolean;
  remainingRenders: number;
  isPremium: boolean;
}> {
  const status = await checkPremiumStatus(userId);

  // Premium users have unlimited renders
  if (status.isPremium) {
    return { allowed: true, remainingRenders: Infinity, isPremium: true };
  }

  const today = new Date().toISOString().split("T")[0]; // "YYYY-MM-DD"

  const [user] = await db
    .select({
      dailyRenderCount: users.dailyRenderCount,
      dailyRenderDate: users.dailyRenderDate,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    return {
      allowed: false,
      remainingRenders: 0,
      isPremium: false,
    };
  }

  // Reset count if it's a new day
  const currentCount =
    user.dailyRenderDate === today ? user.dailyRenderCount : 0;

  if (currentCount >= FREE_DAILY_RENDER_LIMIT) {
    return {
      allowed: false,
      remainingRenders: 0,
      isPremium: false,
    };
  }

  return {
    allowed: true,
    remainingRenders: FREE_DAILY_RENDER_LIMIT - currentCount,
    isPremium: false,
  };
}

/**
 * Increment render count for an authenticated user.
 */
export async function incrementRenderCount(userId: string): Promise<void> {
  const today = new Date().toISOString().split("T")[0];

  const [user] = await db
    .select({
      dailyRenderCount: users.dailyRenderCount,
      dailyRenderDate: users.dailyRenderDate,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) return;

  const newCount =
    user.dailyRenderDate === today ? user.dailyRenderCount + 1 : 1;

  await db
    .update(users)
    .set({
      dailyRenderCount: newCount,
      dailyRenderDate: today,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

/**
 * Check and update daily render count for an anonymous user.
 * Uses device fingerprint + IP fallback.
 */
export async function checkAnonymousRenderLimit(
  deviceFingerprint: string,
  ipAddress: string
): Promise<{
  allowed: boolean;
  remainingRenders: number;
}> {
  const today = new Date().toISOString().split("T")[0];

  // Try to find by device fingerprint first
  let [tracking] = await db
    .select()
    .from(anonymousRenderTracking)
    .where(
      and(
        eq(anonymousRenderTracking.deviceFingerprint, deviceFingerprint),
        eq(anonymousRenderTracking.dailyRenderDate, today)
      )
    )
    .limit(1);

  // Fallback: check by IP address if no fingerprint match
  if (!tracking) {
    [tracking] = await db
      .select()
      .from(anonymousRenderTracking)
      .where(
        and(
          eq(anonymousRenderTracking.ipAddress, ipAddress),
          eq(anonymousRenderTracking.dailyRenderDate, today)
        )
      )
      .limit(1);
  }

  const currentCount = tracking?.dailyRenderCount ?? 0;

  if (currentCount >= FREE_DAILY_RENDER_LIMIT) {
    return { allowed: false, remainingRenders: 0 };
  }

  return {
    allowed: true,
    remainingRenders: FREE_DAILY_RENDER_LIMIT - currentCount,
  };
}

/**
 * Increment render count for an anonymous user.
 */
export async function incrementAnonymousRenderCount(
  deviceFingerprint: string,
  ipAddress: string
): Promise<void> {
  const today = new Date().toISOString().split("T")[0];

  // Try to find existing tracking record for today
  let [tracking] = await db
    .select()
    .from(anonymousRenderTracking)
    .where(
      and(
        eq(anonymousRenderTracking.deviceFingerprint, deviceFingerprint),
        eq(anonymousRenderTracking.dailyRenderDate, today)
      )
    )
    .limit(1);

  if (tracking) {
    // Update existing record
    await db
      .update(anonymousRenderTracking)
      .set({
        dailyRenderCount: tracking.dailyRenderCount + 1,
        updatedAt: new Date(),
      })
      .where(eq(anonymousRenderTracking.id, tracking.id));
  } else {
    // Create new record for today
    await db.insert(anonymousRenderTracking).values({
      deviceFingerprint,
      ipAddress,
      dailyRenderCount: 1,
      dailyRenderDate: today,
    });
  }
}
```

- [ ] **Step 2: Create client-side premium status hook**

Create `src/hooks/use-premium.ts`:

```ts
"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";

export interface PremiumState {
  isPremium: boolean;
  isLoading: boolean;
  premiumUntil: Date | null;
  isInGracePeriod: boolean;
  daysRemaining: number | null;
  remainingRenders: number;
  refresh: () => Promise<void>;
}

/**
 * Client-side hook to check current user's premium status.
 * Fetches from server API and caches in memory.
 */
export function usePremium(): PremiumState {
  const { data: session, status: authStatus } = useSession();
  const [state, setState] = useState<Omit<PremiumState, "refresh">>({
    isPremium: false,
    isLoading: true,
    premiumUntil: null,
    isInGracePeriod: false,
    daysRemaining: null,
    remainingRenders: 5,
  });

  const fetchStatus = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, isLoading: true }));

      const headers: Record<string, string> = {};

      // For anonymous users, send device fingerprint
      if (!session?.user) {
        const fingerprint = getDeviceFingerprint();
        headers["x-device-fingerprint"] = fingerprint;
      }

      const response = await fetch("/api/payments/status", { headers });

      if (!response.ok) {
        throw new Error("Failed to fetch premium status");
      }

      const data = await response.json();

      setState({
        isPremium: data.isPremium,
        isLoading: false,
        premiumUntil: data.premiumUntil
          ? new Date(data.premiumUntil)
          : null,
        isInGracePeriod: data.isInGracePeriod ?? false,
        daysRemaining: data.daysRemaining ?? null,
        remainingRenders: data.remainingRenders ?? 5,
      });
    } catch (error) {
      console.error("Failed to fetch premium status:", error);
      setState((prev) => ({
        ...prev,
        isLoading: false,
      }));
    }
  }, [session?.user]);

  useEffect(() => {
    if (authStatus !== "loading") {
      fetchStatus();
    }
  }, [authStatus, fetchStatus]);

  return {
    ...state,
    refresh: fetchStatus,
  };
}

/**
 * Get or create a device fingerprint stored in IndexedDB.
 * Falls back to localStorage if IndexedDB is unavailable.
 */
function getDeviceFingerprint(): string {
  const STORAGE_KEY = "nft-filter-device-fp";

  // Try localStorage first (synchronous, simpler)
  try {
    let fingerprint = localStorage.getItem(STORAGE_KEY);
    if (fingerprint) return fingerprint;

    fingerprint = generateFingerprint();
    localStorage.setItem(STORAGE_KEY, fingerprint);
    return fingerprint;
  } catch {
    // localStorage may be unavailable in some contexts
    return generateFingerprint();
  }
}

/**
 * Generate a random device fingerprint.
 */
function generateFingerprint(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Initialize the device fingerprint in IndexedDB for persistence.
 * Call this once on app startup (e.g., in providers).
 */
export async function initDeviceFingerprint(): Promise<string> {
  const STORAGE_KEY = "nft-filter-device-fp";
  const DB_NAME = "nft-filter-device";
  const STORE_NAME = "fingerprint";

  return new Promise((resolve) => {
    // Fallback to localStorage-based fingerprint
    const fallback = () => {
      try {
        let fp = localStorage.getItem(STORAGE_KEY);
        if (!fp) {
          fp = generateFingerprint();
          localStorage.setItem(STORAGE_KEY, fp);
        }
        resolve(fp);
      } catch {
        resolve(generateFingerprint());
      }
    };

    try {
      const request = indexedDB.open(DB_NAME, 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);

        const getReq = store.get("device-fp");

        getReq.onsuccess = () => {
          if (getReq.result) {
            // Also sync to localStorage
            try {
              localStorage.setItem(STORAGE_KEY, getReq.result);
            } catch {
              // Ignore
            }
            resolve(getReq.result);
          } else {
            const fp = generateFingerprint();
            store.put(fp, "device-fp");
            try {
              localStorage.setItem(STORAGE_KEY, fp);
            } catch {
              // Ignore
            }
            resolve(fp);
          }
        };

        getReq.onerror = () => fallback();
      };

      request.onerror = () => fallback();
    } catch {
      fallback();
    }
  });
}
```

- [ ] **Step 3: Verify both files compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/premium.ts src/hooks/use-premium.ts
git commit -m "feat(payments): add premium status utilities and client hook"
```

---

### Task 4: EVM Payment Verification

**Files:**
- Create: `src/lib/payments/evm.ts`

- [ ] **Step 1: Install viem (if not already installed from Plan 2)**

Run:
```bash
npm i viem
```

Expected: Package installed (may already be present from wagmi setup in Plan 2).

- [ ] **Step 2: Create EVM payment verification module**

Create `src/lib/payments/evm.ts`:

```ts
import {
  createPublicClient,
  http,
  parseAbi,
  formatUnits,
  type PublicClient,
  type Chain,
} from "viem";
import { mainnet, base, polygon } from "viem/chains";
import {
  EVM_TOKEN_ADDRESSES,
  EVM_CHAIN_IDS,
} from "@/lib/payments/price";

// ERC-20 Transfer event ABI
const ERC20_ABI = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "function decimals() view returns (uint8)",
]);

// Chain configurations
const CHAIN_CONFIGS: Record<string, Chain> = {
  ethereum: mainnet,
  base: base,
  polygon: polygon,
};

// RPC URLs — use public RPCs as fallback; in production, use Alchemy/Infura
const RPC_URLS: Record<string, string> = {
  ethereum: process.env.ETH_RPC_URL ?? "https://eth.llamarpc.com",
  base: process.env.BASE_RPC_URL ?? "https://mainnet.base.org",
  polygon: process.env.POLYGON_RPC_URL ?? "https://polygon-rpc.com",
};

/**
 * Create a viem public client for the given chain.
 */
function getClient(chain: string): PublicClient {
  const viemChain = CHAIN_CONFIGS[chain];
  const rpcUrl = RPC_URLS[chain];

  if (!viemChain || !rpcUrl) {
    throw new Error(`Unsupported EVM chain: ${chain}`);
  }

  return createPublicClient({
    chain: viemChain,
    transport: http(rpcUrl),
  });
}

export interface EvmVerificationResult {
  verified: boolean;
  txHash: string;
  from: string;
  to: string;
  amount: string;
  currency: string;
  chain: string;
  blockNumber: bigint;
  errorMessage?: string;
}

/**
 * Verify an EVM USDC/USDT payment transaction.
 *
 * Checks:
 * 1. Transaction exists and is confirmed
 * 2. Transaction is a transfer to the correct recipient
 * 3. Token contract matches USDC or USDT on the correct chain
 * 4. Transfer amount matches or exceeds the expected amount
 * 5. Transaction is recent (within last 30 minutes)
 */
export async function verifyEvmPayment(params: {
  txHash: string;
  chain: string;
  currency: string;
  expectedAmountUsd: string; // e.g., "10.00"
  recipientAddress: string;
}): Promise<EvmVerificationResult> {
  const { txHash, chain, currency, expectedAmountUsd, recipientAddress } =
    params;

  const client = getClient(chain);

  const failResult = (errorMessage: string): EvmVerificationResult => ({
    verified: false,
    txHash,
    from: "",
    to: "",
    amount: "0",
    currency,
    chain,
    blockNumber: 0n,
    errorMessage,
  });

  try {
    // 1. Get transaction receipt to confirm it succeeded
    const receipt = await client.getTransactionReceipt({
      hash: txHash as `0x${string}`,
    });

    if (!receipt) {
      return failResult("Transaction not found");
    }

    if (receipt.status !== "success") {
      return failResult("Transaction failed on-chain");
    }

    // 2. Get the token contract address for this chain/currency
    const tokenAddress =
      EVM_TOKEN_ADDRESSES[chain]?.[currency];

    if (!tokenAddress) {
      return failResult(
        `Unsupported token ${currency} on ${chain}`
      );
    }

    // 3. Verify the transaction interacted with the correct token contract
    if (
      receipt.to?.toLowerCase() !== tokenAddress.toLowerCase() &&
      receipt.logs.every(
        (log) =>
          log.address.toLowerCase() !== tokenAddress.toLowerCase()
      )
    ) {
      return failResult("Transaction is not a transfer of the expected token");
    }

    // 4. Parse Transfer events from the logs
    const recipientLower = recipientAddress.toLowerCase();
    let transferFound = false;
    let transferAmount = 0n;
    let senderAddress = "";

    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== tokenAddress.toLowerCase()) {
        continue;
      }

      try {
        // Transfer event topic:
        // keccak256("Transfer(address,address,uint256)")
        const TRANSFER_TOPIC =
          "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

        if (log.topics[0] !== TRANSFER_TOPIC) {
          continue;
        }

        // Decode the recipient from topics[2] (indexed param)
        const toAddress =
          "0x" + (log.topics[2]?.slice(26) ?? "");
        const fromAddress =
          "0x" + (log.topics[1]?.slice(26) ?? "");

        if (toAddress.toLowerCase() === recipientLower) {
          // Decode the amount from data
          transferAmount = BigInt(log.data);
          senderAddress = fromAddress;
          transferFound = true;
          break;
        }
      } catch {
        continue;
      }
    }

    if (!transferFound) {
      return failResult(
        "No transfer to the expected recipient found in transaction"
      );
    }

    // 5. Get token decimals (USDC = 6, USDT = 6 on most chains)
    const decimals = await client.readContract({
      address: tokenAddress,
      abi: ERC20_ABI,
      functionName: "decimals",
    });

    const formattedAmount = formatUnits(transferAmount, decimals);

    // 6. Verify the amount is sufficient
    const expectedAmount = parseFloat(expectedAmountUsd);
    const actualAmount = parseFloat(formattedAmount);

    // Allow 0.5% slippage for rounding
    if (actualAmount < expectedAmount * 0.995) {
      return failResult(
        `Insufficient amount: expected ${expectedAmountUsd} ${currency}, received ${formattedAmount} ${currency}`
      );
    }

    // 7. Verify transaction is recent (within 30 minutes)
    const block = await client.getBlock({
      blockNumber: receipt.blockNumber,
    });

    const blockTimestamp = Number(block.timestamp) * 1000;
    const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;

    if (blockTimestamp < thirtyMinutesAgo) {
      return failResult(
        "Transaction is too old (must be within the last 30 minutes)"
      );
    }

    return {
      verified: true,
      txHash,
      from: senderAddress,
      to: recipientAddress,
      amount: formattedAmount,
      currency,
      chain,
      blockNumber: receipt.blockNumber,
    };
  } catch (error) {
    console.error("EVM payment verification error:", error);
    return failResult(
      error instanceof Error
        ? error.message
        : "Unknown verification error"
    );
  }
}

/**
 * Build the transaction data for a USDC/USDT transfer.
 * This is used by the client to construct the transaction before sending.
 */
export function buildErc20TransferData(params: {
  chain: string;
  currency: string;
  recipientAddress: string;
  amountHuman: string; // e.g., "10.00"
}): {
  to: `0x${string}`;
  data: `0x${string}`;
  chainId: number;
} {
  const { chain, currency, recipientAddress, amountHuman } = params;

  const tokenAddress = EVM_TOKEN_ADDRESSES[chain]?.[currency];
  if (!tokenAddress) {
    throw new Error(`Unsupported token ${currency} on ${chain}`);
  }

  const chainId = EVM_CHAIN_IDS[chain];
  if (!chainId) {
    throw new Error(`Unsupported chain: ${chain}`);
  }

  // USDC and USDT both use 6 decimals on all supported chains
  const decimals = 6;
  const amount = BigInt(
    Math.round(parseFloat(amountHuman) * 10 ** decimals)
  );

  // Encode ERC-20 transfer(address,uint256) function call
  // Function selector: 0xa9059cbb
  const recipientPadded = recipientAddress
    .slice(2)
    .toLowerCase()
    .padStart(64, "0");
  const amountHex = amount.toString(16).padStart(64, "0");
  const data = `0xa9059cbb${recipientPadded}${amountHex}` as `0x${string}`;

  return {
    to: tokenAddress,
    data,
    chainId,
  };
}
```

- [ ] **Step 3: Verify it compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/payments/evm.ts
git commit -m "feat(payments): add EVM USDC/USDT payment verification via viem"
```

---

### Task 5: Solana, Bitcoin Lightning, and TON Payment Verification

**Files:**
- Create: `src/lib/payments/solana.ts`
- Create: `src/lib/payments/bitcoin.ts`
- Create: `src/lib/payments/ton.ts`

- [ ] **Step 1: Install Solana dependencies**

Run:
```bash
npm i @solana/web3.js@1 @solana/spl-token
```

Expected: Packages installed. Using @solana/web3.js v1 for mature API support.

- [ ] **Step 2: Create Solana payment verification module**

Create `src/lib/payments/solana.ts`:

```ts
import {
  Connection,
  PublicKey,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { SOLANA_TOKEN_MINTS } from "@/lib/payments/price";

const SOLANA_RPC_URL =
  process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

function getConnection(): Connection {
  return new Connection(SOLANA_RPC_URL, "confirmed");
}

export interface SolanaVerificationResult {
  verified: boolean;
  txSignature: string;
  from: string;
  to: string;
  amount: string;
  currency: string;
  slot: number;
  errorMessage?: string;
}

/**
 * Verify a Solana SOL or SPL token payment transaction.
 *
 * Checks:
 * 1. Transaction exists and is confirmed
 * 2. Contains a transfer to the expected recipient
 * 3. Amount matches or exceeds expected amount
 * 4. Transaction is recent (within last 30 minutes)
 */
export async function verifySolanaPayment(params: {
  txSignature: string;
  currency: string; // "SOL" or "USDC"
  expectedAmount: string; // Human-readable amount
  recipientAddress: string;
}): Promise<SolanaVerificationResult> {
  const { txSignature, currency, expectedAmount, recipientAddress } = params;

  const connection = getConnection();

  const failResult = (
    errorMessage: string
  ): SolanaVerificationResult => ({
    verified: false,
    txSignature,
    from: "",
    to: "",
    amount: "0",
    currency,
    slot: 0,
    errorMessage,
  });

  try {
    // 1. Get the parsed transaction
    const tx = await connection.getParsedTransaction(txSignature, {
      maxSupportedTransactionVersion: 0,
    });

    if (!tx) {
      return failResult("Transaction not found");
    }

    if (tx.meta?.err) {
      return failResult("Transaction failed on-chain");
    }

    // 2. Verify it's recent (within 30 minutes)
    if (tx.blockTime) {
      const txTimestamp = tx.blockTime * 1000;
      const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;
      if (txTimestamp < thirtyMinutesAgo) {
        return failResult(
          "Transaction is too old (must be within the last 30 minutes)"
        );
      }
    }

    const recipientPubkey = new PublicKey(recipientAddress);
    const expectedAmountNum = parseFloat(expectedAmount);

    if (currency === "SOL") {
      // 3a. Check for native SOL transfer
      return verifySolTransfer(
        tx,
        recipientPubkey,
        expectedAmountNum,
        txSignature
      );
    } else {
      // 3b. Check for SPL token transfer (USDC)
      const tokenMint = SOLANA_TOKEN_MINTS[currency];
      if (!tokenMint) {
        return failResult(`Unsupported Solana token: ${currency}`);
      }
      return verifySplTransfer(
        tx,
        recipientPubkey,
        expectedAmountNum,
        currency,
        tokenMint,
        txSignature
      );
    }
  } catch (error) {
    console.error("Solana payment verification error:", error);
    return failResult(
      error instanceof Error
        ? error.message
        : "Unknown verification error"
    );
  }
}

function verifySolTransfer(
  tx: any,
  recipientPubkey: PublicKey,
  expectedAmount: number,
  txSignature: string
): SolanaVerificationResult {
  const failResult = (
    errorMessage: string
  ): SolanaVerificationResult => ({
    verified: false,
    txSignature,
    from: "",
    to: "",
    amount: "0",
    currency: "SOL",
    slot: 0,
    errorMessage,
  });

  // Look for system program transfer instructions
  const instructions =
    tx.transaction.message.instructions as any[];

  for (const ix of instructions) {
    if (
      ix.program === "system" &&
      ix.parsed?.type === "transfer"
    ) {
      const info = ix.parsed.info;
      if (
        info.destination === recipientPubkey.toBase58()
      ) {
        const lamports = info.lamports;
        const solAmount = lamports / LAMPORTS_PER_SOL;

        // Allow 0.5% slippage
        if (solAmount >= expectedAmount * 0.995) {
          return {
            verified: true,
            txSignature,
            from: info.source,
            to: info.destination,
            amount: solAmount.toFixed(6),
            currency: "SOL",
            slot: tx.slot,
          };
        } else {
          return failResult(
            `Insufficient amount: expected ${expectedAmount} SOL, received ${solAmount.toFixed(6)} SOL`
          );
        }
      }
    }
  }

  // Also check inner instructions (for some wallet types)
  if (tx.meta?.innerInstructions) {
    for (const inner of tx.meta.innerInstructions) {
      for (const ix of inner.instructions) {
        if (
          ix.program === "system" &&
          ix.parsed?.type === "transfer"
        ) {
          const info = ix.parsed.info;
          if (info.destination === recipientPubkey.toBase58()) {
            const solAmount = info.lamports / LAMPORTS_PER_SOL;
            if (solAmount >= expectedAmount * 0.995) {
              return {
                verified: true,
                txSignature,
                from: info.source,
                to: info.destination,
                amount: solAmount.toFixed(6),
                currency: "SOL",
                slot: tx.slot,
              };
            }
          }
        }
      }
    }
  }

  return failResult(
    "No SOL transfer to the expected recipient found in transaction"
  );
}

function verifySplTransfer(
  tx: any,
  recipientPubkey: PublicKey,
  expectedAmount: number,
  currency: string,
  tokenMint: string,
  txSignature: string
): SolanaVerificationResult {
  const failResult = (
    errorMessage: string
  ): SolanaVerificationResult => ({
    verified: false,
    txSignature,
    from: "",
    to: "",
    amount: "0",
    currency,
    slot: 0,
    errorMessage,
  });

  // Look for SPL token transfer instructions
  const allInstructions: any[] = [
    ...tx.transaction.message.instructions,
  ];

  // Include inner instructions
  if (tx.meta?.innerInstructions) {
    for (const inner of tx.meta.innerInstructions) {
      allInstructions.push(...inner.instructions);
    }
  }

  for (const ix of allInstructions) {
    if (ix.program !== "spl-token") continue;

    const parsedType = ix.parsed?.type;
    if (
      parsedType !== "transfer" &&
      parsedType !== "transferChecked"
    ) {
      continue;
    }

    const info = ix.parsed.info;

    // For transferChecked, verify the mint matches
    if (parsedType === "transferChecked" && info.mint !== tokenMint) {
      continue;
    }

    // Check if the destination token account belongs to the recipient
    // We need to verify the token account owner matches
    const postTokenBalances = tx.meta?.postTokenBalances ?? [];
    const destinationAccount = info.destination;

    // Find the token balance entry for the destination
    const destBalance = postTokenBalances.find(
      (b: any) =>
        b.mint === tokenMint &&
        b.owner === recipientPubkey.toBase58()
    );

    if (!destBalance) continue;

    // Get the transfer amount
    let amount: number;
    if (parsedType === "transferChecked") {
      amount = parseFloat(info.tokenAmount.uiAmountString);
    } else {
      // For basic transfer, amount is in raw token units
      // USDC has 6 decimals
      amount = parseInt(info.amount, 10) / 1e6;
    }

    // Allow 0.5% slippage
    if (amount >= expectedAmount * 0.995) {
      return {
        verified: true,
        txSignature,
        from: info.authority ?? info.source,
        to: recipientPubkey.toBase58(),
        amount: amount.toFixed(2),
        currency,
        slot: tx.slot,
      };
    } else {
      return failResult(
        `Insufficient amount: expected ${expectedAmount} ${currency}, received ${amount.toFixed(2)} ${currency}`
      );
    }
  }

  return failResult(
    `No ${currency} transfer to the expected recipient found in transaction`
  );
}
```

- [ ] **Step 3: Create Bitcoin Lightning payment module**

Create `src/lib/payments/bitcoin.ts`:

```ts
const LNBITS_URL = process.env.LNBITS_URL!;
const LNBITS_API_KEY = process.env.LNBITS_API_KEY!;

export interface LightningInvoice {
  paymentHash: string;
  paymentRequest: string; // bolt11 invoice string
  checkingId: string;
  amountSats: number;
}

export interface LightningVerificationResult {
  verified: boolean;
  paymentHash: string;
  amountSats: number;
  errorMessage?: string;
}

/**
 * Create a Lightning invoice via LNBits API.
 *
 * @param amountSats - Amount in satoshis
 * @param memo - Invoice description
 * @param expirySecs - Invoice expiry in seconds (default 1800 = 30 min)
 */
export async function createLightningInvoice(params: {
  amountSats: number;
  memo: string;
  expirySecs?: number;
}): Promise<LightningInvoice> {
  const { amountSats, memo, expirySecs = 1800 } = params;

  const response = await fetch(`${LNBITS_URL}/api/v1/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": LNBITS_API_KEY,
    },
    body: JSON.stringify({
      out: false, // incoming payment (invoice)
      amount: amountSats,
      memo,
      expiry: expirySecs,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LNBits invoice creation failed: ${errorText}`);
  }

  const data = await response.json();

  return {
    paymentHash: data.payment_hash,
    paymentRequest: data.payment_request,
    checkingId: data.checking_id,
    amountSats,
  };
}

/**
 * Check if a Lightning invoice has been paid.
 *
 * @param paymentHash - The payment hash from the created invoice
 */
export async function checkLightningPayment(
  paymentHash: string
): Promise<LightningVerificationResult> {
  try {
    const response = await fetch(
      `${LNBITS_URL}/api/v1/payments/${paymentHash}`,
      {
        headers: {
          "X-Api-Key": LNBITS_API_KEY,
        },
      }
    );

    if (!response.ok) {
      return {
        verified: false,
        paymentHash,
        amountSats: 0,
        errorMessage: `LNBits check failed: ${response.status}`,
      };
    }

    const data = await response.json();

    // LNBits returns { paid: true/false, ... }
    if (data.paid === true) {
      return {
        verified: true,
        paymentHash,
        amountSats: Math.abs(data.amount / 1000), // LNBits stores in millisats
      };
    }

    return {
      verified: false,
      paymentHash,
      amountSats: 0,
      errorMessage: "Invoice has not been paid yet",
    };
  } catch (error) {
    console.error("Lightning payment check error:", error);
    return {
      verified: false,
      paymentHash,
      amountSats: 0,
      errorMessage:
        error instanceof Error
          ? error.message
          : "Unknown error checking Lightning payment",
    };
  }
}

/**
 * Convert USD cents to satoshis based on current BTC price.
 * Uses the price fetcher from price.ts module.
 */
export async function usdCentsToSats(usdCents: number): Promise<number> {
  // Import dynamically to avoid circular dependency
  const { getCryptoPrice } = await import("@/lib/payments/price");
  const btcPrice = await getCryptoPrice("BTC");

  // Convert: USD cents -> USD -> BTC -> sats
  const usd = usdCents / 100;
  const btc = usd / btcPrice;
  const sats = Math.ceil(btc * 100_000_000); // Round up to nearest sat

  return sats;
}
```

- [ ] **Step 4: Create TON payment verification module**

Create `src/lib/payments/ton.ts`:

```ts
const TON_RECIPIENT = process.env.PAYMENT_RECIPIENT_TON!;

// TONAPI base URL (public or self-hosted)
const TONAPI_BASE_URL =
  process.env.TONAPI_URL ?? "https://tonapi.io";
const TONAPI_KEY = process.env.TONAPI_KEY ?? "";

// TON USDT jetton master address (EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs)
const TON_USDT_MASTER =
  process.env.TON_USDT_MASTER ??
  "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";

export interface TonVerificationResult {
  verified: boolean;
  txHash: string;
  from: string;
  to: string;
  amount: string;
  currency: string;
  lt: string; // logical time
  errorMessage?: string;
}

/**
 * Fetch headers for TONAPI requests.
 */
function tonApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (TONAPI_KEY) {
    headers["Authorization"] = `Bearer ${TONAPI_KEY}`;
  }
  return headers;
}

/**
 * Verify a native TON transfer transaction.
 *
 * Checks:
 * 1. Transaction exists on the TON blockchain
 * 2. Contains a transfer to the correct recipient
 * 3. Amount matches or exceeds expected amount
 * 4. Transaction is recent (within last 30 minutes)
 */
export async function verifyTonPayment(params: {
  txHash: string; // base64 or hex BOC hash
  currency: string; // "TON" or "USDT"
  expectedAmount: string; // Human-readable amount
  recipientAddress: string;
}): Promise<TonVerificationResult> {
  const { txHash, currency, expectedAmount, recipientAddress } = params;

  const failResult = (
    errorMessage: string
  ): TonVerificationResult => ({
    verified: false,
    txHash,
    from: "",
    to: "",
    amount: "0",
    currency,
    lt: "0",
    errorMessage,
  });

  try {
    if (currency === "TON") {
      return await verifyNativeTonTransfer(
        txHash,
        expectedAmount,
        recipientAddress
      );
    } else if (currency === "USDT") {
      return await verifyTonJettonTransfer(
        txHash,
        expectedAmount,
        recipientAddress
      );
    } else {
      return failResult(`Unsupported TON currency: ${currency}`);
    }
  } catch (error) {
    console.error("TON payment verification error:", error);
    return failResult(
      error instanceof Error
        ? error.message
        : "Unknown verification error"
    );
  }
}

/**
 * Verify a native TON coin transfer by looking at recent transactions
 * of the recipient address.
 */
async function verifyNativeTonTransfer(
  txHash: string,
  expectedAmount: string,
  recipientAddress: string
): Promise<TonVerificationResult> {
  const failResult = (
    errorMessage: string
  ): TonVerificationResult => ({
    verified: false,
    txHash,
    from: "",
    to: "",
    amount: "0",
    currency: "TON",
    lt: "0",
    errorMessage,
  });

  // Use TONAPI to get transaction details by hash
  const response = await fetch(
    `${TONAPI_BASE_URL}/v2/blockchain/transactions/${txHash}`,
    { headers: tonApiHeaders() }
  );

  if (!response.ok) {
    // If direct hash lookup fails, search recent transactions
    return await searchRecentTonTransactions(
      txHash,
      expectedAmount,
      recipientAddress,
      "TON"
    );
  }

  const tx = await response.json();

  // Check timestamp (within 30 minutes)
  const txTimestamp = tx.utime * 1000;
  const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;
  if (txTimestamp < thirtyMinutesAgo) {
    return failResult(
      "Transaction is too old (must be within the last 30 minutes)"
    );
  }

  // Check if the transaction contains a transfer to the recipient
  // In TON, check the out_msgs for the transfer
  if (tx.out_msgs && Array.isArray(tx.out_msgs)) {
    for (const msg of tx.out_msgs) {
      const dest = msg.destination?.address;
      if (!dest) continue;

      // Normalize addresses for comparison
      if (normalizeAddress(dest) === normalizeAddress(recipientAddress)) {
        // Amount is in nanotons
        const nanotons = parseInt(msg.value, 10);
        const tons = nanotons / 1e9;
        const expected = parseFloat(expectedAmount);

        if (tons >= expected * 0.995) {
          return {
            verified: true,
            txHash,
            from: tx.account?.address ?? "",
            to: recipientAddress,
            amount: tons.toFixed(4),
            currency: "TON",
            lt: tx.lt?.toString() ?? "0",
          };
        } else {
          return failResult(
            `Insufficient amount: expected ${expectedAmount} TON, received ${tons.toFixed(4)} TON`
          );
        }
      }
    }
  }

  return failResult(
    "No TON transfer to the expected recipient found in transaction"
  );
}

/**
 * Verify a TON USDT (jetton) transfer.
 */
async function verifyTonJettonTransfer(
  txHash: string,
  expectedAmount: string,
  recipientAddress: string
): Promise<TonVerificationResult> {
  const failResult = (
    errorMessage: string
  ): TonVerificationResult => ({
    verified: false,
    txHash,
    from: "",
    to: "",
    amount: "0",
    currency: "USDT",
    lt: "0",
    errorMessage,
  });

  // Use TONAPI to look up jetton transfer events for the recipient
  const response = await fetch(
    `${TONAPI_BASE_URL}/v2/accounts/${encodeURIComponent(
      recipientAddress
    )}/jettons/${encodeURIComponent(TON_USDT_MASTER)}/history?limit=10`,
    { headers: tonApiHeaders() }
  );

  if (!response.ok) {
    return failResult(`TONAPI jetton history error: ${response.status}`);
  }

  const data = await response.json();
  const events = data.events ?? [];

  const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;

  for (const event of events) {
    // Check timestamp
    const eventTimestamp = event.timestamp * 1000;
    if (eventTimestamp < thirtyMinutesAgo) continue;

    // Look for JettonTransfer actions
    for (const action of event.actions ?? []) {
      if (action.type !== "JettonTransfer") continue;

      const transfer = action.JettonTransfer;
      if (!transfer) continue;

      // Check recipient matches
      const dest = transfer.recipient?.address;
      if (!dest) continue;

      if (normalizeAddress(dest) !== normalizeAddress(recipientAddress)) {
        continue;
      }

      // Check jetton matches USDT
      const jettonAddress = transfer.jetton?.address;
      if (
        jettonAddress &&
        normalizeAddress(jettonAddress) !==
          normalizeAddress(TON_USDT_MASTER)
      ) {
        continue;
      }

      // Check amount (USDT on TON has 6 decimals)
      const rawAmount = transfer.amount;
      const amount = parseInt(rawAmount, 10) / 1e6;
      const expected = parseFloat(expectedAmount);

      if (amount >= expected * 0.995) {
        return {
          verified: true,
          txHash: event.event_id ?? txHash,
          from: transfer.sender?.address ?? "",
          to: recipientAddress,
          amount: amount.toFixed(2),
          currency: "USDT",
          lt: event.lt?.toString() ?? "0",
        };
      } else {
        return failResult(
          `Insufficient amount: expected ${expectedAmount} USDT, received ${amount.toFixed(2)} USDT`
        );
      }
    }
  }

  return failResult(
    "No USDT transfer to the expected recipient found in recent transactions"
  );
}

/**
 * Fallback: search recent transactions of the recipient for matching transfer.
 */
async function searchRecentTonTransactions(
  txHash: string,
  expectedAmount: string,
  recipientAddress: string,
  currency: string
): Promise<TonVerificationResult> {
  const failResult = (
    errorMessage: string
  ): TonVerificationResult => ({
    verified: false,
    txHash,
    from: "",
    to: "",
    amount: "0",
    currency,
    lt: "0",
    errorMessage,
  });

  const response = await fetch(
    `${TONAPI_BASE_URL}/v2/blockchain/accounts/${encodeURIComponent(
      recipientAddress
    )}/transactions?limit=20`,
    { headers: tonApiHeaders() }
  );

  if (!response.ok) {
    return failResult(`TONAPI transaction lookup error: ${response.status}`);
  }

  const data = await response.json();
  const transactions = data.transactions ?? [];
  const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;

  for (const tx of transactions) {
    if (tx.utime * 1000 < thirtyMinutesAgo) continue;

    // Check in_msg for incoming transfer
    if (tx.in_msg) {
      const nanotons = parseInt(tx.in_msg.value ?? "0", 10);
      const tons = nanotons / 1e9;
      const expected = parseFloat(expectedAmount);

      if (tons >= expected * 0.995) {
        return {
          verified: true,
          txHash: tx.hash ?? txHash,
          from: tx.in_msg.source?.address ?? "",
          to: recipientAddress,
          amount: tons.toFixed(4),
          currency: "TON",
          lt: tx.lt?.toString() ?? "0",
        };
      }
    }
  }

  return failResult(
    "No matching TON transfer found in recent transactions"
  );
}

/**
 * Normalize a TON address for comparison.
 * Strips the "0:" prefix and lowercases.
 */
function normalizeAddress(address: string): string {
  return address.replace(/^0:/, "").toLowerCase();
}
```

- [ ] **Step 5: Verify all payment modules compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/payments/solana.ts src/lib/payments/bitcoin.ts src/lib/payments/ton.ts
git commit -m "feat(payments): add Solana, Bitcoin Lightning, and TON payment verification"
```

---

### Task 6: Payment API Routes

**Files:**
- Create: `src/app/api/payments/initiate/route.ts`
- Create: `src/app/api/payments/verify/route.ts`
- Create: `src/app/api/payments/discount/route.ts`
- Create: `src/app/api/payments/status/route.ts`

- [ ] **Step 1: Create payment initiation endpoint**

Create `src/app/api/payments/initiate/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { paymentSessions } from "@/lib/db/schema";
import {
  calculatePrice,
  convertUsdToCrypto,
  getRecipientAddress,
  SUPPORTED_CURRENCIES,
  type PaymentChain,
  type PaymentCurrency,
} from "@/lib/payments/price";
import {
  createLightningInvoice,
  usdCentsToSats,
} from "@/lib/payments/bitcoin";
import { checkPremiumStatus } from "@/lib/premium";

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required to purchase premium" },
        { status: 401 }
      );
    }

    const userId = session.user.id;

    // 2. Check if user already has premium
    const premiumStatus = await checkPremiumStatus(userId);
    if (premiumStatus.isPremium && !premiumStatus.isInGracePeriod) {
      return NextResponse.json(
        {
          error: "You already have an active premium subscription",
          premiumUntil: premiumStatus.premiumUntil,
        },
        { status: 400 }
      );
    }

    // 3. Parse and validate request body
    const body = await request.json();
    const { chain, currency, discountCode } = body as {
      chain: string;
      currency: string;
      discountCode?: string;
    };

    // Validate chain
    if (!chain || !(chain in SUPPORTED_CURRENCIES)) {
      return NextResponse.json(
        {
          error: `Invalid chain. Supported: ${Object.keys(SUPPORTED_CURRENCIES).join(", ")}`,
        },
        { status: 400 }
      );
    }

    const paymentChain = chain as PaymentChain;

    // Validate currency for chain
    const supportedCurrencies = SUPPORTED_CURRENCIES[paymentChain] as readonly string[];
    if (!currency || !supportedCurrencies.includes(currency)) {
      return NextResponse.json(
        {
          error: `Invalid currency for ${chain}. Supported: ${supportedCurrencies.join(", ")}`,
        },
        { status: 400 }
      );
    }

    // 4. Calculate price
    const priceCalc = await calculatePrice(discountCode);

    // Handle free with 100% discount
    if (priceCalc.finalPriceCents === 0) {
      // Grant premium immediately for 100% discount
      const { grantPremium } = await import("@/lib/premium");
      const premiumUntil = await grantPremium(userId);

      if (priceCalc.discountCode) {
        const { incrementDiscountUsage } = await import(
          "@/lib/payments/price"
        );
        await incrementDiscountUsage(priceCalc.discountCode);
      }

      return NextResponse.json({
        status: "completed",
        message: "Premium granted (100% discount applied)",
        premiumUntil,
      });
    }

    // 5. Convert to crypto amount
    const cryptoAmount = await convertUsdToCrypto(
      priceCalc.finalPriceCents,
      currency
    );

    // 6. Get recipient address
    const recipientAddress = getRecipientAddress(paymentChain);

    // 7. Create Lightning invoice if Bitcoin
    let lightningInvoice: string | null = null;
    let lightningPaymentHash: string | null = null;

    if (paymentChain === "bitcoin") {
      const sats = await usdCentsToSats(priceCalc.finalPriceCents);
      const invoice = await createLightningInvoice({
        amountSats: sats,
        memo: `NFT Face Filter Premium (1 year) - $${(priceCalc.finalPriceCents / 100).toFixed(2)}`,
      });
      lightningInvoice = invoice.paymentRequest;
      lightningPaymentHash = invoice.paymentHash;
    }

    // 8. Create payment session (expires in 30 min)
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 30);

    const [paymentSession] = await db
      .insert(paymentSessions)
      .values({
        userId,
        chain: paymentChain,
        currency,
        amountUsd: priceCalc.finalPriceCents,
        amountCrypto: cryptoAmount,
        discountCode: priceCalc.discountCode,
        recipientAddress,
        lightningInvoice,
        lightningPaymentHash,
        status: "pending",
        expiresAt,
      })
      .returning();

    // 9. Return payment details to client
    return NextResponse.json({
      sessionId: paymentSession.id,
      chain: paymentChain,
      currency,
      amountUsd: (priceCalc.finalPriceCents / 100).toFixed(2),
      amountCrypto: cryptoAmount,
      recipientAddress:
        paymentChain === "bitcoin" ? undefined : recipientAddress,
      lightningInvoice,
      discount: priceCalc.discountCode
        ? {
            code: priceCalc.discountCode,
            discountCents: priceCalc.discountCents,
          }
        : null,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("Payment initiation error:", error);
    return NextResponse.json(
      { error: "Failed to initiate payment. Please try again." },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 2: Create payment verification endpoint**

Create `src/app/api/payments/verify/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { paymentSessions, payments } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { verifyEvmPayment } from "@/lib/payments/evm";
import { verifySolanaPayment } from "@/lib/payments/solana";
import { checkLightningPayment } from "@/lib/payments/bitcoin";
import { verifyTonPayment } from "@/lib/payments/ton";
import { grantPremium } from "@/lib/premium";
import { incrementDiscountUsage } from "@/lib/payments/price";

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const userId = session.user.id;

    // 2. Parse request body
    const body = await request.json();
    const { sessionId, txHash } = body as {
      sessionId: string;
      txHash?: string; // Not needed for Lightning (uses paymentHash from session)
    };

    if (!sessionId) {
      return NextResponse.json(
        { error: "Payment session ID is required" },
        { status: 400 }
      );
    }

    // 3. Look up payment session
    const [paymentSession] = await db
      .select()
      .from(paymentSessions)
      .where(
        and(
          eq(paymentSessions.id, sessionId),
          eq(paymentSessions.userId, userId)
        )
      )
      .limit(1);

    if (!paymentSession) {
      return NextResponse.json(
        { error: "Payment session not found" },
        { status: 404 }
      );
    }

    // 4. Check session status
    if (paymentSession.status === "confirmed") {
      return NextResponse.json(
        { error: "This payment has already been confirmed" },
        { status: 400 }
      );
    }

    if (paymentSession.status === "failed") {
      return NextResponse.json(
        { error: "This payment session has failed. Please start a new one." },
        { status: 400 }
      );
    }

    if (new Date(paymentSession.expiresAt) < new Date()) {
      // Mark as expired
      await db
        .update(paymentSessions)
        .set({ status: "expired", updatedAt: new Date() })
        .where(eq(paymentSessions.id, sessionId));

      return NextResponse.json(
        {
          error:
            "Payment session has expired. Please start a new payment.",
        },
        { status: 400 }
      );
    }

    // 5. Update status to verifying
    await db
      .update(paymentSessions)
      .set({
        status: "verifying",
        txHash: txHash ?? paymentSession.txHash,
        updatedAt: new Date(),
      })
      .where(eq(paymentSessions.id, sessionId));

    // 6. Verify payment based on chain
    let verified = false;
    let verifiedTxHash = txHash ?? "";
    const chain = paymentSession.chain;
    const amountUsd = (paymentSession.amountUsd / 100).toFixed(2);

    switch (chain) {
      case "ethereum":
      case "base":
      case "polygon": {
        if (!txHash) {
          return NextResponse.json(
            { error: "Transaction hash is required for EVM payments" },
            { status: 400 }
          );
        }
        const evmResult = await verifyEvmPayment({
          txHash,
          chain,
          currency: paymentSession.currency,
          expectedAmountUsd: amountUsd,
          recipientAddress: paymentSession.recipientAddress,
        });
        verified = evmResult.verified;
        verifiedTxHash = txHash;
        if (!verified) {
          await db
            .update(paymentSessions)
            .set({ status: "pending", updatedAt: new Date() })
            .where(eq(paymentSessions.id, sessionId));

          return NextResponse.json(
            {
              error:
                evmResult.errorMessage ??
                "Payment verification failed",
              status: "pending",
            },
            { status: 400 }
          );
        }
        break;
      }

      case "solana": {
        if (!txHash) {
          return NextResponse.json(
            { error: "Transaction signature is required for Solana payments" },
            { status: 400 }
          );
        }
        const solResult = await verifySolanaPayment({
          txSignature: txHash,
          currency: paymentSession.currency,
          expectedAmount: paymentSession.amountCrypto,
          recipientAddress: paymentSession.recipientAddress,
        });
        verified = solResult.verified;
        verifiedTxHash = txHash;
        if (!verified) {
          await db
            .update(paymentSessions)
            .set({ status: "pending", updatedAt: new Date() })
            .where(eq(paymentSessions.id, sessionId));

          return NextResponse.json(
            {
              error:
                solResult.errorMessage ??
                "Payment verification failed",
              status: "pending",
            },
            { status: 400 }
          );
        }
        break;
      }

      case "bitcoin": {
        if (!paymentSession.lightningPaymentHash) {
          return NextResponse.json(
            { error: "Lightning payment hash not found in session" },
            { status: 400 }
          );
        }
        const lnResult = await checkLightningPayment(
          paymentSession.lightningPaymentHash
        );
        verified = lnResult.verified;
        verifiedTxHash = paymentSession.lightningPaymentHash;
        if (!verified) {
          await db
            .update(paymentSessions)
            .set({ status: "pending", updatedAt: new Date() })
            .where(eq(paymentSessions.id, sessionId));

          return NextResponse.json(
            {
              error:
                lnResult.errorMessage ?? "Lightning invoice not paid yet",
              status: "pending",
            },
            { status: 400 }
          );
        }
        break;
      }

      case "ton": {
        if (!txHash) {
          return NextResponse.json(
            { error: "Transaction hash is required for TON payments" },
            { status: 400 }
          );
        }
        const tonResult = await verifyTonPayment({
          txHash,
          currency: paymentSession.currency,
          expectedAmount: paymentSession.amountCrypto,
          recipientAddress: paymentSession.recipientAddress,
        });
        verified = tonResult.verified;
        verifiedTxHash = txHash;
        if (!verified) {
          await db
            .update(paymentSessions)
            .set({ status: "pending", updatedAt: new Date() })
            .where(eq(paymentSessions.id, sessionId));

          return NextResponse.json(
            {
              error:
                tonResult.errorMessage ??
                "Payment verification failed",
              status: "pending",
            },
            { status: 400 }
          );
        }
        break;
      }

      default:
        return NextResponse.json(
          { error: `Unsupported payment chain: ${chain}` },
          { status: 400 }
        );
    }

    // 7. Payment verified — grant premium
    if (verified) {
      // Update payment session
      await db
        .update(paymentSessions)
        .set({
          status: "confirmed",
          txHash: verifiedTxHash,
          updatedAt: new Date(),
        })
        .where(eq(paymentSessions.id, sessionId));

      // Record permanent payment
      await db.insert(payments).values({
        userId,
        chain,
        txHash: verifiedTxHash,
        amount: paymentSession.amountCrypto,
        currency: paymentSession.currency,
        discountCode: paymentSession.discountCode,
      });

      // Grant premium for 365 days
      const premiumUntil = await grantPremium(userId);

      // Increment discount code usage if applicable
      if (paymentSession.discountCode) {
        await incrementDiscountUsage(paymentSession.discountCode);
      }

      return NextResponse.json({
        status: "confirmed",
        message: "Payment verified! Premium access granted.",
        premiumUntil: premiumUntil.toISOString(),
      });
    }

    // Should not reach here, but handle gracefully
    return NextResponse.json(
      { error: "Payment verification inconclusive. Please try again." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Payment verification error:", error);
    return NextResponse.json(
      { error: "Payment verification failed. Please try again." },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 3: Create discount code validation endpoint**

Create `src/app/api/payments/discount/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import {
  validateDiscountCode,
  calculatePrice,
} from "@/lib/payments/price";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { code } = body as { code: string };

    if (!code || typeof code !== "string" || code.trim().length === 0) {
      return NextResponse.json(
        { error: "Discount code is required" },
        { status: 400 }
      );
    }

    // Validate the code
    const validation = await validateDiscountCode(code);

    if (!validation.valid) {
      return NextResponse.json(
        {
          valid: false,
          error: validation.errorMessage,
        },
        { status: 400 }
      );
    }

    // Calculate the discounted price
    const priceCalc = await calculatePrice(code);

    return NextResponse.json({
      valid: true,
      code: validation.code,
      discountType: validation.discountType,
      discountValue: validation.discountValue,
      originalPriceCents: priceCalc.basePriceCents,
      discountCents: priceCalc.discountCents,
      finalPriceCents: priceCalc.finalPriceCents,
      displayOriginal: `$${(priceCalc.basePriceCents / 100).toFixed(2)}`,
      displayFinal: `$${(priceCalc.finalPriceCents / 100).toFixed(2)}`,
      displayDiscount:
        validation.discountType === "percentage"
          ? `${validation.discountValue}% off`
          : `$${(validation.discountValue / 100).toFixed(2)} off`,
    });
  } catch (error) {
    console.error("Discount validation error:", error);
    return NextResponse.json(
      { error: "Failed to validate discount code" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 4: Create premium status endpoint**

Create `src/app/api/payments/status/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  checkPremiumStatus,
  checkRenderLimit,
  checkAnonymousRenderLimit,
} from "@/lib/premium";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (session?.user?.id) {
      // Authenticated user
      const premiumStatus = await checkPremiumStatus(session.user.id);
      const renderLimit = await checkRenderLimit(session.user.id);

      return NextResponse.json({
        isPremium: premiumStatus.isPremium,
        premiumUntil: premiumStatus.premiumUntil?.toISOString() ?? null,
        isInGracePeriod: premiumStatus.isInGracePeriod,
        daysRemaining: premiumStatus.daysRemaining,
        remainingRenders: renderLimit.remainingRenders,
      });
    }

    // Anonymous user — check by device fingerprint and IP
    const deviceFingerprint =
      request.headers.get("x-device-fingerprint") ?? "unknown";
    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

    const renderLimit = await checkAnonymousRenderLimit(
      deviceFingerprint,
      ipAddress
    );

    return NextResponse.json({
      isPremium: false,
      premiumUntil: null,
      isInGracePeriod: false,
      daysRemaining: null,
      remainingRenders: renderLimit.remainingRenders,
    });
  } catch (error) {
    console.error("Premium status check error:", error);
    return NextResponse.json(
      { error: "Failed to check premium status" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 5: Verify all API routes compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 6: Commit**

```bash
git add src/app/api/payments/
git commit -m "feat(payments): add payment initiate, verify, discount, and status API routes"
```

---

### Task 7: Admin Discount Code Management API

**Files:**
- Create: `src/app/api/admin/discounts/route.ts`

- [ ] **Step 1: Create admin discount code CRUD endpoint**

Create `src/app/api/admin/discounts/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { discountCodes } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

// Admin user IDs — in production, use a proper admin role system
const ADMIN_USER_IDS = (process.env.ADMIN_USER_IDS ?? "").split(",").filter(Boolean);

/**
 * Check if the current user is an admin.
 */
async function isAdmin(): Promise<{ authorized: boolean; userId?: string }> {
  const session = await auth();
  if (!session?.user?.id) {
    return { authorized: false };
  }
  if (!ADMIN_USER_IDS.includes(session.user.id)) {
    return { authorized: false, userId: session.user.id };
  }
  return { authorized: true, userId: session.user.id };
}

/**
 * GET /api/admin/discounts — List all discount codes
 */
export async function GET() {
  const adminCheck = await isAdmin();
  if (!adminCheck.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const codes = await db
      .select()
      .from(discountCodes)
      .orderBy(discountCodes.createdAt);

    return NextResponse.json({
      codes: codes.map((code) => ({
        id: code.id,
        code: code.code,
        discountType: code.discountType,
        discountValue: code.discountValue,
        maxUses: code.maxUses,
        currentUses: code.currentUses,
        expiresAt: code.expiresAt?.toISOString() ?? null,
        isActive: code.isActive,
        createdAt: code.createdAt.toISOString(),
        displayDiscount:
          code.discountType === "percentage"
            ? `${code.discountValue}%`
            : `$${(code.discountValue / 100).toFixed(2)}`,
      })),
    });
  } catch (error) {
    console.error("Failed to list discount codes:", error);
    return NextResponse.json(
      { error: "Failed to list discount codes" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/discounts — Create a new discount code
 */
export async function POST(request: NextRequest) {
  const adminCheck = await isAdmin();
  if (!adminCheck.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { code, discountType, discountValue, maxUses, expiresAt } = body as {
      code: string;
      discountType: "percentage" | "fixed";
      discountValue: number;
      maxUses?: number;
      expiresAt?: string;
    };

    // Validate inputs
    if (!code || typeof code !== "string" || code.trim().length === 0) {
      return NextResponse.json(
        { error: "Code is required" },
        { status: 400 }
      );
    }

    if (discountType !== "percentage" && discountType !== "fixed") {
      return NextResponse.json(
        { error: 'discountType must be "percentage" or "fixed"' },
        { status: 400 }
      );
    }

    if (
      typeof discountValue !== "number" ||
      discountValue <= 0
    ) {
      return NextResponse.json(
        { error: "discountValue must be a positive number" },
        { status: 400 }
      );
    }

    if (discountType === "percentage" && discountValue > 100) {
      return NextResponse.json(
        { error: "Percentage discount cannot exceed 100" },
        { status: 400 }
      );
    }

    const normalizedCode = code.trim().toUpperCase();

    // Check for duplicate
    const existing = await db
      .select({ id: discountCodes.id })
      .from(discountCodes)
      .where(eq(discountCodes.code, normalizedCode))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "A discount code with this name already exists" },
        { status: 409 }
      );
    }

    const [newCode] = await db
      .insert(discountCodes)
      .values({
        code: normalizedCode,
        discountType,
        discountValue,
        maxUses: maxUses ?? null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        isActive: true,
      })
      .returning();

    return NextResponse.json(
      {
        message: "Discount code created",
        discount: {
          id: newCode.id,
          code: newCode.code,
          discountType: newCode.discountType,
          discountValue: newCode.discountValue,
          maxUses: newCode.maxUses,
          expiresAt: newCode.expiresAt?.toISOString() ?? null,
          isActive: newCode.isActive,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create discount code:", error);
    return NextResponse.json(
      { error: "Failed to create discount code" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/discounts — Update a discount code
 */
export async function PATCH(request: NextRequest) {
  const adminCheck = await isAdmin();
  if (!adminCheck.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { id, isActive, maxUses, expiresAt } = body as {
      id: string;
      isActive?: boolean;
      maxUses?: number | null;
      expiresAt?: string | null;
    };

    if (!id) {
      return NextResponse.json(
        { error: "Discount code ID is required" },
        { status: 400 }
      );
    }

    // Build update object
    const updateData: Record<string, any> = {};
    if (typeof isActive === "boolean") updateData.isActive = isActive;
    if (maxUses !== undefined) updateData.maxUses = maxUses;
    if (expiresAt !== undefined) {
      updateData.expiresAt = expiresAt ? new Date(expiresAt) : null;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No update fields provided" },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(discountCodes)
      .set(updateData)
      .where(eq(discountCodes.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Discount code not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Discount code updated",
      discount: {
        id: updated.id,
        code: updated.code,
        discountType: updated.discountType,
        discountValue: updated.discountValue,
        maxUses: updated.maxUses,
        currentUses: updated.currentUses,
        expiresAt: updated.expiresAt?.toISOString() ?? null,
        isActive: updated.isActive,
      },
    });
  } catch (error) {
    console.error("Failed to update discount code:", error);
    return NextResponse.json(
      { error: "Failed to update discount code" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/discounts — Delete a discount code
 */
export async function DELETE(request: NextRequest) {
  const adminCheck = await isAdmin();
  if (!adminCheck.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Discount code ID is required as query param ?id=..." },
        { status: 400 }
      );
    }

    const [deleted] = await db
      .delete(discountCodes)
      .where(eq(discountCodes.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json(
        { error: "Discount code not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Discount code deleted",
      deletedCode: deleted.code,
    });
  } catch (error) {
    console.error("Failed to delete discount code:", error);
    return NextResponse.json(
      { error: "Failed to delete discount code" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 2: Add ADMIN_USER_IDS to .env.local**

Append to `.env.local`:
```env
ADMIN_USER_IDS=user-id-1,user-id-2
```

- [ ] **Step 3: Verify it compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/admin/discounts/route.ts
git commit -m "feat(payments): add admin discount code CRUD API"
```

---

### Task 8: Premium UI Components

**Files:**
- Create: `src/components/premium/pricing-card.tsx`
- Create: `src/components/premium/chain-selector.tsx`
- Create: `src/components/premium/discount-input.tsx`
- Create: `src/components/premium/payment-flow.tsx`

- [ ] **Step 1: Create pricing card component**

Create `src/components/premium/pricing-card.tsx`:

```tsx
"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PricingCardProps {
  isPremium: boolean;
  premiumUntil: Date | null;
  daysRemaining: number | null;
  isInGracePeriod: boolean;
  onUpgrade: () => void;
}

const FREE_FEATURES = [
  "All 3 overlay modes (Full, Contoured, Cutout)",
  "Up to 4 faces per photo",
  "NFT fetching from all chains",
  "Basic editor (background removal, resize, rotate, flip, opacity, border)",
  "Standard resolution output",
  "Gallery posting (with watermark)",
  "5 server-side renders per day",
];

const PREMIUM_FEATURES = [
  "Advanced editor (color filters, shape crop, accessories, brightness, erase brush)",
  "Full resolution output",
  "No watermark on gallery posts",
  "Unlimited server-side renders",
  "Priority processing (faster renders)",
  "Custom frame from animated/video NFTs",
];

export function PricingCard({
  isPremium,
  premiumUntil,
  daysRemaining,
  isInGracePeriod,
  onUpgrade,
}: PricingCardProps) {
  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
      {/* Free Tier */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Free</span>
            <Badge variant="secondary">Current</Badge>
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Everything you need to get started
          </p>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <span className="text-3xl font-bold">$0</span>
            <span className="text-muted-foreground"> forever</span>
          </div>
          <ul className="space-y-2">
            {FREE_FEATURES.map((feature, index) => (
              <li key={index} className="flex items-start gap-2 text-sm">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Premium Tier */}
      <Card className="border-primary/50 bg-card/50 shadow-lg shadow-primary/5">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Premium</span>
            {isPremium && (
              <Badge className="bg-primary text-primary-foreground">
                {isInGracePeriod ? "Grace Period" : "Active"}
              </Badge>
            )}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Unlock the full experience
          </p>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <span className="text-3xl font-bold">~$10</span>
            <span className="text-muted-foreground"> / year</span>
          </div>

          {isPremium && premiumUntil && (
            <div className="mb-4 rounded-lg bg-primary/10 p-3 text-sm">
              {isInGracePeriod ? (
                <p className="text-yellow-400">
                  Your premium expired. Grace period ends in{" "}
                  {daysRemaining} day{daysRemaining !== 1 ? "s" : ""}.
                  Renew now to keep your benefits.
                </p>
              ) : (
                <p>
                  Active until{" "}
                  {premiumUntil.toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}{" "}
                  ({daysRemaining} day{daysRemaining !== 1 ? "s" : ""}{" "}
                  remaining)
                </p>
              )}
            </div>
          )}

          <ul className="mb-6 space-y-2">
            <li className="text-sm font-medium text-muted-foreground">
              Everything in Free, plus:
            </li>
            {PREMIUM_FEATURES.map((feature, index) => (
              <li key={index} className="flex items-start gap-2 text-sm">
                <StarIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="mb-3 text-xs text-muted-foreground">
            One-time annual payment. Crypto only. No auto-renew.
          </div>

          <Button
            onClick={onUpgrade}
            className="w-full"
            size="lg"
            disabled={isPremium && !isInGracePeriod}
          >
            {isPremium && !isInGracePeriod
              ? "Already Premium"
              : isInGracePeriod
                ? "Renew Premium"
                : "Upgrade to Premium"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function StarIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  );
}
```

- [ ] **Step 2: Create chain selector component**

Create `src/components/premium/chain-selector.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { PaymentChain } from "@/lib/payments/price";

interface ChainOption {
  chain: PaymentChain;
  name: string;
  icon: string; // emoji or character placeholder
  currencies: string[];
}

const CHAIN_OPTIONS: ChainOption[] = [
  {
    chain: "ethereum",
    name: "Ethereum",
    icon: "\u039E", // Greek capital letter xi, used as ETH symbol
    currencies: ["USDC", "USDT"],
  },
  {
    chain: "base",
    name: "Base",
    icon: "B",
    currencies: ["USDC", "USDT"],
  },
  {
    chain: "polygon",
    name: "Polygon",
    icon: "P",
    currencies: ["USDC", "USDT"],
  },
  {
    chain: "solana",
    name: "Solana",
    icon: "S",
    currencies: ["SOL", "USDC"],
  },
  {
    chain: "bitcoin",
    name: "Bitcoin",
    icon: "B",
    currencies: ["BTC"],
  },
  {
    chain: "ton",
    name: "TON",
    icon: "T",
    currencies: ["TON", "USDT"],
  },
];

interface ChainSelectorProps {
  selectedChain: PaymentChain | null;
  selectedCurrency: string | null;
  onSelect: (chain: PaymentChain, currency: string) => void;
}

export function ChainSelector({
  selectedChain,
  selectedCurrency,
  onSelect,
}: ChainSelectorProps) {
  const [expandedChain, setExpandedChain] = useState<PaymentChain | null>(
    selectedChain
  );

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-muted-foreground">
        Select payment chain
      </h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {CHAIN_OPTIONS.map((option) => {
          const isSelected = selectedChain === option.chain;
          const isExpanded = expandedChain === option.chain;

          return (
            <Card
              key={option.chain}
              className={cn(
                "cursor-pointer transition-all hover:border-primary/50",
                isSelected && "border-primary bg-primary/5",
                isExpanded && option.currencies.length > 1 && "col-span-2 sm:col-span-1"
              )}
              onClick={() => {
                if (option.currencies.length === 1) {
                  // Single currency — select directly
                  onSelect(option.chain, option.currencies[0]);
                  setExpandedChain(option.chain);
                } else {
                  // Multiple currencies — expand to show options
                  setExpandedChain(
                    expandedChain === option.chain ? null : option.chain
                  );
                }
              }}
            >
              <CardContent className="flex flex-col items-center gap-2 p-4">
                <div
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full text-lg font-bold",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {option.icon}
                </div>
                <span className="text-sm font-medium">{option.name}</span>

                {/* Currency selector for multi-currency chains */}
                {isExpanded && option.currencies.length > 1 && (
                  <div className="flex gap-2 pt-1">
                    {option.currencies.map((curr) => (
                      <Badge
                        key={curr}
                        variant={
                          isSelected && selectedCurrency === curr
                            ? "default"
                            : "outline"
                        }
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(option.chain, curr);
                        }}
                      >
                        {curr}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Show selected currency badge */}
                {isSelected && selectedCurrency && !isExpanded && (
                  <Badge variant="default" className="text-xs">
                    {selectedCurrency}
                  </Badge>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create discount code input component**

Create `src/components/premium/discount-input.tsx`:

```tsx
"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface DiscountInputProps {
  onApply: (code: string) => void;
  onClear: () => void;
  appliedDiscount: AppliedDiscount | null;
  isLoading: boolean;
  error: string | null;
}

export interface AppliedDiscount {
  code: string;
  displayDiscount: string;
  originalPriceCents: number;
  finalPriceCents: number;
  displayOriginal: string;
  displayFinal: string;
}

export function DiscountInput({
  onApply,
  onClear,
  appliedDiscount,
  isLoading,
  error,
}: DiscountInputProps) {
  const [code, setCode] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const handleApply = useCallback(() => {
    if (code.trim()) {
      onApply(code.trim());
    }
  }, [code, onApply]);

  const handleClear = useCallback(() => {
    setCode("");
    onClear();
  }, [onClear]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        handleApply();
      }
    },
    [handleApply]
  );

  if (appliedDiscount) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-accent/50 bg-accent/10 p-3">
        <div className="flex items-center gap-2">
          <Badge variant="default" className="bg-accent text-accent-foreground">
            {appliedDiscount.code}
          </Badge>
          <span className="text-sm text-accent">
            {appliedDiscount.displayDiscount}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClear}
          className="h-auto p-1 text-muted-foreground hover:text-foreground"
        >
          <XIcon className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Have a discount code?
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={handleKeyDown}
          placeholder="Enter code"
          className="h-9 flex-1 rounded-md border border-border bg-background px-3 text-sm uppercase placeholder:normal-case placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          maxLength={30}
          disabled={isLoading}
          autoFocus
        />
        <Button
          size="sm"
          onClick={handleApply}
          disabled={!code.trim() || isLoading}
        >
          {isLoading ? "..." : "Apply"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setIsOpen(false);
            setCode("");
          }}
        >
          Cancel
        </Button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
```

- [ ] **Step 4: Create payment flow component**

Create `src/components/premium/payment-flow.tsx`:

```tsx
"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ChainSelector,
} from "@/components/premium/chain-selector";
import {
  DiscountInput,
  type AppliedDiscount,
} from "@/components/premium/discount-input";
import type { PaymentChain } from "@/lib/payments/price";

type FlowStep = "select" | "review" | "pay" | "verify" | "success" | "error";

interface PaymentSession {
  sessionId: string;
  chain: string;
  currency: string;
  amountUsd: string;
  amountCrypto: string;
  recipientAddress?: string;
  lightningInvoice?: string;
  expiresAt: string;
}

interface PaymentFlowProps {
  onSuccess: (premiumUntil: string) => void;
  onCancel: () => void;
}

export function PaymentFlow({ onSuccess, onCancel }: PaymentFlowProps) {
  const [step, setStep] = useState<FlowStep>("select");
  const [selectedChain, setSelectedChain] = useState<PaymentChain | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [discount, setDiscount] = useState<AppliedDiscount | null>(null);
  const [discountLoading, setDiscountLoading] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [initiating, setInitiating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // Clean up polling on unmount
  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, []);

  const handleChainSelect = useCallback(
    (chain: PaymentChain, currency: string) => {
      setSelectedChain(chain);
      setSelectedCurrency(currency);
    },
    []
  );

  const handleApplyDiscount = useCallback(async (code: string) => {
    setDiscountLoading(true);
    setDiscountError(null);

    try {
      const response = await fetch("/api/payments/discount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = await response.json();

      if (!response.ok || !data.valid) {
        setDiscountError(data.error ?? "Invalid discount code");
        return;
      }

      setDiscount({
        code: data.code,
        displayDiscount: data.displayDiscount,
        originalPriceCents: data.originalPriceCents,
        finalPriceCents: data.finalPriceCents,
        displayOriginal: data.displayOriginal,
        displayFinal: data.displayFinal,
      });
    } catch {
      setDiscountError("Failed to validate discount code");
    } finally {
      setDiscountLoading(false);
    }
  }, []);

  const handleClearDiscount = useCallback(() => {
    setDiscount(null);
    setDiscountError(null);
  }, []);

  const handleInitiatePayment = useCallback(async () => {
    if (!selectedChain || !selectedCurrency) return;

    setInitiating(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chain: selectedChain,
          currency: selectedCurrency,
          discountCode: discount?.code,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.error ?? "Failed to initiate payment");
        setStep("error");
        return;
      }

      // Handle 100% discount (instant premium)
      if (data.status === "completed") {
        onSuccess(data.premiumUntil);
        setStep("success");
        return;
      }

      setSession(data);
      setStep("pay");

      // For Lightning, start polling for payment
      if (selectedChain === "bitcoin" && data.lightningInvoice) {
        startLightningPolling(data.sessionId);
      }
    } catch {
      setErrorMessage("Network error. Please try again.");
      setStep("error");
    } finally {
      setInitiating(false);
    }
  }, [selectedChain, selectedCurrency, discount, onSuccess]);

  const startLightningPolling = useCallback(
    (sessionId: string) => {
      // Poll every 3 seconds for Lightning payment confirmation
      pollingRef.current = setInterval(async () => {
        try {
          const response = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          });

          const data = await response.json();

          if (data.status === "confirmed") {
            if (pollingRef.current) clearInterval(pollingRef.current);
            onSuccess(data.premiumUntil);
            setStep("success");
          }
        } catch {
          // Continue polling on error
        }
      }, 3000);
    },
    [onSuccess]
  );

  const handleVerifyPayment = useCallback(async () => {
    if (!session || !txHash.trim()) return;

    setVerifying(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.sessionId,
          txHash: txHash.trim(),
        }),
      });

      const data = await response.json();

      if (data.status === "confirmed") {
        onSuccess(data.premiumUntil);
        setStep("success");
      } else {
        setErrorMessage(
          data.error ?? "Payment not yet confirmed. Please wait and try again."
        );
      }
    } catch {
      setErrorMessage("Verification failed. Please try again.");
    } finally {
      setVerifying(false);
    }
  }, [session, txHash, onSuccess]);

  const handleCopyToClipboard = useCallback((text: string) => {
    navigator.clipboard.writeText(text).catch(() => {
      // Fallback: select and copy
      const textArea = document.createElement("textarea");
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    });
  }, []);

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>
            {step === "select" && "Choose Payment Method"}
            {step === "review" && "Review Payment"}
            {step === "pay" && "Complete Payment"}
            {step === "verify" && "Verify Payment"}
            {step === "success" && "Payment Confirmed"}
            {step === "error" && "Payment Error"}
          </span>
          {step !== "success" && (
            <Button variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Step: Select Chain & Currency */}
        {step === "select" && (
          <>
            <ChainSelector
              selectedChain={selectedChain}
              selectedCurrency={selectedCurrency}
              onSelect={handleChainSelect}
            />

            <DiscountInput
              onApply={handleApplyDiscount}
              onClear={handleClearDiscount}
              appliedDiscount={discount}
              isLoading={discountLoading}
              error={discountError}
            />

            {/* Price display */}
            <div className="rounded-lg border border-border p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Premium (1 year)
                </span>
                {discount ? (
                  <div className="text-right">
                    <span className="text-sm text-muted-foreground line-through">
                      {discount.displayOriginal}
                    </span>{" "}
                    <span className="text-lg font-bold">
                      {discount.displayFinal}
                    </span>
                  </div>
                ) : (
                  <span className="text-lg font-bold">$10.00</span>
                )}
              </div>
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={() => setStep("review")}
              disabled={!selectedChain || !selectedCurrency}
            >
              Continue
            </Button>
          </>
        )}

        {/* Step: Review */}
        {step === "review" && (
          <>
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Chain</span>
                <span className="font-medium capitalize">{selectedChain}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Currency</span>
                <span className="font-medium">{selectedCurrency}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-medium">
                  {discount
                    ? discount.displayFinal
                    : "$10.00"}{" "}
                  USD equivalent
                </span>
              </div>
              {discount && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Discount</span>
                  <Badge variant="default" className="bg-accent text-accent-foreground">
                    {discount.code}: {discount.displayDiscount}
                  </Badge>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Duration</span>
                <span className="font-medium">365 days</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              This is a one-time annual payment. There is no auto-renewal.
              You will need to manually repurchase after your premium expires.
              A 3-day grace period is provided after expiry.
            </p>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setStep("select")}
              >
                Back
              </Button>
              <Button
                className="flex-1"
                onClick={handleInitiatePayment}
                disabled={initiating}
              >
                {initiating ? "Preparing..." : "Confirm & Pay"}
              </Button>
            </div>
          </>
        )}

        {/* Step: Pay */}
        {step === "pay" && session && (
          <>
            <div className="space-y-4">
              {/* Amount to send */}
              <div className="rounded-lg border border-primary/50 bg-primary/5 p-4 text-center">
                <p className="text-sm text-muted-foreground">Send exactly</p>
                <p className="mt-1 text-2xl font-bold">
                  {session.amountCrypto} {session.currency}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  (${session.amountUsd} USD)
                </p>
              </div>

              {/* Recipient address (not for Lightning) */}
              {session.recipientAddress && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    To this address:
                  </p>
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 p-3">
                    <code className="flex-1 break-all text-xs">
                      {session.recipientAddress}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleCopyToClipboard(session.recipientAddress!)
                      }
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              )}

              {/* Lightning invoice */}
              {session.lightningInvoice && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Pay this Lightning invoice:
                  </p>
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 p-3">
                    <code className="flex-1 break-all text-xs">
                      {session.lightningInvoice}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleCopyToClipboard(session.lightningInvoice!)
                      }
                    >
                      Copy
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Waiting for payment... This will update automatically
                    when your Lightning payment is confirmed.
                  </p>
                </div>
              )}

              {/* Transaction hash input (not for Lightning) */}
              {!session.lightningInvoice && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    After sending, paste your transaction hash:
                  </p>
                  <input
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="0x... or transaction signature"
                    className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <Button
                    className="w-full"
                    onClick={handleVerifyPayment}
                    disabled={verifying || !txHash.trim()}
                  >
                    {verifying ? "Verifying..." : "Verify Payment"}
                  </Button>
                </div>
              )}

              {errorMessage && (
                <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                  {errorMessage}
                </p>
              )}

              {/* Session expiry notice */}
              <p className="text-center text-xs text-muted-foreground">
                This payment session expires at{" "}
                {new Date(session.expiresAt).toLocaleTimeString()}. Price is
                locked until then.
              </p>
            </div>

            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                if (pollingRef.current) clearInterval(pollingRef.current);
                setStep("select");
                setSession(null);
                setTxHash("");
              }}
            >
              Start Over
            </Button>
          </>
        )}

        {/* Step: Success */}
        {step === "success" && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent/20">
              <CheckCircleIcon className="h-8 w-8 text-accent" />
            </div>
            <h3 className="text-xl font-bold">Welcome to Premium!</h3>
            <p className="text-muted-foreground">
              Your payment has been confirmed. You now have access to all
              premium features for 365 days.
            </p>
            <Button className="w-full" onClick={onCancel}>
              Start Using Premium
            </Button>
          </div>
        )}

        {/* Step: Error */}
        {step === "error" && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500/20">
              <XCircleIcon className="h-8 w-8 text-red-400" />
            </div>
            <h3 className="text-xl font-bold">Payment Error</h3>
            <p className="text-muted-foreground">{errorMessage}</p>
            <Button
              className="w-full"
              onClick={() => {
                setStep("select");
                setErrorMessage("");
              }}
            >
              Try Again
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <path d="m9 11 3 3L22 4" />
    </svg>
  );
}

function XCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </svg>
  );
}
```

- [ ] **Step 5: Verify all components compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/premium/
git commit -m "feat(payments): add premium pricing card, chain selector, discount input, and payment flow UI"
```

---

### Task 9: Premium Page

**Files:**
- Modify: `src/app/premium/page.tsx`

- [ ] **Step 1: Build the full premium upgrade page**

Replace `src/app/premium/page.tsx`:

```tsx
"use client";

import { useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { PricingCard } from "@/components/premium/pricing-card";
import { PaymentFlow } from "@/components/premium/payment-flow";
import { usePremium } from "@/hooks/use-premium";
import { Button } from "@/components/ui/button";

export default function PremiumPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const premium = usePremium();
  const [showPaymentFlow, setShowPaymentFlow] = useState(false);

  const handleUpgrade = useCallback(() => {
    if (!session?.user) {
      // Redirect to sign in — premium requires authentication
      router.push("/api/auth/signin?callbackUrl=/premium");
      return;
    }
    setShowPaymentFlow(true);
  }, [session, router]);

  const handlePaymentSuccess = useCallback(
    (premiumUntil: string) => {
      premium.refresh();
    },
    [premium]
  );

  const handlePaymentCancel = useCallback(() => {
    setShowPaymentFlow(false);
  }, []);

  if (premium.isLoading) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-7.5rem)] p-4">
      {/* Header */}
      <div className="mx-auto mb-8 max-w-4xl text-center">
        <h1 className="text-3xl font-bold">Premium</h1>
        <p className="mt-2 text-muted-foreground">
          Unlock advanced editor tools, full resolution, no watermarks, and
          unlimited renders
        </p>
      </div>

      {/* Show payment flow or pricing comparison */}
      {showPaymentFlow ? (
        <PaymentFlow
          onSuccess={handlePaymentSuccess}
          onCancel={handlePaymentCancel}
        />
      ) : (
        <>
          <PricingCard
            isPremium={premium.isPremium}
            premiumUntil={premium.premiumUntil}
            daysRemaining={premium.daysRemaining}
            isInGracePeriod={premium.isInGracePeriod}
            onUpgrade={handleUpgrade}
          />

          {/* Render limit info for free users */}
          {!premium.isPremium && (
            <div className="mx-auto mt-8 max-w-lg text-center">
              <p className="text-sm text-muted-foreground">
                Free tier: {premium.remainingRenders} server-side render
                {premium.remainingRenders !== 1 ? "s" : ""} remaining today
              </p>
            </div>
          )}

          {/* Supported payment methods */}
          <div className="mx-auto mt-12 max-w-4xl">
            <h2 className="mb-4 text-center text-lg font-semibold">
              Accepted Payment Methods
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-4">
              {[
                { name: "Ethereum", currencies: "USDC, USDT" },
                { name: "Base", currencies: "USDC, USDT" },
                { name: "Polygon", currencies: "USDC, USDT" },
                { name: "Solana", currencies: "SOL, USDC" },
                { name: "Bitcoin", currencies: "BTC (Lightning)" },
                { name: "TON", currencies: "TON, USDT" },
              ].map((method) => (
                <div
                  key={method.name}
                  className="rounded-lg border border-border px-4 py-2 text-center"
                >
                  <p className="text-sm font-medium">{method.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {method.currencies}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* FAQ */}
          <div className="mx-auto mt-12 max-w-2xl space-y-6">
            <h2 className="text-center text-lg font-semibold">
              Frequently Asked Questions
            </h2>

            <div className="space-y-4">
              <FaqItem
                question="How long does premium last?"
                answer="Premium lasts for 365 days from the date of purchase. There is no auto-renewal — you manually repurchase when it expires. A 3-day grace period is provided after expiry so you don't lose access immediately."
              />
              <FaqItem
                question="What payment methods are accepted?"
                answer="We accept crypto payments only: USDC/USDT on Ethereum, Base, and Polygon; SOL or USDC on Solana; BTC via Lightning Network; and TON or USDT on TON. The price is approximately $10 USD equivalent."
              />
              <FaqItem
                question="Can I get a refund?"
                answer="Because payments are made on-chain and cannot be reversed, we do not offer refunds. Please make sure you want to purchase before sending payment."
              />
              <FaqItem
                question="What if my payment isn't detected?"
                answer="After sending your payment, paste the transaction hash and click Verify. If verification fails, wait a few minutes for the transaction to confirm on-chain and try again. For Lightning payments, verification is automatic."
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function FaqItem({
  question,
  answer,
}: {
  question: string;
  answer: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="rounded-lg border border-border">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between p-4 text-left text-sm font-medium hover:bg-muted/50"
      >
        <span>{question}</span>
        <ChevronIcon
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
      {isOpen && (
        <div className="border-t border-border px-4 pb-4 pt-2 text-sm text-muted-foreground">
          {answer}
        </div>
      )}
    </div>
  );
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Verify page renders**

Run:
```bash
npm run dev
```

Navigate to `http://localhost:3000/premium`.

Expected: Page shows pricing comparison (Free vs Premium), accepted payment methods, FAQ section. Clicking "Upgrade to Premium" shows the payment flow (or redirects to sign-in if unauthenticated).

- [ ] **Step 4: Commit**

```bash
git add src/app/premium/page.tsx
git commit -m "feat(payments): build premium upgrade page with pricing, payment flow, and FAQ"
```

---

### Task 10: Render API Rate Limiting Middleware

**Files:**
- Create: `src/middleware.ts`

- [ ] **Step 1: Create Next.js middleware for render rate limiting**

Create `src/middleware.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";

/**
 * Middleware for rate limiting server-side render requests.
 *
 * This middleware runs before API route handlers. It:
 * 1. Extracts the device fingerprint header (for anonymous users)
 * 2. Extracts the IP address (fallback for anonymous users)
 * 3. Passes them through to the render API route handler
 *
 * The actual daily limit enforcement is done in the render API route handler
 * (see Plan 4/6 for the render API). This middleware ensures the headers are
 * available and adds basic request-level rate limiting using in-memory counters.
 */

// Simple in-memory rate limiter for burst protection
// In production, use Vercel Edge Config or Upstash Redis
const requestCounts = new Map<string, { count: number; resetAt: number }>();

const BURST_LIMIT = 30; // Max 30 requests per minute per IP
const BURST_WINDOW_MS = 60_000; // 1 minute

function checkBurstLimit(ip: string): boolean {
  const now = Date.now();
  const entry = requestCounts.get(ip);

  if (!entry || now > entry.resetAt) {
    requestCounts.set(ip, { count: 1, resetAt: now + BURST_WINDOW_MS });
    return true;
  }

  if (entry.count >= BURST_LIMIT) {
    return false;
  }

  entry.count++;
  return true;
}

// Clean up old entries periodically (prevent memory leak)
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of requestCounts.entries()) {
    if (now > entry.resetAt) {
      requestCounts.delete(key);
    }
  }
}, 60_000);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Only apply rate limiting to the render API
  if (pathname.startsWith("/api/render")) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

    // Check burst rate limit
    if (!checkBurstLimit(ip)) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    // Forward IP and device fingerprint to the API route handler
    const response = NextResponse.next();

    // Ensure headers are passed through
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-client-ip", ip);

    const deviceFingerprint =
      request.headers.get("x-device-fingerprint") ?? "";
    if (deviceFingerprint) {
      requestHeaders.set("x-device-fingerprint", deviceFingerprint);
    }

    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  // Also apply burst protection to payment endpoints
  if (pathname.startsWith("/api/payments")) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

    if (!checkBurstLimit(`payment:${ip}`)) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/render/:path*",
    "/api/payments/:path*",
  ],
};
```

- [ ] **Step 2: Verify middleware compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/middleware.ts
git commit -m "feat(payments): add middleware with burst rate limiting for render and payment APIs"
```

---

### Task 11: Premium Feature Gating in Editor and Render API

**Files:**
- Modify: `src/app/editor/page.tsx` (gate premium tools)
- Guidance for modifying render API route (to be created in Plan 4/6)

This task provides the gating patterns to integrate into existing editor and render code. Since the editor UI (Plan 5) and render API (Plan 4/6) may not yet be built, this establishes the patterns and integration points.

- [ ] **Step 1: Create premium gating utility component**

Create `src/components/premium/premium-gate.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { usePremium } from "@/hooks/use-premium";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface PremiumGateProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  showBadge?: boolean;
  className?: string;
}

/**
 * Wraps premium-only UI. If the user is not premium, shows the fallback
 * (or disables the content with a "Premium" badge overlay).
 */
export function PremiumGate({
  children,
  fallback,
  showBadge = true,
  className,
}: PremiumGateProps) {
  const { isPremium, isLoading } = usePremium();
  const router = useRouter();

  if (isLoading) {
    return (
      <div className={cn("animate-pulse rounded-lg bg-muted/50", className)}>
        {children}
      </div>
    );
  }

  if (isPremium) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  // Default: show disabled version with premium badge
  return (
    <div
      className={cn("relative cursor-pointer", className)}
      onClick={() => router.push("/premium")}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          router.push("/premium");
        }
      }}
    >
      <div className="pointer-events-none opacity-40">{children}</div>
      {showBadge && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Badge
            variant="default"
            className="bg-primary/90 text-primary-foreground shadow-lg"
          >
            Premium
          </Badge>
        </div>
      )}
    </div>
  );
}

/**
 * A button-like wrapper that shows a lock icon and redirects to premium page
 * when a free user tries to use a premium feature.
 */
export function PremiumToolButton({
  children,
  onClick,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { isPremium } = usePremium();
  const router = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!isPremium) {
      e.preventDefault();
      router.push("/premium");
      return;
    }
    onClick?.(e);
  };

  return (
    <button
      className={cn(
        "relative",
        !isPremium && "opacity-60",
        className
      )}
      onClick={handleClick}
      {...props}
    >
      {children}
      {!isPremium && (
        <LockIcon className="absolute -right-1 -top-1 h-3.5 w-3.5 text-primary" />
      )}
    </button>
  );
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M12 2C9.24 2 7 4.24 7 7v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7c0-2.76-2.24-5-5-5zm-3 5c0-1.66 1.34-3 3-3s3 1.34 3 3v3H9V7zm3 10c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
    </svg>
  );
}
```

- [ ] **Step 2: Create render limit check helper for render API integration**

Create `src/lib/payments/render-guard.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  checkRenderLimit,
  incrementRenderCount,
  checkAnonymousRenderLimit,
  incrementAnonymousRenderCount,
} from "@/lib/premium";

export interface RenderGuardResult {
  allowed: boolean;
  isPremium: boolean;
  response?: NextResponse;
  userId?: string;
  deviceFingerprint?: string;
  ipAddress?: string;
}

/**
 * Check if a render request is allowed based on daily limits.
 * Call this at the start of any render API route handler.
 *
 * Usage in render API route:
 * ```ts
 * const guard = await checkRenderGuard(request);
 * if (!guard.allowed) return guard.response;
 * // ... process render ...
 * await recordRenderUsage(guard);
 * ```
 */
export async function checkRenderGuard(
  request: NextRequest
): Promise<RenderGuardResult> {
  const session = await auth();

  if (session?.user?.id) {
    // Authenticated user
    const limit = await checkRenderLimit(session.user.id);

    if (!limit.allowed) {
      return {
        allowed: false,
        isPremium: false,
        userId: session.user.id,
        response: NextResponse.json(
          {
            error: "Daily render limit reached (5/day for free users)",
            remainingRenders: 0,
            upgrade: "/premium",
          },
          { status: 429 }
        ),
      };
    }

    return {
      allowed: true,
      isPremium: limit.isPremium,
      userId: session.user.id,
    };
  }

  // Anonymous user
  const deviceFingerprint =
    request.headers.get("x-device-fingerprint") ?? "unknown";
  const ipAddress =
    request.headers.get("x-client-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";

  const limit = await checkAnonymousRenderLimit(deviceFingerprint, ipAddress);

  if (!limit.allowed) {
    return {
      allowed: false,
      isPremium: false,
      deviceFingerprint,
      ipAddress,
      response: NextResponse.json(
        {
          error: "Daily render limit reached (5/day for free users)",
          remainingRenders: 0,
          upgrade: "/premium",
          signIn: "/api/auth/signin",
        },
        { status: 429 }
      ),
    };
  }

  return {
    allowed: true,
    isPremium: false,
    deviceFingerprint,
    ipAddress,
  };
}

/**
 * Record a successful render to increment the daily counter.
 * Call this after the render is processed successfully.
 */
export async function recordRenderUsage(
  guard: RenderGuardResult
): Promise<void> {
  if (guard.isPremium) return; // Premium users don't have limits

  if (guard.userId) {
    await incrementRenderCount(guard.userId);
  } else if (guard.deviceFingerprint && guard.ipAddress) {
    await incrementAnonymousRenderCount(
      guard.deviceFingerprint,
      guard.ipAddress
    );
  }
}
```

- [ ] **Step 3: Update editor page stub with premium gating example**

Replace `src/app/editor/page.tsx`:

```tsx
"use client";

import { PremiumGate, PremiumToolButton } from "@/components/premium/premium-gate";
import { usePremium } from "@/hooks/use-premium";
import { Badge } from "@/components/ui/badge";

/**
 * NFT Editor page.
 * Free tools are always available. Premium tools are gated.
 * Full editor implementation is in Plan 5 — this shows the gating pattern.
 */
export default function EditorPage() {
  const { isPremium } = usePremium();

  return (
    <div className="min-h-[calc(100vh-7.5rem)] p-4">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-6 text-2xl font-bold">NFT Editor</h1>

        {/* NFT preview area placeholder */}
        <div className="mb-6 aspect-square rounded-2xl border border-dashed border-border bg-muted/20 p-8">
          <div className="flex h-full items-center justify-center text-muted-foreground">
            Select an NFT to edit
          </div>
        </div>

        {/* Free tools — always available */}
        <div className="mb-6">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">
            Basic Tools
          </h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {[
              "BG Remove",
              "Resize",
              "Rotate",
              "Flip",
              "Opacity",
              "Border",
            ].map((tool) => (
              <button
                key={tool}
                className="rounded-lg border border-border p-3 text-center text-xs transition-colors hover:bg-muted/50"
              >
                {tool}
              </button>
            ))}
          </div>
        </div>

        {/* Premium tools — gated */}
        <div>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground">
            Advanced Tools
            {!isPremium && (
              <Badge variant="outline" className="text-xs">
                Premium
              </Badge>
            )}
          </h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {[
              "Filters",
              "Crop Shape",
              "Accessories",
              "Brightness",
              "Erase",
            ].map((tool) => (
              <PremiumGate key={tool}>
                <button className="w-full rounded-lg border border-border p-3 text-center text-xs transition-colors hover:bg-muted/50">
                  {tool}
                </button>
              </PremiumGate>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verify all files compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/premium/premium-gate.tsx src/lib/payments/render-guard.ts src/app/editor/page.tsx
git commit -m "feat(payments): add premium gating components and render guard utility"
```

---

### Task 12: Full Build Verification

**Files:** None (verification only)

- [ ] **Step 1: Run type check**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors across all new files.

- [ ] **Step 2: Run linter**

Run:
```bash
npm run lint
```

Expected: No lint errors (or only minor warnings).

- [ ] **Step 3: Run production build**

Run:
```bash
npm run build
```

Expected: Build succeeds. All pages compile. No runtime errors in build output.

- [ ] **Step 4: Manual smoke test**

Run:
```bash
npm run dev
```

Verify:
- `/premium` page loads with pricing card, FAQ, accepted payment methods
- Clicking "Upgrade to Premium" redirects to sign-in (if unauthenticated) or shows payment flow
- Payment flow: chain selector works, discount code input works, review step shows summary
- `/editor` page shows free tools (clickable) and premium tools (gated with badge)
- API routes respond: `GET /api/payments/status` returns JSON

- [ ] **Step 5: Fix any issues found**

Address any build errors, type errors, lint issues, or rendering problems. Re-run all checks after fixing.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "fix: resolve any build/lint issues from Plan 8 freemium and payments"
```

Only commit if there were actual fixes needed. Skip if everything passed clean.
