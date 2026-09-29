import json
import logging
import os
from pathlib import Path
from typing import Any

import torch
import torch.nn.functional as F
from fastapi import FastAPI, HTTPException, Query, Body
from fastapi.responses import JSONResponse
from PIL import Image, ImageFilter, ImageOps, ImageStat
from torchvision import transforms

from training.model import create_model
from training.utils import load_checkpoint

# Optional dependencies: httpx and openai. Install with `pip install httpx openai`.
try:
    import httpx
except Exception:
    httpx = None

try:
    import openai
except Exception:
    openai = None

app = FastAPI(title="CropShield Python Server")

ROOT_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = Path(__file__).resolve().parent / "models" / "best_model.pth"
CLASSES_PATH = Path(__file__).resolve().parent / "app" / "classes.json"
PUBLIC_DIR = ROOT_DIR / "public"
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

logger = logging.getLogger(__name__)

_model: torch.nn.Module | None = None
_class_names: list[str] = []


def _build_eval_transforms() -> transforms.Compose:
    return transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])


def _round_metric(value: float) -> float:
    """Keep validation responses useful without returning noisy precision."""
    return round(float(value), 2)


def inspect_photo_quality(image_path: str) -> dict[str, Any]:
    """Perform inexpensive, model-free checks before disease classification.

    This is intentionally a *quality* gate, not a leaf detector. A later phase
    will decide whether the subject is a crop leaf. Keeping the stages separate
    makes failures explainable to the farmer and avoids treating a weak image as
    a disease-model result.
    """
    try:
        resolved_path = _resolve_image_path(image_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    try:
        with Image.open(resolved_path) as opened_image:
            # Mobile photos may have their orientation stored in EXIF metadata.
            image = ImageOps.exif_transpose(opened_image).convert("RGB")
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Could not open image: {exc}"
        ) from exc

    width, height = image.size
    grayscale = image.convert("L")
    grayscale_stats = ImageStat.Stat(grayscale)
    # Edge variation is a lightweight blur proxy. It is deliberately only one
    # of several checks and does not try to identify the plant or disease.
    edge_stats = ImageStat.Stat(grayscale.filter(ImageFilter.FIND_EDGES))
    brightness = grayscale_stats.mean[0]
    contrast = grayscale_stats.stddev[0]
    sharpness = edge_stats.stddev[0]

    failures: list[dict[str, str]] = []
    if min(width, height) < 320:
        failures.append({
            "code": "image_too_small",
            "message": "The photo is too small to inspect leaf details clearly.",
            "tip": "Move closer to one leaf and use the camera's highest quality setting.",
        })
    if brightness < 35:
        failures.append({
            "code": "too_dark",
            "message": "The photo is too dark to see leaf symptoms reliably.",
            "tip": "Take the photo in daylight and avoid covering the leaf with your shadow.",
        })
    elif brightness > 235:
        failures.append({
            "code": "too_bright",
            "message": "The photo is overexposed, so leaf colour details are missing.",
            "tip": "Avoid direct glare and tap the leaf on your camera screen before taking the photo.",
        })
    if contrast < 12:
        failures.append({
            "code": "low_contrast",
            "message": "The leaf details are too flat to inspect reliably.",
            "tip": "Use even natural light and place the leaf against a contrasting background.",
        })
    if sharpness < 12:
        failures.append({
            "code": "too_blurry",
            "message": "The photo looks blurry, so disease spots may not be visible.",
            "tip": "Hold the camera steady, focus on the leaf, and take another close photo.",
        })

    accepted = not failures
    return {
        "status": "accepted" if accepted else "retake_photo",
        "accepted": accepted,
        "message": (
            "Photo quality is suitable for disease analysis."
            if accepted
            else failures[0]["message"]
        ),
        "reasons": failures,
        "metrics": {
            "width": width,
            "height": height,
            "brightness": _round_metric(brightness),
            "contrast": _round_metric(contrast),
            "sharpness": _round_metric(sharpness),
        },
    }


def _load_class_names(path: Path) -> list[str]:
    if not path.is_file():
        raise FileNotFoundError(
            f"Class mapping not found at '{path}'. "
            "Train the model first or save app/classes.json."
        )
    with open(path, "r", encoding="utf-8") as f:
        mapping = json.load(f)
    return [mapping[str(i)] for i in range(len(mapping))]


