"""Image utility functions: SVG rasterization, format conversion, optimization."""

from __future__ import annotations

import base64
import io
import logging
from typing import Optional

import httpx
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


def decode_base64_image(b64_string: str) -> Image.Image:
    """Decode a base64 string into a PIL Image."""
    image_bytes = base64.b64decode(b64_string)
    image = Image.open(io.BytesIO(image_bytes))
    return image.convert("RGBA")


def encode_image_to_base64(
    image: Image.Image,
    output_format: str = "jpeg",
    quality: int = 90,
) -> str:
    """Encode a PIL Image to a base64 string."""
    buffer = io.BytesIO()
    if output_format.lower() == "jpeg":
        if image.mode == "RGBA":
            bg = Image.new("RGB", image.size, (255, 255, 255))
            bg.paste(image, mask=image.split()[3])
            image = bg
        elif image.mode != "RGB":
            image = image.convert("RGB")
        image.save(buffer, format="JPEG", quality=quality, optimize=True)
    else:
        if image.mode != "RGBA":
            image = image.convert("RGBA")
        image.save(buffer, format="PNG", optimize=True)
    buffer.seek(0)
    return base64.b64encode(buffer.read()).decode("utf-8")


def pil_to_cv2(image: Image.Image) -> np.ndarray:
    """Convert PIL Image (RGBA) to OpenCV BGRA numpy array."""
    image = image.convert("RGBA")
    arr = np.array(image)
    bgra = arr[:, :, [2, 1, 0, 3]].copy()
    return bgra


def cv2_to_pil(arr: np.ndarray) -> Image.Image:
    """Convert OpenCV BGRA numpy array to PIL Image (RGBA)."""
    if arr.shape[2] == 4:
        rgba = arr[:, :, [2, 1, 0, 3]].copy()
    else:
        rgb = arr[:, :, [2, 1, 0]].copy()
        alpha = np.full((*arr.shape[:2], 1), 255, dtype=np.uint8)
        rgba = np.concatenate([rgb, alpha], axis=2)
    return Image.fromarray(rgba, "RGBA")


async def fetch_image_from_url(url: str, timeout: float = 15.0) -> Image.Image:
    """Fetch an image from a URL. Handles SVG by rasterizing to PNG first."""
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        response = await client.get(url)
        response.raise_for_status()

    content_type = response.headers.get("content-type", "")
    image_bytes = response.content

    if "svg" in content_type or url.lower().endswith(".svg") or image_bytes[:5] == b"<?xml" or b"<svg" in image_bytes[:200]:
        image_bytes = rasterize_svg(image_bytes)

    image = Image.open(io.BytesIO(image_bytes))
    return image.convert("RGBA")


def rasterize_svg(svg_bytes: bytes, target_size: int = 1024) -> bytes:
    """Rasterize SVG to PNG bytes."""
    try:
        import cairosvg

        png_bytes = cairosvg.svg2png(
            bytestring=svg_bytes,
            output_width=target_size,
            output_height=target_size,
        )
        return png_bytes
    except ImportError:
        logger.warning("CairoSVG not available, attempting Pillow SVG fallback")
        raise ValueError(
            "SVG rasterization requires CairoSVG. Install it with: pip install CairoSVG"
        )
    except Exception as e:
        raise ValueError(f"Failed to rasterize SVG: {e}") from e


def resize_image_to_fit(
    image: Image.Image,
    target_width: int,
    target_height: int,
    maintain_aspect: bool = True,
) -> Image.Image:
    """Resize an image to fit within target dimensions."""
    if maintain_aspect:
        image.thumbnail((target_width, target_height), Image.Resampling.LANCZOS)
        return image
    else:
        return image.resize((target_width, target_height), Image.Resampling.LANCZOS)


def create_feathered_mask(
    width: int,
    height: int,
    feather_radius: int = 15,
) -> Image.Image:
    """Create an oval mask with feathered (soft) edges."""
    from PIL import ImageDraw, ImageFilter

    mask = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse(
        [feather_radius, feather_radius, width - feather_radius, height - feather_radius],
        fill=255,
    )
    mask = mask.filter(ImageFilter.GaussianBlur(radius=feather_radius))
    return mask


def optimize_output_image(
    image: Image.Image,
    max_dimension: int = 2048,
) -> Image.Image:
    """Optimize final output image by capping max dimension."""
    w, h = image.size
    if w > max_dimension or h > max_dimension:
        image.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
    return image
