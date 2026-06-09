# Plan 1: Foundation — Next.js PWA, DB, Auth, App Shell

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the Next.js PWA with database, auth, state management, and app shell UI — the foundation all other plans build on.

**Architecture:** Next.js 16 App Router deployed on Vercel. Neon Postgres via Drizzle ORM for persistence. NextAuth v5 for social login, wallet auth prep. Serwist for PWA/service worker. Zustand for client state. shadcn/ui + Tailwind v4 for UI.

**Tech Stack:** Next.js 16, TypeScript, Tailwind CSS v4, shadcn/ui, Serwist, NextAuth v5, Drizzle ORM, Neon Postgres, Zustand v5, Vercel Blob

---

## File Structure

```
src/
├── app/
│   ├── layout.tsx              # Root layout, providers, metadata
│   ├── page.tsx                # Landing / home page
│   ├── manifest.ts             # PWA manifest (dynamic)
│   ├── sw.ts                   # Service worker (Serwist)
│   ├── api/
│   │   └── auth/
│   │       └── [...nextauth]/
│   │           └── route.ts    # NextAuth route handler
│   ├── camera/
│   │   └── page.tsx            # Camera page stub
│   ├── collection/
│   │   └── page.tsx            # NFT collection page stub
│   ├── editor/
│   │   └── page.tsx            # NFT editor page stub
│   ├── gallery/
│   │   └── page.tsx            # Public gallery page stub
│   ├── profile/
│   │   └── page.tsx            # User profile page stub
│   └── premium/
│       └── page.tsx            # Premium upgrade page stub
├── components/
│   ├── providers.tsx           # All context providers composed
│   ├── ui/                     # shadcn/ui components (auto-generated)
│   ├── layout/
│   │   ├── bottom-nav.tsx      # Mobile bottom navigation
│   │   ├── header.tsx          # Top header bar
│   │   └── app-shell.tsx       # Shell wrapper (header + content + nav)
│   └── auth/
│       └── auth-button.tsx     # Sign in / profile button
├── lib/
│   ├── auth.ts                 # NextAuth config
│   ├── db/
│   │   ├── index.ts            # Drizzle client
│   │   ├── schema.ts           # All DB tables
│   │   └── migrate.ts          # Migration runner
│   └── utils.ts                # cn() helper (shadcn)
├── stores/
│   └── app-store.ts            # Zustand global store
├── styles/
│   └── globals.css             # Tailwind v4 imports + theme
└── types/
    └── index.ts                # Shared TypeScript types
drizzle/                        # Generated migrations
drizzle.config.ts               # Drizzle Kit config
next.config.ts                  # Next.js config with Serwist
public/
├── icons/                      # PWA icons (192, 512)
└── tonconnect-manifest.json    # TON Connect manifest (placeholder)
```

---

### Task 1: Scaffold Next.js Project

**Files:**
- Create: entire project via `create-next-app`
- Modify: `next.config.ts`, `src/styles/globals.css`

- [ ] **Step 1: Create Next.js project**

Run:
```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --turbopack --yes
```

Expected: Project scaffolded in current directory with App Router, TypeScript, Tailwind v4, ESLint.

- [ ] **Step 2: Verify it runs**

Run:
```bash
npm run dev
```

Expected: Dev server starts at `http://localhost:3000`, page renders.

- [ ] **Step 3: Clean up boilerplate**

Replace `src/app/page.tsx`:
```tsx
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <h1 className="text-4xl font-bold">NFT Face Filter</h1>
      <p className="mt-2 text-muted-foreground">Take photos with your NFTs</p>
    </main>
  );
}
```

Replace `src/app/layout.tsx`:
```tsx
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "@/styles/globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "NFT Face Filter",
  description: "Take photos with your NFTs as face filters",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased`}>
        {children}
      </body>
    </html>
  );
}
```

Move `src/app/globals.css` to `src/styles/globals.css` and update the import in `layout.tsx` accordingly. Replace `globals.css` content:
```css
@import "tailwindcss";

@theme {
  --font-sans: var(--font-sans);
  --color-background: oklch(10% 0 0);
  --color-foreground: oklch(95% 0 0);
  --color-muted-foreground: oklch(65% 0 0);
  --color-primary: oklch(70% 0.2 260);
  --color-primary-foreground: oklch(100% 0 0);
  --color-card: oklch(15% 0 0);
  --color-border: oklch(25% 0 0);
  --color-accent: oklch(75% 0.15 150);
}

