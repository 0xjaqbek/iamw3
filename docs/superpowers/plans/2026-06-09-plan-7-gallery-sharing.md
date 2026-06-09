# Plan 7: Gallery & Social Sharing

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a public gallery feed where users post NFT-masked photos, individual post pages with OG meta for social embeds, a share sheet with watermark support, a report/flag system, and a basic admin moderation panel.

**Architecture:** Gallery posts are stored in Neon Postgres via Drizzle ORM with images uploaded to Vercel Blob. Each post gets a unique URL with dynamically generated OG images for rich previews on Twitter/Discord/Telegram. A client-side watermark utility stamps a small app logo on images for free-tier users. The admin panel is a protected page that lists flagged posts and allows moderators to take action.

**Tech Stack:** Next.js 16 (App Router), Drizzle ORM, Neon Postgres, Vercel Blob, NextAuth v5, shadcn/ui, Tailwind CSS v4, Web Share API, Canvas API (watermark)

---

## File Structure

```
src/
├── app/
│   ├── gallery/
│   │   ├── page.tsx                      # Gallery feed page (updated from stub)
│   │   └── [id]/
│   │       ├── page.tsx                  # Individual post page with OG tags
│   │       └── opengraph-image.tsx       # Dynamic OG image generation
│   ├── admin/
│   │   └── page.tsx                      # Admin moderation panel
│   └── api/
│       ├── gallery/
│       │   ├── route.ts                  # GET (list posts), POST (create post)
│       │   └── [id]/
│       │       ├── route.ts              # GET individual post
│       │       └── report/
│       │           └── route.ts          # POST report a post
│       └── admin/
│           └── reports/
│               └── route.ts             # GET/PATCH admin reports API
├── components/
│   └── gallery/
│       ├── post-card.tsx                 # Gallery post card component
│       ├── share-sheet.tsx               # Share options bottom sheet
│       └── post-to-gallery-dialog.tsx    # Dialog before posting to gallery
└── lib/
    └── watermark.ts                      # Watermark application utility
```

---

### Task 1: Add Gallery Types and Extend DB Schema

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/lib/db/schema.ts`

- [ ] **Step 1: Add gallery-related types to the shared types file**

Open `src/types/index.ts` and append the following types at the end of the file:

```ts
// ─── Gallery & Social Sharing Types ────────────────────────────────

export interface GalleryPostNftInfo {
  name: string;
  collection: string;
  chain: Chain;
  contractAddress: string;
  tokenId: string;
  imageUrl: string;
}

export interface GalleryPostData {
  id: string;
  imageUrl: string;
  thumbnailUrl: string | null;
  nftsUsed: GalleryPostNftInfo[];
  overlayMode: OverlayMode;
  faceCount: number;
  isPublic: boolean;
  isFlagged: boolean;
  createdAt: string;
  creator: {
    id: string;
    displayName: string | null;
    avatarUrl: string | null;
  };
}

export interface GalleryFeedResponse {
  posts: GalleryPostData[];
  nextCursor: string | null;
}

export interface CreateGalleryPostRequest {
  imageBase64: string;
  nftsUsed: GalleryPostNftInfo[];
  overlayMode: OverlayMode;
  faceCount: number;
}

export interface ReportRequest {
  reason: string;
}

export interface ReportData {
  id: string;
  postId: string;
  reporterUserId: string | null;
  reason: string;
  resolved: boolean;
  resolvedAction: string | null;
  createdAt: string;
  post: {
    id: string;
    imageUrl: string;
    creatorDisplayName: string | null;
  } | null;
}

export type ReportAction = "dismiss" | "hide_post" | "delete_post";
```

- [ ] **Step 2: Verify the galleryPosts and reports tables already exist in the schema**

The `src/lib/db/schema.ts` file (created in Plan 1, Task 4) already defines `galleryPosts` and `reports` tables. Verify they are present. If they are, add the `resolvedAction` column to the `reports` table and add a `deletedAt` column to `galleryPosts` for soft-delete support. Update the schema:

```ts
// In src/lib/db/schema.ts — update the galleryPosts table to add deletedAt:

export const galleryPosts = pgTable("gallery_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  imageUrl: text("image_url").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  nftsUsed: text("nfts_used").notNull(), // JSON string of GalleryPostNftInfo[]
  overlayMode: overlayModeEnum("overlay_mode").default("full_overlay").notNull(),
  faceCount: integer("face_count").default(1).notNull(),
  isPublic: boolean("is_public").default(true).notNull(),
  isFlagged: boolean("is_flagged").default(false).notNull(),
  deletedAt: timestamp("deleted_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Update the reports table to add resolvedAction:

export const reports = pgTable("reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id")
    .references(() => galleryPosts.id, { onDelete: "cascade" })
    .notNull(),
  reporterUserId: uuid("reporter_user_id").references(() => users.id),
  reason: text("reason").notNull(),
  resolved: boolean("resolved").default(false).notNull(),
  resolvedAction: text("resolved_action"), // "dismiss" | "hide_post" | "delete_post"
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
```

- [ ] **Step 3: Add type exports for the updated tables**

Ensure these type exports exist at the bottom of `src/lib/db/schema.ts`:

```ts
export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;
export type NewGalleryPost = typeof galleryPosts.$inferInsert;
```

- [ ] **Step 4: Generate a new migration**

Run:
```bash
npx drizzle-kit generate
```

Expected: A new migration SQL file in `drizzle/` that adds the `deleted_at` column to `gallery_posts` and `resolved_action` column to `reports`.

- [ ] **Step 5: Apply the migration**

Run:
```bash
npx drizzle-kit push
```

Expected: Schema changes applied to the Neon database.

- [ ] **Step 6: Verify types compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 7: Commit**

```bash
git add src/types/index.ts src/lib/db/schema.ts drizzle/
git commit -m "feat(gallery): add gallery types and extend DB schema with soft-delete and report actions"
```

---

### Task 2: Create the Watermark Utility

**Files:**
- Create: `src/lib/watermark.ts`

- [ ] **Step 1: Create the watermark utility**

Create `src/lib/watermark.ts`:

```ts
/**
 * Watermark utility for applying the app logo to gallery images.
 * Free-tier users always get a watermark. Premium users can remove it.
 *
 * Uses the Canvas API to stamp a small semi-transparent logo in the
 * bottom-right corner of the image.
 */

const WATERMARK_PADDING = 16;
const WATERMARK_OPACITY = 0.6;
const WATERMARK_SCALE = 0.08; // 8% of the shorter image dimension

/**
 * Draws the app watermark text onto a canvas context.
 * Used as a fallback when the logo image is not available.
 */
function drawTextWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number
): void {
  const fontSize = Math.max(
    14,
    Math.floor(Math.min(canvasWidth, canvasHeight) * 0.03)
  );

  ctx.save();
  ctx.globalAlpha = WATERMARK_OPACITY;
  ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";

  const text = "NFT Face Filter";
  const x = canvasWidth - WATERMARK_PADDING;
  const y = canvasHeight - WATERMARK_PADDING;

  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Draws the app logo image as a watermark onto a canvas context.
 */
function drawLogoWatermark(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number
): void {
  const shortSide = Math.min(canvasWidth, canvasHeight);
  const watermarkSize = Math.max(32, Math.floor(shortSide * WATERMARK_SCALE));

  const x = canvasWidth - watermarkSize - WATERMARK_PADDING;
  const y = canvasHeight - watermarkSize - WATERMARK_PADDING;

  ctx.save();
  ctx.globalAlpha = WATERMARK_OPACITY;

  // Draw a subtle rounded background behind the logo
  const bgPadding = 4;
  ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
  ctx.beginPath();
  ctx.roundRect(
    x - bgPadding,
    y - bgPadding,
    watermarkSize + bgPadding * 2,
    watermarkSize + bgPadding * 2,
    6
  );
  ctx.fill();

  ctx.drawImage(logoImg, x, y, watermarkSize, watermarkSize);
  ctx.restore();
}

/**
 * Loads an image from a URL and returns it as an HTMLImageElement.
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

/**
 * Applies a watermark to the given image and returns a new Blob.
 *
 * @param imageSource - The source image as a Blob, data URL string, or image URL.
 * @param options - Configuration options.
 * @param options.logoUrl - URL to the logo image. Falls back to text watermark if not provided or fails to load.
 * @param options.format - Output format: "image/png" or "image/jpeg". Default "image/jpeg".
 * @param options.quality - JPEG quality 0-1. Default 0.92.
 * @returns A Promise resolving to the watermarked image as a Blob.
 */
export async function applyWatermark(
  imageSource: Blob | string,
  options: {
    logoUrl?: string;
    format?: "image/png" | "image/jpeg";
    quality?: number;
  } = {}
): Promise<Blob> {
  const { logoUrl = "/icons/icon-192.png", format = "image/jpeg", quality = 0.92 } = options;

  // Load the source image
  let sourceUrl: string;
  if (typeof imageSource === "string") {
    sourceUrl = imageSource;
  } else {
    sourceUrl = URL.createObjectURL(imageSource);
  }

  const sourceImg = await loadImage(sourceUrl);

  // Clean up object URL if we created one
  if (typeof imageSource !== "string") {
    URL.revokeObjectURL(sourceUrl);
  }

  // Create canvas at source image dimensions
  const canvas = document.createElement("canvas");
  canvas.width = sourceImg.naturalWidth;
  canvas.height = sourceImg.naturalHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to get 2D canvas context");
  }

  // Draw the source image
  ctx.drawImage(sourceImg, 0, 0);

  // Try to draw logo watermark, fall back to text
  try {
    const logoImg = await loadImage(logoUrl);
    drawLogoWatermark(ctx, logoImg, canvas.width, canvas.height);
  } catch {
    drawTextWatermark(ctx, canvas.width, canvas.height);
  }

  // Convert canvas to blob
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to convert canvas to blob"));
        }
      },
      format,
      quality
    );
  });
}

