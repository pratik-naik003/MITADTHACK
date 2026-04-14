"""Crop image analysis endpoint — upload a leaf image for AI diagnosis."""

from __future__ import annotations

import shutil
import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, Query, UploadFile

from ai.crop_analyzer import analyze_crop_image
from config.settings import get_settings

router = APIRouter(prefix="/ai/crop-analysis", tags=["AI Crop Analysis"])


@router.post("/analyze")
async def analyze_image(
    image: UploadFile = File(...),
    soil_moisture: float | None = Query(default=None),
    temperature: float | None = Query(default=None),
) -> dict[str, Any]:
    """
    Upload a plant leaf image for AI-powered crop analysis.

    Optionally provide soil_moisture and temperature for
    environment-aware diagnosis.
    """
    # Save uploaded file to a temp location
    suffix = Path(image.filename or "upload.jpg").suffix or ".jpg"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(image.file, tmp)
        tmp_path = tmp.name

    try:
        result = analyze_crop_image(
            tmp_path,
            soil_moisture=soil_moisture,
            temperature=temperature,
        )
        return {"status": "ok", "analysis": result}
    finally:
        # Clean up temp file
        Path(tmp_path).unlink(missing_ok=True)
