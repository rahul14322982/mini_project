
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";


// ======================================================
// 1. FIREBASE CONFIGURATION
// ======================================================

const firebaseConfig = {
  apiKey: "AIzaSyCa3--NkaOC60kp4BIuEXpSNd4IRjvtj6Q",
  authDomain: "miniproject-9a132.firebaseapp.com",
  projectId: "miniproject-9a132",
  storageBucket: "miniproject-9a132.firebasestorage.app",
  messagingSenderId: "541039057150",
  appId: "1:541039057150:web:08158182039416335fedaf",
  measurementId: "G-QMCTFXJT89",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const googleProvider = new GoogleAuthProvider();


// ======================================================
// 2. CONFIGURATION
// ======================================================

const STORAGE_KEY_API = "vd_api_base";
const STORAGE_KEY_HISTORY = "vd_history";

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const ALLOWED_EXTS = [
  ".wav",
  ".mp3",
  ".flac",
  ".ogg",
  ".m4a",
  ".aac",
  ".amr",
  ".3gp",
  ".webm",
  ".mp4",
];


// ======================================================
// 3. HTML ELEMENT REFERENCES
// ======================================================

const els = {
  mainTopbar: document.getElementById("mainTopbar"),
  subTopbar: document.getElementById("subTopbar"),
  subTopbarTitle: document.getElementById("subTopbarTitle"),
  backBtn: document.getElementById("backBtn"),

  backToHomeBtn: document.getElementById("backToHomeBtn"),
 resultIconCircle: document.getElementById("resultIconCircle"),
 resultIcon: document.getElementById("resultIcon"),

  bottomNav: document.getElementById("bottomNav"),
  navItems: document.querySelectorAll(".nav-item"),

  views: {
    home: document.getElementById("viewHome"),
    import: document.getElementById("viewImport"),
    result: document.getElementById("viewResult"),
    history: document.getElementById("viewHistory"),
    settings: document.getElementById("viewSettings"),
  },

  callAlertBtn: document.getElementById("callAlertBtn"),
  callAlertState: document.getElementById("callAlertState"),

  authActionBtn: document.getElementById("authActionBtn"),
  profileBtn: document.getElementById("profileBtn"),

  openImportCard: document.getElementById("openImportCard"),
  viewAllBtn: document.getElementById("viewAllBtn"),

  recentList: document.getElementById("recentList"),
  detectionInsights: document.getElementById("detectionInsights"),
  detectionInsightsStatus: document.getElementById("detectionInsightsStatus"),
  insightTotal: document.getElementById("insightTotal"),
  insightAi: document.getElementById("insightAi"),
  insightHuman: document.getElementById("insightHuman"),
  insightRate: document.getElementById("insightRate"),
  fullHistoryList: document.getElementById("fullHistoryList"),
  historySyncBadge: document.getElementById("historySyncBadge"),

  importDropArea: document.getElementById("importDropArea"),
  fileInput: document.getElementById("fileInput"),
  selectAudioBtn: document.getElementById("selectAudioBtn"),

  micToggleBtn: document.getElementById("micToggleBtn"),
  micBox: document.getElementById("micBox"),
  waveformCanvas: document.getElementById("waveformCanvas"),
  recordBtn: document.getElementById("recordBtn"),
  recordTimer: document.getElementById("recordTimer"),

  selectedFileBox: document.getElementById("selectedFileBox"),
  selectedFileName: document.getElementById("selectedFileName"),
  selectedFileSize: document.getElementById("selectedFileSize"),
  audioPlayer: document.getElementById("audioPlayer"),

  analyzeBtn: document.getElementById("analyzeBtn"),
  analyzeSpinner: document.getElementById("analyzeSpinner"),
  analyzeBtnText: document.getElementById("analyzeBtnText"),

  importError: document.getElementById("importError"),

  resultBadge: document.getElementById("resultBadge"),
  resultScorePct: document.getElementById("resultScorePct"),
  resultMeterFill: document.getElementById("resultMeterFill"),
  resultFilename: document.getElementById("resultFilename"),
  resultDuration: document.getElementById("resultDuration"),
  resultRawList: document.getElementById("resultRawList"),
  resultSyncStatus: document.getElementById("resultSyncStatus"),
  resultNote: document.getElementById("resultNote"),

  analyzeAnotherBtn: document.getElementById("analyzeAnotherBtn"),

  settingsUserText: document.getElementById("settingsUserText"),
  settingsAuthBtn: document.getElementById("settingsAuthBtn"),

  backendDot: document.getElementById("backendDot"),
  backendStatusText: document.getElementById("backendStatusText"),

  apiBaseInput: document.getElementById("apiBaseInput"),
  saveApiBtn: document.getElementById("saveApiBtn"),
  modelInfoText: document.getElementById("modelInfoText"),

  authModal: document.getElementById("authModal"),
  authModalTitle: document.getElementById("authModalTitle"),
  closeAuthModal: document.getElementById("closeAuthModal"),

  authSignedOutPane: document.getElementById("authSignedOutPane"),
  authSignedInPane: document.getElementById("authSignedInPane"),

  authTabSignIn: document.getElementById("authTabSignIn"),
  authTabSignUp: document.getElementById("authTabSignUp"),

  authForm: document.getElementById("authForm"),
  authEmail: document.getElementById("authEmail"),
  authPassword: document.getElementById("authPassword"),
  authSubmitBtn: document.getElementById("authSubmitBtn"),

  googleSignInBtn: document.getElementById("googleSignInBtn"),
  authError: document.getElementById("authError"),

  profileAvatar: document.getElementById("profileAvatar"),
  profileName: document.getElementById("profileName"),
  profileEmail: document.getElementById("profileEmail"),

  signOutBtn: document.getElementById("signOutBtn"),
};


// ======================================================
// 4. APPLICATION STATE
// ======================================================

let apiBase =
  localStorage.getItem(STORAGE_KEY_API) ||
  "https://mini-project-dvwr.onrender.com";

els.apiBaseInput.value = apiBase;

let currentUser = null;
let unsubscribeFirestore = null;

let authMode = "signin";

let selectedBlob = null;
let selectedName = "";

let currentObjectUrl = null;

let historyItems = loadLocalHistory();

let mediaRecorder = null;
let recordedChunks = [];
let recordStream = null;

let timerInterval = null;
let recordStartMs = 0;

let audioCtx = null;
let analyser = null;
let rafId = null;

let analysisInProgress = false;


// Wait until Firebase restores the user's authentication state.

let resolveAuthReady;

const authStateReady = new Promise((resolve) => {
  resolveAuthReady = resolve;
});

let authReadyResolved = false;


// ======================================================
// 5. NAVIGATION
// ======================================================

function navigateTo(viewName) {
  if (!els.views[viewName]) return;

  Object.entries(els.views).forEach(([key, node]) => {
    node.classList.toggle("active", key === viewName);
  });

  const isSub =
    viewName === "import" ||
    viewName === "result";

  els.mainTopbar.classList.toggle("hidden", isSub);
  els.subTopbar.classList.toggle("hidden", !isSub);
  els.bottomNav.classList.toggle("hidden", isSub);

  if (viewName === "import") {
    els.subTopbarTitle.textContent = "Import Recording";
  }

  if (viewName === "result") {
    els.subTopbarTitle.textContent = "Analysis Result";
  }

  els.navItems.forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.dataset.tab === viewName
    );
  });
  document.querySelector(".app-viewport")
  .classList.toggle("result-mode", viewName === "result");
}

