"""Face detection and landmark extraction using MediaPipe Face Mesh."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Optional

import cv2
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# Lazy-loaded MediaPipe face mesh
_face_mesh = None


@dataclass
class FaceLandmarks:
    """Extracted face landmarks and metadata for a single face."""

    index: int
    landmarks: np.ndarray  # Shape: (468, 2) - x, y in pixel coords
    bounding_box: tuple[int, int, int, int]  # x, y, width, height
    face_oval_indices: list[int] = field(default_factory=list)
    left_eye_indices: list[int] = field(default_factory=list)
    right_eye_indices: list[int] = field(default_factory=list)
    nose_tip_index: int = 1
    chin_index: int = 152
    forehead_index: int = 10

    @property
    def center(self) -> tuple[int, int]:
        """Center point of the face bounding box."""
        x, y, w, h = self.bounding_box
        return (x + w // 2, y + h // 2)

    @property
    def face_oval_points(self) -> np.ndarray:
        """Get the face oval contour points."""
        if self.face_oval_indices and len(self.landmarks) > 0:
            return self.landmarks[self.face_oval_indices]
        return np.array([])


# MediaPipe Face Mesh face oval landmark indices (36 points tracing the jawline
# and forehead outline).
FACE_OVAL_INDICES = [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
]

# Left eye contour indices
LEFT_EYE_INDICES = [
    33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246,
]

# Right eye contour indices
RIGHT_EYE_INDICES = [
    362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398,
]


def _get_face_mesh():
    """Get or create the MediaPipe Face Mesh instance (singleton, lazy-loaded)."""
    global _face_mesh
    if _face_mesh is None:
        import mediapipe as mp

        logger.info("Initializing MediaPipe Face Mesh...")
        _face_mesh = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=4,
            refine_landmarks=True,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        logger.info("MediaPipe Face Mesh initialized")
    return _face_mesh


def detect_faces(image: Image.Image) -> list[FaceLandmarks]:
    """Detect faces and extract 468 landmarks from an image."""
    face_mesh = _get_face_mesh()

    rgb_image = image.convert("RGB")
    img_array = np.array(rgb_image)
    h, w = img_array.shape[:2]

    results = face_mesh.process(img_array)

    if not results.multi_face_landmarks:
        logger.info("No faces detected by MediaPipe")
        return []

    face_landmarks_list = []

    for idx, face_lm in enumerate(results.multi_face_landmarks):
        if idx >= 4:
            break

        landmarks = np.array(
            [(lm.x * w, lm.y * h) for lm in face_lm.landmark],
            dtype=np.float32,
        )

        x_min = int(np.min(landmarks[:, 0]))
        y_min = int(np.min(landmarks[:, 1]))
        x_max = int(np.max(landmarks[:, 0]))
        y_max = int(np.max(landmarks[:, 1]))

        pad_x = int((x_max - x_min) * 0.05)
        pad_y = int((y_max - y_min) * 0.05)
        x_min = max(0, x_min - pad_x)
        y_min = max(0, y_min - pad_y)
        x_max = min(w, x_max + pad_x)
        y_max = min(h, y_max + pad_y)

        face_data = FaceLandmarks(
            index=idx,
            landmarks=landmarks,
            bounding_box=(x_min, y_min, x_max - x_min, y_max - y_min),
            face_oval_indices=FACE_OVAL_INDICES,
            left_eye_indices=LEFT_EYE_INDICES,
            right_eye_indices=RIGHT_EYE_INDICES,
        )
        face_landmarks_list.append(face_data)

    logger.info(f"Detected {len(face_landmarks_list)} face(s)")
    return face_landmarks_list


def get_face_mesh_triangulation() -> np.ndarray:
    """Get the Delaunay triangulation indices for the 468-point face mesh."""
    import mediapipe as mp

    connections = mp.solutions.face_mesh.FACEMESH_TESSELATION
    edge_map: dict[int, set[int]] = {}

    for connection in connections:
        a, b = connection
        edge_map.setdefault(a, set()).add(b)
        edge_map.setdefault(b, set()).add(a)

    visited_triangles: set[tuple[int, ...]] = set()
    for a in edge_map:
        for b in edge_map[a]:
            if b <= a:
                continue
            common = edge_map[a] & edge_map[b]
            for c in common:
                if c <= b:
                    continue
                tri = tuple(sorted([a, b, c]))
                if tri not in visited_triangles:
                    visited_triangles.add(tri)

    return np.array(list(visited_triangles), dtype=np.int32)


def create_face_oval_mask(
    image_size: tuple[int, int],
    landmarks: np.ndarray,
    oval_indices: list[int],
    expand_ratio: float = 1.05,
) -> np.ndarray:
    """Create a binary mask from face oval landmark points."""
    w, h = image_size
    oval_points = landmarks[oval_indices].astype(np.float32)

    center = oval_points.mean(axis=0)
    oval_points = center + (oval_points - center) * expand_ratio

    mask = np.zeros((h, w), dtype=np.uint8)
    pts = oval_points.astype(np.int32).reshape((-1, 1, 2))
    cv2.fillPoly(mask, [pts], 255)

    mask = cv2.GaussianBlur(mask, (15, 15), 7)

    return mask