def _resolve_image_path(image_path: str) -> Path:
    candidate = Path(image_path)
    if candidate.is_absolute():
        if candidate.is_file():
            return candidate
        raise FileNotFoundError(f"Image not found at absolute path: {candidate}")

    candidates = [
        Path.cwd() / image_path,
        ROOT_DIR / image_path,
        ROOT_DIR / "public" / image_path.lstrip("/"),
        ROOT_DIR / image_path.lstrip("/"),
    ]

    for path in candidates:
        if path.is_file():
            return path

    raise FileNotFoundError(
        f"Image not found. Tried these paths:\n"
        + "\n".join(str(path) for path in candidates)
    )


def _load_model() -> None:
    global _model, _class_names
    if _model is not None and _class_names:
        return

    _class_names = _load_class_names(CLASSES_PATH)
    if not _class_names:
        raise RuntimeError("Class mapping is empty. Cannot load model.")

    model = create_model(num_classes=len(_class_names))
    load_checkpoint(model, MODEL_PATH, device=DEVICE)
    model.to(DEVICE)
    model.eval()
    _model = model
    logger.info(
        "Loaded model from %s on %s with %d classes.",
        MODEL_PATH,
        DEVICE,
        len(_class_names),
    )


@app.on_event("startup")
def startup_event() -> None:
    try:
        _load_model()
    except Exception as exc:
        logger.exception("Failed to initialize inference model.")
        raise RuntimeError("Model startup failed") from exc


@app.get("/")
def read_root() -> dict[str, Any]:
    return {"status": "ok", "service": "python-server"}


@app.get("/health")
def health_check() -> JSONResponse:
    return JSONResponse(status_code=200, content={"status": "healthy", "service": "python-server"})


@app.get("/validate-image")
def validate_image(
    image_path: str = Query(
        ..., description="Relative or absolute path to the uploaded image."
    ),
) -> dict[str, Any]:
    """Check that an uploaded photo is usable before disease inference."""
    return inspect_photo_quality(image_path)


@app.get("/predict")
def predict(
    image_path: str = Query(
        ..., description="Relative or absolute path to the leaf image file."),
    top_k: int = Query(3, description="Number of top predictions to return."),
) -> dict[str, Any]:
    if _model is None or not _class_names:
        raise HTTPException(status_code=500, detail="Model not loaded.")

    try:
        resolved_path = _resolve_image_path(image_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    try:
        image = Image.open(resolved_path).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not open image: {exc}") from exc

    transform = _build_eval_transforms()
    tensor = transform(image).unsqueeze(0).to(DEVICE)

    with torch.no_grad():
        logits = _model(tensor)
        probabilities = F.softmax(logits, dim=1)[0]

    top_k = min(top_k, len(_class_names))
    values, indices = torch.topk(probabilities, top_k)

    top_predictions = [
        {
            "rank": int(idx + 1),
            "class_index": int(indices[idx].item()),
            "class_name": _class_names[indices[idx].item()],
            "score": float(values[idx].item()),
        }
        for idx in range(top_k)
    ]

    predicted_index = int(indices[0].item())
    predicted_class = _class_names[predicted_index]
    confidence = float(values[0].item())

    return {
        "image_path": str(resolved_path),
        "predicted_index": predicted_index,
        "predicted_class": predicted_class,
        "confidence": confidence,
        "top_predictions": top_predictions,
    }


def _node_server_url() -> str:
    return os.environ.get("NODE_SERVER_URL", "http://localhost:3000")


def _fetch_field_profile(user_id: str) -> dict | None:
    """Call the node-server to fetch a field profile for `user_id`.

    Node server expects GET /api/field-profile with userId in the query string.
    """
    if not httpx:
        return None
    try:
        url = f"{_node_server_url()}/api/field-profile"
        resp = httpx.get(url, params={"userId": user_id}, timeout=10.0)
        if resp.status_code == 200:
            return resp.json().get("profile")
    except Exception:
        pass
    return None


def _fetch_weather(lat: float, lon: float) -> dict | None:
    if not httpx:
        return None
    try:
        url = f"{_node_server_url()}/api/weather/forecast"
        resp = httpx.get(url, params={"lat": lat, "lon": lon}, timeout=10.0)
        if resp.status_code == 200:
            return resp.json().get("weather")
    except Exception:
        pass
    return None


def _gather_similar_images(predicted_class: str, limit: int = 6) -> list:
    """Return a list of sample image paths for the predicted class from public/samples/<class>.

    These are returned as filesystem paths; the UI can map them to served URLs.
    """
    samples_dir = PUBLIC_DIR / "samples" / str(predicted_class)
    results = []
    if not samples_dir.exists():
        return results
    for p in sorted(samples_dir.iterdir()):
        if p.is_file():
            results.append(str(p))
            if len(results) >= limit:
                break
    return results


def _call_openai_json(prompt_contents: str, max_tokens: int = 800) -> dict | None:
    """Call OpenAI ChatCompletion and expect a JSON response in assistant content."""
    api_key = os.environ.get("OPENAI_API_KEY") or os.environ.get("OPENAI_KEY")
    if not openai or not api_key:
        return None
    try:
        openai.api_key = api_key
        system = (
            "You are an agricultural diagnosis assistant. Return ONLY a single JSON object"
            " that strictly follows the schema requested. Do not include any explanatory text."
        )
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt_contents},
        ]
        resp = openai.ChatCompletion.create(
            model=os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
            messages=messages,
            temperature=0.0,
            max_tokens=max_tokens,
        )
        text = resp.choices[0].message["content"]
        # attempt to parse JSON out of the assistant text
        try:
            return json.loads(text)
        except Exception:
            # try to extract the first JSON object in the text
            import re

            m = re.search(r"(\{.*\})", text, re.S)
            if m:
                try:
                    return json.loads(m.group(1))
                except Exception:
                    return {"raw": text}
            return {"raw": text}
    except Exception:
        return None