els.navItems.forEach((btn) => {
  btn.addEventListener("click", () => {
    navigateTo(btn.dataset.tab);
  });
});

els.openImportCard.addEventListener("click", () => {
  navigateTo("import");
});

els.viewAllBtn.addEventListener("click", () => {
  navigateTo("history");
});

els.backBtn.addEventListener("click", () => {
  navigateTo("home");
});

els.analyzeAnotherBtn.addEventListener("click", () => {
  resetImportView();
  navigateTo("import");
});

els.backToHomeBtn.addEventListener("click", () => {
    resetImportView();
    navigateTo("home");
});



// ======================================================
// 7. FIREBASE AUTHENTICATION
// ======================================================

function openAuthModal() {
  els.authError.classList.add("hidden");
  els.authModal.classList.remove("hidden");
}

function closeAuthModal() {
  els.authModal.classList.add("hidden");
}

els.authActionBtn.addEventListener("click", openAuthModal);
els.profileBtn.addEventListener("click", openAuthModal);
els.settingsAuthBtn.addEventListener("click", openAuthModal);
els.closeAuthModal.addEventListener("click", closeAuthModal);


// Sign In tab

els.authTabSignIn.addEventListener("click", () => {
  authMode = "signin";

  els.authTabSignIn.classList.add("active");
  els.authTabSignUp.classList.remove("active");

  els.authSubmitBtn.textContent = "Sign In";
  els.authModalTitle.textContent = "Sign In";

  els.authPassword.autocomplete = "current-password";
});


