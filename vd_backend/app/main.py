from contextlib import asynccontextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from app import config
from app.detector import LabelMappingError, detector

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac", ".amr", ".3gp", ".webm", ".mp4"}
NOTE = "Voice detection is an estimate, not proof of cloning."


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load the model once at startup so the first user request is not slow.
    await run_in_threadpool(detector.load)
    yield


app = FastAPI(title="Voice Detector API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "Voice Detector API is running", "docs": "/docs"}


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": detector.loaded, "model": detector.model_name}


@app.get("/api/v1/model-info")
def model_info():
    """Shows the model's real labels so you can set FAKE_LABELS / REAL_LABELS correctly."""
    return {
        "model": detector.model_name,
        "model_labels": detector.labels(),
        "fake_labels": sorted(config.FAKE_LABELS),
        "real_labels": sorted(config.REAL_LABELS),
        "threshold": config.THRESHOLD,
        "sampling_rate": detector.sampling_rate,
    }


@app.post("/api/v1/analyze")
async def analyze(file: UploadFile = File(...)):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"Unsupported audio type '{suffix}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}")

    content = await file.read()
    if not content:
        raise HTTPException(400, "Uploaded file is empty.")
    if len(content) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"Audio file is larger than {config.MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")

    temp_path = None
    try:
        with NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            temp_path = tmp.name
        result = await run_in_threadpool(detector.predict, temp_path)
    except ValueError as exc:  # e.g. audio too short
        raise HTTPException(400, str(exc))
    except LabelMappingError as exc:
        raise HTTPException(500, str(exc))
    except Exception as exc:  # undecodable audio, model failure, ...
        raise HTTPException(422, f"Could not analyze this audio: {exc}")
    finally:
        if temp_path and Path(temp_path).exists():
            Path(temp_path).unlink()

    return {"filename": file.filename, **result, "note": NOTE}
