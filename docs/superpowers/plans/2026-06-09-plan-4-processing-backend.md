# Plan 4: Processing Backend (FastAPI)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Python FastAPI image processing backend that performs server-side face detection, NFT background removal, and image compositing across all three overlay modes, deployed as Vercel Functions.

**Architecture:** A Python FastAPI application living in the `api/` directory at project root, deployed via Vercel's Python runtime (Fluid Compute). The service receives a base64 photo, face coordinates, and NFT assignments from the Next.js frontend, then runs MediaPipe face mesh for precise landmark extraction, removes NFT backgrounds with rembg, and composites the final image using Pillow and OpenCV. Results are returned as optimized base64 images or uploaded to Vercel Blob.

**Tech Stack:** Python 3.12, FastAPI, MediaPipe (face mesh 468 landmarks), rembg, Pillow, OpenCV (opencv-python-headless), NumPy, CairoSVG, Pydantic v2, httpx

---

## File Structure

```
api/
├── index.py                        # FastAPI app entry point for Vercel
├── routes/
│   ├── __init__.py
│   ├── render.py                   # POST /api/render - full compositing pipeline
│   └── background_removal.py       # POST /api/remove-background - standalone bg removal
├── services/
│   ├── __init__.py
│   ├── face_detection.py           # MediaPipe face mesh service
│   ├── compositing.py              # Image compositing (all 3 overlay modes)
│   ├── background_removal.py       # rembg wrapper service
│   └── image_utils.py              # SVG rasterization, image optimization, helpers
├── models.py                       # Pydantic request/response models
└── __init__.py
requirements.txt                    # Python dependencies
vercel.json                         # Vercel config for Python runtime
src/lib/api-client.ts               # TypeScript client for calling FastAPI endpoints
```

---

### Task 1: Create Python Dependencies and Vercel Configuration

**Files:**
- Create: `requirements.txt`
- Create: `vercel.json`

- [ ] **Step 1: Create requirements.txt**

Create `requirements.txt` at project root:

```txt
fastapi==0.115.6
uvicorn==0.34.0
pydantic==2.10.4
mediapipe==0.10.21
rembg==2.0.62
onnxruntime==1.20.1
Pillow==11.1.0
opencv-python-headless==4.10.0.84
numpy==2.2.1
httpx==0.28.1
CairoSVG==2.7.1
python-multipart==0.0.20
```

- [ ] **Step 2: Create vercel.json**

Create `vercel.json` at project root:

```json
{
  "version": 2,
  "framework": "nextjs",
  "buildCommand": "next build",
  "installCommand": "npm install && pip install -r requirements.txt",
  "rewrites": [
    {
      "source": "/api/render",
      "destination": "/api/index"
    },
    {
      "source": "/api/remove-background",
      "destination": "/api/index"
    },
    {
      "source": "/api/health",
      "destination": "/api/index"
    }
  ],
  "functions": {
    "api/index.py": {
      "runtime": "@vercel/python@4",
      "maxDuration": 60,
      "memory": 3009
    }
  }
}
```

- [ ] **Step 3: Create api/ directory with __init__.py files**

Create `api/__init__.py`:

```python
```

Create `api/routes/__init__.py`:

```python
```

Create `api/services/__init__.py`:

```python
```

- [ ] **Step 4: Verify directory structure**

Run:
```bash
ls -R api/
```

Expected output:
```
api/:
__init__.py  routes/  services/

api/routes:
__init__.py

api/services:
__init__.py
```

- [ ] **Step 5: Commit**

```bash
git add requirements.txt vercel.json api/__init__.py api/routes/__init__.py api/services/__init__.py
git commit -m "feat: add Python dependencies and Vercel config for FastAPI backend"
```

---

### Task 2: Create Pydantic Models

**Files:**
- Create: `api/models.py`

- [ ] **Step 1: Create the Pydantic models file**

Create `api/models.py`:

```python
"""Pydantic models for the processing backend API."""

from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class OverlayMode(str, Enum):
    """Supported NFT overlay modes."""

    FULL_OVERLAY = "full_overlay"
    CONTOURED = "contoured"
    CUTOUT = "cutout"


class FaceDetectionInput(BaseModel):
    """A detected face region from the client-side detection."""

    index: int = Field(..., ge=0, le=3, description="Face index (0-3)")
    x: float = Field(..., description="X coordinate of face bounding box (pixels)")
    y: float = Field(..., description="Y coordinate of face bounding box (pixels)")
    width: float = Field(..., gt=0, description="Width of face bounding box (pixels)")
    height: float = Field(..., gt=0, description="Height of face bounding box (pixels)")
    label: str = Field(..., description="Position label (e.g. 'Left', 'Right', 'Center')")


class FaceAssignmentInput(BaseModel):
    """Maps a face to an NFT image with an overlay mode."""

    face_index: int = Field(..., alias="faceIndex", ge=0, le=3)
    nft_image_url: str = Field(..., alias="nftImageUrl", description="URL of NFT image to overlay")
    overlay_mode: OverlayMode = Field(
        default=OverlayMode.FULL_OVERLAY,
        alias="overlayMode",
        description="How to overlay the NFT on the face",
    )

    model_config = {"populate_by_name": True}


class RenderRequest(BaseModel):
    """Request body for the /api/render endpoint."""

    photo_base64: str = Field(
        ...,
        alias="photoBase64",
        description="Base64-encoded photo (JPEG or PNG), may include data URI prefix",
    )
    faces: list[FaceDetectionInput] = Field(
        ...,
        min_length=1,
        max_length=4,
        description="Detected faces (1-4)",
    )
    assignments: list[FaceAssignmentInput] = Field(
        ...,
        min_length=1,
        max_length=4,
        description="Face-to-NFT assignments",
    )
    output_quality: int = Field(
        default=90,
        ge=1,
        le=100,
        alias="outputQuality",
        description="JPEG output quality (1-100)",
    )
    output_format: str = Field(
        default="jpeg",
        alias="outputFormat",
        description="Output format: 'jpeg' or 'png'",
    )

    model_config = {"populate_by_name": True}

    @field_validator("photo_base64")
    @classmethod
    def strip_data_uri_prefix(cls, v: str) -> str:
        """Remove data URI prefix if present."""
        if v.startswith("data:"):
            # e.g. "data:image/jpeg;base64,/9j/4AAQ..."
            _, _, after = v.partition(",")
            return after
        return v

    @field_validator("output_format")
    @classmethod
    def validate_output_format(cls, v: str) -> str:
        """Ensure output format is supported."""
        v = v.lower()
        if v not in ("jpeg", "png"):
            raise ValueError("output_format must be 'jpeg' or 'png'")
        return v


class RemoveBackgroundRequest(BaseModel):
    """Request body for the /api/remove-background endpoint."""

    image_base64: str = Field(
        ...,
        alias="imageBase64",
        description="Base64-encoded image to remove background from",
    )

    model_config = {"populate_by_name": True}

    @field_validator("image_base64")
    @classmethod
    def strip_data_uri_prefix(cls, v: str) -> str:
        """Remove data URI prefix if present."""
        if v.startswith("data:"):
            _, _, after = v.partition(",")
            return after
        return v


class RenderResponse(BaseModel):
    """Response body for the /api/render endpoint."""

    image_base64: str = Field(
        ...,
        alias="imageBase64",
        description="Base64-encoded result image",
    )
    width: int = Field(..., description="Result image width in pixels")
    height: int = Field(..., description="Result image height in pixels")
    faces_processed: int = Field(
        ...,
        alias="facesProcessed",
        description="Number of faces successfully composited",
    )
    processing_time_ms: float = Field(
        ...,
        alias="processingTimeMs",
        description="Total processing time in milliseconds",
    )

    model_config = {"populate_by_name": True}


class RemoveBackgroundResponse(BaseModel):
    """Response body for the /api/remove-background endpoint."""

    image_base64: str = Field(
        ...,
        alias="imageBase64",
        description="Base64-encoded image with background removed (PNG with alpha)",
    )
    width: int
    height: int

    model_config = {"populate_by_name": True}


class ErrorResponse(BaseModel):
    """Standard error response."""

    error: str
    detail: Optional[str] = None


class HealthResponse(BaseModel):
    """Response for the /api/health endpoint."""

    status: str = "ok"
    version: str = "1.0.0"
    services: dict[str, bool] = Field(
        default_factory=dict,
        description="Availability of backend services",
    )
```

