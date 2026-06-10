"use client";

import { CameraView } from "@/components/camera/camera-view";

export default function CameraPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col justify-center">
      <CameraView />
    </div>
  );
}
