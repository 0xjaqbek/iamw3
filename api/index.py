"""FastAPI application entry point for Vercel Python runtime."""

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

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)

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

    try:
        import mediapipe
        services["mediapipe"] = True
    except ImportError:
        services["mediapipe"] = False

    try:
        import rembg
        services["rembg"] = True
    except ImportError:
        services["rembg"] = False

    try:
        import cv2
        services["opencv"] = True
    except ImportError:
        services["opencv"] = False

    try:
        import cairosvg
        services["cairosvg"] = True
    except ImportError:
        services["cairosvg"] = False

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
