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
