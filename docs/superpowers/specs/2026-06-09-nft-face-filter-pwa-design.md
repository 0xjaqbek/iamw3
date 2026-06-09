# NFT Face Filter PWA — Design Spec

## Overview

A Next.js PWA that lets users take photos and replace detected faces with NFT images from their blockchain wallets. Supports up to 4 faces simultaneously, multiple overlay modes, a full NFT editor, multi-chain wallet support, a public gallery, and a freemium model with crypto-only payments.

---

## 1. High-Level Architecture

**Two-service system:**

1. **Next.js PWA (Frontend + API)** — deployed on Vercel
   - Camera capture & live preview with client-side MediaPipe face detection
   - NFT wallet connection + address paste fallback
   - Per-chain NFT fetching
   - NFT editor UI
   - Face-to-NFT assignment UI (adapts by detected face count, 1-4)
   - Gallery/feed with report/flag system
   - Auth: anonymous by default, wallet or social login for gallery/premium
   - Freemium gating logic

2. **Python FastAPI Backend (Processing)** — deployed on Vercel (Fluid Compute, Python runtime)
   - High-quality face detection & landmark extraction (MediaPipe / dlib)
   - NFT background removal (rembg)
   - Image compositing (Pillow / OpenCV)
   - Multi-face processing (up to 4)
   - Final high-res render generation
   - Image optimization for social sharing

**Data flow:**

```
Camera → Client-side MediaPipe (live preview) → Capture photo
→ Upload to FastAPI → Face detection + NFT compositing → Return final image
→ Download / Share / Post to gallery
```

**Storage:** Vercel Blob for user uploads, processed images, and cached NFT images.

**Database:** Neon Postgres (via Vercel Marketplace) for user profiles, gallery posts, NFT preferences, freemium status.

---

## 2. Camera & Face Detection

### Live Preview (Client-side)

- MediaPipe Face Detection running in browser via `@mediapipe/tasks-vision`
- Camera accessed through `getUserMedia` API with rear/front camera toggle
- Face bounding boxes drawn on a canvas overlay in real-time
- NFT thumbnails positioned over detected faces as preview (lower resolution, no warping)
- Performance target: 15-20 FPS on mid-range phones
- When >4 faces detected, highlight the 4 largest (closest) and ignore the rest

### Post-Capture Editing

- After shutter tap, freeze frame and run a more thorough face detection pass (client-side)
- User can manually adjust face bounding boxes (drag corners)
- Face-to-NFT assignment UI kicks in here

### Final Render (Server-side)

- Full photo + face coordinates + NFT assignments sent to FastAPI
- Server runs MediaPipe face mesh (468 landmarks) for precise face shape mapping
- Compositing with proper blending (edge feathering for contoured mode)
- Output: high-res PNG/JPEG, configurable quality

### NFT Overlay Modes (user-selectable per face)

1. **Full overlay (DEFAULT)** — entire NFT image (background removed) scaled and placed over the face area. No warping, no cropping. Clean and recognizable.
2. **Contoured** — NFT warped to match face mesh landmarks, edges feathered into skin. Most "filter-like".
3. **Cutout** — NFT cropped to face silhouette shape (oval/jawline), placed over face with clean edges. Mask-style.

User picks the mode per-face in the assignment UI. Can mix modes across faces.

### Camera Features

- Front/rear camera switch
- Flash toggle
- Photo resolution selection (free: standard, premium: full resolution)
- Grid overlay option
- Countdown timer (3s / 5s / 10s) for group shots

---

## 3. Face-to-NFT Assignment UI

The assignment flow adapts based on detected face count:

### 1 face
- Selected NFT automatically assigned. Tap the face to change NFT or overlay mode.

### 2 faces
- Faces labeled **Left / Right** (or **Top / Bottom** if vertically arranged)
- Two NFT slots shown side by side matching spatial layout
- Drag-and-drop or tap-to-assign
- Swap button to quickly switch assignments

