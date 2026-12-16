"""Loads the voice detector (HF Space AASIST3 ONNX or local HF model) and returns ai_score (0..1)."""
import json
import mimetypes
import threading
import time
from pathlib import Path

import librosa
import requests

from app import config


class LabelMappingError(RuntimeError):
    """The model's labels are not in FAKE_LABELS / REAL_LABELS."""


def compute_ai_score(outputs: list[dict]) -> float:
    """Probability that the voice is AI-generated, from the pipeline's label list."""
    total = sum(float(o["score"]) for o in outputs)
    fake = real = 0.0
    fake_hit = real_hit = False
    for o in outputs:
        label = str(o["label"]).strip().lower()
        if label in config.FAKE_LABELS:
            fake += float(o["score"])
            fake_hit = True
        elif label in config.REAL_LABELS:
            real += float(o["score"])
            real_hit = True

    if fake_hit and real_hit:
        return fake / (fake + real) if (fake + real) > 0 else 0.5
    if fake_hit and total > 0:
        return fake / total
    if real_hit and total > 0:
        return 1.0 - real / total
    labels = [o["label"] for o in outputs]
    raise LabelMappingError(
        f"Model labels {labels} do not match FAKE_LABELS={sorted(config.FAKE_LABELS)} "
        f"or REAL_LABELS={sorted(config.REAL_LABELS)}. Check /api/v1/model-info and "
        f"set FAKE_LABELS (e.g. FAKE_LABELS=label_1) in .env."
    )


class Detector:
    def __init__(self):
        self._pipe = None
        self._space_ready = False
        self._session = requests.Session()
        self._lock = threading.Lock()  # one prediction at a time keeps memory use predictable

    @property
    def using_space(self) -> bool:
        return bool(config.HF_SPACE_URL)

    @property
    def loaded(self) -> bool:
        return self._space_ready if self.using_space else self._pipe is not None

    @property
    def model_name(self) -> str:
        if self.using_space:
            return f"AASIST3 ONNX ({config.HF_SPACE_URL})"
        return config.HF_MODEL_ID

    def load(self):
        if self.using_space:
            headers = {"Authorization": f"Bearer {config.HF_TOKEN}"} if config.HF_TOKEN else {}
            res = self._session.get(f"{config.HF_SPACE_URL}/gradio_api/info", headers=headers, timeout=20)
            res.raise_for_status()
            self._space_ready = True
            return

        if not config.HF_MODEL_ID:
            raise RuntimeError(
                "Set HF_SPACE_URL or HF_MODEL_ID in .env (copy .env.example to .env)."
            )
        from transformers import pipeline  # imported here so tests can replace the loader

        self._pipe = pipeline("audio-classification", model=config.HF_MODEL_ID, token=config.HF_TOKEN)

    @property
    def sampling_rate(self) -> int:
        if self.using_space:
            return 16000
        fe = getattr(self._pipe, "feature_extractor", None)
        return int(getattr(fe, "sampling_rate", 16000))

    def labels(self) -> dict:
        if self.using_space:
            return {"0": "ai", "1": "human"}
        cfg = self._pipe.model.config
        return {str(k): v for k, v in cfg.id2label.items()}

    def _predict_via_space(self, path: str) -> dict:
        duration = None
        try:
            duration = float(librosa.get_duration(path=path))
        except Exception:
            duration = None

        if duration is not None and duration < 0.5:
            raise ValueError("Audio is too short. Please send at least half a second of speech.")

        api_base = f"{config.HF_SPACE_URL}/gradio_api"
        headers = {"Authorization": f"Bearer {config.HF_TOKEN}"} if config.HF_TOKEN else {}
        filename = Path(path).name
        mime_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"

        for attempt in range(3):
            try:
                with open(path, "rb") as f:
                    up_res = self._session.post(
                        f"{api_base}/upload",
                        files={"files": (filename, f, mime_type)},
                        headers=headers,
                        timeout=60,
                    )
                break
            except requests.exceptions.SSLError:
                if attempt == 2:
                    raise
                time.sleep(0.5 * (2**attempt))
        up_res.raise_for_status()
        uploaded = up_res.json()
        if not uploaded:
            raise RuntimeError("HF Space upload returned no file path.")

        call_res = self._session.post(
            f"{api_base}/call/predict",
            json={"data": [{"path": uploaded[0], "meta": {"_type": "gradio.FileData"}}]},
            headers=headers,
            timeout=30,
        )
        call_res.raise_for_status()
        event_id = call_res.json()["event_id"]

        sse_res = self._session.get(f"{api_base}/call/predict/{event_id}", headers=headers, timeout=90)
        sse_res.raise_for_status()

        payload = _parse_gradio_sse(sse_res.text)
        score = float(payload["ai_score"])
        analyzed = round(min(duration, config.MAX_SECONDS), 2) if duration is not None else None
        return {
            "ai_score": round(score, 4),
            "is_ai": score > config.THRESHOLD,
            "result": "Possible AI-generated voice" if score > config.THRESHOLD else "Likely human voice",
            "analyzed_seconds": analyzed,
            "raw_predictions": [
                {"label": "ai", "score": round(score, 4)},
                {"label": "human", "score": round(max(0.0, 1.0 - score), 4)},
            ],
        }

    def predict(self, path: str) -> dict:
        if not self.loaded:
            raise RuntimeError("Model is not loaded.")
        if self.using_space:
            return self._predict_via_space(path)

        sr = self.sampling_rate
        audio, _ = librosa.load(path, sr=sr, mono=True, duration=config.MAX_SECONDS)
        if audio.size < int(sr * 0.5):
            raise ValueError("Audio is too short. Please send at least half a second of speech.")

        with self._lock:
            outputs = self._pipe({"raw": audio, "sampling_rate": sr})

        score = compute_ai_score(outputs)
        return {
            "ai_score": round(score, 4),
            "is_ai": score > config.THRESHOLD,
            "result": "Possible AI-generated voice" if score > config.THRESHOLD else "Likely human voice",
            "analyzed_seconds": round(audio.size / sr, 2),
            "raw_predictions": outputs,
        }


def _parse_gradio_sse(sse_text: str) -> dict:
    """Extract the final JSON payload from a Gradio /call SSE response."""
    event_name = None
    for raw_line in sse_text.splitlines():
        line = raw_line.strip()
        if line.startswith("event:"):
            event_name = line[len("event:"):].strip()
        elif line.startswith("data:"):
            data_str = line[len("data:"):].strip()
            if event_name == "error":
                raise RuntimeError(f"HF Space prediction failed: {data_str}")
            if event_name == "complete":
                parsed = json.loads(data_str)
                if isinstance(parsed, list) and parsed and isinstance(parsed[0], dict):
                    return parsed[0]
                if isinstance(parsed, dict):
                    return parsed
    raise RuntimeError(f"Unexpected response from HF Space: {sse_text[:300]}")


detector = Detector()
