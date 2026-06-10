"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/stores/app-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TimerDuration, PhotoResolution } from "@/types";

interface CameraControlsProps {
  onCapture: () => void;
  onSwitchCamera: () => void;
  hasMultipleCameras: boolean;
  isStreaming: boolean;
  faceCount: number;
}

const TIMER_OPTIONS: TimerDuration[] = [0, 3, 5, 10];
const RESOLUTION_OPTIONS: { value: PhotoResolution; label: string }[] = [
  { value: "standard", label: "1080p" },
  { value: "high", label: "4K" },
];

export function CameraControls({
  onCapture,
  onSwitchCamera,
  hasMultipleCameras,
  isStreaming,
  faceCount,
}: CameraControlsProps) {
  const cameraSettings = useAppStore((s) => s.cameraSettings);
  const toggleFlash = useAppStore((s) => s.toggleFlash);
  const toggleGrid = useAppStore((s) => s.toggleGrid);
  const setTimerDuration = useAppStore((s) => s.setTimerDuration);
  const setResolution = useAppStore((s) => s.setResolution);
  const countdownActive = useAppStore((s) => s.countdownActive);
  const countdownRemaining = useAppStore((s) => s.countdownRemaining);
  const setCountdownActive = useAppStore((s) => s.setCountdownActive);
  const setCountdownRemaining = useAppStore((s) => s.setCountdownRemaining);

  const [showTimerPicker, setShowTimerPicker] = useState(false);
  const [showResolutionPicker, setShowResolutionPicker] = useState(false);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, []);

  const handleShutter = useCallback(() => {
    if (!isStreaming || countdownActive) return;

    if (cameraSettings.timerDuration === 0) {
      onCapture();
      return;
    }

    setCountdownActive(true);
    setCountdownRemaining(cameraSettings.timerDuration);

    let remaining = cameraSettings.timerDuration;

    countdownIntervalRef.current = setInterval(() => {
      remaining -= 1;
      setCountdownRemaining(remaining);

      if (remaining <= 0) {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setCountdownActive(false);
        setCountdownRemaining(0);
        onCapture();
      }
    }, 1000);
  }, [
    isStreaming,
    countdownActive,
    cameraSettings.timerDuration,
    onCapture,
    setCountdownActive,
    setCountdownRemaining,
  ]);

  const handleCancelCountdown = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdownActive(false);
    setCountdownRemaining(0);
  }, [setCountdownActive, setCountdownRemaining]);

  return (
    <div className="flex flex-col gap-3">
      {/* Top toolbar */}
      <div className="flex items-center justify-between px-2">
        <button type="button" onClick={toggleFlash}
          className={cn("flex h-10 w-10 items-center justify-center rounded-full transition-colors",
            cameraSettings.flashEnabled ? "bg-yellow-500/20 text-yellow-400" : "bg-white/10 text-white/60"
          )} aria-label={cameraSettings.flashEnabled ? "Disable flash" : "Enable flash"}>
          <FlashIcon enabled={cameraSettings.flashEnabled} />
        </button>

        <div className="relative">
          <button type="button" onClick={() => { setShowTimerPicker(!showTimerPicker); setShowResolutionPicker(false); }}
            className={cn("flex h-10 items-center gap-1 rounded-full px-3 transition-colors",
              cameraSettings.timerDuration > 0 ? "bg-primary/20 text-primary" : "bg-white/10 text-white/60"
            )} aria-label="Set timer">
            <TimerIcon />
            {cameraSettings.timerDuration > 0 && (
              <span className="text-xs font-medium">{cameraSettings.timerDuration}s</span>
            )}
          </button>
          {showTimerPicker && (
            <div className="absolute top-12 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-xl bg-black/90 p-2 shadow-lg backdrop-blur">
              {TIMER_OPTIONS.map((duration) => (
                <button key={duration} type="button" onClick={() => { setTimerDuration(duration); setShowTimerPicker(false); }}
                  className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    cameraSettings.timerDuration === duration ? "bg-primary text-primary-foreground" : "text-white/70 hover:bg-white/10"
                  )}>
                  {duration === 0 ? "Off" : `${duration}s`}
                </button>
              ))}
            </div>
          )}
        </div>

        <button type="button" onClick={toggleGrid}
          className={cn("flex h-10 w-10 items-center justify-center rounded-full transition-colors",
            cameraSettings.gridEnabled ? "bg-primary/20 text-primary" : "bg-white/10 text-white/60"
          )} aria-label={cameraSettings.gridEnabled ? "Hide grid" : "Show grid"}>
          <GridIcon />
        </button>

        <div className="relative">
          <button type="button" onClick={() => { setShowResolutionPicker(!showResolutionPicker); setShowTimerPicker(false); }}
            className={cn("flex h-10 items-center gap-1 rounded-full px-3 transition-colors",
              cameraSettings.resolution === "high" ? "bg-primary/20 text-primary" : "bg-white/10 text-white/60"
            )} aria-label="Set resolution">
            <ResolutionIcon />
            <span className="text-xs font-medium">{cameraSettings.resolution === "high" ? "4K" : "HD"}</span>
          </button>
          {showResolutionPicker && (
            <div className="absolute top-12 right-0 z-10 flex gap-1 rounded-xl bg-black/90 p-2 shadow-lg backdrop-blur">
              {RESOLUTION_OPTIONS.map((opt) => (
                <button key={opt.value} type="button" onClick={() => { setResolution(opt.value); setShowResolutionPicker(false); }}
                  className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    cameraSettings.resolution === opt.value ? "bg-primary text-primary-foreground" : "text-white/70 hover:bg-white/10"
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {faceCount > 0 && (
        <div className="flex justify-center">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
            {faceCount} {faceCount === 1 ? "face" : "faces"} detected
          </span>
        </div>
      )}

      <div className="flex items-center justify-around px-4 py-2">
        {hasMultipleCameras ? (
          <button type="button" onClick={onSwitchCamera} disabled={!isStreaming || countdownActive}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-40"
            aria-label="Switch camera">
            <SwitchCameraIcon />
          </button>
        ) : (
          <div className="h-12 w-12" />
        )}

        {countdownActive ? (
          <button type="button" onClick={handleCancelCountdown}
            className="relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-red-400 bg-red-500/20 transition-colors hover:bg-red-500/30"
            aria-label="Cancel countdown">
            <span className="text-2xl font-bold text-red-400">{countdownRemaining}</span>
          </button>
        ) : (
          <button type="button" onClick={handleShutter} disabled={!isStreaming}
            className="relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/20 transition-all hover:bg-white/30 active:scale-90 disabled:opacity-40"
            aria-label="Take photo">
            <div className="h-16 w-16 rounded-full bg-white" />
          </button>
        )}

        <div className="h-12 w-12" />
      </div>
    </div>
  );
}

function FlashIcon({ enabled }: { enabled: boolean }) {
  if (enabled) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

function TimerIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
    </svg>
  );
}

function ResolutionIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <rect width="18" height="14" x="3" y="5" rx="2" />
      <path d="M7 15V9l4 3-4 3z" />
      <line x1="15" y1="9" x2="17" y2="9" />
      <line x1="15" y1="12" x2="17" y2="12" />
      <line x1="15" y1="15" x2="17" y2="15" />
    </svg>
  );
}

function SwitchCameraIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
      <path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
      <circle cx="12" cy="12" r="3" />
      <path d="m18 22-3-3 3-3" />
      <path d="m6 2 3 3-3 3" />
    </svg>
  );
}
