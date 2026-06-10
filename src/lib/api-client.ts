/**
 * TypeScript client for calling the FastAPI processing backend.
 */

import type { OverlayMode, FaceDetection } from "@/types";

export interface RenderRequestBody {
  photoBase64: string;
  faces: FaceDetection[];
  assignments: {
    faceIndex: number;
    nftImageUrl: string;
    overlayMode: OverlayMode;
  }[];
  outputQuality?: number;
  outputFormat?: "jpeg" | "png";
}

export interface RenderResponseBody {
  imageBase64: string;
  width: number;
  height: number;
  facesProcessed: number;
  processingTimeMs: number;
}

export interface RemoveBackgroundRequestBody {
  imageBase64: string;
}

export interface RemoveBackgroundResponseBody {
  imageBase64: string;
  width: number;
  height: number;
}

export interface HealthResponseBody {
  status: "ok" | "degraded";
  version: string;
  services: Record<string, boolean>;
}

export interface ApiErrorBody {
  error: string;
  detail?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: ApiErrorBody,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const API_BASE = "/api";

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE}${path}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    let errorBody: ApiErrorBody | undefined;
    try {
      errorBody = await response.json();
    } catch {
      // Response body is not JSON
    }
    throw new ApiError(
      errorBody?.detail ?? errorBody?.error ?? `API error: ${response.status}`,
      response.status,
      errorBody,
    );
  }

  return response.json() as Promise<T>;
}

export async function renderPhoto(
  request: RenderRequestBody,
): Promise<RenderResponseBody> {
  return apiFetch<RenderResponseBody>("/render", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

export async function removeBackground(
  imageBase64: string,
): Promise<RemoveBackgroundResponseBody> {
  return apiFetch<RemoveBackgroundResponseBody>("/remove-background", {
    method: "POST",
    body: JSON.stringify({ imageBase64 }),
  });
}

export async function checkHealth(): Promise<HealthResponseBody> {
  return apiFetch<HealthResponseBody>("/health", {
    method: "GET",
  });
}

export function base64ToDataUri(
  base64: string,
  format: "jpeg" | "png" = "jpeg",
): string {
  return `data:image/${format};base64,${base64}`;
}

export function dataUriToBase64(dataUri: string): string {
  if (dataUri.startsWith("data:")) {
    const commaIndex = dataUri.indexOf(",");
    return commaIndex >= 0 ? dataUri.slice(commaIndex + 1) : dataUri;
  }
  return dataUri;
}
