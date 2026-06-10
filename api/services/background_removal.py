"""NFT background removal service using rembg."""

from __future__ import annotations

import io
import logging
from typing import Optional

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# Lazy-loaded rembg session to avoid cold start overhead on every request.
_rembg_session = None


def _get_rembg_session():
    """Get or create the rembg session (singleton, lazy-loaded)."""
    global _rembg_session
    if _rembg_session is None:
        from rembg import new_session

        logger.info("Initializing rembg session with u2net model...")
        _rembg_session = new_session(model_name="u2net")
        logger.info("rembg session initialized")
    return _rembg_session


def remove_background(
    image: Image.Image,
    alpha_matting: bool = False,
    alpha_matting_foreground_threshold: int = 240,
    alpha_matting_background_threshold: int = 10,
    alpha_matting_erode_size: int = 10,
) -> Image.Image:
    """Remove the background from an image using rembg."""
    from rembg import remove

    session = _get_rembg_session()

    if image.mode != "RGBA":
        image = image.convert("RGBA")

    result = remove(
        image,
        session=session,
        alpha_matting=alpha_matting,
        alpha_matting_foreground_threshold=alpha_matting_foreground_threshold,
        alpha_matting_background_threshold=alpha_matting_background_threshold,
        alpha_matting_erode_size=alpha_matting_erode_size,
    )

    return result.convert("RGBA")


def has_transparency(image: Image.Image) -> bool:
    """Check whether an image already has meaningful transparency."""
    if image.mode != "RGBA":
        return False

    alpha = np.array(image.split()[3])
    transparent_ratio = np.sum(alpha < 128) / alpha.size
    return transparent_ratio > 0.05


def remove_background_if_needed(image: Image.Image) -> Image.Image:
    """Remove background only if the image does not already have transparency."""
    if has_transparency(image):
        logger.info("Image already has transparency, skipping background removal")
        return image.convert("RGBA")

    logger.info("Removing background from image...")
    return remove_background(image)
