# Voice Detector Backend (Hugging Face model only)

One endpoint: send an audio file, get back `ai_score` (0 to 1). The result
rule is the same as your app: `ai_score > 0.5` means "Possible AI-generated voice".

## Run it (Windows PowerShell)

```powershell
cd path\to\vd_backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env        # then open .env and set HF_MODEL_ID
uvicorn app.main:app --reload
```

The model downloads on the first start (needs internet), so the first start is slow.
After that the model stays loaded and each request is fast.

Open http://127.0.0.1:8000/docs and try `POST /api/v1/analyze`.

## Step 1 after starting: check the labels

Open http://127.0.0.1:8000/api/v1/model-info. It shows the model's real labels.

- Labels like `real` / `fake`: nothing to do.
- Labels like `LABEL_0` / `LABEL_1`: find out from the model's page which one means fake,
  then set `FAKE_LABELS=label_1` in `.env` and restart.

If the labels are not recognised, the API returns a clear error. It never guesses,
because a wrong guess would flip real and fake.

## API

`GET /health` - is the server up and the model loaded.

`GET /api/v1/model-info` - model labels and settings.

`POST /api/v1/analyze` - multipart form, field name `file`.

```json
{
  "filename": "speech.wav",
  "ai_score": 0.83,
  "is_ai": true,
  "result": "Possible AI-generated voice",
  "analyzed_seconds": 5.0,
  "raw_predictions": [{"label": "fake", "score": 0.83}, {"label": "real", "score": 0.17}],
  "note": "Voice detection is an estimate, not proof of cloning."
}
```

Errors come back as `{"detail": "..."}` with status 400 (bad or too-short file),
413 (too big), 422 (audio could not be decoded) or 500 (label mapping problem).

## Connecting the web frontend

```javascript
const API = "http://127.0.0.1:8000";   // later: your deployed backend URL

async function analyze(fileOrBlob, name) {
  const form = new FormData();
  form.append("file", fileOrBlob, name);          // field name must be "file"
  const res = await fetch(`${API}/api/v1/analyze`, { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail);
  return data;                                     // data.ai_score, data.result
}
```

- **Do not set the Content-Type header yourself.** The browser adds the multipart boundary.
- **Recording in the browser:** `MediaRecorder` makes `.webm` in Chrome/Firefox and `.mp4`
  in Safari. The backend accepts both, but decoding them needs **ffmpeg** installed on the
  server (same for `.m4a`, `.aac`, `.amr`, `.3gp`). WAV and MP3 normally work without it.
- **Before going live:** set `ALLOWED_ORIGINS` in `.env` to your site's address instead of `*`.

## Keep your Firebase code on the frontend

Like your Flutter app, the backend does not touch Firebase. After you get the response, the
web app saves history itself with the Firebase JS SDK, using the same fields:
`userId`, `filename`, `aiScore`, `result`, `timestamp`. Make sure your Firestore security
rules only let a user read and write documents where `userId` equals their own uid.

## Limits

- Only the first `MAX_SECONDS` (default 30) of each file are analysed.
- Results are estimates for the chosen model. They are not proof, and they have not been
  tested on your own audio.