### 3 faces
- Labeled by position: **Left / Center / Right** or **Top-Left / Top-Right / Bottom** (triangular)
- Three slots matching spatial layout
- Same interaction pattern

### 4 faces
- Grid layout: **Top-Left / Top-Right / Bottom-Left / Bottom-Right** or row if aligned
- Four slots matching arrangement
- Bulk assign: apply same NFT to all faces with one tap

### Common controls (all counts)
- Each slot: NFT thumbnail, overlay mode selector, remove button
- "Randomize" button — random NFTs from collection
- "Same for all" toggle
- Manual face box adjustment
- Minimap preview showing full photo with assignments

---

## 4. NFT Editor

Dedicated screen for preparing NFTs before use as face filters.

### Free tools
- **Background removal** — one-tap auto-remove via rembg. Manual touch-up brush for edges.
- **Resize & Scale** — pinch-to-zoom or slider, aspect ratio toggle
- **Rotate** — free rotation + 90-degree snap
- **Flip** — horizontal / vertical
- **Opacity** — slider 0-100%
- **Border / Outline** — colored outline, adjustable thickness and color

### Premium tools
- **Color filters** — grayscale, sepia, neon, invert, etc.
- **Crop to shape** — circle, oval, diamond, hexagon, custom path
- **Accessories** — hats, glasses, speech bubbles overlay
- **Brightness / Contrast / Saturation** — manual sliders
- **Erase brush** — manually erase parts of NFT

### Editing workflow
1. Pick NFT from collection
2. Editor opens with background auto-removed by default
3. Adjust as needed
4. Save as "prepared" version locally (IndexedDB) — original untouched
5. Prepared versions appear with a badge in the collection picker

---

## 5. Multi-Chain NFT Fetching

### Supported chains

| Chain | Provider | NFT Standards |
|---|---|---|
| Ethereum | Alchemy NFT API | ERC-721, ERC-1155 |
| Polygon | Alchemy NFT API | ERC-721, ERC-1155 |
| Arbitrum | Alchemy NFT API | ERC-721, ERC-1155 |
| Optimism | Alchemy NFT API | ERC-721, ERC-1155 |
| Base | Alchemy NFT API | ERC-721, ERC-1155 |
| Solana | Helius DAS API | Metaplex, compressed NFTs |
| Bitcoin | Hiro Ordinals API | Ordinals / Inscriptions |
| TON | TONAPI | TON NFTs (TEP-62) |

### Wallet connection per chain
- **EVM chains:** WalletConnect v2 + injected providers (MetaMask, Rabby, etc.)
- **Solana:** Solana Wallet Adapter (Phantom, Solflare, Backpack)
- **Bitcoin:** Sats Connect (Xverse / Unisat)
- **TON:** TON Connect 2.0 SDK

### NFT data flow
1. User connects wallet or pastes address
2. App detects chain from wallet/address format
3. Fetch NFT list from appropriate provider
4. Pull metadata (name, collection, image URL)
5. Image cached to Vercel Blob
6. Collection displayed in filterable grid (by chain, collection name, search)

### Image handling
- IPFS URIs resolved through public gateway with Vercel Blob cache
- Arweave URIs fetched directly
- Ordinals content from inscription endpoint
- SVG NFTs rasterized server-side to PNG
- Video/animated NFTs: first frame as static, option to pick different frame (premium)

### Address paste mode
- Auto-detect chain from address format (0x = EVM, base58 = Solana, bc1 = Bitcoin, UQ/EQ = TON)
- ENS, SNS (.sol), and TON DNS resolution supported

---

## 6. Gallery, Auth & Social Sharing

### Authentication
- **Anonymous by default** — full access to camera, NFT fetching (address paste), photo taking, downloading
- **Account required for:** posting to gallery, saving preferences across devices, premium features
- **Auth options:**
  - Wallet sign-in: SIWE (EVM), Solana sign-message, TON proof
  - Social login: Google, Apple, Twitter/X via NextAuth.js