- [ ] **Step 2: Verify models parse correctly**

Run:
```bash
cd api && python -c "
from models import RenderRequest, OverlayMode
req = RenderRequest(
    photoBase64='data:image/jpeg;base64,abc123',
    faces=[{'index': 0, 'x': 10, 'y': 20, 'width': 100, 'height': 120, 'label': 'Center'}],
    assignments=[{'faceIndex': 0, 'nftImageUrl': 'https://example.com/nft.png', 'overlayMode': 'full_overlay'}],
)
print(f'Photo stripped: {req.photo_base64}')
print(f'Faces: {len(req.faces)}')
print(f'Mode: {req.assignments[0].overlay_mode}')
print('Models OK')
"
```

Expected output:
```
Photo stripped: abc123
Faces: 1
Mode: full_overlay
Models OK
```

- [ ] **Step 3: Commit**

```bash
git add api/models.py
git commit -m "feat: add Pydantic models for render and background removal endpoints"
```

---

### Task 3: Create Image Utilities Service

**Files:**
- Create: `api/services/image_utils.py`

- [ ] **Step 1: Create the image utilities service**

Create `api/services/image_utils.py`:

```python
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
    """Decode a base64 string into a PIL Image.

    Args:
        b64_string: Base64-encoded image data (without data URI prefix).

    Returns:
        PIL Image in RGBA mode.
    """
    image_bytes = base64.b64decode(b64_string)
    image = Image.open(io.BytesIO(image_bytes))
    return image.convert("RGBA")


def encode_image_to_base64(
    image: Image.Image,
    output_format: str = "jpeg",
    quality: int = 90,
) -> str:
    """Encode a PIL Image to a base64 string.

    Args:
        image: PIL Image to encode.
        output_format: 'jpeg' or 'png'.
        quality: JPEG quality (1-100). Ignored for PNG.

    Returns:
        Base64-encoded string (no data URI prefix).
    """
    buffer = io.BytesIO()
    if output_format.lower() == "jpeg":
        # JPEG does not support alpha - composite onto white background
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
    """Convert PIL Image (RGBA) to OpenCV BGR/BGRA numpy array.

    Args:
        image: PIL Image in RGBA mode.

    Returns:
        NumPy array in BGRA format (uint8).
    """
    image = image.convert("RGBA")
    arr = np.array(image)
    # PIL is RGBA, OpenCV uses BGRA
    bgra = arr[:, :, [2, 1, 0, 3]].copy()
    return bgra


def cv2_to_pil(arr: np.ndarray) -> Image.Image:
    """Convert OpenCV BGRA numpy array to PIL Image (RGBA).

    Args:
        arr: NumPy array in BGRA or BGR format.

    Returns:
        PIL Image in RGBA mode.
    """
    if arr.shape[2] == 4:
        # BGRA -> RGBA
        rgba = arr[:, :, [2, 1, 0, 3]].copy()
    else:
        # BGR -> RGB, add full alpha
        rgb = arr[:, :, [2, 1, 0]].copy()
        alpha = np.full((*arr.shape[:2], 1), 255, dtype=np.uint8)
        rgba = np.concatenate([rgb, alpha], axis=2)
    return Image.fromarray(rgba, "RGBA")


async def fetch_image_from_url(url: str, timeout: float = 15.0) -> Image.Image:
    """Fetch an image from a URL and return as PIL Image.

    Handles SVG by rasterizing to PNG first.

    Args:
        url: Image URL (http/https).
        timeout: Request timeout in seconds.

    Returns:
        PIL Image in RGBA mode.
    """
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        response = await client.get(url)
        response.raise_for_status()

    content_type = response.headers.get("content-type", "")
    image_bytes = response.content

    # Check if SVG
    if "svg" in content_type or url.lower().endswith(".svg") or image_bytes[:5] == b"<?xml" or b"<svg" in image_bytes[:200]:
        image_bytes = rasterize_svg(image_bytes)

    image = Image.open(io.BytesIO(image_bytes))
    return image.convert("RGBA")


def rasterize_svg(svg_bytes: bytes, target_size: int = 1024) -> bytes:
    """Rasterize SVG to PNG bytes.

    Args:
        svg_bytes: Raw SVG file content.
        target_size: Target width/height for the rasterized PNG.

    Returns:
        PNG image bytes.
    """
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
        # Fallback: try opening directly with Pillow (limited SVG support)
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
    """Resize an image to fit within target dimensions.

    Args:
        image: PIL Image to resize.
        target_width: Maximum width.
        target_height: Maximum height.
        maintain_aspect: If True, maintain aspect ratio (fit within bounds).

    Returns:
        Resized PIL Image.
    """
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
    """Create an oval mask with feathered (soft) edges.

    Args:
        width: Mask width.
        height: Mask height.
        feather_radius: Pixel radius of the feathered edge gradient.

    Returns:
        PIL Image in 'L' mode (grayscale mask).
    """
    from PIL import ImageDraw, ImageFilter

    mask = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(mask)
    # Draw a filled ellipse
    draw.ellipse(
        [feather_radius, feather_radius, width - feather_radius, height - feather_radius],
        fill=255,
    )
    # Apply Gaussian blur for feathering
    mask = mask.filter(ImageFilter.GaussianBlur(radius=feather_radius))
    return mask


def optimize_output_image(
    image: Image.Image,
    max_dimension: int = 2048,
) -> Image.Image:
    """Optimize final output image by capping max dimension.

    Args:
        image: PIL Image to optimize.
        max_dimension: Maximum width or height.

    Returns:
        Optimized PIL Image.
    """
    w, h = image.size
    if w > max_dimension or h > max_dimension:
        image.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
    return image
```

- [ ] **Step 2: Verify image utilities**