// Create Account tab

els.authTabSignUp.addEventListener("click", () => {
  authMode = "signup";

  els.authTabSignUp.classList.add("active");
  els.authTabSignIn.classList.remove("active");

  els.authSubmitBtn.textContent = "Create Account";
  els.authModalTitle.textContent = "Create Account";

  els.authPassword.autocomplete = "new-password";
});


// Email Authentication

els.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  els.authError.classList.add("hidden");

  const email = els.authEmail.value.trim();
  const password = els.authPassword.value;

  els.authSubmitBtn.disabled = true;
  els.authSubmitBtn.textContent = "Please wait...";

  try {
    if (authMode === "signin") {
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
    } else {
      await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
    }

    closeAuthModal();
    els.authForm.reset();

  } catch (err) {
    els.authError.textContent = getAuthErrorMessage(err);
    els.authError.classList.remove("hidden");

  } finally {
    els.authSubmitBtn.disabled = false;

    els.authSubmitBtn.textContent =
      authMode === "signin"
        ? "Sign In"
        : "Create Account";
  }
});


// Google Authentication

els.googleSignInBtn.addEventListener("click", async () => {
  els.authError.classList.add("hidden");
  els.googleSignInBtn.disabled = true;

  try {
    await signInWithPopup(auth, googleProvider);

    closeAuthModal();

  } catch (err) {
    els.authError.textContent = getAuthErrorMessage(err);
    els.authError.classList.remove("hidden");

  } finally {
    els.googleSignInBtn.disabled = false;
  }
});


// Sign Out

els.signOutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    closeAuthModal();
  } catch (err) {
    els.authError.textContent = err.message;
    els.authError.classList.remove("hidden");
  }
});


function getAuthErrorMessage(err) {
  const messages = {
    "auth/invalid-email": "Invalid email address.",
    "auth/user-not-found": "Account does not exist.",
    "auth/wrong-password": "Incorrect password.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/email-already-in-use": "This email is already registered.",
    "auth/weak-password": "Password must contain at least 6 characters.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/unauthorized-domain": "This website domain is not authorized in Firebase.",
    "auth/network-request-failed": "Network connection failed.",
  };

  return messages[err.code] || err.message || "Authentication failed.";
}


// ======================================================
// 8. FIREBASE AUTH STATE LISTENER
// ======================================================