html {
  color-scheme: dark;
}

body {
  background: var(--color-background);
  color: var(--color-foreground);
}
```

- [ ] **Step 4: Verify cleaned app runs**

Run:
```bash
npm run dev
```

Expected: Clean page with "NFT Face Filter" heading, dark background.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js project with Tailwind v4"
```

---

### Task 2: Set Up shadcn/ui

**Files:**
- Create: `components.json`, `src/lib/utils.ts`, `src/components/ui/button.tsx`, `src/components/ui/card.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/dropdown-menu.tsx`, `src/components/ui/avatar.tsx`, `src/components/ui/badge.tsx`, `src/components/ui/tabs.tsx`, `src/components/ui/sheet.tsx`, `src/components/ui/toast.tsx`, `src/components/ui/toaster.tsx`, `src/components/ui/sonner.tsx`

- [ ] **Step 1: Initialize shadcn/ui**

Run:
```bash
npx shadcn@latest init -d
```

The `-d` flag uses defaults. If prompted, select: New York style, Zinc base color, CSS variables.

Expected: `components.json` created, `src/lib/utils.ts` created with `cn()` helper.

- [ ] **Step 2: Add core UI components**

Run:
```bash
npx shadcn@latest add button card dialog dropdown-menu avatar badge tabs sheet sonner
```

Expected: Components added to `src/components/ui/`.

- [ ] **Step 3: Verify a component renders**

Update `src/app/page.tsx`:
```tsx
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <h1 className="text-4xl font-bold">NFT Face Filter</h1>
      <p className="mt-2 text-muted-foreground">Take photos with your NFTs</p>
      <Button className="mt-6" size="lg">
        Open Camera
      </Button>
    </main>
  );
}
```

Run:
```bash
npm run dev
```

Expected: Page renders with styled button.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add shadcn/ui with core components"
```

---

### Task 3: Set Up PWA with Serwist

**Files:**
- Create: `src/app/sw.ts`, `src/app/manifest.ts`, `public/icons/icon-192.png`, `public/icons/icon-512.png`
- Modify: `next.config.ts`

- [ ] **Step 1: Install Serwist**

Run:
```bash
npm i @serwist/next && npm i -D serwist
```

Expected: Packages installed.

- [ ] **Step 2: Create service worker**

Create `src/app/sw.ts`:
```ts
import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();
```

- [ ] **Step 3: Create dynamic manifest**

Create `src/app/manifest.ts`:
```ts
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NFT Face Filter",
    short_name: "NFT Filter",
    description: "Take photos with your NFTs as face filters",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
```

- [ ] **Step 4: Create placeholder PWA icons**

Run:
```bash
mkdir -p public/icons
```

Create two placeholder PNG icons (192x192 and 512x512). Use a simple solid color square as placeholder — these will be replaced with real branding later. Generate via canvas script or download placeholders:

```bash
npx tsx -e "
import { createCanvas } from 'canvas';
import fs from 'fs';
for (const size of [192, 512]) {
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6366f1';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold ' + (size/4) + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NFT', size/2, size/2 + size/12);
  fs.writeFileSync('public/icons/icon-' + size + '.png', c.toBuffer('image/png'));
}
"
```

If the canvas package is not available, create simple placeholder PNGs manually or use any 192x192 and 512x512 PNG files. The exact content does not matter at this stage.

- [ ] **Step 5: Configure Next.js with Serwist**

Replace `next.config.ts`:
```ts
import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https" as const, hostname: "**" },
    ],
  },
};

export default withSerwist(nextConfig);
```

- [ ] **Step 6: Add PWA meta tags to layout**

Update `src/app/layout.tsx`, add to the `metadata` export:
```tsx
export const metadata: Metadata = {
  title: "NFT Face Filter",
  description: "Take photos with your NFTs as face filters",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "NFT Filter",
  },
  formatDetection: {
    telephone: false,
  },
};
```

- [ ] **Step 7: Build and verify manifest**

Run:
```bash
npm run build
```

Expected: Build succeeds, `public/sw.js` generated. Check that `/manifest.webmanifest` is accessible.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: add PWA support with Serwist service worker"
```

---

### Task 4: Set Up Database Schema with Drizzle + Neon

**Files:**
- Create: `src/lib/db/index.ts`, `src/lib/db/schema.ts`, `drizzle.config.ts`
- Create: `.env.local` (not committed)

- [ ] **Step 1: Install Drizzle and Neon driver**