Run:
```bash
cd api && python -c "
from services.image_utils import (
    decode_base64_image,
    encode_image_to_base64,
    pil_to_cv2,
    cv2_to_pil,
    create_feathered_mask,
    resize_image_to_fit,
    optimize_output_image,
)
from PIL import Image
import numpy as np

# Test round-trip: create image -> encode -> decode
img = Image.new('RGBA', (100, 100), (255, 0, 0, 255))
b64 = encode_image_to_base64(img, 'png')
decoded = decode_base64_image(b64)
assert decoded.size == (100, 100), f'Size mismatch: {decoded.size}'

# Test PIL <-> CV2 conversion
cv2_arr = pil_to_cv2(img)
assert cv2_arr.shape == (100, 100, 4), f'Shape mismatch: {cv2_arr.shape}'
back_to_pil = cv2_to_pil(cv2_arr)
assert back_to_pil.size == (100, 100)

# Test feathered mask
mask = create_feathered_mask(200, 200, 15)
assert mask.mode == 'L'
assert mask.size == (200, 200)

# Test resize
big = Image.new('RGBA', (4000, 3000), (0, 255, 0, 255))
resized = resize_image_to_fit(big, 2048, 2048)
assert max(resized.size) <= 2048

print('All image utility tests passed')
"
```

Expected output:
```
All image utility tests passed
```

- [ ] **Step 3: Commit**

```bash
git add api/services/image_utils.py
git commit -m "feat: add image utility service with SVG rasterization and format helpers"
```

---

### Task 4: Create Background Removal Service

**Files:**
- Create: `api/services/background_removal.py`

- [ ] **Step 1: Create the background removal service**

Create `api/services/background_removal.py`:

```python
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
    """Get or create the rembg session (singleton, lazy-loaded).

    Uses the u2net model which provides good quality for NFT-style images.
    """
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
    """Remove the background from an image using rembg.

    Args:
        image: PIL Image (any mode, will be converted to RGBA).
        alpha_matting: Enable alpha matting for cleaner edges.
            Slower but better quality for images with hair/fur/complex edges.
        alpha_matting_foreground_threshold: Threshold for foreground detection (0-255).
        alpha_matting_background_threshold: Threshold for background detection (0-255).
        alpha_matting_erode_size: Erosion kernel size for edge cleanup.

    Returns:
        PIL Image in RGBA mode with background removed (transparent).
    """
    from rembg import remove

    session = _get_rembg_session()

    # Ensure RGBA input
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
    """Check whether an image already has meaningful transparency.

    Used to skip background removal for images that are already transparent.

    Args:
        image: PIL Image.

    Returns:
        True if the image has significant transparent areas.
    """
    if image.mode != "RGBA":
        return False

    alpha = np.array(image.split()[3])
    # Consider it transparent if more than 5% of pixels have alpha < 128
    transparent_ratio = np.sum(alpha < 128) / alpha.size
    return transparent_ratio > 0.05


def remove_background_if_needed(image: Image.Image) -> Image.Image:
    """Remove background only if the image does not already have transparency.

    Args:
        image: PIL Image.

    Returns:
        PIL Image with background removed (or original if already transparent).
    """
    if has_transparency(image):
        logger.info("Image already has transparency, skipping background removal")
        return image.convert("RGBA")

    logger.info("Removing background from image...")
    return remove_background(image)
```

- [ ] **Step 2: Verify background removal service loads**

Run:
```bash
cd api && python -c "
from services.background_removal import has_transparency
from PIL import Image
import numpy as np

# Test opaque image
opaque = Image.new('RGBA', (100, 100), (255, 0, 0, 255))
assert has_transparency(opaque) is False, 'Opaque image should not have transparency'

# Test transparent image
arr = np.zeros((100, 100, 4), dtype=np.uint8)
arr[:50, :, 3] = 255  # top half opaque
arr[50:, :, 3] = 0    # bottom half transparent
transparent = Image.fromarray(arr, 'RGBA')
assert has_transparency(transparent) is True, 'Half-transparent image should have transparency'

print('Background removal service tests passed')
"
```

Expected output:
```
Background removal service tests passed
```

- [ ] **Step 3: Commit**

```bash
git add api/services/background_removal.py
git commit -m "feat: add rembg background removal service with lazy session loading"
```

---

### Task 5: Create Face Detection Service

**Files:**
- Create: `api/services/face_detection.py`

- [ ] **Step 1: Create the face detection service**

Create `api/services/face_detection.py`:

```python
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
# and forehead outline). These form the silhouette used for the cutout mode.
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
    """Detect faces and extract 468 landmarks from an image.

    Args:
        image: PIL Image (any mode, will be converted to RGB for MediaPipe).

    Returns:
        List of FaceLandmarks, one per detected face (up to 4).
    """
    face_mesh = _get_face_mesh()

    # Convert to RGB numpy array for MediaPipe
    rgb_image = image.convert("RGB")
    img_array = np.array(rgb_image)
    h, w = img_array.shape[:2]

    # Run face mesh detection
    results = face_mesh.process(img_array)

    if not results.multi_face_landmarks:
        logger.info("No faces detected by MediaPipe")
        return []

    face_landmarks_list = []

    for idx, face_lm in enumerate(results.multi_face_landmarks):
        if idx >= 4:
            break

        # Convert normalized landmarks to pixel coordinates
        landmarks = np.array(
            [(lm.x * w, lm.y * h) for lm in face_lm.landmark],
            dtype=np.float32,
        )

        # Compute bounding box from landmarks
        x_min = int(np.min(landmarks[:, 0]))
        y_min = int(np.min(landmarks[:, 1]))
        x_max = int(np.max(landmarks[:, 0]))
        y_max = int(np.max(landmarks[:, 1]))

        # Add small padding (5%)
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
    """Get the Delaunay triangulation indices for the 468-point face mesh.

    Returns a list of triangle index triplets used for warping in contoured mode.

    Returns:
        NumPy array of shape (N, 3) with triangle vertex indices.
    """
    import mediapipe as mp

    # MediaPipe provides canonical triangulation
    connections = mp.solutions.face_mesh.FACEMESH_TESSELATION
    triangles = set()
    edge_map: dict[int, set[int]] = {}

    for connection in connections:
        a, b = connection
        edge_map.setdefault(a, set()).add(b)
        edge_map.setdefault(b, set()).add(a)

    # Build triangles from edges by finding common neighbors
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
    """Create a binary mask from face oval landmark points.

    Used in cutout mode to crop the NFT to the face silhouette.

    Args:
        image_size: (width, height) of the target image.
        landmarks: Full 468-point landmarks array.
        oval_indices: Indices of the face oval landmarks.
        expand_ratio: Factor to slightly expand the oval (1.0 = exact, 1.05 = 5% bigger).

    Returns:
        NumPy uint8 array (H, W) with 255 inside the oval and 0 outside.
    """
    w, h = image_size
    oval_points = landmarks[oval_indices].astype(np.float32)

    # Expand from center
    center = oval_points.mean(axis=0)
    oval_points = center + (oval_points - center) * expand_ratio

    # Create mask using fillPoly
    mask = np.zeros((h, w), dtype=np.uint8)
    pts = oval_points.astype(np.int32).reshape((-1, 1, 2))
    cv2.fillPoly(mask, [pts], 255)

    # Smooth edges with Gaussian blur
    mask = cv2.GaussianBlur(mask, (15, 15), 7)

    return mask
```

- [ ] **Step 2: Verify face detection service imports**

