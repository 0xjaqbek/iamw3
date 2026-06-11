"use client";

import { Button } from "@/components/ui/button";
import type { PipelineStage } from "@/hooks/use-render-pipeline";

interface RenderProgressProps {
  stage: PipelineStage;
  progress: number;
  message: string;
  onCancel: () => void;
}

const STAGE_ICONS: Partial<Record<PipelineStage, React.ReactNode>> = {
  preparing: <GearIcon className="h-8 w-8 animate-spin text-primary" />,
  uploading: <UploadIcon className="h-8 w-8 animate-bounce text-primary" />,
  processing: <SparklesIcon className="h-8 w-8 animate-pulse text-primary" />,
  downloading: <DownloadIcon className="h-8 w-8 animate-bounce text-primary" />,
};

const STAGE_TIPS: Partial<Record<PipelineStage, string>> = {
  preparing: "Packaging your photo and NFT selections...",
  uploading: "Sending to the rendering server...",
  processing: "Our AI is compositing your NFTs onto the detected faces. This usually takes 5-15 seconds.",
  downloading: "Almost there! Fetching your rendered image...",
};

export function RenderProgress({
  stage,
  progress,
  message,
  onCancel,
}: RenderProgressProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 p-8">
      {/* Stage icon */}
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-card">
        {STAGE_ICONS[stage] ?? <GearIcon className="h-8 w-8 animate-spin text-primary" />}
      </div>

      {/* Stage message */}
      <div className="text-center">
        <p className="text-base font-semibold">{message}</p>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          {STAGE_TIPS[stage] ?? ""}
        </p>
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-xs">
        <div className="h-2 overflow-hidden rounded-full bg-card">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
        <p className="mt-1.5 text-center text-xs text-muted-foreground">
          {Math.round(progress)}%
        </p>
      </div>

      {/* Cancel button */}
      <Button variant="ghost" size="sm" onClick={onCancel} className="text-muted-foreground">
        Cancel
      </Button>
    </div>
  );
}

// --- Inline icons ---

function GearIcon({ className }: { className?: string }) {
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
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function UploadIcon({ className }: { className?: string }) {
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
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function SparklesIcon({ className }: { className?: string }) {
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
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
      <path d="M5 3v4" />
      <path d="M19 17v4" />
      <path d="M3 5h4" />
      <path d="M17 19h4" />
    </svg>
  );
}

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