Run:
```bash
npm i drizzle-orm @neondatabase/serverless
npm i -D drizzle-kit
```

Expected: Packages installed.

- [ ] **Step 2: Create environment file**

Create `.env.local`:
```env
DATABASE_URL=postgresql://user:pass@ep-xyz.us-east-2.aws.neon.tech/neondb?sslmode=require
```

Add `.env.local` to `.gitignore` if not already there. The actual connection string will come from Neon once provisioned.

- [ ] **Step 3: Create Drizzle config**

Create `drizzle.config.ts`:
```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
```

- [ ] **Step 4: Create database schema**

Create `src/lib/db/schema.ts`:
```ts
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

// Type exports for use across the app
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Wallet = typeof wallets.$inferSelect;
export type GalleryPost = typeof galleryPosts.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type DiscountCode = typeof discountCodes.$inferSelect;
```

- [ ] **Step 5: Create Drizzle client**

Create `src/lib/db/index.ts`:
```ts
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const sql = neon(process.env.DATABASE_URL!);

export const db = drizzle(sql, { schema });
```

- [ ] **Step 6: Verify schema compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 7: Generate initial migration**

Run:
```bash
npx drizzle-kit generate
```

Expected: Migration SQL files generated in `drizzle/` directory.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: add Drizzle ORM schema with Neon Postgres"
```

Note: Do NOT commit `.env.local`. Ensure it is in `.gitignore`.

---

### Task 5: Set Up NextAuth v5

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`
- Modify: `.env.local`

- [ ] **Step 1: Install NextAuth**

Run:
```bash
npm i next-auth@beta
```

Expected: Package installed.

- [ ] **Step 2: Add auth environment variables**

Append to `.env.local`:
```env
AUTH_SECRET=generate-a-random-secret-here
AUTH_GOOGLE_ID=your-google-client-id
AUTH_GOOGLE_SECRET=your-google-client-secret
AUTH_APPLE_ID=your-apple-client-id
AUTH_APPLE_SECRET=your-apple-client-secret
AUTH_TWITTER_ID=your-twitter-client-id
AUTH_TWITTER_SECRET=your-twitter-client-secret
```

Generate `AUTH_SECRET` with:
```bash
npx auth secret
```

- [ ] **Step 3: Create auth config**

Create `src/lib/auth.ts`:
```ts
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Apple from "next-auth/providers/apple";
import Twitter from "next-auth/providers/twitter";
import type { NextAuthConfig } from "next-auth";

export const authConfig: NextAuthConfig = {
  providers: [
    Google,
    Apple,
    Twitter,
  ],
  pages: {
    signIn: "/",
  },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account) {
        token.provider = account.provider;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub!;
      }
      return session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
```

- [ ] **Step 4: Create auth route handler**

Create `src/app/api/auth/[...nextauth]/route.ts`:
```ts
export { handlers as GET, handlers as POST } from "@/lib/auth";
```

- [ ] **Step 5: Verify auth routes exist**

Run:
```bash
npm run dev
```

Navigate to `http://localhost:3000/api/auth/providers`.

Expected: JSON response listing configured providers (will show errors for unconfigured secrets, but the route should respond).

- [ ] **Step 6: Commit**

```bash
git add src/lib/auth.ts src/app/api/auth
git commit -m "feat: add NextAuth v5 with Google, Apple, Twitter providers"
```

---

### Task 6: Set Up Zustand Store

**Files:**
- Create: `src/stores/app-store.ts`

- [ ] **Step 1: Install Zustand**

Run:
```bash
npm i zustand
```

Expected: Package installed.

- [ ] **Step 2: Create the global app store**

