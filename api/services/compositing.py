"""Image compositing service for all three overlay modes.

Overlay Modes:
- full_overlay (DEFAULT): NFT (background removed) scaled and placed over face area.
  No warping, no cropping. Clean and recognizable.
- contoured: NFT warped to match face mesh landmarks, edges feathered into skin.
  Most "filter-like".
- cutout: NFT cropped to face silhouette shape (oval/jawline), placed over face
  with clean edges. Mask-style.
"""

from __future__ import annotations

import logging
from typing import Optional

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from api.models import OverlayMode
from api.services.face_detection import (
    FaceLandmarks,
    create_face_oval_mask,
    get_face_mesh_triangulation,
)
from api.services.image_utils import pil_to_cv2, cv2_to_pil, resize_image_to_fit

logger = logging.getLogger(__name__)


def composite_full_overlay(
    base_image: Image.Image,
    nft_image: Image.Image,
    face: FaceLandmarks,
    scale_factor: float = 1.3,
) -> Image.Image:
    """Full overlay mode: scale NFT over face area, no warping."""
    result = base_image.copy()
    fx, fy, fw, fh = face.bounding_box

    target_w = int(fw * scale_factor)
    target_h = int(fh * scale_factor)

    nft_resized = nft_image.copy()
    nft_w, nft_h = nft_resized.size
    ratio = min(target_w / nft_w, target_h / nft_h)
    new_w = int(nft_w * ratio)
    new_h = int(nft_h * ratio)
    nft_resized = nft_resized.resize((new_w, new_h), Image.Resampling.LANCZOS)

    face_center_x, face_center_y = face.center
    paste_x = face_center_x - new_w // 2
    paste_y = face_center_y - new_h // 2

    result.paste(nft_resized, (paste_x, paste_y), nft_resized)

    return result


def composite_contoured(
    base_image: Image.Image,
    nft_image: Image.Image,
    face: FaceLandmarks,
    feather_radius: int = 12,
) -> Image.Image:
    """Contoured mode: warp NFT to face mesh, feather edges."""
    result = base_image.copy()
    h, w = result.size[1], result.size[0]

    nft_w, nft_h = nft_image.size

    fx, fy, fw, fh = face.bounding_box
    dest_landmarks = face.landmarks.copy()

    src_landmarks = face.landmarks.copy()
    src_landmarks[:, 0] = (src_landmarks[:, 0] - fx) / fw * nft_w
    src_landmarks[:, 1] = (src_landmarks[:, 1] - fy) / fh * nft_h

    base_cv = pil_to_cv2(result)
    nft_cv = pil_to_cv2(nft_image)

    triangles = get_face_mesh_triangulation()

    warped = np.zeros_like(base_cv)

    for tri_indices in triangles:
        i0, i1, i2 = tri_indices

        if max(i0, i1, i2) >= len(src_landmarks):
            continue

        src_tri = np.array(
            [src_landmarks[i0], src_landmarks[i1], src_landmarks[i2]],
            dtype=np.float32,
        )

        dst_tri = np.array(
            [dest_landmarks[i0], dest_landmarks[i1], dest_landmarks[i2]],
            dtype=np.float32,
        )

        _warp_triangle(nft_cv, warped, src_tri, dst_tri)

    oval_mask = create_face_oval_mask(
        image_size=(w, h),
        landmarks=face.landmarks,
        oval_indices=face.face_oval_indices,
        expand_ratio=1.0,
    )

    if feather_radius > 0:
        oval_mask = cv2.GaussianBlur(oval_mask, (0, 0), feather_radius)

    mask_3d = oval_mask[:, :, np.newaxis].astype(np.float32) / 255.0
    mask_4d = np.concatenate([mask_3d, mask_3d, mask_3d, mask_3d], axis=2)

    warped_alpha = warped[:, :, 3:4].astype(np.float32) / 255.0
    combined_mask = mask_4d * np.concatenate([warped_alpha, warped_alpha, warped_alpha, warped_alpha], axis=2)
    combined_mask = np.clip(combined_mask[:, :, :4], 0, 1)

    blended = (
        base_cv.astype(np.float32) * (1 - combined_mask)
        + warped.astype(np.float32) * combined_mask
    ).astype(np.uint8)

    return cv2_to_pil(blended)


