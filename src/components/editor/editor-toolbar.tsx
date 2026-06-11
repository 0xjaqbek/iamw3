"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { useNftEditorStore, type EditorTool } from "@/hooks/use-nft-editor";

interface ToolDefinition {
  id: EditorTool;
  label: string;
  icon: React.ReactNode;
  premium: boolean;
}

const TOOLS: ToolDefinition[] = [
  { id: "background-removal", label: "BG Remove", premium: false, icon: <WandIcon /> },
  { id: "resize", label: "Resize", premium: false, icon: <MaximizeIcon /> },
  { id: "rotate", label: "Rotate", premium: false, icon: <RotateIcon /> },
  { id: "flip", label: "Flip", premium: false, icon: <FlipIcon /> },
  { id: "opacity", label: "Opacity", premium: false, icon: <OpacityIcon /> },
  { id: "border", label: "Border", premium: false, icon: <BorderIcon /> },
  { id: "filters", label: "Filters", premium: true, icon: <PaletteIcon /> },
  { id: "crop-shape", label: "Crop", premium: true, icon: <CropIcon /> },
  { id: "accessories", label: "Stickers", premium: true, icon: <StickerIcon /> },
  { id: "brightness", label: "Adjust", premium: true, icon: <SunIcon /> },
  { id: "erase", label: "Erase", premium: true, icon: <EraserIcon /> },
];

interface EditorToolbarProps {
  isPremium: boolean;
  onPremiumPrompt: () => void;
  className?: string;
}

export function EditorToolbar({ isPremium, onPremiumPrompt, className }: EditorToolbarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { activeTool, setActiveTool } = useNftEditorStore();

  const handleToolClick = (tool: ToolDefinition) => {
    if (tool.premium && !isPremium) {
      onPremiumPrompt();
      return;
    }
    setActiveTool(activeTool === tool.id ? null : tool.id);
  };

  return (
    <div className={cn("border-t border-border bg-background", className)}>
      <div
        ref={scrollRef}
        className="flex gap-1 overflow-x-auto px-2 py-2 scrollbar-none"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {TOOLS.map((tool) => {
          const isActive = activeTool === tool.id;
          const isLocked = tool.premium && !isPremium;

          return (
            <button
              key={tool.id}
              onClick={() => handleToolClick(tool)}
              className={cn(
                "relative flex min-w-[60px] flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : isLocked
                    ? "text-muted-foreground/50"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <div className="relative">
                <div className="h-5 w-5">{tool.icon}</div>
                {isLocked && (
                  <div className="absolute -right-1.5 -top-1.5">
                    <LockIcon />
                  </div>
                )}
              </div>
              <span className="whitespace-nowrap">{tool.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Inline SVG Icons ────────────────────────────────────────

function WandIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="m15 4-1 1 4 4 1-1a2.83 2.83 0 1 0-4-4Z" />
      <path d="m14 5-9 9v4h4l9-9" />
    </svg>
  );
}

function MaximizeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" />
    </svg>
  );
}

function RotateIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" />
    </svg>
  );
}

function FlipIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M8 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h3" /><path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <path d="M12 20v2" /><path d="M12 14v2" /><path d="M12 8v2" /><path d="M12 2v2" />
    </svg>
  );
}

function OpacityIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="12" cy="12" r="10" /><path d="M12 2a10 10 0 0 1 0 20" fill="currentColor" opacity="0.3" />
    </svg>
  );
}

function BorderIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <rect x="3" y="3" width="18" height="18" rx="2" /><rect x="6" y="6" width="12" height="12" rx="1" strokeDasharray="3 3" />
    </svg>
  );
}

function PaletteIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" /><circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" /><circle cx="6.5" cy="12.5" r="0.5" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </svg>
  );
}

function CropIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" />
    </svg>
  );
}

function StickerIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" /><path d="M14 3v4a2 2 0 0 0 2 2h4" />
      <path d="M8 13h0" /><path d="M16 13h0" /><path d="M10 16s0.8 1 2 1c1.2 0 2-1 2-1" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
      <path d="M22 21H7" /><path d="m5 11 9 9" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="h-3 w-3 text-amber-500">
      <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V6H3.5A1.5 1.5 0 0 0 2 7.5v6A1.5 1.5 0 0 0 3.5 15h9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 12.5 6h-1V4.5A3.5 3.5 0 0 0 8 1zm2 5H6V4.5a2 2 0 1 1 4 0V6z" />
    </svg>
  );
}