Run:
```bash
cd api && python -c "
from services.face_detection import (
    FaceLandmarks,
    FACE_OVAL_INDICES,
    LEFT_EYE_INDICES,
    RIGHT_EYE_INDICES,
    create_face_oval_mask,
)
import numpy as np

# Verify landmark index sets are correct sizes
assert len(FACE_OVAL_INDICES) == 36, f'Expected 36 oval indices, got {len(FACE_OVAL_INDICES)}'
assert len(LEFT_EYE_INDICES) == 16, f'Expected 16 left eye indices, got {len(LEFT_EYE_INDICES)}'
assert len(RIGHT_EYE_INDICES) == 16, f'Expected 16 right eye indices, got {len(RIGHT_EYE_INDICES)}'

# Verify FaceLandmarks dataclass
fl = FaceLandmarks(
    index=0,
    landmarks=np.random.rand(468, 2).astype(np.float32) * 100,
    bounding_box=(10, 20, 100, 120),
    face_oval_indices=FACE_OVAL_INDICES,
)
cx, cy = fl.center
assert cx == 60 and cy == 80, f'Center wrong: ({cx}, {cy})'

# Verify oval mask creation
mask = create_face_oval_mask(
    image_size=(200, 200),
    landmarks=np.random.rand(468, 2).astype(np.float32) * 200,
    oval_indices=FACE_OVAL_INDICES,
)
assert mask.shape == (200, 200), f'Mask shape wrong: {mask.shape}'
assert mask.dtype == np.uint8

print('Face detection service tests passed')
"
```

Expected output:
```
Face detection service tests passed
```

- [ ] **Step 3: Commit**

```bash
git add api/services/face_detection.py
git commit -m "feat: add MediaPipe face mesh detection service with 468 landmarks"
```

---

### Task 6: Create Image Compositing Service

**Files:**
- Create: `api/services/compositing.py`

- [ ] **Step 1: Create the compositing service**

Create `api/services/compositing.py`:

```python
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
    """Full overlay mode: scale NFT over face area, no warping.

    The NFT (with background already removed) is scaled to cover the face
    bounding box with a slight expansion, then pasted centered on the face.
    This is the default and most recognizable mode.

    Args:
        base_image: Background photo (RGBA).
        nft_image: NFT image with transparent background (RGBA).
        face: Face landmarks data.
        scale_factor: How much larger than the face bbox to make the NFT.
            1.0 = exact face size, 1.3 = 30% larger (default, covers forehead).

    Returns:
        Composited image (RGBA).
    """
    result = base_image.copy()
    fx, fy, fw, fh = face.bounding_box

    # Scale NFT to cover the face area with padding
    target_w = int(fw * scale_factor)
    target_h = int(fh * scale_factor)

    # Resize NFT maintaining aspect ratio, fitting within target dimensions
    nft_resized = nft_image.copy()
    nft_w, nft_h = nft_resized.size
    ratio = min(target_w / nft_w, target_h / nft_h)
    new_w = int(nft_w * ratio)
    new_h = int(nft_h * ratio)
    nft_resized = nft_resized.resize((new_w, new_h), Image.Resampling.LANCZOS)

    # Center the NFT over the face center
    face_center_x, face_center_y = face.center
    paste_x = face_center_x - new_w // 2
    paste_y = face_center_y - new_h // 2

    # Paste using alpha channel as mask
    result.paste(nft_resized, (paste_x, paste_y), nft_resized)

    return result


def composite_contoured(
    base_image: Image.Image,
    nft_image: Image.Image,
    face: FaceLandmarks,
    feather_radius: int = 12,
) -> Image.Image:
    """Contoured mode: warp NFT to face mesh, feather edges.

    The NFT is warped using triangulated face mesh landmarks via affine
    transforms per triangle. Edges are feathered for a natural blend.

    Args:
        base_image: Background photo (RGBA).
        nft_image: NFT image with transparent background (RGBA).
        face: Face landmarks with 468 points.
        feather_radius: Gaussian blur radius for edge feathering.

    Returns:
        Composited image (RGBA).
    """
    result = base_image.copy()
    h, w = result.size[1], result.size[0]

    # Get NFT dimensions and landmarks for the source (NFT) image
    nft_w, nft_h = nft_image.size

    # Create source landmarks: map the 468 face mesh points to the NFT image space.
    # The face mesh covers the face bounding box; we map that box to the full NFT image.
    fx, fy, fw, fh = face.bounding_box
    dest_landmarks = face.landmarks.copy()

    # Source landmarks: normalize face landmarks to [0,1] relative to face bbox,
    # then scale to NFT image dimensions.
    src_landmarks = face.landmarks.copy()
    src_landmarks[:, 0] = (src_landmarks[:, 0] - fx) / fw * nft_w
    src_landmarks[:, 1] = (src_landmarks[:, 1] - fy) / fh * nft_h

    # Convert to OpenCV format
    base_cv = pil_to_cv2(result)
    nft_cv = pil_to_cv2(nft_image)

    # Get triangulation
    triangles = get_face_mesh_triangulation()

    # Warp each triangle from NFT space to face space
    warped = np.zeros_like(base_cv)

    for tri_indices in triangles:
        i0, i1, i2 = tri_indices

        # Skip if any index is out of bounds
        if max(i0, i1, i2) >= len(src_landmarks):
            continue

        # Source triangle (in NFT image space)
        src_tri = np.array(
            [src_landmarks[i0], src_landmarks[i1], src_landmarks[i2]],
            dtype=np.float32,
        )

        # Destination triangle (in base image / face space)
        dst_tri = np.array(
            [dest_landmarks[i0], dest_landmarks[i1], dest_landmarks[i2]],
            dtype=np.float32,
        )

        _warp_triangle(nft_cv, warped, src_tri, dst_tri)

    # Create a mask from the face oval for blending
    oval_mask = create_face_oval_mask(
        image_size=(w, h),
        landmarks=face.landmarks,
        oval_indices=face.face_oval_indices,
        expand_ratio=1.0,
    )

    # Feather the mask
    if feather_radius > 0:
        oval_mask = cv2.GaussianBlur(oval_mask, (0, 0), feather_radius)

    # Blend warped NFT onto base using the feathered oval mask
    mask_3d = oval_mask[:, :, np.newaxis].astype(np.float32) / 255.0
    mask_4d = np.concatenate([mask_3d, mask_3d, mask_3d, mask_3d], axis=2)

    # Also consider the warped image's own alpha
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
    """Warp a single triangle from source to destination image.

    Uses affine transformation to map pixels within the source triangle
    to the destination triangle.

    Args:
        src_img: Source image (BGRA numpy array).
        dst_img: Destination image to write warped pixels into (BGRA).
        src_tri: Source triangle vertices, shape (3, 2).
        dst_tri: Destination triangle vertices, shape (3, 2).
    """
    # Bounding rectangles
    src_rect = cv2.boundingRect(src_tri.astype(np.int32))
    dst_rect = cv2.boundingRect(dst_tri.astype(np.int32))

    sx, sy, sw, sh = src_rect
    dx, dy, dw, dh = dst_rect

    # Clamp to image boundaries
    src_h, src_w = src_img.shape[:2]
    dst_h, dst_w = dst_img.shape[:2]

    if sx < 0 or sy < 0 or sx + sw > src_w or sy + sh > src_h:
        return
    if dx < 0 or dy < 0 or dx + dw > dst_w or dy + dh > dst_h:
        return
    if sw <= 0 or sh <= 0 or dw <= 0 or dh <= 0:
        return

    # Offset triangle points to their bounding rect
    src_tri_offset = src_tri - np.array([sx, sy], dtype=np.float32)
    dst_tri_offset = dst_tri - np.array([dx, dy], dtype=np.float32)

    # Crop source to bounding rect
    src_crop = src_img[sy : sy + sh, sx : sx + sw]

    # Compute affine transform
    warp_mat = cv2.getAffineTransform(
        src_tri_offset.astype(np.float32),
        dst_tri_offset.astype(np.float32),
    )

    # Warp the cropped source
    warped_crop = cv2.warpAffine(
        src_crop,
        warp_mat,
        (dw, dh),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT_101,
    )

    # Create mask for the destination triangle
    mask = np.zeros((dh, dw), dtype=np.uint8)
    cv2.fillConvexPoly(
        mask,
        dst_tri_offset.astype(np.int32),
        255,
    )

    # Apply the warped crop to the destination using the triangle mask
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
    """Cutout mode: crop NFT to face silhouette, place over face.

    The NFT is scaled to cover the face area, then cropped to the face oval
    shape (derived from face mesh landmarks). The result is placed over the
    face like a mask with clean, slightly feathered edges.

    Args:
        base_image: Background photo (RGBA).
        nft_image: NFT image with transparent background (RGBA).
        face: Face landmarks data.
        feather_radius: Gaussian blur radius for edge softening.

    Returns:
        Composited image (RGBA).
    """
    result = base_image.copy()
    base_w, base_h = result.size
    fx, fy, fw, fh = face.bounding_box

    # Scale NFT to cover the face bounding box
    nft_resized = nft_image.copy()
    nft_w, nft_h = nft_resized.size
    ratio = max(fw / nft_w, fh / nft_h) * 1.1  # Slight overscale
    new_w = int(nft_w * ratio)
    new_h = int(nft_h * ratio)
    nft_resized = nft_resized.resize((new_w, new_h), Image.Resampling.LANCZOS)

    # Center the resized NFT on the face center
    face_cx, face_cy = face.center
    nft_x = face_cx - new_w // 2
    nft_y = face_cy - new_h // 2

    # Create a canvas the size of the base image, paste the NFT at position
    nft_canvas = Image.new("RGBA", (base_w, base_h), (0, 0, 0, 0))
    nft_canvas.paste(nft_resized, (nft_x, nft_y), nft_resized)

    # Create the face oval mask on the base image canvas
    oval_mask_np = create_face_oval_mask(
        image_size=(base_w, base_h),
        landmarks=face.landmarks,
        oval_indices=face.face_oval_indices,
        expand_ratio=1.02,
    )

    # Apply additional feathering
    if feather_radius > 0:
        oval_mask_np = cv2.GaussianBlur(oval_mask_np, (0, 0), feather_radius)

    oval_mask = Image.fromarray(oval_mask_np, "L")

    # Apply the oval mask to the NFT canvas (crop NFT to face shape)
    nft_canvas_arr = np.array(nft_canvas)
    mask_arr = np.array(oval_mask).astype(np.float32) / 255.0

    # Multiply the NFT alpha by the oval mask
    nft_canvas_arr[:, :, 3] = (
        nft_canvas_arr[:, :, 3].astype(np.float32) * mask_arr
    ).astype(np.uint8)

    masked_nft = Image.fromarray(nft_canvas_arr, "RGBA")

    # Composite onto base
    result = Image.alpha_composite(result, masked_nft)

    return result


def composite_face(
    base_image: Image.Image,
    nft_image: Image.Image,
    face: FaceLandmarks,
    overlay_mode: OverlayMode = OverlayMode.FULL_OVERLAY,
) -> Image.Image:
    """Composite a single NFT onto a face using the specified overlay mode.

    This is the main dispatch function that routes to the appropriate
    compositing implementation.

    Args:
        base_image: Background photo (RGBA).
        nft_image: NFT image with transparent background (RGBA).
        face: Face landmarks data from MediaPipe.
        overlay_mode: How to overlay the NFT.

    Returns:
        Composited image (RGBA).
    """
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
    """Composite multiple NFTs onto multiple faces.

    Processes faces in order (back to front by bounding box area, smallest first)
    to ensure proper layering.

    Args:
        base_image: Background photo (RGBA).
        nft_images: List of NFT images (RGBA, background removed).
        faces: List of face landmarks, one per face.
        overlay_modes: Overlay mode per face.

    Returns:
        Tuple of (composited image, number of faces successfully processed).
    """
    if len(nft_images) != len(faces) or len(faces) != len(overlay_modes):
        raise ValueError(
            f"Mismatched lengths: {len(nft_images)} NFTs, "
            f"{len(faces)} faces, {len(overlay_modes)} modes"
        )

    result = base_image.copy()
    processed_count = 0

    # Sort by face area (largest first = furthest back, painted first)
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
            # Continue processing remaining faces

    logger.info(f"Successfully composited {processed_count}/{len(faces)} faces")
    return result, processed_count
```