onAuthStateChanged(auth, (user) => {

  currentUser = user;

  // Resolve authentication readiness only once.

  if (!authReadyResolved) {
    authReadyResolved = true;
    resolveAuthReady(user);
  }

  // Remove previous Firestore listener.

  if (unsubscribeFirestore) {
    unsubscribeFirestore();
    unsubscribeFirestore = null;
  }


  if (user) {

    // Signed In UI

    els.authSignedOutPane.classList.add("hidden");
    els.authSignedInPane.classList.remove("hidden");

    els.authModalTitle.textContent = "Account";

    els.profileName.textContent =
      user.displayName || "Voice Detector User";

    els.profileEmail.textContent =
      user.email || user.uid;

    els.profileAvatar.textContent =
      (user.displayName || user.email || "U")[0].toUpperCase();

    els.settingsUserText.textContent =
      `Signed in as ${user.email || user.uid}`;

    els.settingsAuthBtn.textContent = "Manage Account";

    els.authActionBtn.title = "Account signed in";

    els.historySyncBadge.textContent = "Firebase Synced";

    setDetectionInsightsLoading();

    // Subscribe to this user's Firestore history.

    const q = query(
      collection(db, "analyses"),
      where("userId", "==", user.uid)
    );

    unsubscribeFirestore = onSnapshot(
      q,

      (snapshot) => {

        const docs = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));

        renderDetectionInsights(docs);

        docs.sort((a, b) => {
          const ta = Number(
            a.createdAtMs ||
            (a.createdAt?.toMillis
              ? a.createdAt.toMillis()
              : 0)
          );

          const tb = Number(
            b.createdAtMs ||
            (b.createdAt?.toMillis
              ? b.createdAt.toMillis()
              : 0)
          );

          return tb - ta;
        });

        historyItems = docs.slice(0, 30);

        els.historySyncBadge.textContent = "Firebase Synced";
        els.historySyncBadge.title = "";

        renderHistory();
      },

      (err) => {

        console.error("Firestore read error:", err);

        els.historySyncBadge.textContent = "Local (Firebase Error)";
        els.historySyncBadge.title = err.message;

        setDetectionInsightsError(err);

        historyItems = loadLocalHistory();

        renderHistory();
      }
    );

  } else {

    // Signed Out UI

    els.authSignedOutPane.classList.remove("hidden");
    els.authSignedInPane.classList.add("hidden");

    els.authModalTitle.textContent = "Sign In";

    els.settingsUserText.textContent =
      "Not signed in (using local history)";

    els.settingsAuthBtn.textContent =
      "Sign In / Create Account";

    els.authActionBtn.title = "Sign In";

    els.historySyncBadge.textContent = "Local";

    setDetectionInsightsSignedOut();

    historyItems = loadLocalHistory();

    renderHistory();
  }
});


// ======================================================
// 9. LOCAL STORAGE HISTORY
// ======================================================

function loadLocalHistory() {
  try {
    const data = JSON.parse(
      localStorage.getItem(STORAGE_KEY_HISTORY) || "[]"
    );

    return Array.isArray(data) ? data : [];

  } catch (err) {
    console.error("Local history error:", err);
    return [];
  }
}


function saveLocalHistory(entry) {
  const local = loadLocalHistory();

  local.unshift(entry);

  localStorage.setItem(
    STORAGE_KEY_HISTORY,
    JSON.stringify(local.slice(0, 30))
  );

  historyItems = local.slice(0, 30);

  renderHistory();
}


// ======================================================
// 10. FILE SELECTION
// ======================================================

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}


function showImportError(message) {
  els.importError.textContent = message;
  els.importError.classList.remove("hidden");
}


function clearImportError() {
  els.importError.textContent = "";
  els.importError.classList.add("hidden");
}


function setSelectedAudio(blob, filename) {

  clearImportError();

  if (!blob || blob.size === 0) {
    showImportError("Audio file is empty.");
    return;
  }

  if (blob.size > MAX_FILE_BYTES) {
    showImportError("Audio file exceeds the 25 MB limit.");
    return;
  }

  const lower = filename.toLowerCase();

  if (!ALLOWED_EXTS.some((ext) => lower.endsWith(ext))) {
    showImportError("Unsupported audio format.");
    return;
  }

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
  }

  currentObjectUrl = URL.createObjectURL(blob);

  selectedBlob = blob;
  selectedName = filename;

  els.selectedFileName.textContent = filename;
  els.selectedFileSize.textContent = formatBytes(blob.size);

  els.audioPlayer.src = currentObjectUrl;

  els.selectedFileBox.classList.remove("hidden");
}


els.selectAudioBtn.addEventListener("click", () => {
  els.fileInput.click();
});