/**
 * Applies a watermark and returns a data URL string.
 * Convenience wrapper around applyWatermark().
 */
export async function applyWatermarkToDataUrl(
  imageSource: Blob | string,
  options: {
    logoUrl?: string;
    format?: "image/png" | "image/jpeg";
    quality?: number;
  } = {}
): Promise<string> {
  const blob = await applyWatermark(imageSource, options);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read blob as data URL"));
    reader.readAsDataURL(blob);
  });
}
```

- [ ] **Step 2: Verify the watermark utility compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors. Note that `document`, `Image`, `canvas` etc. require DOM types which should be available since the project targets the browser.

- [ ] **Step 3: Commit**

```bash
git add src/lib/watermark.ts
git commit -m "feat(gallery): add watermark utility for stamping app logo on images"
```

---

### Task 3: Create the Gallery API — POST (Create Post) and GET (List Posts)

**Files:**
- Create: `src/app/api/gallery/route.ts`

- [ ] **Step 1: Install Vercel Blob if not already installed**

Run:
```bash
npm i @vercel/blob
```

Expected: Package installed. Add `BLOB_READ_WRITE_TOKEN` to `.env.local` if not already present.

- [ ] **Step 2: Create the gallery API route**

Create `src/app/api/gallery/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { galleryPosts, users } from "@/lib/db/schema";
import { auth } from "@/lib/auth";
import { put } from "@vercel/blob";
import { desc, eq, and, isNull, lt } from "drizzle-orm";
import type { CreateGalleryPostRequest, GalleryPostData, GalleryPostNftInfo } from "@/types";

const POSTS_PER_PAGE = 20;