- [ ] **Step 2: Verify compositing service imports and basic logic**

Run:
```bash
cd api && python -c "
from services.compositing import (
    composite_full_overlay,
    composite_cutout,
    composite_face,
    composite_all_faces,
)
from services.face_detection import FaceLandmarks, FACE_OVAL_INDICES
from api.models import OverlayMode
from PIL import Image
import numpy as np

# Create test images
base = Image.new('RGBA', (400, 400), (100, 100, 100, 255))
nft = Image.new('RGBA', (100, 100), (255, 0, 0, 200))

# Create fake landmarks (468 points within the face bbox area)
landmarks = np.random.rand(468, 2).astype(np.float32)
landmarks[:, 0] = landmarks[:, 0] * 100 + 150  # x: 150-250
landmarks[:, 1] = landmarks[:, 1] * 120 + 140  # y: 140-260

face = FaceLandmarks(
    index=0,
    landmarks=landmarks,
    bounding_box=(150, 140, 100, 120),
    face_oval_indices=FACE_OVAL_INDICES,
)

# Test full_overlay
result = composite_full_overlay(base, nft, face)
assert result.size == (400, 400), f'Wrong size: {result.size}'
assert result.mode == 'RGBA'

# Test cutout
result2 = composite_cutout(base, nft, face)
assert result2.size == (400, 400)

# Test dispatch
result3 = composite_face(base, nft, face, OverlayMode.FULL_OVERLAY)
assert result3.size == (400, 400)

# Test multi-face
result4, count = composite_all_faces(
    base,
    [nft],
    [face],
    [OverlayMode.FULL_OVERLAY],
)
assert count == 1
assert result4.size == (400, 400)

print('Compositing service tests passed')
"
```

Expected output:
```
Compositing service tests passed
```

- [ ] **Step 3: Commit**

```bash
git add api/services/compositing.py
git commit -m "feat: add image compositing service with full_overlay, contoured, and cutout modes"
```

---

### Task 7: Create Render Route

**Files:**
- Create: `api/routes/render.py`

- [ ] **Step 1: Create the render route**

Create `api/routes/render.py`:

