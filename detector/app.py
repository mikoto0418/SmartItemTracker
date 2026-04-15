import io
import os
from functools import lru_cache
from typing import List, Optional

import requests
from fastapi import FastAPI, HTTPException
from PIL import Image
from pydantic import BaseModel, Field

try:
    from ultralytics import YOLO
except ImportError:  # pragma: no cover
    YOLO = None


APP_TITLE = "SmartItemTracker Detector"
MODEL_PATH = os.getenv("DETECTOR_MODEL_PATH", "yolov8n.pt")
USE_MOCK = os.getenv("DETECTOR_USE_MOCK", "false").lower() == "true"
DEFAULT_CONFIDENCE = float(os.getenv("DETECTOR_CONFIDENCE", "0.25"))

app = FastAPI(title=APP_TITLE)


class DetectRequest(BaseModel):
    image_url: Optional[str] = None
    target_labels: List[str] = Field(default_factory=list)
    confidence: float = DEFAULT_CONFIDENCE


class DetectResponse(BaseModel):
    success: bool
    data: dict


@lru_cache(maxsize=1)
def get_model():
    if YOLO is None:
      raise RuntimeError("ultralytics is not installed")
    return YOLO(MODEL_PATH)


def fetch_image(image_url: str) -> Image.Image:
    response = requests.get(image_url, timeout=15)
    response.raise_for_status()
    return Image.open(io.BytesIO(response.content)).convert("RGB")


def run_mock_detection(target_labels: List[str]) -> List[dict]:
    label = target_labels[0] if target_labels else "cell phone"
    return [
        {
            "label": label,
            "confidence": 0.91,
            "bbox": {
                "x": 96,
                "y": 72,
                "width": 260,
                "height": 420,
            },
        }
    ]


def run_yolo_detection(image: Image.Image, target_labels: List[str], confidence: float) -> List[dict]:
    model = get_model()
    results = model.predict(source=image, conf=confidence, verbose=False)
    detections: List[dict] = []

    for result in results:
        names = result.names
        for box in result.boxes:
            cls_idx = int(box.cls[0].item())
            label = names.get(cls_idx, str(cls_idx))

            if target_labels and label not in target_labels:
                continue

            x1, y1, x2, y2 = box.xyxy[0].tolist()
            detections.append(
                {
                    "label": label,
                    "confidence": float(box.conf[0].item()),
                    "bbox": {
                        "x": int(round(x1)),
                        "y": int(round(y1)),
                        "width": int(round(x2 - x1)),
                        "height": int(round(y2 - y1)),
                    },
                }
            )

    detections.sort(key=lambda item: item["confidence"], reverse=True)
    return detections


@app.get("/health")
def health():
    return {
        "status": "ok",
        "mode": "mock" if USE_MOCK else "yolo",
        "model_path": MODEL_PATH,
    }


@app.post("/detect", response_model=DetectResponse)
def detect(request: DetectRequest):
    if not request.image_url:
        raise HTTPException(status_code=400, detail="Missing image_url")

    if USE_MOCK:
        detections = run_mock_detection(request.target_labels)
        return {"success": True, "data": {"detections": detections}}

    try:
        image = fetch_image(request.image_url)
        detections = run_yolo_detection(image, request.target_labels, request.confidence)
        return {"success": True, "data": {"detections": detections}}
    except RuntimeError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except Exception as error:  # pragma: no cover
        raise HTTPException(status_code=500, detail=f"Detection failed: {error}") from error
