"use client";

import { useState, useCallback, useRef } from "react";
import type { FaceDetection, FaceAssignment, RenderResponse } from "@/types";

export type PipelineStage =
  | "idle"
  | "preparing"
  | "uploading"
  | "processing"
  | "downloading"
  | "complete"
  | "error";

export interface PipelineState {
  stage: PipelineStage;
  progress: number;          // 0-100
  message: string;
  result: RenderResponse | null;
  error: string | null;
}

const STAGE_MESSAGES: Record<PipelineStage, string> = {
  idle: "",
  preparing: "Preparing image data...",
  uploading: "Uploading to server...",
  processing: "Rendering NFT overlays...",
  downloading: "Downloading result...",
  complete: "Done!",
  error: "Something went wrong",
};

const STAGE_PROGRESS: Record<PipelineStage, number> = {
  idle: 0,
  preparing: 10,
  uploading: 30,
  processing: 60,
  downloading: 85,
  complete: 100,
  error: 0,
};

/**
 * Converts a base64 data URL to a Blob suitable for upload.
 */
function dataUrlToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(",");
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(data);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
}

/**
 * Build a FormData payload from the photo and assignments.
 * The API expects:
 *   - "photo": the image file
 *   - "faces": JSON string of FaceDetection[]
 *   - "assignments": JSON string of serialized assignments
 */
function buildFormData(
  photoBase64: string,
  faces: FaceDetection[],
  assignments: FaceAssignment[]
): FormData {
  const formData = new FormData();

  // Convert base64 photo to Blob
  const photoBlob = dataUrlToBlob(photoBase64);
  formData.append("photo", photoBlob, "capture.jpg");

  // Serialize face detections
  formData.append("faces", JSON.stringify(faces));

  // Serialize assignments (with just the NFT image URLs, not full objects)
  const serializedAssignments = assignments.map((a) => ({
    faceIndex: a.faceIndex,
    overlayMode: a.overlayMode,
    nftImageUrl: a.nft?.preparedImageUrl || a.nft?.imageUrl || null,
    nftId: a.nft?.id || null,
    nftName: a.nft?.name || null,
  }));
  formData.append("assignments", JSON.stringify(serializedAssignments));

  return formData;
}

export function useRenderPipeline() {
  const [state, setState] = useState<PipelineState>({
    stage: "idle",
    progress: 0,
    message: "",
    result: null,
    error: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const setStage = useCallback((stage: PipelineStage, extra?: Partial<PipelineState>) => {
    setState((prev) => ({
      ...prev,
      stage,
      progress: STAGE_PROGRESS[stage],
      message: STAGE_MESSAGES[stage],
      ...extra,
    }));
  }, []);

  /**
   * Start the render pipeline.
   * Returns the RenderResponse on success, or null on failure.
   */
  const startRender = useCallback(
    async (
      photoBase64: string,
      faces: FaceDetection[],
      assignments: FaceAssignment[]
    ): Promise<RenderResponse | null> => {
      // Cancel any in-flight request
      abortControllerRef.current?.abort();
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        // Stage 1: Prepare
        setStage("preparing");
        const formData = buildFormData(photoBase64, faces, assignments);

        // Stage 2: Upload
        setStage("uploading");

        const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
        const response = await fetch(`${apiBaseUrl}/render`, {
          method: "POST",
          body: formData,
          signal: abortController.signal,
        });

        if (!response.ok) {
          const errorBody = await response.text().catch(() => "Unknown error");

          if (response.status === 429) {
            throw new Error("Daily render limit reached. Upgrade to Premium for unlimited renders.");
          }
          if (response.status === 413) {
            throw new Error("Image too large. Try a lower resolution.");
          }
          throw new Error(`Render failed (${response.status}): ${errorBody}`);
        }

        // Stage 3: Processing (the server is compositing)
        setStage("processing");

        // Simulate progress while waiting for the response body
        const progressInterval = setInterval(() => {
          setState((prev) => {
            if (prev.stage === "processing" && prev.progress < 80) {
              return { ...prev, progress: prev.progress + 2 };
            }
            return prev;
          });
        }, 500);

        const result: RenderResponse = await response.json();
        clearInterval(progressInterval);

        // Stage 4: Downloading the rendered image (pre-cache it)
        setStage("downloading");

        // Pre-load the result image into the browser cache
        await new Promise<void>((resolve) => {
          const img = new window.Image();
          img.onload = () => resolve();
          img.onerror = () => resolve(); // Don't fail if pre-cache fails
          img.src = result.imageUrl;
        });

        // Stage 5: Complete
        setStage("complete", { result });

        return result;
      } catch (err) {
        if (abortController.signal.aborted) {
          setStage("idle");
          return null;
        }

        const message = err instanceof Error ? err.message : "An unexpected error occurred";
        setStage("error", { error: message });
        return null;
      }
    },
    [setStage]
  );

  /**
   * Cancel an in-flight render request.
   */
  const cancelRender = useCallback(() => {
    abortControllerRef.current?.abort();
    setStage("idle", { result: null, error: null });
  }, [setStage]);

  /**
   * Reset the pipeline to idle (e.g., to start a new photo session).
   */
  const reset = useCallback(() => {
    abortControllerRef.current?.abort();
    setState({
      stage: "idle",
      progress: 0,
      message: "",
      result: null,
      error: null,
    });
  }, []);

  /**
   * Retry the last failed render.
   * Requires caller to pass the same parameters again.
   */
  const retry = useCallback(
    (
      photoBase64: string,
      faces: FaceDetection[],
      assignments: FaceAssignment[]
    ) => {
      return startRender(photoBase64, faces, assignments);
    },
    [startRender]
  );

  return {
    ...state,
    startRender,
    cancelRender,
    reset,
    retry,
    isActive: state.stage !== "idle" && state.stage !== "complete" && state.stage !== "error",
  };
}