- **Profile:** display name, avatar (can use an NFT), linked wallets, linked social accounts

### Gallery/Feed
- Public feed of NFT-masked photos, newest first
- Each post: image, creator name/avatar, NFTs used (with collection links), timestamp
- Report button → flags for admin review
- Basic admin panel for flagged content
- Each post gets a unique URL with OG meta tags for social embeds
- No likes, comments, follows, or reposts

### Social sharing
After final render, share sheet with:
- Download to device
- Copy link (if posted to gallery)
- Share to Twitter/X (pre-filled text with image)
- Share to Telegram
- Share to Instagram Stories (Web Share API where supported)
- Generic Web Share API fallback
- Watermark: small app logo in corner (free tier always on, premium can remove)

### PWA
- `next-pwa` for service worker generation
- App manifest with icons, splash screens, theme color
- Installable on Android (Add to Home Screen prompt) and iOS (manual)
- Offline capability: camera + previously cached NFTs work offline, server-side renders queued for reconnection

---

## 7. Freemium Model

### Free tier
- Camera with live preview + all 3 overlay modes
- Up to 4 faces per photo
- NFT fetching from all chains (wallet + address paste)
- Basic NFT editor (background removal, resize, rotate, flip, opacity, border)
- Standard resolution output
- Gallery posting (with watermark)
- Social sharing
- 5 server-side renders per day

### Premium tier
- Advanced NFT editor tools (filters, shape crop, accessories, brightness/contrast/saturation, erase brush)
- Full resolution output
- No watermark
- Unlimited server-side renders
- Priority processing (faster render queue)
- Pick custom frame from animated/video NFTs

### Payment (crypto only)
- **EVM (Ethereum, Base, Polygon):** USDC / USDT
- **Solana:** SOL / USDC
- **Bitcoin:** BTC via Lightning
- **TON:** TON / USDT
- **One-time annual payment: ~$10 USD equivalent** in the chosen crypto
- No auto-renew — user manually re-purchases each year
- Custom smart contract listeners + chain-specific payment verification
- Premium status stored in Postgres with expiry date (purchase date + 365 days), checked server-side
- Grace period: 3 days after expiry before downgrading to free tier
- **Discount codes:** admin-managed codes stored in Postgres. Percentage or fixed-amount discount. Optional expiry date and usage limit per code. User enters code at checkout, discount applied to payment amount.

### Gating
- Client-side: premium UI hidden/disabled with upgrade prompts
- Server-side: FastAPI validates premium status before processing premium features
- Daily render count tracked per user (anonymous: device fingerprint in IndexedDB + IP fallback)

---

## 8. Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 15 (App Router), TypeScript, Tailwind CSS |
| **PWA** | next-pwa, Web App Manifest |
| **Camera** | getUserMedia API, canvas overlay |
| **Live face detection** | MediaPipe Face Detection (`@mediapipe/tasks-vision`) |
| **Wallet connect (EVM)** | WalletConnect v2 + wagmi + viem |
| **Wallet connect (Solana)** | Solana Wallet Adapter |
| **Wallet connect (Bitcoin)** | Sats Connect (Xverse/Unisat) |
| **Wallet connect (TON)** | TON Connect 2.0 SDK |
| **Auth** | NextAuth.js (Google, Apple, X) + wallet sign-in |
| **NFT APIs** | Alchemy (EVM), Helius (Solana), Hiro (Ordinals), TONAPI (TON) |
| **Backend** | Python FastAPI on Vercel (Fluid Compute) |
| **Face processing** | MediaPipe Face Mesh, OpenCV, Pillow |
| **Background removal** | rembg |
| **Database** | Neon Postgres (Vercel Marketplace) |
| **Storage** | Vercel Blob (images, cached NFTs) |
| **Crypto payments** | Smart contract listeners + chain-specific verification |
| **State management** | Zustand |
| **UI components** | shadcn/ui + Radix primitives |