/**
 * GET /api/gallery
 * Returns a paginated list of public gallery posts, newest first.
 * Query params:
 *   - cursor: ISO timestamp string for cursor-based pagination
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");

    // Build query conditions: public, not flagged, not deleted
    const conditions = [
      eq(galleryPosts.isPublic, true),
      eq(galleryPosts.isFlagged, false),
      isNull(galleryPosts.deletedAt),
    ];

    // Add cursor condition for pagination
    if (cursor) {
      const cursorDate = new Date(cursor);
      if (!isNaN(cursorDate.getTime())) {
        conditions.push(lt(galleryPosts.createdAt, cursorDate));
      }
    }

    // Fetch posts with creator info
    const posts = await db
      .select({
        id: galleryPosts.id,
        imageUrl: galleryPosts.imageUrl,
        thumbnailUrl: galleryPosts.thumbnailUrl,
        nftsUsed: galleryPosts.nftsUsed,
        overlayMode: galleryPosts.overlayMode,
        faceCount: galleryPosts.faceCount,
        isPublic: galleryPosts.isPublic,
        isFlagged: galleryPosts.isFlagged,
        createdAt: galleryPosts.createdAt,
        creatorId: users.id,
        creatorDisplayName: users.displayName,
        creatorAvatarUrl: users.avatarUrl,
      })
      .from(galleryPosts)
      .innerJoin(users, eq(galleryPosts.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(galleryPosts.createdAt))
      .limit(POSTS_PER_PAGE + 1); // Fetch one extra to determine if there's a next page

    // Determine if there are more posts
    const hasMore = posts.length > POSTS_PER_PAGE;
    const postsToReturn = hasMore ? posts.slice(0, POSTS_PER_PAGE) : posts;

    // Map to response format
    const formattedPosts: GalleryPostData[] = postsToReturn.map((post) => ({
      id: post.id,
      imageUrl: post.imageUrl,
      thumbnailUrl: post.thumbnailUrl,
      nftsUsed: JSON.parse(post.nftsUsed) as GalleryPostNftInfo[],
      overlayMode: post.overlayMode,
      faceCount: post.faceCount,
      isPublic: post.isPublic,
      isFlagged: post.isFlagged,
      createdAt: post.createdAt.toISOString(),
      creator: {
        id: post.creatorId,
        displayName: post.creatorDisplayName,
        avatarUrl: post.creatorAvatarUrl,
      },
    }));

    const nextCursor = hasMore
      ? postsToReturn[postsToReturn.length - 1].createdAt.toISOString()
      : null;

    return NextResponse.json({
      posts: formattedPosts,
      nextCursor,
    });
  } catch (error) {
    console.error("Error fetching gallery posts:", error);
    return NextResponse.json(
      { error: "Failed to fetch gallery posts" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/gallery
 * Creates a new gallery post. Requires authentication.
 * Body: CreateGalleryPostRequest (JSON with imageBase64, nftsUsed, overlayMode, faceCount)
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required to post to gallery" },
        { status: 401 }
      );
    }

    const body = (await request.json()) as CreateGalleryPostRequest;

    // Validate required fields
    if (!body.imageBase64) {
      return NextResponse.json(
        { error: "imageBase64 is required" },
        { status: 400 }
      );
    }

    if (!body.nftsUsed || body.nftsUsed.length === 0) {
      return NextResponse.json(
        { error: "At least one NFT must be specified" },
        { status: 400 }
      );
    }

    if (!body.overlayMode) {
      return NextResponse.json(
        { error: "overlayMode is required" },
        { status: 400 }
      );
    }

    // Convert base64 to buffer for upload
    const base64Data = body.imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const imageBuffer = Buffer.from(base64Data, "base64");

    // Determine content type from the data URL prefix
    const contentTypeMatch = body.imageBase64.match(/^data:(image\/\w+);base64,/);
    const contentType = contentTypeMatch ? contentTypeMatch[1] : "image/jpeg";
    const extension = contentType === "image/png" ? "png" : "jpg";

    // Generate unique filename
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substring(2, 10);
    const filename = `gallery/${session.user.id}/${timestamp}-${randomId}.${extension}`;

    // Upload full-size image to Vercel Blob
    const blob = await put(filename, imageBuffer, {
      access: "public",
      contentType,
    });

    // Create thumbnail by uploading same image with a thumbnail prefix
    // In production, you'd resize server-side. For now, use the same image.
    const thumbnailFilename = `gallery/${session.user.id}/${timestamp}-${randomId}-thumb.${extension}`;
    const thumbnailBlob = await put(thumbnailFilename, imageBuffer, {
      access: "public",
      contentType,
    });

    // Insert gallery post into database
    const [newPost] = await db
      .insert(galleryPosts)
      .values({
        userId: session.user.id,
        imageUrl: blob.url,
        thumbnailUrl: thumbnailBlob.url,
        nftsUsed: JSON.stringify(body.nftsUsed),
        overlayMode: body.overlayMode,
        faceCount: body.faceCount ?? 1,
        isPublic: true,
        isFlagged: false,
      })
      .returning();

    // Fetch creator info for the response
    const [creator] = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    const responsePost: GalleryPostData = {
      id: newPost.id,
      imageUrl: newPost.imageUrl,
      thumbnailUrl: newPost.thumbnailUrl,
      nftsUsed: body.nftsUsed,
      overlayMode: newPost.overlayMode,
      faceCount: newPost.faceCount,
      isPublic: newPost.isPublic,
      isFlagged: newPost.isFlagged,
      createdAt: newPost.createdAt.toISOString(),
      creator: {
        id: creator?.id ?? session.user.id,
        displayName: creator?.displayName ?? null,
        avatarUrl: creator?.avatarUrl ?? null,
      },
    };

    return NextResponse.json(responsePost, { status: 201 });
  } catch (error) {
    console.error("Error creating gallery post:", error);
    return NextResponse.json(
      { error: "Failed to create gallery post" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 3: Verify the route compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/gallery/route.ts
git commit -m "feat(gallery): add gallery API with GET (paginated list) and POST (create post)"
```

---

### Task 4: Create the Individual Post API and Report API

**Files:**
- Create: `src/app/api/gallery/[id]/route.ts`
- Create: `src/app/api/gallery/[id]/report/route.ts`

- [ ] **Step 1: Create the individual post API route**

Create `src/app/api/gallery/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { galleryPosts, users } from "@/lib/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import type { GalleryPostData, GalleryPostNftInfo } from "@/types";

/**
 * GET /api/gallery/[id]
 * Returns a single gallery post by ID.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: "Post ID is required" },
        { status: 400 }
      );
    }

    // Fetch post with creator info
    const results = await db
      .select({
        id: galleryPosts.id,
        imageUrl: galleryPosts.imageUrl,
        thumbnailUrl: galleryPosts.thumbnailUrl,
        nftsUsed: galleryPosts.nftsUsed,
        overlayMode: galleryPosts.overlayMode,
        faceCount: galleryPosts.faceCount,
        isPublic: galleryPosts.isPublic,
        isFlagged: galleryPosts.isFlagged,
        createdAt: galleryPosts.createdAt,
        creatorId: users.id,
        creatorDisplayName: users.displayName,
        creatorAvatarUrl: users.avatarUrl,
      })
      .from(galleryPosts)
      .innerJoin(users, eq(galleryPosts.userId, users.id))
      .where(
        and(
          eq(galleryPosts.id, id),
          isNull(galleryPosts.deletedAt)
        )
      )
      .limit(1);

    if (results.length === 0) {
      return NextResponse.json(
        { error: "Post not found" },
        { status: 404 }
      );
    }

    const post = results[0];

    const formattedPost: GalleryPostData = {
      id: post.id,
      imageUrl: post.imageUrl,
      thumbnailUrl: post.thumbnailUrl,
      nftsUsed: JSON.parse(post.nftsUsed) as GalleryPostNftInfo[],
      overlayMode: post.overlayMode,
      faceCount: post.faceCount,
      isPublic: post.isPublic,
      isFlagged: post.isFlagged,
      createdAt: post.createdAt.toISOString(),
      creator: {
        id: post.creatorId,
        displayName: post.creatorDisplayName,
        avatarUrl: post.creatorAvatarUrl,
      },
    };

    return NextResponse.json(formattedPost);
  } catch (error) {
    console.error("Error fetching gallery post:", error);
    return NextResponse.json(
      { error: "Failed to fetch gallery post" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 2: Create the report API route**

Create `src/app/api/gallery/[id]/report/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reports, galleryPosts } from "@/lib/db/schema";
import { auth } from "@/lib/auth";
import { eq, and } from "drizzle-orm";
import type { ReportRequest } from "@/types";

const REPORT_REASONS = [
  "Inappropriate content",
  "Copyright violation",
  "Spam",
  "Harassment",
  "Misleading content",
  "Other",
] as const;

const FLAG_THRESHOLD = 3; // Number of reports before auto-flagging

/**
 * POST /api/gallery/[id]/report
 * Reports a gallery post for review. Optionally requires authentication.
 * Body: { reason: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: postId } = await params;

    if (!postId) {
      return NextResponse.json(
        { error: "Post ID is required" },
        { status: 400 }
      );
    }

    // Auth is optional for reporting — anonymous reports are allowed
    const session = await auth();
    const reporterUserId = session?.user?.id ?? null;

    const body = (await request.json()) as ReportRequest;

    if (!body.reason || body.reason.trim().length === 0) {
      return NextResponse.json(
        { error: "A reason is required for the report" },
        { status: 400 }
      );
    }

    if (body.reason.trim().length > 500) {
      return NextResponse.json(
        { error: "Reason must be 500 characters or fewer" },
        { status: 400 }
      );
    }

    // Verify the post exists
    const [post] = await db
      .select({ id: galleryPosts.id })
      .from(galleryPosts)
      .where(eq(galleryPosts.id, postId))
      .limit(1);

    if (!post) {
      return NextResponse.json(
        { error: "Post not found" },
        { status: 404 }
      );
    }

    // Check if this user already reported this post (if authenticated)
    if (reporterUserId) {
      const existingReports = await db
        .select({ id: reports.id })
        .from(reports)
        .where(
          and(
            eq(reports.postId, postId),
            eq(reports.reporterUserId, reporterUserId)
          )
        )
        .limit(1);

      if (existingReports.length > 0) {
        return NextResponse.json(
          { error: "You have already reported this post" },
          { status: 409 }
        );
      }
    }

    // Create the report
    const [newReport] = await db
      .insert(reports)
      .values({
        postId,
        reporterUserId: reporterUserId,
        reason: body.reason.trim(),
        resolved: false,
      })
      .returning();

    // Count total unresolved reports for this post
    const unresolvedReports = await db
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(
          eq(reports.postId, postId),
          eq(reports.resolved, false)
        )
      );

    // Auto-flag the post if it hits the threshold
    if (unresolvedReports.length >= FLAG_THRESHOLD) {
      await db
        .update(galleryPosts)
        .set({ isFlagged: true })
        .where(eq(galleryPosts.id, postId));
    }

    return NextResponse.json(
      {
        id: newReport.id,
        message: "Report submitted successfully. Thank you for helping keep the gallery safe.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating report:", error);
    return NextResponse.json(
      { error: "Failed to submit report" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 3: Verify routes compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/gallery/\[id\]/route.ts src/app/api/gallery/\[id\]/report/route.ts
git commit -m "feat(gallery): add individual post GET and report POST API routes"
```

---

### Task 5: Create the Admin Reports API

**Files:**
- Create: `src/app/api/admin/reports/route.ts`

- [ ] **Step 1: Create the admin reports API route**

Create `src/app/api/admin/reports/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reports, galleryPosts, users } from "@/lib/db/schema";
import { auth } from "@/lib/auth";
import { eq, desc, and, sql } from "drizzle-orm";
import type { ReportAction } from "@/types";

// Admin user IDs — in production, this should come from a roles table or env var.
// For now, store admin user IDs in an environment variable as a comma-separated list.
function getAdminUserIds(): string[] {
  const adminIds = process.env.ADMIN_USER_IDS ?? "";
  return adminIds
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

async function isAdmin(userId: string): Promise<boolean> {
  const adminIds = getAdminUserIds();
  return adminIds.includes(userId);
}

/**
 * GET /api/admin/reports
 * Returns all reports for admin review.
 * Query params:
 *   - status: "pending" | "resolved" | "all" (default: "pending")
 *   - page: number (default: 1)
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    if (!(await isAdmin(session.user.id))) {
      return NextResponse.json(
        { error: "Admin access required" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") ?? "pending";
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const perPage = 20;
    const offset = (page - 1) * perPage;

    // Build conditions
    const conditions = [];
    if (status === "pending") {
      conditions.push(eq(reports.resolved, false));
    } else if (status === "resolved") {
      conditions.push(eq(reports.resolved, true));
    }
    // "all" has no status filter

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Fetch reports with post and reporter info
    const reportRows = await db
      .select({
        reportId: reports.id,
        reportPostId: reports.postId,
        reporterUserId: reports.reporterUserId,
        reason: reports.reason,
        resolved: reports.resolved,
        resolvedAction: reports.resolvedAction,
        reportCreatedAt: reports.createdAt,
        postImageUrl: galleryPosts.imageUrl,
        postCreatorId: galleryPosts.userId,
      })
      .from(reports)
      .innerJoin(galleryPosts, eq(reports.postId, galleryPosts.id))
      .where(whereClause)
      .orderBy(desc(reports.createdAt))
      .limit(perPage)
      .offset(offset);

    // Get unique creator IDs to batch fetch display names
    const creatorIds = [...new Set(reportRows.map((r) => r.postCreatorId))];
    const creatorMap = new Map<string, string | null>();

    if (creatorIds.length > 0) {
      const creatorRows = await db
        .select({
          id: users.id,
          displayName: users.displayName,
        })
        .from(users)
        .where(
          sql`${users.id} IN ${creatorIds}`
        );

      for (const row of creatorRows) {
        creatorMap.set(row.id, row.displayName);
      }
    }

    // Get total count for pagination
    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reports)
      .where(whereClause);

    const totalCount = countResult[0]?.count ?? 0;

    const formattedReports = reportRows.map((row) => ({
      id: row.reportId,
      postId: row.reportPostId,
      reporterUserId: row.reporterUserId,
      reason: row.reason,
      resolved: row.resolved,
      resolvedAction: row.resolvedAction,
      createdAt: row.reportCreatedAt.toISOString(),
      post: {
        id: row.reportPostId,
        imageUrl: row.postImageUrl,
        creatorDisplayName: creatorMap.get(row.postCreatorId) ?? null,
      },
    }));

    return NextResponse.json({
      reports: formattedReports,
      pagination: {
        page,
        perPage,
        totalCount,
        totalPages: Math.ceil(totalCount / perPage),
      },
    });
  } catch (error) {
    console.error("Error fetching admin reports:", error);
    return NextResponse.json(
      { error: "Failed to fetch reports" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/reports
 * Resolves a report with an action.
 * Body: { reportId: string, action: ReportAction }
 */
