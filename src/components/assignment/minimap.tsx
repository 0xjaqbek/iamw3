"use client";

import { useRef, useEffect, useCallback } from "react";
import type { FaceDetection, FaceAssignment } from "@/types";

interface MinimapProps {
  photoSrc: string;
  faces: FaceDetection[];
  assignments: FaceAssignment[];
  width?: number;
  height?: number;
  className?: string;
}

// Cache loaded images to avoid re-fetching on each render
const imageCache = new Map<string, HTMLImageElement>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached && cached.complete) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

export function Minimap({
  photoSrc,
  faces,
  assignments,
  width = 200,
  height = 260,
  className,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Load the background photo
    let photo: HTMLImageElement;
    try {
      photo = await loadImage(photoSrc);
    } catch {
      return;
    }

    // Calculate scale to fit photo in canvas
    const scaleX = width / photo.naturalWidth;
    const scaleY = height / photo.naturalHeight;
    const scale = Math.min(scaleX, scaleY);

    const drawW = photo.naturalWidth * scale;
    const drawH = photo.naturalHeight * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    // Clear and draw photo
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(photo, offsetX, offsetY, drawW, drawH);

    // Draw face bounding boxes and NFT thumbnails
    for (const face of faces) {
      const fx = offsetX + face.x * scale;
      const fy = offsetY + face.y * scale;
      const fw = face.width * scale;
      const fh = face.height * scale;

      // Find assignment for this face
      const assignment = assignments.find((a) => a.faceIndex === face.index);

      if (assignment?.nft) {
        // Draw NFT thumbnail over the face
        try {
          const nftImageUrl = assignment.nft.preparedImageUrl || assignment.nft.imageUrl;
          const nftImg = await loadImage(nftImageUrl);
          ctx.globalAlpha = 0.85;
          ctx.drawImage(nftImg, fx, fy, fw, fh);
          ctx.globalAlpha = 1.0;
        } catch {
          // If NFT image fails to load, draw a colored box
          ctx.fillStyle = "rgba(99, 102, 241, 0.5)";
          ctx.fillRect(fx, fy, fw, fh);
        }

        // Green border for assigned faces
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2;
        ctx.strokeRect(fx, fy, fw, fh);
      } else {
        // Dashed border for unassigned faces
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(fx, fy, fw, fh);
        ctx.setLineDash([]);
      }

      // Draw face label
      ctx.fillStyle = assignment?.nft ? "#22c55e" : "#f59e0b";
      ctx.font = `bold ${Math.max(9, 10 * scale)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(face.label, fx + fw / 2, fy - 3);
    }
  }, [photoSrc, faces, assignments, width, height]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`rounded-xl border border-border ${className ?? ""}`}
    />
  );
}
