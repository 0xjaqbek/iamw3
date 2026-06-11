"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { RenderResponse } from "@/types";

interface ResultViewProps {
  result: RenderResponse;
  onNewPhoto: () => void;
  onPostToGallery?: () => void;
}

export function ResultView({ result, onNewPhoto, onPostToGallery }: ResultViewProps) {
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const canShare = typeof navigator !== "undefined" && !!navigator.share;

  /**
   * Download the rendered image to the device.
   */
  const handleDownload = useCallback(async () => {
    setDownloading(true);
    try {
      const response = await fetch(result.imageUrl);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nft-face-filter-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Image downloaded!");
    } catch {
      toast.error("Failed to download image. Try again.");
    } finally {
      setDownloading(false);
    }
  }, [result.imageUrl]);

  /**
   * Share via Web Share API (native share sheet on mobile).
   */
  const handleShare = useCallback(async () => {
    setSharing(true);
    try {
      const response = await fetch(result.imageUrl);
      const blob = await response.blob();
      const file = new File([blob], "nft-face-filter.png", { type: blob.type });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "NFT Face Filter",
          text: "Check out my NFT face filter photo!",
          files: [file],
        });
        toast.success("Shared!");
      } else {
        // Fallback: share URL only
        await navigator.share({
          title: "NFT Face Filter",
          text: "Check out my NFT face filter photo!",
          url: result.imageUrl,
        });
        toast.success("Shared!");
      }
    } catch (err) {
      // User cancelled the share — not an error
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      toast.error("Failed to share. Try downloading instead.");
    } finally {
      setSharing(false);
    }
  }, [result.imageUrl]);

  /**
   * Share to Twitter/X with pre-filled text.
   */
  const handleShareToX = useCallback(() => {
    const text = encodeURIComponent("Check out my NFT face filter photo! Made with @nftfacefilter");
    const url = encodeURIComponent(result.imageUrl);
    window.open(
      `https://x.com/intent/tweet?text=${text}&url=${url}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, [result.imageUrl]);

  /**
   * Share to Telegram.
   */
  const handleShareToTelegram = useCallback(() => {
    const url = encodeURIComponent(result.imageUrl);
    const text = encodeURIComponent("Check out my NFT face filter photo!");
    window.open(
      `https://t.me/share/url?url=${url}&text=${text}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, [result.imageUrl]);

  /**
   * Copy image URL to clipboard.
   */
  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(result.imageUrl);
      toast.success("Link copied to clipboard!");
    } catch {
      toast.error("Failed to copy link.");
    }
  }, [result.imageUrl]);

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      {/* Result header */}
      <div className="flex items-center gap-2">
        <CheckCircleIcon className="h-5 w-5 text-green-500" />
        <h2 className="text-lg font-bold">Your NFT Photo</h2>
      </div>

      {/* Rendered image */}
      <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-border">
        <img
          src={result.imageUrl}
          alt="Rendered NFT face filter photo"
          className="h-auto w-full"
        />
      </div>

      {/* Primary actions */}
      <div className="flex w-full max-w-sm gap-3">
        <Button
          onClick={handleDownload}
          disabled={downloading}
          className="flex-1"
        >
          {downloading ? (
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
              Saving...
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <DownloadIcon className="h-4 w-4" />
              Download
            </span>
          )}
        </Button>

        {canShare && (
          <Button
            variant="outline"
            onClick={handleShare}
            disabled={sharing}
            className="flex-1"
          >
            {sharing ? (
              <span className="flex items-center gap-1.5">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-foreground border-t-transparent" />
                Sharing...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <ShareIcon className="h-4 w-4" />
                Share
              </span>
            )}
          </Button>
        )}
      </div>

      {/* Social share buttons */}
      <div className="flex w-full max-w-sm gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handleShareToX}
          className="flex-1 text-xs"
        >
          <XLogoIcon className="mr-1 h-3.5 w-3.5" />
          Post to X
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleShareToTelegram}
          className="flex-1 text-xs"
        >
          <TelegramIcon className="mr-1 h-3.5 w-3.5" />
          Telegram
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleCopyLink}
          className="flex-1 text-xs"
        >
          <LinkIcon className="mr-1 h-3.5 w-3.5" />
          Copy Link
        </Button>
      </div>

      {/* Post to gallery */}
      {onPostToGallery && (
        <Button
          variant="secondary"
          onClick={onPostToGallery}
          className="w-full max-w-sm"
        >
          <GalleryIcon className="mr-2 h-4 w-4" />
          Post to Gallery
        </Button>
      )}

      {/* New photo button */}
      <Button
        variant="ghost"
        onClick={onNewPhoto}
        className="w-full max-w-sm text-muted-foreground"
      >
        Take Another Photo
      </Button>
    </div>
  );
}

// --- Inline icons ---

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function XLogoIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

function LinkIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function GalleryIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}