@app.post("/analyze")
def analyze(
    body: dict = Body(...),
):
    """Combined endpoint: runs prediction, fetches field profile and weather, calls OpenAI, returns structured result."""
    if _model is None or not _class_names:
        raise HTTPException(status_code=500, detail="Model not loaded.")

    image_path = body.get("image_path")
    user_id = body.get("user_id")
    lat = body.get("lat")
    lon = body.get("lon")
    supplied_weather = body.get("weather")
    top_k = int(body.get("top_k", 5))

    if not image_path:
        raise HTTPException(status_code=400, detail="image_path is required in body")

    try:
        resolved = _resolve_image_path(image_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    try:
        image = Image.open(resolved).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not open image: {exc}") from exc

    tensor = _build_eval_transforms()(image).unsqueeze(0).to(DEVICE)
    with torch.no_grad():
        logits = _model(tensor)
        probabilities = F.softmax(logits, dim=1)[0]

    top_k = min(top_k, len(_class_names))
    values, indices = torch.topk(probabilities, top_k)

    top_predictions = [
        {
            "rank": int(idx + 1),
            "class_index": int(indices[idx].item()),
            "class_name": _class_names[indices[idx].item()],
            "score": float(values[idx].item()),
        }
        for idx in range(top_k)
    ]

    predicted_index = int(indices[0].item())
    predicted_class = _class_names[predicted_index]
    confidence = float(values[0].item())

    # fetch field profile and weather
    field_profile = None
    if user_id:
        field_profile = _fetch_field_profile(user_id)

    weather = supplied_weather
    if weather is None and lat is not None and lon is not None:
        try:
            weather = _fetch_weather(float(lat), float(lon))
        except Exception:
            weather = None

    similar_images = _gather_similar_images(predicted_class)

    # build prompt for OpenAI
    prompt = (
        "Given the following inputs, produce a single JSON object with keys: "
        "similar_images (array of {url, source, match_score}), probable_causes (array of {cause, confidence}), "
        "symptoms (array of strings), more_info (string), treatment_steps (ordered array of {step_id, title, detail, estimated_days, resources}), "
        "confidence (0-1), recommended_followup (string).\n\n"
        "Inputs:\n"
        f"prediction: {json.dumps({'class': predicted_class, 'confidence': confidence})}\n"
        f"top_predictions: {json.dumps(top_predictions)}\n"
        f"field_profile: {json.dumps(field_profile)}\n"
        f"weather: {json.dumps(weather)}\n"
        f"similar_images: {json.dumps(similar_images)}\n"
        "Return strict JSON only."
    )

    ai_result = _call_openai_json(prompt)

    return {
        "image_path": str(resolved),
        "predicted_index": predicted_index,
        "predicted_class": predicted_class,
        "confidence": confidence,
        "top_predictions": top_predictions,
        "field_profile": field_profile,
        "weather": weather,
        "similar_images": similar_images,
        "ai_analysis": ai_result,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, log_level="info")