Create `src/stores/app-store.ts`:
```ts
import { create } from "zustand";

export type Chain =
  | "ethereum"
  | "polygon"
  | "arbitrum"
  | "optimism"
  | "base"
  | "solana"
  | "bitcoin"
  | "ton";

export type OverlayMode = "full_overlay" | "contoured" | "cutout";

export interface NftItem {
  id: string;
  name: string;
  collection: string;
  imageUrl: string;
  chain: Chain;
  contractAddress: string;
  tokenId: string;
  preparedImageUrl?: string; // After editing in NFT editor
}

export interface FaceAssignment {
  faceIndex: number;
  nft: NftItem | null;
  overlayMode: OverlayMode;
}

interface AppState {
  // Connected wallets
  connectedWallets: { chain: Chain; address: string }[];
  addWallet: (chain: Chain, address: string) => void;
  removeWallet: (address: string) => void;

  // NFT collection
  nfts: NftItem[];
  setNfts: (nfts: NftItem[]) => void;
  addNfts: (nfts: NftItem[]) => void;
  nftsLoading: boolean;
  setNftsLoading: (loading: boolean) => void;

  // Face assignments (for current photo session)
  faceAssignments: FaceAssignment[];
  setFaceAssignments: (assignments: FaceAssignment[]) => void;
  updateFaceAssignment: (faceIndex: number, update: Partial<FaceAssignment>) => void;

  // Camera state
  capturedPhoto: string | null; // base64 data URL
  setCapturedPhoto: (photo: string | null) => void;

  // UI state
  activeTab: "camera" | "collection" | "gallery" | "profile";
  setActiveTab: (tab: AppState["activeTab"]) => void;
}

export const useAppStore = create<AppState>((set) => ({
  connectedWallets: [],
  addWallet: (chain, address) =>
    set((s) => ({
      connectedWallets: [...s.connectedWallets, { chain, address }],
    })),
  removeWallet: (address) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.filter((w) => w.address !== address),
    })),

  nfts: [],
  setNfts: (nfts) => set({ nfts }),
  addNfts: (nfts) => set((s) => ({ nfts: [...s.nfts, ...nfts] })),
  nftsLoading: false,
  setNftsLoading: (nftsLoading) => set({ nftsLoading }),

  faceAssignments: [],
  setFaceAssignments: (faceAssignments) => set({ faceAssignments }),
  updateFaceAssignment: (faceIndex, update) =>
    set((s) => ({
      faceAssignments: s.faceAssignments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  capturedPhoto: null,
  setCapturedPhoto: (capturedPhoto) => set({ capturedPhoto }),

  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),
}));
```

- [ ] **Step 3: Verify store compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/stores/app-store.ts
git commit -m "feat: add Zustand app store with wallet, NFT, and camera state"
```

---

### Task 7: Create Shared Types

**Files:**
- Create: `src/types/index.ts`

- [ ] **Step 1: Create shared types file**

Create `src/types/index.ts`:
```ts
export type Chain =
  | "ethereum"
  | "polygon"
  | "arbitrum"
  | "optimism"
  | "base"
  | "solana"
  | "bitcoin"
  | "ton";

export type OverlayMode = "full_overlay" | "contoured" | "cutout";

export interface NftItem {
  id: string;
  name: string;
  collection: string;
  imageUrl: string;
  chain: Chain;
  contractAddress: string;
  tokenId: string;
  preparedImageUrl?: string;
}

export interface FaceDetection {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string; // "Left", "Right", "Top-Left", etc.
}

export interface FaceAssignment {
  faceIndex: number;
  nft: NftItem | null;
  overlayMode: OverlayMode;
}

export interface RenderRequest {
  photoBase64: string;
  faces: FaceDetection[];
  assignments: FaceAssignment[];
}

export interface RenderResponse {
  imageUrl: string;
  thumbnailUrl: string;
}

export interface WalletConnection {
  chain: Chain;
  address: string;
  connected: boolean;
}

export interface UserProfile {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
  email: string | null;
  isPremium: boolean;
  premiumUntil: Date | null;
}
```

- [ ] **Step 2: Update Zustand store to import from shared types**

Update `src/stores/app-store.ts` — replace the local type definitions at the top with imports:
```ts
import { create } from "zustand";
import type { Chain, OverlayMode, NftItem, FaceAssignment } from "@/types";
```

Remove the `Chain`, `OverlayMode`, `NftItem`, and `FaceAssignment` type/interface definitions from the store file since they now come from `@/types`.

- [ ] **Step 3: Verify types compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/types/index.ts src/stores/app-store.ts
git commit -m "feat: add shared TypeScript types, deduplicate from store"
```

---

### Task 8: Build App Shell UI

**Files:**
- Create: `src/components/layout/bottom-nav.tsx`, `src/components/layout/header.tsx`, `src/components/layout/app-shell.tsx`, `src/components/auth/auth-button.tsx`, `src/components/providers.tsx`
- Create: page stubs for all routes
- Modify: `src/app/layout.tsx`, `src/app/page.tsx`

- [ ] **Step 1: Create providers wrapper**

Create `src/components/providers.tsx`:
```tsx
"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
```

- [ ] **Step 2: Create header component**

