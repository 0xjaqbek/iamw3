"""POST /api/remove-background - Standalone background removal endpoint."""

from __future__ import annotations

import logging
import time

from fastapi import APIRouter, HTTPException

from api.models import (
    ErrorResponse,
    RemoveBackgroundRequest,
    RemoveBackgroundResponse,
)
from api.services.background_removal import remove_background
from api.services.image_utils import decode_base64_image, encode_image_to_base64

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post(
    "/remove-background",
    response_model=RemoveBackgroundResponse,
    responses={
        400: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
    summary="Remove background from an image",
)
async def remove_bg(request: RemoveBackgroundRequest) -> RemoveBackgroundResponse:
    """Remove background from the provided image."""
    start_time = time.monotonic()

    try:
        logger.info("Decoding image for background removal...")
        image = decode_base64_image(request.image_base64)
        w, h = image.size
        logger.info(f"Input image: {w}x{h}")

        max_input_dim = 2048
        if w > max_input_dim or h > max_input_dim:
            logger.info(f"Resizing input from {w}x{h} to fit within {max_input_dim}px")
            image.thumbnail((max_input_dim, max_input_dim), resample=3)
            w, h = image.size

        logger.info("Running background removal...")
        result = remove_background(image)

        result_b64 = encode_image_to_base64(result, output_format="png")

        elapsed_ms = (time.monotonic() - start_time) * 1000
        result_w, result_h = result.size

        logger.info(
            f"Background removal complete: {result_w}x{result_h}, {elapsed_ms:.0f}ms"
        )

        return RemoveBackgroundResponse(
            imageBase64=result_b64,
            width=result_w,
            height=result_h,
        )

    except Exception as e:
        logger.error(f"Background removal failed: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Background removal error: {str(e)}",
        )