els.fileInput.addEventListener("change", () => {
  const file = els.fileInput.files?.[0];

  if (file) {
    setSelectedAudio(file, file.name);
  }

  // Allow selecting the same file again.

  els.fileInput.value = "";
});


// Drag and Drop

els.importDropArea.addEventListener("dragover", (e) => {
  e.preventDefault();
});

els.importDropArea.addEventListener("drop", (e) => {
  e.preventDefault();

  const file = e.dataTransfer?.files?.[0];

  if (file) {
    setSelectedAudio(file, file.name);
  }
});


// ======================================================
// 11. MICROPHONE RECORDING
// ======================================================

els.micToggleBtn.addEventListener("click", () => {
  els.micBox.classList.toggle("hidden");
});


function drawLiveWaveform() {

  if (!analyser) return;

  const ctx = els.waveformCanvas.getContext("2d");

  const width = els.waveformCanvas.width;
  const height = els.waveformCanvas.height;

  const data = new Uint8Array(analyser.fftSize);

  analyser.getByteTimeDomainData(data);

  ctx.clearRect(0, 0, width, height);

  ctx.strokeStyle = "#c7c9ff";
  ctx.lineWidth = 2;

  ctx.beginPath();

  const slice = width / data.length;

  for (let i = 0; i < data.length; i++) {

    const y =
      ((data[i] / 128.0) * height) / 2;

    if (i === 0) {
      ctx.moveTo(0, y);
    } else {
      ctx.lineTo(i * slice, y);
    }
  }

  ctx.stroke();

  rafId = requestAnimationFrame(drawLiveWaveform);
}