Create `src/components/layout/header.tsx`:
```tsx
"use client";

import { AuthButton } from "@/components/auth/auth-button";

export function Header() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-sm">
      <div className="flex items-center gap-2">
        <span className="text-lg font-bold">NFT Filter</span>
      </div>
      <AuthButton />
    </header>
  );
}
```

- [ ] **Step 3: Create auth button**

Create `src/components/auth/auth-button.tsx`:
```tsx
"use client";

import { useSession, signIn, signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function AuthButton() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <div className="h-8 w-8 animate-pulse rounded-full bg-muted" />;
  }

  if (!session?.user) {
    return (
      <Button variant="outline" size="sm" onClick={() => signIn()}>
        Sign In
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <Avatar className="h-8 w-8">
            <AvatarImage src={session.user.image ?? undefined} />
            <AvatarFallback>
              {session.user.name?.charAt(0).toUpperCase() ?? "U"}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => signOut()}>
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

- [ ] **Step 4: Create bottom navigation**

Create `src/components/layout/bottom-nav.tsx`:
```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/camera", label: "Camera", icon: CameraIcon },
  { href: "/collection", label: "NFTs", icon: GridIcon },
  { href: "/gallery", label: "Gallery", icon: ImageIcon },
  { href: "/profile", label: "Profile", icon: UserIcon },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background/80 backdrop-blur-sm">
      <div className="flex h-16 items-center justify-around">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 px-3 py-2 text-xs transition-colors",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Inline SVG icons to avoid adding a dependency
function CameraIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  );
}

function GridIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </svg>
  );
}

function ImageIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}
```

- [ ] **Step 5: Create app shell wrapper**

Create `src/components/layout/app-shell.tsx`:
```tsx
import { Header } from "./header";
import { BottomNav } from "./bottom-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="pb-16 pt-14">{children}</main>
      <BottomNav />
    </>
  );
}
```

- [ ] **Step 6: Wire providers and shell into root layout**

Update `src/app/layout.tsx`:
```tsx
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "@/styles/globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/layout/app-shell";
import { Toaster } from "@/components/ui/sonner";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "NFT Face Filter",
  description: "Take photos with your NFTs as face filters",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "NFT Filter",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers>
          <AppShell>{children}</AppShell>
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
```

- [ ] **Step 7: Create page stubs**

Update `src/app/page.tsx`:
```tsx
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/camera");
}
```

Create `src/app/camera/page.tsx`:
```tsx
export default function CameraPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">Camera</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Camera capture will be built in Plan 3
        </p>
      </div>
    </div>
  );
}
```

Create `src/app/collection/page.tsx`:
```tsx
export default function CollectionPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">NFT Collection</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Wallet connection & NFT fetching in Plan 2
        </p>
      </div>
    </div>
  );
}
```

Create `src/app/gallery/page.tsx`:
```tsx
export default function GalleryPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">Gallery</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Public gallery in Plan 7
        </p>
      </div>
    </div>
  );
}
```

Create `src/app/profile/page.tsx`:
```tsx
export default function ProfilePage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">Profile</p>
        <p className="mt-1 text-sm text-muted-foreground">
          User profile & settings
        </p>
      </div>
    </div>
  );
}
```

Create `src/app/editor/page.tsx`:
```tsx
export default function EditorPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">NFT Editor</p>
        <p className="mt-1 text-sm text-muted-foreground">
          NFT editing tools in Plan 5
        </p>
      </div>
    </div>
  );
}
```

Create `src/app/premium/page.tsx`:
```tsx
export default function PremiumPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">Premium</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Crypto payments & premium features in Plan 8
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Verify the app shell renders and navigation works**

Run:
```bash
npm run dev
```

Expected: App shows header with "NFT Filter" + auth button, bottom nav with 4 tabs (Camera, NFTs, Gallery, Profile), redirects from `/` to `/camera`. Each tab shows its stub content. Navigation between tabs works.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: add app shell with header, bottom nav, providers, and page stubs"
```

---

### Task 9: Verify Full Build

**Files:** None (verification only)

- [ ] **Step 1: Run type check**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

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

Expected: Build succeeds. Pages pre-rendered. Service worker generated (if not disabled in dev).

- [ ] **Step 4: Fix any issues found**

Address any build errors, type errors, or lint issues. Re-run checks after fixing.

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "fix: resolve any build/lint issues from foundation setup"
```

Only commit if there were actual fixes needed. Skip if everything passed clean.