```python
"""POST /api/render - Full image compositing pipeline.

Receives a photo, face coordinates, and NFT assignments.
Returns the composited image with NFTs overlaid on faces.
"""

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
    description=(
        "Accepts a base64 photo, face detections, and NFT assignments. "
        "Runs server-side face mesh detection, removes NFT backgrounds, "
        "and composites the final image."
    ),
)
async def render(request: RenderRequest) -> RenderResponse:
    """Full render pipeline: detect -> fetch NFTs -> remove BG -> composite."""
    start_time = time.monotonic()

    try:
        # 1. Decode the base photo
        logger.info("Decoding base photo...")
        base_image = decode_base64_image(request.photo_base64)
        base_w, base_h = base_image.size
        logger.info(f"Base photo: {base_w}x{base_h}")

        # 2. Run server-side face mesh detection for precise landmarks
        logger.info("Running face mesh detection...")
        detected_faces = detect_faces(base_image)

        if not detected_faces:
            raise HTTPException(
                status_code=400,
                detail="No faces detected in the photo. Please try a different photo.",
            )

        # 3. Match detected faces to client-provided face assignments.
        #    Use the client-provided bounding boxes as the primary reference,
        #    matching each assignment to the nearest server-detected face.
        matched_faces: list[FaceLandmarks] = []
        matched_nft_urls: list[str] = []
        matched_modes: list[OverlayMode] = []

        for assignment in request.assignments:
            # Find the client face data for this assignment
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

            # Find the closest server-detected face by bounding box center distance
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

        # 4. Fetch and prepare NFT images (download, remove backgrounds)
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

        # 5. Composite all faces
        logger.info("Compositing faces...")
        result_image, faces_processed = composite_all_faces(
            base_image,
            nft_images,
            matched_faces,
            matched_modes,
        )

        # 6. Optimize output
        result_image = optimize_output_image(result_image)

        # 7. Encode to base64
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
```

- [ ] **Step 2: Verify render route imports**

Run:
```bash
cd api && python -c "
from routes.render import router
print(f'Render router has {len(router.routes)} route(s)')
for route in router.routes:
    print(f'  {route.methods} {route.path}')
print('Render route OK')
"
```

Expected output:
```
Render router has 1 route(s)
  {'POST'} /render
Render route OK
```

- [ ] **Step 3: Commit**

```bash
git add api/routes/render.py
git commit -m "feat: add /api/render route with full compositing pipeline"
```

---

### Task 8: Create Background Removal Route

**Files:**
- Create: `api/routes/background_removal.py`

- [ ] **Step 1: Create the background removal route**

Create `api/routes/background_removal.py`:

```python
"""POST /api/remove-background - Standalone background removal endpoint.

Used by the NFT editor for one-tap background removal.
"""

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
    description=(
        "Accepts a base64-encoded image and returns it with the background removed. "
        "Uses rembg (u2net) for high-quality background removal. "
        "Returns a PNG with alpha transparency."
    ),
)
async def remove_bg(request: RemoveBackgroundRequest) -> RemoveBackgroundResponse:
    """Remove background from the provided image."""
    start_time = time.monotonic()

    try:
        # 1. Decode input image
        logger.info("Decoding image for background removal...")
        image = decode_base64_image(request.image_base64)
        w, h = image.size
        logger.info(f"Input image: {w}x{h}")

        # 2. Cap input size to prevent OOM on very large images
        max_input_dim = 2048
        if w > max_input_dim or h > max_input_dim:
            logger.info(f"Resizing input from {w}x{h} to fit within {max_input_dim}px")
            image.thumbnail((max_input_dim, max_input_dim), resample=3)
            w, h = image.size

        # 3. Remove background
        logger.info("Running background removal...")
        result = remove_background(image)

        # 4. Encode result as PNG (to preserve alpha channel)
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
```

- [ ] **Step 2: Verify background removal route imports**

Run:
```bash
cd api && python -c "
from routes.background_removal import router
print(f'Background removal router has {len(router.routes)} route(s)')
for route in router.routes:
    print(f'  {route.methods} {route.path}')
print('Background removal route OK')
"
```

Expected output:
```
Background removal router has 1 route(s)
  {'POST'} /remove-background
Background removal route OK
```

- [ ] **Step 3: Commit**

```bash
git add api/routes/background_removal.py
git commit -m "feat: add /api/remove-background route for NFT editor"
```

---

### Task 9: Create FastAPI App Entry Point

**Files:**
- Create: `api/index.py`

- [ ] **Step 1: Create the FastAPI app entry point**

Create `api/index.py`:

```python
"""FastAPI application entry point for Vercel Python runtime.

This is the main handler file that Vercel routes all /api/* requests to.
"""

from __future__ import annotations

import logging
import sys
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.models import ErrorResponse, HealthResponse
from api.routes.background_removal import router as background_removal_router
from api.routes.render import router as render_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)

# Create FastAPI app
app = FastAPI(
    title="NFT Face Filter - Processing Backend",
    description=(
        "Python FastAPI backend for NFT face filter processing. "
        "Handles face detection (MediaPipe), background removal (rembg), "
        "and image compositing (Pillow/OpenCV)."
    ),
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# CORS middleware - allow the Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "https://*.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_timing_header(request: Request, call_next):
    """Add X-Processing-Time header to all responses."""
    start = time.monotonic()
    response = await call_next(request)
    elapsed = time.monotonic() - start
    response.headers["X-Processing-Time"] = f"{elapsed:.3f}s"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Catch-all exception handler for unhandled errors."""
    logger.error(f"Unhandled error on {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content=ErrorResponse(
            error="Internal Server Error",
            detail=str(exc) if logger.isEnabledFor(logging.DEBUG) else None,
        ).model_dump(),
    )


# Register route modules
app.include_router(render_router, prefix="/api", tags=["Render"])
app.include_router(background_removal_router, prefix="/api", tags=["Background Removal"])


@app.get(
    "/api/health",
    response_model=HealthResponse,
    tags=["System"],
    summary="Health check",
)
async def health_check() -> HealthResponse:
    """Check the health and availability of backend services."""
    services: dict[str, bool] = {}

    # Check MediaPipe availability
    try:
        import mediapipe

        services["mediapipe"] = True
    except ImportError:
        services["mediapipe"] = False

    # Check rembg availability
    try:
        import rembg

        services["rembg"] = True
    except ImportError:
        services["rembg"] = False

    # Check OpenCV availability
    try:
        import cv2

        services["opencv"] = True
    except ImportError:
        services["opencv"] = False

    # Check CairoSVG availability
    try:
        import cairosvg

        services["cairosvg"] = True
    except ImportError:
        services["cairosvg"] = False

    # Check Pillow availability
    try:
        from PIL import Image

        services["pillow"] = True
    except ImportError:
        services["pillow"] = False

    return HealthResponse(
        status="ok" if all(services.values()) else "degraded",
        version="1.0.0",
        services=services,
    )
```

- [ ] **Step 2: Verify the FastAPI app creates and routes are registered**

Run:
```bash
cd api && python -c "
import sys
sys.path.insert(0, '..')
from api.index import app

# List all registered routes
routes = []
for route in app.routes:
    if hasattr(route, 'methods'):
        routes.append(f'{route.methods} {route.path}')

print('Registered routes:')
for r in sorted(routes):
    print(f'  {r}')

assert any('/api/render' in r for r in routes), 'Missing /api/render route'
assert any('/api/remove-background' in r for r in routes), 'Missing /api/remove-background route'
assert any('/api/health' in r for r in routes), 'Missing /api/health route'

print('FastAPI app OK')
"
```

