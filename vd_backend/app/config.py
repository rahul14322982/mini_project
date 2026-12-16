import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")


def _csv_set(name: str, default: str) -> set[str]:
    return {x.strip().lower() for x in os.getenv(name, default).split(",") if x.strip()}


HF_SPACE_URL = os.getenv("HF_SPACE_URL", "").strip().rstrip("/")
HF_MODEL_ID = os.getenv("HF_MODEL_ID", "").strip()
HF_TOKEN = os.getenv("HF_TOKEN", "").strip() or None
FAKE_LABELS = _csv_set("FAKE_LABELS", "fake,spoof,deepfake,synthetic,ai,ai-generated,generated,aivoice")
REAL_LABELS = _csv_set("REAL_LABELS", "real,bonafide,human,genuine,authentic,humanvoice")
THRESHOLD = float(os.getenv("THRESHOLD", "0.5"))
MAX_SECONDS = float(os.getenv("MAX_SECONDS", "30"))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "25")) * 1024 * 1024
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
