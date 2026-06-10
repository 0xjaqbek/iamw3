"""POST /api/render - Full image compositing pipeline."""

from __future__ import annotations

import logging
import time

from fastapi import APIRouter, HTTPException

from api.models import (
    ErrorResponse,
    OverlayMode,
    RenderRequest,
    RenderResponse,
)
from api.services.background_removal import remove_background_if_needed
from api.services.compositing import composite_all_faces
from api.services.face_detection import FaceLandmarks, detect_faces
from api.services.image_utils import (
    decode_base64_image,
    encode_image_to_base64,
    fetch_image_from_url,
    optimize_output_image,
)

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post(
    "/render",
    response_model=RenderResponse,
    responses={
        400: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
    summary="Render photo with NFT face overlays",
)
async def render(request: RenderRequest) -> RenderResponse:
    """Full render pipeline: detect -> fetch NFTs -> remove BG -> composite."""
    start_time = time.monotonic()

    try:
        logger.info("Decoding base photo...")
        base_image = decode_base64_image(request.photo_base64)
        base_w, base_h = base_image.size
        logger.info(f"Base photo: {base_w}x{base_h}")

        logger.info("Running face mesh detection...")
        detected_faces = detect_faces(base_image)

        if not detected_faces:
            raise HTTPException(
                status_code=400,
                detail="No faces detected in the photo. Please try a different photo.",
            )

        matched_faces: list[FaceLandmarks] = []
        matched_nft_urls: list[str] = []
        matched_modes: list[OverlayMode] = []

        for assignment in request.assignments:
            client_face = None
            for f in request.faces:
                if f.index == assignment.face_index:
                    client_face = f
                    break

            if client_face is None:
                logger.warning(
                    f"No client face found for assignment faceIndex={assignment.face_index}"
                )
                continue

            client_cx = client_face.x + client_face.width / 2
            client_cy = client_face.y + client_face.height / 2

            best_face = None
            best_dist = float("inf")

            for detected in detected_faces:
                dcx, dcy = detected.center
                dist = ((dcx - client_cx) ** 2 + (dcy - client_cy) ** 2) ** 0.5
                if dist < best_dist:
                    best_dist = dist
                    best_face = detected

            if best_face is not None:
                matched_faces.append(best_face)
                matched_nft_urls.append(assignment.nft_image_url)
                matched_modes.append(assignment.overlay_mode)
            else:
                logger.warning(
                    f"No server-detected face matched for assignment faceIndex={assignment.face_index}"
                )

        if not matched_faces:
            raise HTTPException(
                status_code=400,
                detail="Could not match any face assignments to detected faces.",
            )

        logger.info(f"Fetching {len(matched_nft_urls)} NFT image(s)...")
        nft_images = []
        for url in matched_nft_urls:
            try:
                nft_img = await fetch_image_from_url(url)
                nft_img = remove_background_if_needed(nft_img)
                nft_images.append(nft_img)
            except Exception as e:
                logger.error(f"Failed to fetch/process NFT from {url}: {e}")
                raise HTTPException(
                    status_code=400,
                    detail=f"Failed to load NFT image from URL: {url}",
                )

        logger.info("Compositing faces...")
        result_image, faces_processed = composite_all_faces(
            base_image,
            nft_images,
            matched_faces,
            matched_modes,
        )

        result_image = optimize_output_image(result_image)

        result_b64 = encode_image_to_base64(
            result_image,
            output_format=request.output_format,
            quality=request.output_quality,
        )

        elapsed_ms = (time.monotonic() - start_time) * 1000
        result_w, result_h = result_image.size

        logger.info(
            f"Render complete: {faces_processed} face(s), "
            f"{result_w}x{result_h}, {elapsed_ms:.0f}ms"
        )

        return RenderResponse(
            imageBase64=result_b64,
            width=result_w,
            height=result_h,
            facesProcessed=faces_processed,
            processingTimeMs=round(elapsed_ms, 2),
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Render failed: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Internal rendering error: {str(e)}",
        )