export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    if (!(await isAdmin(session.user.id))) {
      return NextResponse.json(
        { error: "Admin access required" },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      reportId: string;
      action: ReportAction;
    };

    if (!body.reportId || !body.action) {
      return NextResponse.json(
        { error: "reportId and action are required" },
        { status: 400 }
      );
    }

    const validActions: ReportAction[] = ["dismiss", "hide_post", "delete_post"];
    if (!validActions.includes(body.action)) {
      return NextResponse.json(
        { error: `Invalid action. Must be one of: ${validActions.join(", ")}` },
        { status: 400 }
      );
    }

    // Fetch the report
    const [report] = await db
      .select({
        id: reports.id,
        postId: reports.postId,
        resolved: reports.resolved,
      })
      .from(reports)
      .where(eq(reports.id, body.reportId))
      .limit(1);

    if (!report) {
      return NextResponse.json(
        { error: "Report not found" },
        { status: 404 }
      );
    }

    if (report.resolved) {
      return NextResponse.json(
        { error: "Report is already resolved" },
        { status: 409 }
      );
    }

    // Resolve the report
    await db
      .update(reports)
      .set({
        resolved: true,
        resolvedAction: body.action,
      })
      .where(eq(reports.id, body.reportId));

    // Apply the action to the post
    switch (body.action) {
      case "dismiss":
        // Un-flag the post if no other unresolved reports remain
        const remainingReports = await db
          .select({ id: reports.id })
          .from(reports)
          .where(
            and(
              eq(reports.postId, report.postId),
              eq(reports.resolved, false)
            )
          )
          .limit(1);

        if (remainingReports.length === 0) {
          await db
            .update(galleryPosts)
            .set({ isFlagged: false })
            .where(eq(galleryPosts.id, report.postId));
        }
        break;

      case "hide_post":
        // Hide the post from the public feed
        await db
          .update(galleryPosts)
          .set({ isPublic: false, isFlagged: true })
          .where(eq(galleryPosts.id, report.postId));

        // Resolve all other reports for this post
        await db
          .update(reports)
          .set({ resolved: true, resolvedAction: "hide_post" })
          .where(
            and(
              eq(reports.postId, report.postId),
              eq(reports.resolved, false)
            )
          );
        break;

      case "delete_post":
        // Soft-delete the post
        await db
          .update(galleryPosts)
          .set({ deletedAt: new Date(), isPublic: false, isFlagged: true })
          .where(eq(galleryPosts.id, report.postId));

        // Resolve all other reports for this post
        await db
          .update(reports)
          .set({ resolved: true, resolvedAction: "delete_post" })
          .where(
            and(
              eq(reports.postId, report.postId),
              eq(reports.resolved, false)
            )
          );
        break;
    }

    return NextResponse.json({
      message: `Report resolved with action: ${body.action}`,
    });
  } catch (error) {
    console.error("Error resolving report:", error);
    return NextResponse.json(
      { error: "Failed to resolve report" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 2: Add ADMIN_USER_IDS to .env.local**

Append to `.env.local`:
```env
ADMIN_USER_IDS=your-admin-user-uuid-here
```

Replace with actual admin user UUIDs (comma-separated) once users are created.

- [ ] **Step 3: Verify route compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/admin/reports/route.ts
git commit -m "feat(gallery): add admin reports API with GET (list) and PATCH (resolve)"
```

---

### Task 6: Create the Gallery Post Card Component

**Files:**
- Create: `src/components/gallery/post-card.tsx`

- [ ] **Step 1: Create the post card component**

Create `src/components/gallery/post-card.tsx`:

```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { GalleryPostData } from "@/types";

// Chain-specific block explorer base URLs for NFT collection links
const CHAIN_EXPLORER_URLS: Record<string, string> = {
  ethereum: "https://etherscan.io/token",
  polygon: "https://polygonscan.com/token",
  arbitrum: "https://arbiscan.io/token",
  optimism: "https://optimistic.etherscan.io/token",
  base: "https://basescan.org/token",
  solana: "https://solscan.io/token",
  bitcoin: "https://ordinals.com/inscription",
  ton: "https://tonviewer.com",
};

function getCollectionUrl(chain: string, contractAddress: string): string {
  const base = CHAIN_EXPLORER_URLS[chain];
  if (!base) return "#";
  if (chain === "bitcoin") {
    return `${base}/${contractAddress}`;
  }
  return `${base}/${contractAddress}`;
}

function getChainColor(chain: string): string {
  const colors: Record<string, string> = {
    ethereum: "bg-blue-500/20 text-blue-400",
    polygon: "bg-purple-500/20 text-purple-400",
    arbitrum: "bg-sky-500/20 text-sky-400",
    optimism: "bg-red-500/20 text-red-400",
    base: "bg-blue-600/20 text-blue-300",
    solana: "bg-green-500/20 text-green-400",
    bitcoin: "bg-orange-500/20 text-orange-400",
    ton: "bg-cyan-500/20 text-cyan-400",
  };
  return colors[chain] ?? "bg-gray-500/20 text-gray-400";
}

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

interface PostCardProps {
  post: GalleryPostData;
  onShare?: (post: GalleryPostData) => void;
  onReport?: (post: GalleryPostData) => void;
}

export function PostCard({ post, onShare, onReport }: PostCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false);

  return (
    <Card className="overflow-hidden border-border bg-card">
      {/* Header: Creator info */}
      <div className="flex items-center justify-between p-3">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            <AvatarImage src={post.creator.avatarUrl ?? undefined} />
            <AvatarFallback className="text-xs">
              {post.creator.displayName?.charAt(0).toUpperCase() ?? "?"}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-medium leading-tight">
              {post.creator.displayName ?? "Anonymous"}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatTimeAgo(post.createdAt)}
            </span>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreIcon className="h-4 w-4" />
              <span className="sr-only">More options</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onShare && (
              <DropdownMenuItem onClick={() => onShare(post)}>
                <ShareIcon className="mr-2 h-4 w-4" />
                Share
              </DropdownMenuItem>
            )}
            {onReport && (
              <DropdownMenuItem
                onClick={() => onReport(post)}
                className="text-red-400"
              >
                <FlagIcon className="mr-2 h-4 w-4" />
                Report
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Image */}
      <Link href={`/gallery/${post.id}`} className="block">
        <div className="relative aspect-square w-full bg-muted">
          {!imageLoaded && (
            <div className="absolute inset-0 animate-pulse bg-muted" />
          )}
          <Image
            src={post.thumbnailUrl ?? post.imageUrl}
            alt={`NFT face filter photo by ${post.creator.displayName ?? "Anonymous"}`}
            fill
            className="object-cover"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            onLoad={() => setImageLoaded(true)}
          />
        </div>
      </Link>

      {/* Footer: NFTs used */}
      <div className="p-3">
        <div className="flex flex-wrap gap-1.5">
          {post.nftsUsed.map((nft, idx) => (
            <a
              key={`${nft.contractAddress}-${nft.tokenId}-${idx}`}
              href={getCollectionUrl(nft.chain, nft.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block"
            >
              <Badge
                variant="secondary"
                className={`cursor-pointer text-xs transition-opacity hover:opacity-80 ${getChainColor(nft.chain)}`}
              >
                {nft.collection || nft.name}
              </Badge>
            </a>
          ))}
        </div>

        {/* Bottom action row */}
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {post.faceCount} {post.faceCount === 1 ? "face" : "faces"} ·{" "}
            {post.overlayMode.replace("_", " ")}
          </span>

          {onShare && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => onShare(post)}
            >
              <ShareIcon className="h-3.5 w-3.5" />
              Share
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

// ─── Inline SVG Icons ────────────────────────────────────────────

function MoreIcon({ className }: { className?: string }) {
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
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </svg>
  );
}

function ShareIcon({ className }: { className?: string }) {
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
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function FlagIcon({ className }: { className?: string }) {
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
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/gallery/post-card.tsx
git commit -m "feat(gallery): add PostCard component with NFT badges and chain links"
```

---

### Task 7: Create the Share Sheet Component

**Files:**
- Create: `src/components/gallery/share-sheet.tsx`

- [ ] **Step 1: Create the share sheet component**

Create `src/components/gallery/share-sheet.tsx`:

```tsx
"use client";

import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { GalleryPostData } from "@/types";
import { applyWatermark } from "@/lib/watermark";

interface ShareSheetProps {
  post: GalleryPostData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPremium?: boolean;
}

export function ShareSheet({
  post,
  open,
  onOpenChange,
  isPremium = false,
}: ShareSheetProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [isCopying, setIsCopying] = useState(false);

  if (!post) return null;

  const postUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/gallery/${post.id}`;
  const shareText = `Check out this NFT face filter photo! ${post.nftsUsed.map((n) => n.collection || n.name).join(", ")}`;

  /**
   * Download the image to the device.
   * For free-tier users, applies a watermark before download.
   */
  async function handleDownload() {
    if (!post) return;
    setIsDownloading(true);

    try {
      // Fetch the original image
      const response = await fetch(post.imageUrl);
      const originalBlob = await response.blob();

      let downloadBlob: Blob;
      if (isPremium) {
        downloadBlob = originalBlob;
      } else {
        // Apply watermark for free-tier users
        downloadBlob = await applyWatermark(originalBlob, {
          format: "image/jpeg",
          quality: 0.92,
        });
      }

      // Create download link
      const url = URL.createObjectURL(downloadBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `nft-face-filter-${post.id}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success("Image downloaded!");
    } catch (error) {
      console.error("Download failed:", error);
      toast.error("Failed to download image. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  }

  /**
   * Copy the post link to clipboard.
   */
  async function handleCopyLink() {
    setIsCopying(true);
    try {
      await navigator.clipboard.writeText(postUrl);
      toast.success("Link copied to clipboard!");
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement("textarea");
      textarea.value = postUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      toast.success("Link copied to clipboard!");
    } finally {
      setIsCopying(false);
    }
  }

  /**
   * Share to Twitter/X with pre-filled text and a link.
   */
  function handleShareTwitter() {
    const twitterUrl = new URL("https://twitter.com/intent/tweet");
    twitterUrl.searchParams.set("text", shareText);
    twitterUrl.searchParams.set("url", postUrl);
    window.open(twitterUrl.toString(), "_blank", "noopener,noreferrer");
  }

  /**
   * Share to Telegram with the post link.
   */
  function handleShareTelegram() {
    const telegramUrl = new URL("https://t.me/share/url");
    telegramUrl.searchParams.set("url", postUrl);
    telegramUrl.searchParams.set("text", shareText);
    window.open(telegramUrl.toString(), "_blank", "noopener,noreferrer");
  }

  /**
   * Use the Web Share API for native sharing (Instagram Stories, etc.).
   * Falls back gracefully on unsupported browsers.
   */
  async function handleNativeShare() {
    if (!navigator.share) {
      toast.error("Native sharing is not supported on this device.");
      return;
    }

    try {
      const shareData: ShareData = {
        title: "NFT Face Filter",
        text: shareText,
        url: postUrl,
      };

      // Try to share with the image file if supported
      if (navigator.canShare) {
        try {
          const response = await fetch(post.imageUrl);
          let blob = await response.blob();

          // Apply watermark for free-tier
          if (!isPremium) {
            blob = await applyWatermark(blob, {
              format: "image/jpeg",
              quality: 0.92,
            });
          }

          const file = new File([blob], `nft-face-filter-${post.id}.jpg`, {
            type: "image/jpeg",
          });

          const shareWithFile = { ...shareData, files: [file] };
          if (navigator.canShare(shareWithFile)) {
            await navigator.share(shareWithFile);
            toast.success("Shared successfully!");
            return;
          }
        } catch {
          // If file sharing fails, fall through to link-only sharing
        }
      }

      // Fallback: share without file
      await navigator.share(shareData);
      toast.success("Shared successfully!");
    } catch (error) {
      // User cancelled the share sheet — not an error
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      console.error("Share failed:", error);
      toast.error("Failed to share. Please try again.");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Share</SheetTitle>
        </SheetHeader>

        <div className="mt-4 grid grid-cols-2 gap-3 pb-6">
          {/* Download */}
          <Button
            variant="outline"
            className="flex h-auto flex-col items-center gap-2 py-4"
            onClick={handleDownload}
            disabled={isDownloading}
          >
            <DownloadIcon className="h-6 w-6" />
            <span className="text-xs">
              {isDownloading ? "Downloading..." : "Download"}
            </span>
            {!isPremium && (
              <span className="text-[10px] text-muted-foreground">
                with watermark
              </span>
            )}
          </Button>

          {/* Copy Link */}
          <Button
            variant="outline"
            className="flex h-auto flex-col items-center gap-2 py-4"
            onClick={handleCopyLink}
            disabled={isCopying}
          >
            <LinkIcon className="h-6 w-6" />
            <span className="text-xs">
              {isCopying ? "Copied!" : "Copy Link"}
            </span>
          </Button>

          {/* Twitter/X */}
          <Button
            variant="outline"
            className="flex h-auto flex-col items-center gap-2 py-4"
            onClick={handleShareTwitter}
          >
            <XIcon className="h-6 w-6" />
            <span className="text-xs">Twitter / X</span>
          </Button>

          {/* Telegram */}
          <Button
            variant="outline"
            className="flex h-auto flex-col items-center gap-2 py-4"
            onClick={handleShareTelegram}
          >
            <TelegramIcon className="h-6 w-6" />
            <span className="text-xs">Telegram</span>
          </Button>

          {/* Native Share (Instagram Stories, etc.) */}
          {typeof navigator !== "undefined" && "share" in navigator && (
            <Button
              variant="outline"
              className="col-span-2 flex h-auto flex-col items-center gap-2 py-4"
              onClick={handleNativeShare}
            >
              <NativeShareIcon className="h-6 w-6" />
              <span className="text-xs">
                More (Instagram, WhatsApp, etc.)
              </span>
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Inline SVG Icons ────────────────────────────────────────────

function DownloadIcon({ className }: { className?: string }) {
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
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function LinkIcon({ className }: { className?: string }) {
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
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

function NativeShareIcon({ className }: { className?: string }) {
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
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/gallery/share-sheet.tsx
git commit -m "feat(gallery): add ShareSheet with download, copy link, Twitter, Telegram, and Web Share API"
```

---

### Task 8: Create the Post-to-Gallery Dialog

**Files:**
- Create: `src/components/gallery/post-to-gallery-dialog.tsx`

- [ ] **Step 1: Create the post-to-gallery dialog component**

Create `src/components/gallery/post-to-gallery-dialog.tsx`:

```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { applyWatermarkToDataUrl } from "@/lib/watermark";
import type { GalleryPostNftInfo, OverlayMode, GalleryPostData } from "@/types";

interface PostToGalleryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageDataUrl: string;
  nftsUsed: GalleryPostNftInfo[];
  overlayMode: OverlayMode;
  faceCount: number;
  isPremium?: boolean;
  onPostSuccess?: (post: GalleryPostData) => void;
}

export function PostToGalleryDialog({
  open,
  onOpenChange,
  imageDataUrl,
  nftsUsed,
  overlayMode,
  faceCount,
  isPremium = false,
  onPostSuccess,
}: PostToGalleryDialogProps) {
  const { data: session, status } = useSession();
  const [isPosting, setIsPosting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const isAuthenticated = status === "authenticated" && !!session?.user;

  /**
   * Generate a watermarked preview when the dialog opens (for free-tier).
   */
  async function generatePreview() {
    if (isPremium) {
      setPreviewUrl(imageDataUrl);
      return;
    }

    try {
      const watermarked = await applyWatermarkToDataUrl(imageDataUrl);
      setPreviewUrl(watermarked);
    } catch {
      // Fallback to original if watermark fails
      setPreviewUrl(imageDataUrl);
    }
  }

  // Generate preview when dialog opens
  if (open && !previewUrl) {
    generatePreview();
  }

  // Reset preview when dialog closes
  if (!open && previewUrl) {
    setPreviewUrl(null);
  }

  /**
   * Submit the post to the gallery API.
   */
  async function handlePost() {
    if (!isAuthenticated) {
      toast.error("Please sign in to post to the gallery.");
      return;
    }

    setIsPosting(true);

    try {
      // Use watermarked image for free-tier, original for premium
      const imageToPost = isPremium
        ? imageDataUrl
        : previewUrl ?? imageDataUrl;

      const response = await fetch("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: imageToPost,
          nftsUsed,
          overlayMode,
          faceCount,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ?? "Failed to post to gallery"
        );
      }

      const post = (await response.json()) as GalleryPostData;
      toast.success("Posted to gallery!");
      onPostSuccess?.(post);
      onOpenChange(false);
    } catch (error) {
      console.error("Error posting to gallery:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to post to gallery"
      );
    } finally {
      setIsPosting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Post to Gallery</DialogTitle>
          <DialogDescription>
            Share your NFT face filter creation with the community.
          </DialogDescription>
        </DialogHeader>

        {/* Image preview */}
        <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-lg bg-muted">
          {previewUrl ? (
            <Image
              src={previewUrl}
              alt="Gallery post preview"
              fill
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}
        </div>

        {/* Watermark notice for free-tier */}
        {!isPremium && (
          <div className="rounded-lg bg-muted/50 p-3 text-center text-xs text-muted-foreground">
            A small watermark will be added to your image.{" "}
            <a href="/premium" className="text-primary underline">
              Upgrade to premium
            </a>{" "}
            to remove it.
          </div>
        )}

        {/* NFTs used */}
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            NFTs used:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {nftsUsed.map((nft, idx) => (
              <Badge
                key={`${nft.contractAddress}-${nft.tokenId}-${idx}`}
                variant="secondary"
                className="text-xs"
              >
                {nft.collection || nft.name}
              </Badge>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPosting}
          >
            Cancel
          </Button>
          {isAuthenticated ? (
            <Button onClick={handlePost} disabled={isPosting}>
              {isPosting ? (
                <>
                  <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                  Posting...
                </>
              ) : (
                "Post to Gallery"
              )}
            </Button>
          ) : (
            <Button
              onClick={() => {
                toast.info("Please sign in first using the button in the header.");
              }}
            >
              Sign in to Post
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/gallery/post-to-gallery-dialog.tsx
git commit -m "feat(gallery): add PostToGalleryDialog with watermark preview and auth check"
```

---

### Task 9: Build the Gallery Feed Page

**Files:**
- Modify: `src/app/gallery/page.tsx` (replace stub)

- [ ] **Step 1: Replace the gallery page stub with the full feed implementation**

Replace the contents of `src/app/gallery/page.tsx` with:

```tsx
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { PostCard } from "@/components/gallery/post-card";
import { ShareSheet } from "@/components/gallery/share-sheet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { GalleryPostData, GalleryFeedResponse } from "@/types";

const REPORT_REASONS = [
  "Inappropriate content",
  "Copyright violation",
  "Spam",
  "Harassment",
  "Misleading content",
  "Other",
] as const;

export default function GalleryPage() {
  const [posts, setPosts] = useState<GalleryPostData[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Share sheet state
  const [sharePost, setSharePost] = useState<GalleryPostData | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // Report dialog state
  const [reportPost, setReportPost] = useState<GalleryPostData | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [isReporting, setIsReporting] = useState(false);

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement>(null);

  /**
   * Fetch gallery posts from the API.
   */
  const fetchPosts = useCallback(
    async (cursor?: string) => {
      try {
        const url = new URL("/api/gallery", window.location.origin);
        if (cursor) {
          url.searchParams.set("cursor", cursor);
        }

        const response = await fetch(url.toString());
        if (!response.ok) {
          throw new Error("Failed to fetch gallery posts");
        }

        const data = (await response.json()) as GalleryFeedResponse;
        return data;
      } catch (err) {
        console.error("Error fetching gallery posts:", err);
        throw err;
      }
    },
    []
  );

  /**
   * Load initial posts.
   */
  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      setIsLoading(true);
      setError(null);

      try {
        const data = await fetchPosts();
        if (!cancelled) {
          setPosts(data.posts);
          setNextCursor(data.nextCursor);
        }
      } catch {
        if (!cancelled) {
          setError("Failed to load gallery. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadInitial();

    return () => {
      cancelled = true;
    };
  }, [fetchPosts]);

  /**
   * Load more posts (pagination).
   */
  async function loadMore() {
    if (isLoadingMore || !nextCursor) return;

    setIsLoadingMore(true);
    try {
      const data = await fetchPosts(nextCursor);
      setPosts((prev) => [...prev, ...data.posts]);
      setNextCursor(data.nextCursor);
    } catch {
      toast.error("Failed to load more posts.");
    } finally {
      setIsLoadingMore(false);
    }
  }

  /**
   * Infinite scroll: observe the sentinel element.
   */
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && nextCursor && !isLoadingMore) {
          loadMore();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextCursor, isLoadingMore]);

  /**
   * Handle share button click.
   */
  function handleShare(post: GalleryPostData) {
    setSharePost(post);
    setShareOpen(true);
  }

  /**
   * Handle report button click.
   */
  function handleReport(post: GalleryPostData) {
    setReportPost(post);
    setReportReason("");
    setReportOpen(true);
  }

  /**
   * Submit a report for a post.
   */
  async function submitReport() {
    if (!reportPost || !reportReason) return;

    setIsReporting(true);
    try {
      const response = await fetch(
        `/api/gallery/${reportPost.id}/report`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reportReason }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ?? "Failed to submit report"
        );
      }

      toast.success("Report submitted. Thank you for helping keep the gallery safe.");
      setReportOpen(false);
      setReportPost(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to submit report"
      );
    } finally {
      setIsReporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-4">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Gallery</h1>
        <p className="text-sm text-muted-foreground">
          Community NFT face filter creations
        </p>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="flex flex-col items-center gap-4 py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading gallery...</p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button variant="outline" onClick={() => window.location.reload()}>
            Try Again
          </Button>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && posts.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="rounded-2xl border border-dashed border-border p-12">
            <p className="text-lg font-medium">No posts yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Be the first to share an NFT face filter creation!
            </p>
          </div>
        </div>
      )}

      {/* Posts feed */}
      {!isLoading && posts.length > 0 && (
        <div className="flex flex-col gap-6">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onShare={handleShare}
              onReport={handleReport}
            />
          ))}

          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="h-1" />

          {/* Loading more indicator */}
          {isLoadingMore && (
            <div className="flex justify-center py-4">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}

          {/* End of feed */}
          {!nextCursor && posts.length > 0 && (
            <p className="py-4 text-center text-xs text-muted-foreground">
              You have reached the end of the gallery.
            </p>
          )}
        </div>
      )}

      {/* Share sheet */}
      <ShareSheet
        post={sharePost}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />

      {/* Report dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Report Post</DialogTitle>
            <DialogDescription>
              Help us keep the gallery safe. Select a reason for reporting this post.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2 py-2">
            {REPORT_REASONS.map((reason) => (
              <Button
                key={reason}
                variant={reportReason === reason ? "default" : "outline"}
                size="sm"
                className="justify-start"
                onClick={() => setReportReason(reason)}
              >
                {reason}
              </Button>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setReportOpen(false)}
              disabled={isReporting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={submitReport}
              disabled={!reportReason || isReporting}
            >
              {isReporting ? "Submitting..." : "Submit Report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
```

- [ ] **Step 2: Verify the page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Verify the gallery page renders**

Run:
```bash
npm run dev
```

Navigate to `http://localhost:3000/gallery`. Expected: The gallery page renders with a heading, empty state message (since no posts exist yet), and no console errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/gallery/page.tsx
git commit -m "feat(gallery): build gallery feed page with infinite scroll, share, and report"
```

---

### Task 10: Build the Individual Post Page with OG Meta Tags

**Files:**
- Create: `src/app/gallery/[id]/page.tsx`
- Create: `src/app/gallery/[id]/opengraph-image.tsx`

- [ ] **Step 1: Create the individual post page**

Create `src/app/gallery/[id]/page.tsx`:

```tsx
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { galleryPosts, users } from "@/lib/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import type { GalleryPostNftInfo } from "@/types";
import { IndividualPostClient } from "./client";

interface PostPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Fetch a gallery post by ID for use in both the page and metadata.
 */
async function getPost(id: string) {
  const results = await db
    .select({
      id: galleryPosts.id,
      imageUrl: galleryPosts.imageUrl,
      thumbnailUrl: galleryPosts.thumbnailUrl,
      nftsUsed: galleryPosts.nftsUsed,
      overlayMode: galleryPosts.overlayMode,
      faceCount: galleryPosts.faceCount,
      isPublic: galleryPosts.isPublic,
      isFlagged: galleryPosts.isFlagged,
      createdAt: galleryPosts.createdAt,
      creatorId: users.id,
      creatorDisplayName: users.displayName,
      creatorAvatarUrl: users.avatarUrl,
    })
    .from(galleryPosts)
    .innerJoin(users, eq(galleryPosts.userId, users.id))
    .where(
      and(
        eq(galleryPosts.id, id),
        isNull(galleryPosts.deletedAt)
      )
    )
    .limit(1);

  if (results.length === 0) return null;

  const post = results[0];
  const nftsUsed = JSON.parse(post.nftsUsed) as GalleryPostNftInfo[];

  return {
    id: post.id,
    imageUrl: post.imageUrl,
    thumbnailUrl: post.thumbnailUrl,
    nftsUsed,
    overlayMode: post.overlayMode,
    faceCount: post.faceCount,
    isPublic: post.isPublic,
    isFlagged: post.isFlagged,
    createdAt: post.createdAt.toISOString(),
    creator: {
      id: post.creatorId,
      displayName: post.creatorDisplayName,
      avatarUrl: post.creatorAvatarUrl,
    },
  };
}

/**
 * Dynamic metadata for OG tags — enables rich social embeds on Twitter, Discord, Telegram.
 */
export async function generateMetadata({
  params,
}: PostPageProps): Promise<Metadata> {
  const { id } = await params;
  const post = await getPost(id);

  if (!post) {
    return {
      title: "Post Not Found | NFT Face Filter",
    };
  }

  const creatorName = post.creator.displayName ?? "Anonymous";
  const nftNames = post.nftsUsed
    .map((n) => n.collection || n.name)
    .join(", ");
  const title = `NFT Face Filter by ${creatorName}`;
  const description = `Check out this NFT face filter creation using ${nftNames}. Made with NFT Face Filter.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      url: `/gallery/${post.id}`,
      images: [
        {
          url: post.imageUrl,
          width: 1200,
          height: 1200,
          alt: title,
        },
      ],
      siteName: "NFT Face Filter",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [post.imageUrl],
    },
  };
}

export default async function PostPage({ params }: PostPageProps) {
  const { id } = await params;
  const post = await getPost(id);

  if (!post) {
    notFound();
  }

  return <IndividualPostClient post={post} />;
}
```

- [ ] **Step 2: Create the client component for the individual post page**

Create `src/app/gallery/[id]/client.tsx`:

```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { ShareSheet } from "@/components/gallery/share-sheet";
import { toast } from "sonner";
import type { GalleryPostData } from "@/types";

const CHAIN_EXPLORER_URLS: Record<string, string> = {
  ethereum: "https://etherscan.io/token",
  polygon: "https://polygonscan.com/token",
  arbitrum: "https://arbiscan.io/token",
  optimism: "https://optimistic.etherscan.io/token",
  base: "https://basescan.org/token",
  solana: "https://solscan.io/token",
  bitcoin: "https://ordinals.com/inscription",
  ton: "https://tonviewer.com",
};

function getCollectionUrl(chain: string, contractAddress: string): string {
  const base = CHAIN_EXPLORER_URLS[chain];
  if (!base) return "#";
  return `${base}/${contractAddress}`;
}

function getChainColor(chain: string): string {
  const colors: Record<string, string> = {
    ethereum: "bg-blue-500/20 text-blue-400",
    polygon: "bg-purple-500/20 text-purple-400",
    arbitrum: "bg-sky-500/20 text-sky-400",
    optimism: "bg-red-500/20 text-red-400",
    base: "bg-blue-600/20 text-blue-300",
    solana: "bg-green-500/20 text-green-400",
    bitcoin: "bg-orange-500/20 text-orange-400",
    ton: "bg-cyan-500/20 text-cyan-400",
  };
  return colors[chain] ?? "bg-gray-500/20 text-gray-400";
}

const REPORT_REASONS = [
  "Inappropriate content",
  "Copyright violation",
  "Spam",
  "Harassment",
  "Misleading content",
  "Other",
] as const;

interface IndividualPostClientProps {
  post: GalleryPostData;
}

export function IndividualPostClient({ post }: IndividualPostClientProps) {
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [isReporting, setIsReporting] = useState(false);

  const createdDate = new Date(post.createdAt);
  const formattedDate = createdDate.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  async function submitReport() {
    if (!reportReason) return;

    setIsReporting(true);
    try {
      const response = await fetch(`/api/gallery/${post.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ?? "Failed to submit report"
        );
      }

      toast.success("Report submitted. Thank you.");
      setReportOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to submit report"
      );
    } finally {
      setIsReporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-4">
      {/* Back to gallery link */}
      <Link
        href="/gallery"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to Gallery
      </Link>

      {/* Creator info */}
      <div className="mb-4 flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarImage src={post.creator.avatarUrl ?? undefined} />
          <AvatarFallback>
            {post.creator.displayName?.charAt(0).toUpperCase() ?? "?"}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="font-medium">
            {post.creator.displayName ?? "Anonymous"}
          </p>
          <p className="text-xs text-muted-foreground">{formattedDate}</p>
        </div>
      </div>

      {/* Image */}
      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-muted">
        <Image
          src={post.imageUrl}
          alt={`NFT face filter photo by ${post.creator.displayName ?? "Anonymous"}`}
          fill
          className="object-cover"
          sizes="(max-width: 640px) 100vw, 672px"
          priority
        />
      </div>

      {/* Actions */}
      <div className="mt-4 flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          onClick={() => setShareOpen(true)}
        >
          <ShareIcon className="mr-2 h-4 w-4" />
          Share
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-red-400"
          onClick={() => {
            setReportReason("");
            setReportOpen(true);
          }}
        >
          <FlagIcon className="h-4 w-4" />
          <span className="sr-only">Report</span>
        </Button>
      </div>

      {/* NFTs used */}
      <div className="mt-4">
        <p className="mb-2 text-sm font-medium text-muted-foreground">
          NFTs used
        </p>
        <div className="flex flex-wrap gap-2">
          {post.nftsUsed.map((nft, idx) => (
            <a
              key={`${nft.contractAddress}-${nft.tokenId}-${idx}`}
              href={getCollectionUrl(nft.chain, nft.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Badge
                variant="secondary"
                className={`cursor-pointer transition-opacity hover:opacity-80 ${getChainColor(nft.chain)}`}
              >
                <span className="mr-1 capitalize">{nft.chain}</span>
                {nft.collection || nft.name}
              </Badge>
            </a>
          ))}
        </div>
      </div>

      {/* Post details */}
      <div className="mt-4 rounded-lg bg-card p-3 text-sm text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">
            {post.faceCount}
          </span>{" "}
          {post.faceCount === 1 ? "face" : "faces"} detected ·{" "}
          <span className="capitalize">
            {post.overlayMode.replace("_", " ")}
          </span>{" "}
          mode
        </p>
      </div>

      {/* Share sheet */}
      <ShareSheet
        post={post}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />

      {/* Report dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Report Post</DialogTitle>
            <DialogDescription>
              Help us keep the gallery safe. Select a reason for reporting this post.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2 py-2">
            {REPORT_REASONS.map((reason) => (
              <Button
                key={reason}
                variant={reportReason === reason ? "default" : "outline"}
                size="sm"
                className="justify-start"
                onClick={() => setReportReason(reason)}
              >
                {reason}
              </Button>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setReportOpen(false)}
              disabled={isReporting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={submitReport}
              disabled={!reportReason || isReporting}
            >
              {isReporting ? "Submitting..." : "Submit Report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Inline SVG Icons ────────────────────────────────────────────

function ArrowLeftIcon({ className }: { className?: string }) {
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
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function ShareIcon({ className }: { className?: string }) {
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
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function FlagIcon({ className }: { className?: string }) {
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
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}
```

- [ ] **Step 3: Create the dynamic OG image generator**

Create `src/app/gallery/[id]/opengraph-image.tsx`:

```tsx
import { ImageResponse } from "next/og";
import { db } from "@/lib/db";
import { galleryPosts, users } from "@/lib/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import type { GalleryPostNftInfo } from "@/types";

export const runtime = "edge";
export const alt = "NFT Face Filter Gallery Post";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Fetch post data
  const results = await db
    .select({
      id: galleryPosts.id,
      imageUrl: galleryPosts.imageUrl,
      nftsUsed: galleryPosts.nftsUsed,
      creatorDisplayName: users.displayName,
    })
    .from(galleryPosts)
    .innerJoin(users, eq(galleryPosts.userId, users.id))
    .where(
      and(
        eq(galleryPosts.id, id),
        isNull(galleryPosts.deletedAt)
      )
    )
    .limit(1);

  if (results.length === 0) {
    // Return a fallback OG image for missing posts
    return new ImageResponse(
      (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            background: "linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 100%)",
            color: "#ffffff",
            fontSize: 48,
            fontWeight: 700,
          }}
        >
          NFT Face Filter
        </div>
      ),
      { ...size }
    );
  }

  const post = results[0];
  const nftsUsed = JSON.parse(post.nftsUsed) as GalleryPostNftInfo[];
  const creatorName = post.creatorDisplayName ?? "Anonymous";
  const nftNames = nftsUsed
    .map((n) => n.collection || n.name)
    .slice(0, 3)
    .join(", ");

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 100%)",
        }}
      >
        {/* Left: post image */}
        <div
          style={{
            display: "flex",
            width: "50%",
            height: "100%",
            alignItems: "center",
            justifyContent: "center",
            padding: 32,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.imageUrl}
            alt=""
            width={500}
            height={500}
            style={{
              width: 500,
              height: 500,
              objectFit: "cover",
              borderRadius: 24,
              border: "3px solid rgba(255, 255, 255, 0.1)",
            }}
          />
        </div>

        {/* Right: info */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: "50%",
            height: "100%",
            padding: "40px 40px 40px 0",
            color: "#ffffff",
          }}
        >
          {/* App name */}
          <div
            style={{
              display: "flex",
              fontSize: 20,
              color: "#8b8bff",
              fontWeight: 600,
              marginBottom: 16,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            NFT Face Filter
          </div>

          {/* Creator name */}
          <div
            style={{
              display: "flex",
              fontSize: 40,
              fontWeight: 700,
              lineHeight: 1.2,
              marginBottom: 12,
            }}
          >
            by {creatorName}
          </div>

          {/* NFTs used */}
          {nftNames && (
            <div
              style={{
                display: "flex",
                fontSize: 22,
                color: "#a0a0b0",
                lineHeight: 1.4,
              }}
            >
              using {nftNames}
              {nftsUsed.length > 3 ? ` +${nftsUsed.length - 3} more` : ""}
            </div>
          )}
        </div>
      </div>
    ),
    { ...size }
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
git add src/app/gallery/\[id\]/
git commit -m "feat(gallery): add individual post page with OG meta and dynamic OG image"
```

---

### Task 11: Build the Admin Moderation Panel

**Files:**
- Create: `src/app/admin/page.tsx`

- [ ] **Step 1: Create the admin panel page**

Create `src/app/admin/page.tsx`:

```tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { ReportData, ReportAction } from "@/types";

interface AdminReportsResponse {
  reports: ReportData[];
  pagination: {
    page: number;
    perPage: number;
    totalCount: number;
    totalPages: number;
  };
}

type StatusFilter = "pending" | "resolved" | "all";

export default function AdminPage() {
  const { data: session, status: authStatus } = useSession();
  const [reports, setReports] = useState<ReportData[]>([]);
  const [pagination, setPagination] = useState<
    AdminReportsResponse["pagination"] | null
  >(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Action dialog state
  const [actionReport, setActionReport] = useState<ReportData | null>(null);
  const [actionOpen, setActionOpen] = useState(false);
  const [isActioning, setIsActioning] = useState(false);

  /**
   * Fetch reports from the admin API.
   */
  const fetchReports = useCallback(
    async (page: number, status: StatusFilter) => {
      setIsLoading(true);
      setError(null);

      try {
        const url = new URL("/api/admin/reports", window.location.origin);
        url.searchParams.set("status", status);
        url.searchParams.set("page", page.toString());

        const response = await fetch(url.toString());

        if (response.status === 401) {
          setError("Please sign in to access the admin panel.");
          return;
        }

        if (response.status === 403) {
          setError("You do not have admin access.");
          return;
        }

        if (!response.ok) {
          throw new Error("Failed to fetch reports");
        }

        const data = (await response.json()) as AdminReportsResponse;
        setReports(data.reports);
        setPagination(data.pagination);
      } catch {
        setError("Failed to load reports. Please try again.");
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (authStatus === "authenticated") {
      fetchReports(currentPage, statusFilter);
    }
  }, [authStatus, currentPage, statusFilter, fetchReports]);

  /**
   * Resolve a report with the given action.
   */
  async function handleAction(action: ReportAction) {
    if (!actionReport) return;

    setIsActioning(true);
    try {
      const response = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: actionReport.id,
          action,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ?? "Failed to resolve report"
        );
      }

      toast.success(`Report resolved: ${action.replace("_", " ")}`);
      setActionOpen(false);
      setActionReport(null);

      // Refresh the list
      fetchReports(currentPage, statusFilter);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to resolve report"
      );
    } finally {
      setIsActioning(false);
    }
  }

  // Auth loading state
  if (authStatus === "loading") {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  // Not signed in
  if (authStatus !== "authenticated") {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4 text-center">
        <p className="text-lg font-medium">Sign in required</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Please sign in to access the admin panel.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-4">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Admin Panel</h1>
        <p className="text-sm text-muted-foreground">
          Review and moderate flagged gallery content
        </p>
      </div>

      {/* Filter tabs */}
      <div className="mb-4 flex gap-2">
        {(["pending", "resolved", "all"] as StatusFilter[]).map((filter) => (
          <Button
            key={filter}
            variant={statusFilter === filter ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setStatusFilter(filter);
              setCurrentPage(1);
            }}
          >
            <span className="capitalize">{filter}</span>
            {filter === "pending" && pagination && (
              <Badge
                variant="secondary"
                className="ml-1.5 h-5 min-w-5 px-1 text-xs"
              >
                {pagination.totalCount}
              </Badge>
            )}
          </Button>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-lg bg-red-500/10 p-4 text-center text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Loading state */}
      {isLoading && !error && (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && reports.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-lg font-medium">No reports</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {statusFilter === "pending"
              ? "No pending reports to review. The gallery is clean!"
              : "No reports found for this filter."}
          </p>
        </div>
      )}

      {/* Reports list */}
      {!isLoading && !error && reports.length > 0 && (
        <div className="flex flex-col gap-4">
          {reports.map((report) => (
            <Card key={report.id} className="overflow-hidden border-border bg-card">
              <div className="flex gap-4 p-4">
                {/* Post image thumbnail */}
                {report.post && (
                  <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
                    <Image
                      src={report.post.imageUrl}
                      alt="Reported post"
                      fill
                      className="object-cover"
                      sizes="96px"
                    />
                  </div>
                )}

                {/* Report details */}
                <div className="flex flex-1 flex-col gap-1">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-medium">
                        Post by{" "}
                        {report.post?.creatorDisplayName ?? "Unknown"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Reported{" "}
                        {new Date(report.createdAt).toLocaleDateString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          }
                        )}
                      </p>
                    </div>

                    {report.resolved ? (
                      <Badge variant="secondary" className="text-xs">
                        {report.resolvedAction?.replace("_", " ") ??
                          "Resolved"}
                      </Badge>
                    ) : (
                      <Badge
                        variant="destructive"
                        className="text-xs"
                      >
                        Pending
                      </Badge>
                    )}
                  </div>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Reason: {report.reason}
                  </p>

                  {/* Action buttons for pending reports */}
                  {!report.resolved && (
                    <div className="mt-2 flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActionReport(report);
                          setActionOpen(true);
                        }}
                      >
                        Take Action
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs"
                        asChild
                      >
                        <a
                          href={`/gallery/${report.postId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View Post
                        </a>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {currentPage} of {pagination.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage >= pagination.totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Action dialog */}
      <Dialog open={actionOpen} onOpenChange={setActionOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Moderate Report</DialogTitle>
            <DialogDescription>
              Choose an action for this reported post.
            </DialogDescription>
          </DialogHeader>

          {actionReport && (
            <div className="space-y-2 py-2">
              <p className="text-sm">
                <span className="font-medium">Reason:</span>{" "}
                {actionReport.reason}
              </p>
              <p className="text-xs text-muted-foreground">
                Post by {actionReport.post?.creatorDisplayName ?? "Unknown"}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Button
              variant="outline"
              className="justify-start"
              disabled={isActioning}
              onClick={() => handleAction("dismiss")}
            >
              <CheckIcon className="mr-2 h-4 w-4 text-green-400" />
              Dismiss — Post is fine, no action needed
            </Button>
            <Button
              variant="outline"
              className="justify-start"
              disabled={isActioning}
              onClick={() => handleAction("hide_post")}
            >
              <EyeOffIcon className="mr-2 h-4 w-4 text-yellow-400" />
              Hide Post — Remove from public feed
            </Button>
            <Button
              variant="outline"
              className="justify-start text-red-400 hover:text-red-400"
              disabled={isActioning}
              onClick={() => handleAction("delete_post")}
            >
              <TrashIcon className="mr-2 h-4 w-4" />
              Delete Post — Permanently remove
            </Button>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setActionOpen(false)}
              disabled={isActioning}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Inline SVG Icons ────────────────────────────────────────────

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
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function EyeOffIcon({ className }: { className?: string }) {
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
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
    </svg>
  );
}

function TrashIcon({ className }: { className?: string }) {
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
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the admin page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/admin/page.tsx
git commit -m "feat(gallery): add admin moderation panel for reviewing flagged content"
```

---

### Task 12: Integrate Post-to-Gallery Button in Result View and Final Verification

**Files:**
- Modify: `src/components/pipeline/result-view.tsx` (if it exists from Plan 6)

- [ ] **Step 1: Add the "Post to Gallery" button to the result view**

Open `src/components/pipeline/result-view.tsx` (created in Plan 6). Import and integrate the `PostToGalleryDialog`. Add the following at the top of the file alongside existing imports:

```tsx
import { useState } from "react";
import { PostToGalleryDialog } from "@/components/gallery/post-to-gallery-dialog";
```

Inside the component's return JSX, add a "Post to Gallery" button alongside the existing download/share buttons. Add this button after the existing action buttons:

```tsx
{/* Post to Gallery button */}
<Button
  variant="outline"
  className="flex-1"
  onClick={() => setShowPostDialog(true)}
>
  <GalleryIcon className="mr-2 h-4 w-4" />
  Post to Gallery
</Button>
```

Add the dialog component at the end of the component's JSX (before the closing fragment or wrapper):

```tsx
<PostToGalleryDialog
  open={showPostDialog}
  onOpenChange={setShowPostDialog}
  imageDataUrl={renderedImageUrl}
  nftsUsed={nftsUsedInfo}
  overlayMode={currentOverlayMode}
  faceCount={detectedFaceCount}
  isPremium={isPremium}
  onPostSuccess={(post) => {
    // Optionally navigate to the new post
    window.location.href = `/gallery/${post.id}`;
  }}
/>
```

Add the state variable inside the component:

```tsx
const [showPostDialog, setShowPostDialog] = useState(false);
```

Add the GalleryIcon inline SVG:

```tsx
function GalleryIcon({ className }: { className?: string }) {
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
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}
```

If `src/components/pipeline/result-view.tsx` does not exist yet (Plan 6 has not been implemented), skip this step. The `PostToGalleryDialog` component is ready to be wired in once Plan 6 is complete.

- [ ] **Step 2: Run the full type check**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors across the entire project.

- [ ] **Step 3: Run the linter**

Run:
```bash
npm run lint
```

Expected: No lint errors (or only pre-existing warnings).

- [ ] **Step 4: Run a production build**

Run:
```bash
npm run build
```

Expected: Build succeeds. All gallery pages, API routes, and components compile correctly.

- [ ] **Step 5: Manual smoke test**

Run:
```bash
npm run dev
```

Verify the following in the browser:

1. `/gallery` — renders the gallery feed page (shows empty state or posts if any exist)
2. `/gallery/[any-uuid]` — shows a 404 page for non-existent posts
3. `/admin` — renders the admin panel (shows auth required or admin access error depending on session)
4. No console errors on any page

- [ ] **Step 6: Commit any fixes**

```bash
git add -A
git commit -m "feat(gallery): integrate post-to-gallery button and fix build issues"
```

Only commit if there were actual fixes needed. Skip if everything passed clean.

- [ ] **Step 7: Final commit summary**

All files created in this plan:

| File | Purpose |
|---|---|
| `src/types/index.ts` | Gallery types added (GalleryPostData, ReportData, etc.) |
| `src/lib/db/schema.ts` | `deletedAt` on galleryPosts, `resolvedAction` on reports |
| `src/lib/watermark.ts` | Canvas-based watermark utility |
| `src/app/api/gallery/route.ts` | GET (paginated list) + POST (create post with Vercel Blob) |
| `src/app/api/gallery/[id]/route.ts` | GET individual post |
| `src/app/api/gallery/[id]/report/route.ts` | POST report with auto-flag threshold |
| `src/app/api/admin/reports/route.ts` | GET/PATCH admin reports with moderation actions |
| `src/components/gallery/post-card.tsx` | Gallery post card with NFT badges and chain links |
| `src/components/gallery/share-sheet.tsx` | Share sheet with download, copy link, Twitter, Telegram, Web Share API |
| `src/components/gallery/post-to-gallery-dialog.tsx` | Pre-post dialog with watermark preview |
| `src/app/gallery/page.tsx` | Full gallery feed with infinite scroll |
| `src/app/gallery/[id]/page.tsx` | Individual post page with OG meta tags |
| `src/app/gallery/[id]/client.tsx` | Client component for individual post interactions |
| `src/app/gallery/[id]/opengraph-image.tsx` | Dynamic OG image for social embeds |
| `src/app/admin/page.tsx` | Admin moderation panel |
