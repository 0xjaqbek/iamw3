"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useAppStore } from "@/stores/app-store";
import { CameraView } from "@/components/camera/camera-view";
import { AssignmentPanel } from "@/components/assignment/assignment-panel";
import { RenderProgress } from "@/components/pipeline/render-progress";
import { ResultView } from "@/components/pipeline/result-view";
import { useRenderPipeline } from "@/hooks/use-render-pipeline";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { FaceAssignment, FaceDetection } from "@/types";

/**
 * Camera page — orchestrates the full flow:
 *   camera -> review -> assignment -> rendering -> result
 *
 * The camera/review steps are handled by CameraView (Plan 3).
 * Assignment, rendering, and result steps are added by Plan 6.
 */
export default function CameraPage() {
  const flowStep = useAppStore((s) => s.flowStep);
  const setFlowStep = useAppStore((s) => s.setFlowStep);
  const capturedPhoto = useAppStore((s) => s.capturedPhoto);
  const storeDetectedFaces = useAppStore((s) => s.detectedFaces);
  const capturedPhotoData = useAppStore((s) => s.capturedPhotoData);
  const adjustableFaceBoxes = useAppStore((s) => s.adjustableFaceBoxes);
  const faceAssignments = useAppStore((s) => s.faceAssignments);
  const renderResult = useAppStore((s) => s.renderResult);
  const setRenderResult = useAppStore((s) => s.setRenderResult);
  const resetSession = useAppStore((s) => s.resetSession);

  // Convert DetectedFace[] (Plan 3 format with normalized boundingBox) to
  // FaceDetection[] (Plan 6 format with pixel-based x/y/width/height).
  // Use adjustable face boxes (post-capture) when available, else detected faces.
  const pipelineFaces: FaceDetection[] = useMemo(() => {
    const photoW = capturedPhotoData?.width ?? 640;
    const photoH = capturedPhotoData?.height ?? 480;

    if (adjustableFaceBoxes.length > 0) {
      return adjustableFaceBoxes.map((box) => ({
        index: box.faceIndex,
        x: box.boundingBox.x * photoW,
        y: box.boundingBox.y * photoH,
        width: box.boundingBox.width * photoW,
        height: box.boundingBox.height * photoH,
        label: box.label,
      }));
    }

    return storeDetectedFaces.map((f) => ({
      index: f.index,
      x: f.boundingBox.x * photoW,
      y: f.boundingBox.y * photoH,
      width: f.boundingBox.width * photoW,
      height: f.boundingBox.height * photoH,
      label: f.label,
    }));
  }, [storeDetectedFaces, adjustableFaceBoxes, capturedPhotoData]);

  const pipeline = useRenderPipeline();

  // Sync pipeline result to store when complete
  useEffect(() => {
    if (pipeline.stage === "complete" && pipeline.result) {
      setRenderResult(pipeline.result);
      setFlowStep("result");
    }
  }, [pipeline.stage, pipeline.result, setRenderResult, setFlowStep]);

  // --- Handlers ---

  const handleRetake = useCallback(() => {
    pipeline.reset();
    resetSession();
  }, [pipeline, resetSession]);

  const handleConfirmAssignments = useCallback(
    async (assignments: FaceAssignment[]) => {
      if (!capturedPhoto) return;

      setFlowStep("rendering");
      await pipeline.startRender(capturedPhoto, pipelineFaces, assignments);
    },
    [capturedPhoto, pipelineFaces, setFlowStep, pipeline]
  );

  const handleRetry = useCallback(() => {
    if (!capturedPhoto) return;
    pipeline.retry(capturedPhoto, pipelineFaces, faceAssignments);
  }, [capturedPhoto, pipelineFaces, faceAssignments, pipeline]);

  const handleNewPhoto = useCallback(() => {
    pipeline.reset();
    resetSession();
  }, [pipeline, resetSession]);

  // --- Render by flow step ---

  // Camera and review steps are handled by CameraView
  if (flowStep === "camera" || flowStep === "review") {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col justify-center">
        <CameraView />
      </div>
    );
  }

  // Assignment step
  if (flowStep === "assignment" && capturedPhoto) {
    return (
      <div className="min-h-[calc(100vh-7.5rem)]">
        <AssignmentPanel
          photoSrc={capturedPhoto}
          faces={pipelineFaces}
          onConfirm={handleConfirmAssignments}
          onRetake={handleRetake}
        />
      </div>
    );
  }

  // Rendering step
  if (flowStep === "rendering") {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
        {pipeline.stage === "error" ? (
          <div className="flex flex-col items-center gap-4 p-8">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10">
              <ErrorIcon className="h-8 w-8 text-red-500" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold">Render Failed</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                {pipeline.error}
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleRetake}>
                Retake Photo
              </Button>
              <Button onClick={handleRetry}>
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <RenderProgress
            stage={pipeline.stage}
            progress={pipeline.progress}
            message={pipeline.message}
            onCancel={() => {
              pipeline.cancelRender();
              setFlowStep("assignment");
            }}
          />
        )}
      </div>
    );
  }

  // Result step
  if (flowStep === "result" && renderResult) {
    return (
      <div className="min-h-[calc(100vh-7.5rem)]">
        <ResultView
          result={renderResult}
          onNewPhoto={handleNewPhoto}
          onPostToGallery={() => {
            toast.info("Gallery posting coming soon!");
          }}
        />
      </div>
    );
  }

  // Fallback: go back to camera
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
      <Button onClick={handleNewPhoto}>Start Over</Button>
    </div>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