Expected output:
```
Registered routes:
  {'GET'} /api/health
  {'POST'} /api/remove-background
  {'POST'} /api/render
FastAPI app OK
```

- [ ] **Step 3: Verify the app can start with uvicorn**

Run:
```bash
cd api && timeout 5 python -c "
import uvicorn
from api.index import app
print('App import OK, would start on port 8000')
" || true
```

Expected: Prints confirmation message without errors.

- [ ] **Step 4: Commit**

```bash
git add api/index.py
git commit -m "feat: add FastAPI entry point with health check, CORS, and route registration"
```

---

### Task 10: Create TypeScript API Client

**Files:**
- Create: `src/lib/api-client.ts`

- [ ] **Step 1: Create the TypeScript API client**

Create `src/lib/api-client.ts`:

```typescript
/**
 * TypeScript client for calling the FastAPI processing backend.
 *
 * All endpoints are relative to the same origin (Vercel routes
 * /api/* to the Python FastAPI backend via vercel.json rewrites).
 */

import type { OverlayMode, FaceDetection } from "@/types";

// ---------------------------------------------------------------------------
// Request / Response types (matching Python Pydantic models)
// ---------------------------------------------------------------------------

export interface RenderRequestBody {
  /** Base64-encoded photo (JPEG or PNG). May include data URI prefix. */
  photoBase64: string;
  /** Detected faces from client-side MediaPipe (1-4). */
  faces: FaceDetection[];
  /** Face-to-NFT assignments. */
  assignments: {
    faceIndex: number;
    nftImageUrl: string;
    overlayMode: OverlayMode;
  }[];
  /** JPEG output quality (1-100). Default: 90. */
  outputQuality?: number;
  /** Output format: 'jpeg' or 'png'. Default: 'jpeg'. */
  outputFormat?: "jpeg" | "png";
}

export interface RenderResponseBody {
  /** Base64-encoded result image (no data URI prefix). */
  imageBase64: string;
  /** Result image width in pixels. */
  width: number;
  /** Result image height in pixels. */
  height: number;
  /** Number of faces successfully composited. */
  facesProcessed: number;
  /** Total server processing time in milliseconds. */
  processingTimeMs: number;
}

export interface RemoveBackgroundRequestBody {
  /** Base64-encoded image. May include data URI prefix. */
  imageBase64: string;
}

export interface RemoveBackgroundResponseBody {
  /** Base64-encoded PNG with background removed (alpha channel). */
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

// ---------------------------------------------------------------------------
// Custom error class
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Base fetch helper
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// API methods
// ---------------------------------------------------------------------------

/**
 * Render a photo with NFT face overlays.
 *
 * Sends the captured photo, detected faces, and NFT assignments to the
 * Python backend for server-side compositing.
 *
 * @param request - Render request with photo, faces, and assignments.
 * @returns The composited image as base64 along with metadata.
 */
export async function renderPhoto(
  request: RenderRequestBody,
): Promise<RenderResponseBody> {
  return apiFetch<RenderResponseBody>("/render", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

/**
 * Remove background from an image.
 *
 * Used by the NFT editor for one-tap background removal.
 *
 * @param imageBase64 - Base64-encoded image (may include data URI prefix).
 * @returns PNG image with transparent background as base64.
 */
export async function removeBackground(
  imageBase64: string,
): Promise<RemoveBackgroundResponseBody> {
  return apiFetch<RemoveBackgroundResponseBody>("/remove-background", {
    method: "POST",
    body: JSON.stringify({ imageBase64 }),
  });
}

/**
 * Check backend health and service availability.
 *
 * @returns Health status and availability of each service.
 */
export async function checkHealth(): Promise<HealthResponseBody> {
  return apiFetch<HealthResponseBody>("/health", {
    method: "GET",
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Convert a base64 string (from API response) to a data URI for display.
 *
 * @param base64 - Raw base64 string (no prefix).
 * @param format - Image format ('jpeg' or 'png').
 * @returns Data URI string (e.g. "data:image/jpeg;base64,...").
 */
export function base64ToDataUri(
  base64: string,
  format: "jpeg" | "png" = "jpeg",
): string {
  return `data:image/${format};base64,${base64}`;
}

/**
 * Extract raw base64 from a data URI.
 *
 * @param dataUri - Data URI string (e.g. "data:image/jpeg;base64,...").
 * @returns Raw base64 string.
 */
export function dataUriToBase64(dataUri: string): string {
  if (dataUri.startsWith("data:")) {
    const commaIndex = dataUri.indexOf(",");
    return commaIndex >= 0 ? dataUri.slice(commaIndex + 1) : dataUri;
  }
  return dataUri;
}
```

- [ ] **Step 2: Verify TypeScript client compiles**

Run:
```bash
npx tsc --noEmit src/lib/api-client.ts
```

Expected: No type errors. (If the project has not been scaffolded yet and `@/types` is not resolvable, verify import paths are correct and the file has no syntax errors by checking with `npx tsc --noEmit --skipLibCheck` or by confirming the import paths match the types file from Plan 1 Task 7.)

- [ ] **Step 3: Commit**

```bash
git add src/lib/api-client.ts
git commit -m "feat: add TypeScript API client for FastAPI processing backend"
```

---

### Task 11: Add Local Development Server Script

**Files:**
- Create: `api/dev.py`
- Modify: `package.json` (add script)

- [ ] **Step 1: Create local development server script**

Create `api/dev.py`:

```python
"""Local development server for the FastAPI backend.

Run with: python api/dev.py
Or via npm: npm run dev:api

This starts uvicorn on port 8000 with auto-reload.
In production, Vercel handles this via the Python runtime.
"""

from __future__ import annotations

import sys
from pathlib import Path

# Add project root to Python path so api.* imports work
project_root = str(Path(__file__).resolve().parent.parent)
if project_root not in sys.path:
    sys.path.insert(0, project_root)


def main() -> None:
    """Start the development server."""
    import uvicorn

    print("Starting FastAPI development server...")
    print("API docs: http://localhost:8000/api/docs")
    print("Health:   http://localhost:8000/api/health")
    print()

    uvicorn.run(
        "api.index:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        reload_dirs=[str(Path(__file__).resolve().parent)],
        log_level="info",
    )


if __name__ == "__main__":
    main()
```

- [ ] **Step 2: Add npm script for API development server**

Add the following to the `"scripts"` section in `package.json`:

```json
{
  "scripts": {
    "dev:api": "python api/dev.py"
  }
}
```

This is added alongside existing scripts. Do not remove any existing scripts.

- [ ] **Step 3: Verify the dev server script runs**

Run:
```bash
cd api && python -c "
# Just verify the import works, don't start the server
import sys
from pathlib import Path
project_root = str(Path('.').resolve().parent)
sys.path.insert(0, project_root)
from api.index import app
print(f'App loaded: {app.title}')
print('Dev server script OK')
"
```

Expected output:
```
App loaded: NFT Face Filter - Processing Backend
Dev server script OK
```

- [ ] **Step 4: Commit**

```bash
git add api/dev.py
git commit -m "feat: add local development server script for FastAPI backend"
```