els.recordBtn.addEventListener("click", async () => {

  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    return;
  }

  try {

    recordStream =
      await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

    const mimeType = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
    ].find((type) =>
      MediaRecorder.isTypeSupported(type)
    );

    recordedChunks = [];

    mediaRecorder = mimeType
      ? new MediaRecorder(recordStream, { mimeType })
      : new MediaRecorder(recordStream);


    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        recordedChunks.push(e.data);
      }
    };


    mediaRecorder.onstop = () => {

      const actual =
        mediaRecorder.mimeType || "audio/webm";

      const ext = actual.includes("mp4")
        ? ".mp4"
        : ".webm";

      const stamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .slice(0, 19);

      const recordedBlob = new Blob(
        recordedChunks,
        { type: actual }
      );

      setSelectedAudio(
        recordedBlob,
        `recording-${stamp}${ext}`
      );

      stopMicResources();
    };


    audioCtx = new AudioContext();

    const source =
      audioCtx.createMediaStreamSource(recordStream);

    analyser = audioCtx.createAnalyser();

    analyser.fftSize = 1024;

    source.connect(analyser);

    drawLiveWaveform();


    mediaRecorder.start();

    recordStartMs = Date.now();

    els.recordBtn.classList.add("recording");
    els.recordBtn.textContent = "Stop Recording";


    timerInterval = setInterval(() => {

      const seconds = Math.floor(
        (Date.now() - recordStartMs) / 1000
      );

      const minutes = Math.floor(seconds / 60);
      const remaining = seconds % 60;

      els.recordTimer.textContent =
        `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;

    }, 250);

  } catch (err) {

    stopMicResources();

    showImportError(
      `Microphone error: ${err.message}`
    );
  }
});


function stopMicResources() {

  clearInterval(timerInterval);

  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  if (audioCtx) {
    audioCtx.close().catch(() => {});
  }

  if (recordStream) {
    recordStream.getTracks().forEach((track) => {
      track.stop();
    });
  }

  audioCtx = null;
  analyser = null;
  recordStream = null;

  els.recordBtn.classList.remove("recording");
  els.recordBtn.textContent = "Start Recording";

  els.recordTimer.textContent = "00:00";
}


// ======================================================
// 12. TIMESTAMP
// ======================================================

function formatTimestamp(date) {

  const pad = (n, length = 2) =>
    String(n).padStart(length, "0");

  return (
    `${date.getFullYear()}-` +
    `${pad(date.getMonth() + 1)}-` +
    `${pad(date.getDate())} ` +
    `${pad(date.getHours())}:` +
    `${pad(date.getMinutes())}:` +
    `${pad(date.getSeconds())}.` +
    `${pad(date.getMilliseconds(), 3)}`
  );
}


// ======================================================
// 13. SAVE ANALYSIS TO FIREBASE
// ======================================================

async function persistAnalysis(entry) {

  // Save locally first.

  saveLocalHistory(entry);

  // IMPORTANT:
  // Wait for Firebase to restore authentication state.

  await authStateReady;

  currentUser = auth.currentUser;

  console.log("Firebase Auth User:", currentUser);


  // User not signed in.

  if (!currentUser) {

    return {
      ok: false,
      message:
        "Saved locally. Sign in (top-right) to save to Firebase.",
    };
  }


  try {

    // Save analysis in Firestore.

    await addDoc(
      collection(db, "analyses"),
      {
        userId: currentUser.uid,

        filename: entry.filename,

        aiScore: entry.aiScore,

        isAi: entry.isAi,

        result: entry.result,

        analyzedSeconds:
          entry.analyzedSeconds ?? null,

        rawPredictions:
          entry.rawPredictions || [],

        note: entry.note || "",

        timestamp: entry.timestamp,

        createdAtMs: entry.createdAtMs,

        createdAt: serverTimestamp(),
      }
    );


    els.historySyncBadge.textContent =
      "Firebase Synced";

    return {
      ok: true,
      message: "Saved to Firebase Firestore.",
    };

  } catch (err) {

    console.error("Firebase save error:", err);

    els.historySyncBadge.textContent =
      "Local (Save Failed)";

    els.historySyncBadge.title =
      err.message || "Firestore write failed";

    return {
      ok: false,
      message: `Firebase save failed: ${err.message}`,
    };
  }
}


// ======================================================
// 14. ANALYZE AUDIO
// ======================================================

els.analyzeBtn.addEventListener("click", async () => {

  if (!selectedBlob || analysisInProgress) {
    return;
  }

  clearImportError();

  analysisInProgress = true;

  els.analyzeBtn.disabled = true;

  els.analyzeSpinner.classList.remove("hidden");

  els.analyzeBtnText.textContent = "Analyzing...";


  try {

    const form = new FormData();

    form.append(
      "file",
      selectedBlob,
      selectedName
    );


    // Send audio to FastAPI backend.

    const res = await fetch(
      `${apiBase}/api/v1/analyze`,
      {
        method: "POST",
        body: form,
      }
    );


    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(
        data.detail || `HTTP ${res.status}`
      );
    }


    // Validate backend response.

    const aiScore = Number(data.ai_score);

    if (
      !Number.isFinite(aiScore) ||
      aiScore < 0 ||
      aiScore > 1
    ) {
      throw new Error(
        "Backend returned an invalid AI probability."
      );
    }


    const now = new Date();

    const isAi = Boolean(data.is_ai);

    const entry = {

      filename:
        data.filename || selectedName,

      aiScore,

      isAi,

      result: isAi
        ? "Possible AI-generated voice"
        : "Human-like voice",

      analyzedSeconds:
        data.analyzed_seconds ?? null,

      rawPredictions:
        Array.isArray(data.raw_predictions)
          ? data.raw_predictions
          : [],

      note:
        data.note || "",

      timestamp:
        formatTimestamp(now),

      createdAtMs:
        now.getTime(),
    };


    // Save and display result.

    const syncState =
      await persistAnalysis(entry);

    showResultDetail(entry, syncState);

  } catch (err) {

    console.error("Audio analysis error:", err);

    showImportError(
      err.message || "Analysis failed."
    );

  } finally {

    analysisInProgress = false;

    els.analyzeBtn.disabled = false;

    els.analyzeSpinner.classList.add("hidden");

    els.analyzeBtnText.textContent =
      "Analyze Voice";
  }
});


// ======================================================
// 15. DISPLAY ANALYSIS RESULT
// ======================================================

function isAiAnalysis(item) {
  return Boolean(item.isAi ?? (Number(item.aiScore) > 0.5));
}

function showResultDetail(item, syncState = null) {

    const score = Number(item.aiScore);

    const pct = Math.round(
        Math.max(0, Math.min(1, score)) * 100
    );

    const isAi = isAiAnalysis(item);

    // Result heading
    els.resultBadge.textContent = isAi
        ? "Likely AI-generated voice"
        : "Likely human voice";

    els.resultBadge.className =
        `result-heading ${isAi ? "ai" : "human"}`;

    // Detection icon
    els.resultIconCircle.className =
        `result-icon-circle ${isAi ? "ai" : "human"}`;

    if (isAi) {
        els.resultIcon.innerHTML = `
            <path d="M12 2 2.5 20h19L12 2zm0 6v5m0 3h.01"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  fill="none"/>
        `;
    } else {
        els.resultIcon.innerHTML = `
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 21v-2a8 8 0 0 1 16 0v2H4z"/>
        `;
    }

    // AI Score
    els.resultScorePct.textContent = `${pct}%`;

    // Progress bar
    els.resultMeterFill.style.width = `${pct}%`;

    els.resultMeterFill.className =
        `result-progress-fill ${isAi ? "ai" : "human"}`;

    // Filename
    els.resultFilename.textContent =
        item.filename || "audio.wav";

    // Information message
    els.resultNote.textContent =
        item.note ||
        (isAi
            ? "The model detected signs of AI-generated speech. This result is not conclusive."
            : "The model did not detect strong signs of AI-generated speech. This result is not conclusive."
        );

    // Information card color
    els.resultNote.parentElement.className =
        `result-info-card ${isAi ? "ai" : "human"}`;

    // Firebase status
    if (syncState) {
        els.resultSyncStatus.textContent =
            syncState.message;

        els.resultSyncStatus.classList.toggle(
            "error",
            !syncState.ok
        );
    } else {
        els.resultSyncStatus.textContent = "";
    }

    // Display result
    navigateTo("result");
}


// ======================================================
// 16. HISTORY RENDERING
// ======================================================

function setDetectionInsightsState(state, message) {
  els.detectionInsights.dataset.state = state;
  els.detectionInsights.setAttribute("aria-busy", String(state === "loading"));
  els.detectionInsightsStatus.textContent = message;
  els.detectionInsightsStatus.removeAttribute("title");
}


function resetDetectionInsights(state, message) {
  [
    els.insightTotal,
    els.insightAi,
    els.insightHuman,
    els.insightRate,
  ].forEach((value) => {
    value.textContent = "—";
  });

  setDetectionInsightsState(state, message);
}


function setDetectionInsightsLoading() {
  resetDetectionInsights("loading", "Loading your Firebase analysis history…");
}


function setDetectionInsightsSignedOut() {
  resetDetectionInsights(
    "signed-out",
    "Sign in to view your personal detection insights."
  );
}


function setDetectionInsightsError(error) {
  resetDetectionInsights(
    "error",
    "Could not load your Firestore analysis records."
  );

  if (error && error.message) {
    els.detectionInsightsStatus.title = error.message;
  }
}


function calculateDetectionInsights(records) {
  const total = records.length;
  const possibleAi = records.filter(isAiAnalysis).length;
  return {
    total,
    possibleAi,
    humanLike: total - possibleAi,
    detectionRate: total === 0
      ? 0
      : Math.round((possibleAi / total) * 100),
  };
}


function renderDetectionInsights(records) {
  const stats = calculateDetectionInsights(records);

  els.insightTotal.textContent = String(stats.total);
  els.insightAi.textContent = String(stats.possibleAi);
  els.insightHuman.textContent = String(stats.humanLike);
  els.insightRate.textContent = `${stats.detectionRate}%`;

  setDetectionInsightsState(
    stats.total === 0 ? "empty" : "ready",
    stats.total === 0
      ? "No recordings yet. Your statistics will update after your first analysis."
      : "Live statistics from your Firebase analysis history."
  );
}


function renderHistory() {

  renderList(
    els.recentList,
    historyItems.slice(0, 5)
  );

  renderList(
    els.fullHistoryList,
    historyItems
  );
}


function renderList(container, items) {

  if (!items || items.length === 0) {

    container.innerHTML =
      '<div class="empty-card">No analyses yet. Import a recording to get started.</div>';

    return;
  }


  container.innerHTML = "";


  items.forEach((item) => {

    const isAi = isAiAnalysis(item);

    const cls = isAi ? "ai" : "human";

    const pct = Math.round(
      Math.max(
        0,
        Math.min(1, Number(item.aiScore) || 0)
      ) * 100
    );

    const label =
      item.result ||
      (isAi
        ? "Possible AI-generated voice"
        : "Human-like voice");


    const card = document.createElement("div");

    card.className = "analysis-item";


    const icon = document.createElement("div");

    icon.className = `analysis-icon ${cls}`;

    icon.innerHTML = `
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
      </svg>
    `;


    const meta = document.createElement("div");

    meta.className = "analysis-meta";


    const filename = document.createElement("div");

    filename.className = "analysis-filename";

    filename.textContent =
      item.filename || "audio.wav";


    const sub = document.createElement("div");

    sub.className = `analysis-sub ${cls}`;

    sub.textContent =
      `${label} • ${item.timestamp || ""}`;


    meta.appendChild(filename);
    meta.appendChild(sub);


    const percentage = document.createElement("div");

    percentage.className = "analysis-pct";

    percentage.textContent = `${pct}%`;


    card.appendChild(icon);
    card.appendChild(meta);
    card.appendChild(percentage);


    card.addEventListener("click", () => {
      showResultDetail(item);
    });


    container.appendChild(card);
  });
}


// ======================================================
// 17. RESET IMPORT VIEW
// ======================================================

function resetImportView() {

  selectedBlob = null;
  selectedName = "";

  els.fileInput.value = "";

  els.selectedFileBox.classList.add("hidden");

  els.audioPlayer.pause();
  els.audioPlayer.removeAttribute("src");
  els.audioPlayer.load();

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }

  clearImportError();
}


// ======================================================
// 18. BACKEND HEALTH CHECK
// ======================================================

async function checkBackend() {

  els.backendStatusText.textContent =
    "Checking backend...";

  try {

    const healthResponse = await fetch(
      `${apiBase}/health`
    );

    if (!healthResponse.ok) {
      throw new Error("Backend health check failed.");
    }

    const health = await healthResponse.json();


    if (health.model_loaded) {

      els.backendDot.className =
        "status-dot online";

      els.backendStatusText.textContent =
        "Backend Ready";

    } else {

      els.backendDot.className =
        "status-dot";

      els.backendStatusText.textContent =
        "Model Loading...";
    }


    // Model information.

    const infoResponse = await fetch(
      `${apiBase}/api/v1/model-info`
    );

    if (infoResponse.ok) {

      const info = await infoResponse.json();

      els.modelInfoText.textContent =
        `Model: ${info.model} | SR: ${info.sampling_rate}Hz`;
    }

  } catch (err) {

    console.error("Backend connection error:", err);

    els.backendDot.className =
      "status-dot offline";

    els.backendStatusText.textContent =
      "Backend Offline";

    els.modelInfoText.textContent =
      `Cannot reach ${apiBase}`;
  }
}


// ======================================================
// 19. SAVE BACKEND API URL
// ======================================================

els.saveApiBtn.addEventListener("click", () => {

  const value = els.apiBaseInput.value
    .trim()
    .replace(/\/+$/, "");

  if (!value) {
    return;
  }

  try {

    const parsed = new URL(value);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Invalid API URL.");
    }

    apiBase = value;

    localStorage.setItem(
      STORAGE_KEY_API,
      apiBase
    );

    checkBackend();

  } catch (err) {

    alert("Please enter a valid backend URL.");
  }
});


// ======================================================
// 20. INITIALIZE APPLICATION
// ======================================================

renderHistory();

checkBackend();

console.log("Voice Detector initialized successfully.");