def _warp_triangle(
    src_img: np.ndarray,
    dst_img: np.ndarray,
    src_tri: np.ndarray,
    dst_tri: np.ndarray,
) -> None:
    """Warp a single triangle from source to destination image."""
    src_rect = cv2.boundingRect(src_tri.astype(np.int32))
    dst_rect = cv2.boundingRect(dst_tri.astype(np.int32))

    sx, sy, sw, sh = src_rect
    dx, dy, dw, dh = dst_rect

    src_h, src_w = src_img.shape[:2]
    dst_h, dst_w = dst_img.shape[:2]

    if sx < 0 or sy < 0 or sx + sw > src_w or sy + sh > src_h:
        return
    if dx < 0 or dy < 0 or dx + dw > dst_w or dy + dh > dst_h:
        return
    if sw <= 0 or sh <= 0 or dw <= 0 or dh <= 0:
        return

    src_tri_offset = src_tri - np.array([sx, sy], dtype=np.float32)
    dst_tri_offset = dst_tri - np.array([dx, dy], dtype=np.float32)

    src_crop = src_img[sy : sy + sh, sx : sx + sw]

    warp_mat = cv2.getAffineTransform(
        src_tri_offset.astype(np.float32),
        dst_tri_offset.astype(np.float32),
    )

    warped_crop = cv2.warpAffine(
        src_crop,
        warp_mat,
        (dw, dh),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT_101,
    )

    mask = np.zeros((dh, dw), dtype=np.uint8)
    cv2.fillConvexPoly(
        mask,
        dst_tri_offset.astype(np.int32),
        255,
    )

    mask_bool = mask > 0
    for c in range(dst_img.shape[2]):
        dst_region = dst_img[dy : dy + dh, dx : dx + dw, c]
        dst_region[mask_bool] = warped_crop[:, :, c][mask_bool]


def composite_cutout(
    base_image: Image.Image,
    nft_image: Image.Image,
    face: FaceLandmarks,
    feather_radius: int = 8,
) -> Image.Image:
    """Cutout mode: crop NFT to face silhouette, place over face."""
    result = base_image.copy()
    base_w, base_h = result.size
    fx, fy, fw, fh = face.bounding_box

    nft_resized = nft_image.copy()
    nft_w, nft_h = nft_resized.size
    ratio = max(fw / nft_w, fh / nft_h) * 1.1
    new_w = int(nft_w * ratio)
    new_h = int(nft_h * ratio)
    nft_resized = nft_resized.resize((new_w, new_h), Image.Resampling.LANCZOS)

    face_cx, face_cy = face.center
    nft_x = face_cx - new_w // 2
    nft_y = face_cy - new_h // 2

    nft_canvas = Image.new("RGBA", (base_w, base_h), (0, 0, 0, 0))
    nft_canvas.paste(nft_resized, (nft_x, nft_y), nft_resized)

    oval_mask_np = create_face_oval_mask(
        image_size=(base_w, base_h),
        landmarks=face.landmarks,
        oval_indices=face.face_oval_indices,
        expand_ratio=1.02,
    )

    if feather_radius > 0:
        oval_mask_np = cv2.GaussianBlur(oval_mask_np, (0, 0), feather_radius)

    oval_mask = Image.fromarray(oval_mask_np, "L")

    nft_canvas_arr = np.array(nft_canvas)
    mask_arr = np.array(oval_mask).astype(np.float32) / 255.0

    nft_canvas_arr[:, :, 3] = (
        nft_canvas_arr[:, :, 3].astype(np.float32) * mask_arr
    ).astype(np.uint8)

    masked_nft = Image.fromarray(nft_canvas_arr, "RGBA")

    result = Image.alpha_composite(result, masked_nft)

    return result


def composite_face(
    base_image: Image.Image,
    nft_image: Image.Image,
    face: FaceLandmarks,
    overlay_mode: OverlayMode = OverlayMode.FULL_OVERLAY,
) -> Image.Image:
    """Composite a single NFT onto a face using the specified overlay mode."""
    logger.info(
        f"Compositing face {face.index} with mode '{overlay_mode.value}' "
        f"at bbox ({face.bounding_box})"
    )

    if overlay_mode == OverlayMode.FULL_OVERLAY:
        return composite_full_overlay(base_image, nft_image, face)
    elif overlay_mode == OverlayMode.CONTOURED:
        return composite_contoured(base_image, nft_image, face)
    elif overlay_mode == OverlayMode.CUTOUT:
        return composite_cutout(base_image, nft_image, face)
    else:
        logger.warning(f"Unknown overlay mode '{overlay_mode}', falling back to full_overlay")
        return composite_full_overlay(base_image, nft_image, face)


def composite_all_faces(
    base_image: Image.Image,
    nft_images: list[Image.Image],
    faces: list[FaceLandmarks],
    overlay_modes: list[OverlayMode],
) -> tuple[Image.Image, int]:
    """Composite multiple NFTs onto multiple faces."""
    if len(nft_images) != len(faces) or len(faces) != len(overlay_modes):
        raise ValueError(
            f"Mismatched lengths: {len(nft_images)} NFTs, "
            f"{len(faces)} faces, {len(overlay_modes)} modes"
        )

    result = base_image.copy()
    processed_count = 0

    indexed = list(enumerate(zip(faces, nft_images, overlay_modes)))
    indexed.sort(key=lambda item: item[1][0].bounding_box[2] * item[1][0].bounding_box[3], reverse=True)

    for original_idx, (face, nft, mode) in indexed:
        try:
            result = composite_face(result, nft, face, mode)
            processed_count += 1
        except Exception as e:
            logger.error(
                f"Failed to composite face {face.index}: {e}",
                exc_info=True,
            )

    logger.info(f"Successfully composited {processed_count}/{len(faces)} faces")
    return result, processed_count