---

### Task 12: Integration Verification and Final Cleanup

**Files:** None new (verification and cleanup only)

- [ ] **Step 1: Verify all Python files have no syntax errors**

Run:
```bash
python -m py_compile api/index.py
python -m py_compile api/models.py
python -m py_compile api/routes/render.py
python -m py_compile api/routes/background_removal.py
python -m py_compile api/services/face_detection.py
python -m py_compile api/services/compositing.py
python -m py_compile api/services/background_removal.py
python -m py_compile api/services/image_utils.py
python -m py_compile api/dev.py
```

Expected: All files compile without errors.

- [ ] **Step 2: Verify all imports resolve**

Run:
```bash
python -c "
import sys
sys.path.insert(0, '.')

# Test all module imports
from api.models import (
    RenderRequest, RenderResponse,
    RemoveBackgroundRequest, RemoveBackgroundResponse,
    OverlayMode, HealthResponse, ErrorResponse,
    FaceDetectionInput, FaceAssignmentInput,
)
print('models OK')

from api.services.image_utils import (
    decode_base64_image, encode_image_to_base64,
    pil_to_cv2, cv2_to_pil,
    fetch_image_from_url, rasterize_svg,
    resize_image_to_fit, create_feathered_mask,
    optimize_output_image,
)
print('image_utils OK')

from api.services.background_removal import (
    remove_background, has_transparency,
    remove_background_if_needed,
)
print('background_removal OK')

from api.services.face_detection import (
    FaceLandmarks, detect_faces,
    get_face_mesh_triangulation,
    create_face_oval_mask,
    FACE_OVAL_INDICES, LEFT_EYE_INDICES, RIGHT_EYE_INDICES,
)
print('face_detection OK')

from api.services.compositing import (
    composite_full_overlay, composite_contoured,
    composite_cutout, composite_face,
    composite_all_faces,
)
print('compositing OK')

from api.routes.render import router as render_router
from api.routes.background_removal import router as bg_router
print('routes OK')

from api.index import app
print('app OK')

print()
print('All imports resolved successfully')
"
```

Expected output:
```
models OK
image_utils OK
background_removal OK
face_detection OK
compositing OK
routes OK
app OK

All imports resolved successfully
```

- [ ] **Step 3: Verify vercel.json is valid JSON**

Run:
```bash
python -c "
import json
with open('vercel.json') as f:
    config = json.load(f)
print(f'Version: {config[\"version\"]}')
print(f'Functions: {list(config.get(\"functions\", {}).keys())}')
print(f'Rewrites: {len(config.get(\"rewrites\", []))}')
print('vercel.json OK')
"
```

Expected output:
```
Version: 2
Functions: ['api/index.py']
Rewrites: 3
vercel.json OK
```

- [ ] **Step 4: Verify requirements.txt has all needed packages**

Run:
```bash
python -c "
with open('requirements.txt') as f:
    packages = [line.strip().split('==')[0] for line in f if line.strip() and not line.startswith('#')]

required = ['fastapi', 'uvicorn', 'pydantic', 'mediapipe', 'rembg', 'onnxruntime', 'Pillow', 'opencv-python-headless', 'numpy', 'httpx', 'CairoSVG', 'python-multipart']

for pkg in required:
    assert pkg in packages, f'Missing required package: {pkg}'
    print(f'  {pkg} OK')

print(f'All {len(required)} required packages present')
"
```

Expected output:
```
  fastapi OK
  uvicorn OK
  pydantic OK
  mediapipe OK
  rembg OK
  onnxruntime OK
  Pillow OK
  opencv-python-headless OK
  numpy OK
  httpx OK
  CairoSVG OK
  python-multipart OK
All 12 required packages present
```

- [ ] **Step 5: Verify complete file structure**

Run:
```bash
find api/ -type f | sort
ls -la requirements.txt vercel.json src/lib/api-client.ts
```

Expected output (file structure):
```
api/__init__.py
api/dev.py
api/index.py
api/models.py
api/routes/__init__.py
api/routes/background_removal.py
api/routes/render.py
api/services/__init__.py
api/services/background_removal.py
api/services/compositing.py
api/services/face_detection.py
api/services/image_utils.py
requirements.txt
vercel.json
src/lib/api-client.ts
```

- [ ] **Step 6: Run end-to-end pipeline test with synthetic data**

Run:
```bash
python -c "
import sys
sys.path.insert(0, '.')
import asyncio
import time
from PIL import Image
import numpy as np

from api.services.image_utils import (
    decode_base64_image, encode_image_to_base64,
)
from api.services.face_detection import FaceLandmarks, FACE_OVAL_INDICES
from api.services.compositing import composite_all_faces
from api.models import OverlayMode

print('=== End-to-End Pipeline Test (Synthetic Data) ===')
print()

# Create a synthetic base photo (400x400 gray)
base = Image.new('RGBA', (400, 400), (128, 128, 128, 255))

# Create a synthetic NFT (red square with partial alpha)
nft = Image.new('RGBA', (100, 100), (255, 0, 0, 220))

# Create synthetic face landmarks (468 points)
rng = np.random.RandomState(42)
landmarks = rng.rand(468, 2).astype(np.float32)
landmarks[:, 0] = landmarks[:, 0] * 100 + 150
landmarks[:, 1] = landmarks[:, 1] * 120 + 140

face = FaceLandmarks(
    index=0,
    landmarks=landmarks,
    bounding_box=(150, 140, 100, 120),
    face_oval_indices=FACE_OVAL_INDICES,
)

# Test each overlay mode
for mode in [OverlayMode.FULL_OVERLAY, OverlayMode.CUTOUT]:
    start = time.monotonic()
    result, count = composite_all_faces(base, [nft], [face], [mode])
    elapsed = (time.monotonic() - start) * 1000
    print(f'{mode.value}: {result.size}, {count} face(s), {elapsed:.0f}ms')
    assert count == 1
    assert result.size == (400, 400)

# Test base64 round-trip
b64 = encode_image_to_base64(base, 'jpeg', 85)
decoded = decode_base64_image(b64)
assert decoded.size == (400, 400)
print(f'Base64 round-trip: OK ({len(b64)} chars)')

# Test multi-face (2 faces)
face2 = FaceLandmarks(
    index=1,
    landmarks=landmarks + 100,
    bounding_box=(250, 240, 100, 120),
    face_oval_indices=FACE_OVAL_INDICES,
)
result_multi, count_multi = composite_all_faces(
    base,
    [nft, nft],
    [face, face2],
    [OverlayMode.FULL_OVERLAY, OverlayMode.CUTOUT],
)
print(f'Multi-face (2): {count_multi} face(s) processed')
assert count_multi == 2

print()
print('All end-to-end tests passed')
"
```

Expected output:
```
=== End-to-End Pipeline Test (Synthetic Data) ===

full_overlay: (400, 400), 1 face(s), <time>ms
cutout: (400, 400), 1 face(s), <time>ms
Base64 round-trip: OK (<chars> chars)
Multi-face (2): 2 face(s) processed

All end-to-end tests passed
```

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "feat: complete Plan 4 - FastAPI processing backend with face detection, background removal, and compositing"
```

Only commit if there were any uncommitted changes from previous tasks. Skip if everything was already committed.
