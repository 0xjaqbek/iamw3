"use client";

import { useCallback, useEffect, useRef } from "react";
import type { DetectedFace, NftItem, FaceAssignment } from "@/types";
import { useAppStore } from "@/stores/app-store";

interface FaceOverlayProps {
  faces: DetectedFace[];
  containerWidth: number;
  containerHeight: number;
  isMirrored: boolean;
  className?: string;
}

const FACE_COLORS = [
  "rgba(99, 102, 241, 0.9)",
  "rgba(236, 72, 153, 0.9)",
  "rgba(34, 197, 94, 0.9)",
  "rgba(251, 146, 60, 0.9)",
];

const FACE_FILL_COLORS = [
  "rgba(99, 102, 241, 0.1)",
  "rgba(236, 72, 153, 0.1)",
  "rgba(34, 197, 94, 0.1)",
  "rgba(251, 146, 60, 0.1)",
];

const nftImageCache = new Map<string, HTMLImageElement>();

function loadImage(url: string): Promise<HTMLImageElement> {
  if (nftImageCache.has(url)) {
    return Promise.resolve(nftImageCache.get(url)!);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      nftImageCache.set(url, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function FaceOverlay({
  faces,
  containerWidth,
  containerHeight,
  isMirrored,
  className,
}: FaceOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nftImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const faceAssignments = useAppStore((s) => s.faceAssignments);

  useEffect(() => {
    const loadAssignedImages = async () => {
      for (const assignment of faceAssignments) {
        if (assignment.nft?.imageUrl) {
          try {
            const img = await loadImage(assignment.nft.imageUrl);
            nftImagesRef.current.set(assignment.nft.imageUrl, img);
          } catch {
            // Failed to load NFT image
          }
        }
      }
    };
    loadAssignedImages();
  }, [faceAssignments]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = containerWidth * window.devicePixelRatio;
    canvas.height = containerHeight * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    ctx.clearRect(0, 0, containerWidth, containerHeight);

    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      const color = FACE_COLORS[i % FACE_COLORS.length];
      const fillColor = FACE_FILL_COLORS[i % FACE_FILL_COLORS.length];

      let x = face.boundingBox.x * containerWidth;
      const y = face.boundingBox.y * containerHeight;
      const w = face.boundingBox.width * containerWidth;
      const h = face.boundingBox.height * containerHeight;

      if (isMirrored) {
        x = containerWidth - x - w;
      }

      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, w, h);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.strokeRect(x, y, w, h);

      const bracketSize = Math.min(w, h) * 0.15;
      const bracketWidth = 3;
      ctx.strokeStyle = color;
      ctx.lineWidth = bracketWidth;

      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(x, y + bracketSize);
      ctx.lineTo(x, y);
      ctx.lineTo(x + bracketSize, y);
      ctx.stroke();

      // Top-right corner
      ctx.beginPath();
      ctx.moveTo(x + w - bracketSize, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + bracketSize);
      ctx.stroke();

      // Bottom-left corner
      ctx.beginPath();
      ctx.moveTo(x, y + h - bracketSize);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + bracketSize, y + h);
      ctx.stroke();

      // Bottom-right corner
      ctx.beginPath();
      ctx.moveTo(x + w - bracketSize, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w, y + h - bracketSize);
      ctx.stroke();

      // Face label
      ctx.font = "bold 11px sans-serif";
      ctx.textBaseline = "bottom";
      const labelText = face.label || `Face ${i + 1}`;
      const textMetrics = ctx.measureText(labelText);
      const labelPadX = 6;
      const labelPadY = 3;
      const labelW = textMetrics.width + labelPadX * 2;
      const labelH = 16 + labelPadY * 2;

      const labelX = x;
      const labelY = y - labelH;

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(labelX, labelY, labelW, labelH, 4);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.fillText(labelText, labelX + labelPadX, y - labelPadY);

      // NFT thumbnail if assigned
      const assignment = faceAssignments.find((a) => a.faceIndex === face.index);
      if (assignment?.nft?.imageUrl) {
        const nftImg = nftImagesRef.current.get(assignment.nft.imageUrl);
        if (nftImg) {
          const thumbnailSize = Math.min(w, h) * 0.85;
          const thumbX = x + (w - thumbnailSize) / 2;
          const thumbY = y + (h - thumbnailSize) / 2;

          ctx.globalAlpha = 0.85;
          ctx.drawImage(nftImg, thumbX, thumbY, thumbnailSize, thumbnailSize);
          ctx.globalAlpha = 1.0;
        }
      }
    }
  }, [faces, containerWidth, containerHeight, isMirrored, faceAssignments]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: containerWidth,
        height: containerHeight,
        pointerEvents: "none",
      }}
    />
  );
}
