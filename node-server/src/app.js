import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";
import fetch from "node-fetch";
import OpenAI from "openai";
import { getDB } from "./config/config.js";
import authRouter from "./routers/authRouter.js";
import fieldProfileRouter from "./routers/fieldProfileRouter.js";
import weatherRouter from "./routers/weatherRouter.js";
import { authMiddleware } from "./middleware/authMiddleware.js";
import { uploadSingle } from "./middleware/uploadMiddleware.js";
import { createDiagnosis } from "./services/diagnosisAgent.js";
import { FieldProfileModel } from "./models/fieldProfileModel.js";
import { findNearbyCropResources } from "./services/nearbyResourcesService.js";
import { emitAnalysisEvent } from "./realtime.js";

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../..");
const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

function emitProgress(requestId, type, label, detail, progress) {
  emitAnalysisEvent(requestId, {
    type,
    label,
    detail,
    progress,
  });
}

async function resolveYouTubeVideoMeta(searchQuery) {
  const fallbackUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
  try {
    const response = await fetch(fallbackUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });
    const html = await response.text();
    const match = html.match(/watch\?v=([A-Za-z0-9_-]{11})/);
    if (!match) {
      return {
        url: fallbackUrl,
        thumbnail_url: null,
      };
    }

    const videoId = match[1];
    return {
      url: `https://www.youtube.com/watch?v=${videoId}`,
      thumbnail_url: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    };
  } catch {
    return {
      url: fallbackUrl,
      thumbnail_url: null,
    };
  }
}

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(projectRoot, "public")));
app.use(
  "/reference-images",
  express.static(
    path.join(projectRoot, "python-server", "data2", "PlantDoc", "test"),
  ),
);

app.get("/", (req, res) => {
  res.json({ status: "ok", message: "CropShield API is running" });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy", env: process.env.NODE_ENV || "development" });
});

app.get("/python-health", async (req, res) => {
  try {
    const pythonBaseUrl =
      process.env.PYTHON_SERVER_URL || "http://127.0.0.1:8000";
    const response = await fetch(`${pythonBaseUrl}/health`);
    const data = await response.json();

    res.status(response.status).json({
      nodeServer: "ok",
      pythonServer: data,
    });
  } catch (error) {
    res.status(502).json({
      error: "Python server health check failed",
      detail: error.message,
    });
  }
});

app.use(authMiddleware);

app.get("/db-status", async (req, res) => {
  try {
    const db = getDB();
    const collections = await db.listCollections().toArray();
    res.json({ connected: true, collections: collections.map((c) => c.name) });
  } catch (error) {
    res.status(500).json({ connected: false, error: error.message });
  }
});

app.use("/api/auth", authRouter);
app.use("/api/field-profile", fieldProfileRouter);
app.use("/api/weather", weatherRouter);

app.post("/api/tts", async (req, res) => {
  if (!openai) {
    return res
      .status(503)
      .json({ error: "OpenAI API key is unavailable on the server." });
  }

  const text = String(req.body?.text ?? "").trim();
  if (!text) {
    return res
      .status(400)
      .json({ error: "No text was provided for speech synthesis." });
  }

  try {
    const speech = await openai.audio.speech.create({
      model: process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts",
      voice: process.env.OPENAI_TTS_VOICE || "alloy",
      input: text,
      response_format: "mp3",
    });

    const audioDir = path.join(projectRoot, "public", "generated-tts");
    await fs.promises.mkdir(audioDir, { recursive: true });
    const filename = `${randomUUID()}.mp3`;
    const audioPath = path.join(audioDir, filename);
    const buffer = Buffer.from(await speech.arrayBuffer());
    await fs.promises.writeFile(audioPath, buffer);

    return res.status(200).json({
      audio_url: `/generated-tts/${filename}`,
    });
  } catch (error) {
    return res.status(502).json({
      error: "Speech synthesis failed.",
      detail: error.message,
    });
  }
});

app.post("/api/upload", uploadSingle, (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const fileUrl = `/uploads/${req.file.filename}`;
  return res.status(200).json({
    message: "File uploaded successfully",
    fileUrl,
    userId: req.body.userId,
  });
});
// Enhanced predict route: combines classifier, farmer context, weather and Agent SDK advice.
app.post("/api/upload/predict", uploadSingle, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const fileUrl = `/uploads/${req.file.filename}`;
  const uploadPath = path.join(
    projectRoot,
    "public",
    "uploads",
    req.file.filename,
  );
  const pythonBaseUrl =
    process.env.PYTHON_SERVER_URL || "http://127.0.0.1:8000";
  const topK = Number(req.body.top_k || 5);
  const userId = req.body.userId;
  const requestId = req.body.requestId || req.query.requestId || null;

  emitProgress(
    requestId,
    "upload_received",
    "Upload received",
    "Reading the uploaded leaf image.",
    5,
  );

  try {
    // 1) call python predict
    let response;
    try {
      emitProgress(
        requestId,
        "classifying",
        "Classifying the leaf",
        "Sending the image to the disease model.",
        15,
      );
      response = await fetch(
        `${pythonBaseUrl}/predict?image_path=${encodeURIComponent(uploadPath)}&top_k=${encodeURIComponent(topK)}`,
      );
    } catch (error) {
      return res.status(503).json({
        error: "Leaf detection service is offline.",
        detail: `Could not reach Python server at ${pythonBaseUrl}. Start python-server/run_server.sh and try again.`,
      });
    }
    const prediction = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(502).json({
        error: "Python prediction server error",
        detail: prediction,
      });
    }

    const primaryClass = prediction.predicted_class;
    const confidence = prediction.confidence;
    emitProgress(
      requestId,
      "prediction_ready",
      "Leaf image classified",
      primaryClass || "Issue detected",
      25,
    );

    // 2) Read the farmer profile directly. POST /api/field-profile saves data,
    // so it must never be used for a lookup during a photo scan.
    let fieldProfile = null;
    if (userId) {
      try {
        fieldProfile = await FieldProfileModel.findOne({ userId }).lean();
      } catch (err) {
        console.error(
          "Could not read field profile for diagnosis:",
          err.message,
        );
        fieldProfile = null;
      }
    }
    // If frontend provided a selected field (index or id), extract that for AI context
    let selectedField = null;
    try {
      const selectedIndex = req.body.selectedFieldIndex;
      const selectedId = req.body.selectedFieldId;
      if (fieldProfile && Array.isArray(fieldProfile.fields)) {
        if (selectedIndex !== undefined && fieldProfile.fields[selectedIndex]) {
          selectedField = fieldProfile.fields[selectedIndex];
        } else if (selectedId) {
          selectedField = fieldProfile.fields.find(
            (f) =>
              String(f._id) === String(selectedId) ||
              String(f.id) === String(selectedId),
          );
        }
      }
    } catch (e) {
      selectedField = null;
    }

    emitProgress(
      requestId,
      "field_context",
      "Field context loaded",
      selectedField?.fieldName ||
        fieldProfile?.farmLocation ||
        "Using available farm context.",
      35,
    );

    // 3) obtain weather: prefer client-supplied, otherwise call our weather route if lat/lon supplied
    let weather = req.body.weather || null;
    let weather_error = null;
    const lat = req.body.lat || req.query.lat;
    const lon = req.body.lon || req.query.lon;
    if (!weather && lat && lon) {
      try {
        emitProgress(
          requestId,
          "weather_lookup",
          "Checking weather",
          "Pulling the current field weather.",
          45,
        );
        const w = await fetch(
          `${process.env.NODE_SERVER_URL || `http://localhost:${process.env.PORT || 3000}`}/api/weather/forecast?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
        );
        const wj = await w.json();
        weather = wj.weather ?? null;
        weather_error = w.ok
          ? null
          : wj.error || "Weather service could not provide current conditions.";
      } catch (err) {
        weather = null;
        weather_error = "Weather service could not be reached.";
      }
    }
    emitProgress(
      requestId,
      "weather_ready",
      "Weather step ready",
      weather
        ? "Weather conditions were added to the diagnosis."
        : weather_error || "Weather could not be loaded.",
      50,
    );

    // 4) Fetch nearby real-world crop-care resources from Google Places.
    const nearby_resources = await findNearbyCropResources({
      lat,
      lon,
      farmLocation: fieldProfile?.farmLocation,
      crop: selectedField?.crop || primaryClass,
      issue: primaryClass,
    });
    emitProgress(
      requestId,
      "nearby_help",
      "Finding nearby help",
      nearby_resources?.vendors?.length
        ? `Found ${nearby_resources.vendors.length} nearby resources.`
        : nearby_resources?.error || "No nearby help found.",
      60,
    );

    // 5) Serve matching examples from the local PlantDoc reference collection.
    const samplesDir = path.join(
      projectRoot,
      "python-server",
      "data2",
      "PlantDoc",
      "test",
      String(primaryClass || ""),
    );
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    let similar_photos = [];
    try {
      if (fs.existsSync(samplesDir)) {
        const files = fs
          .readdirSync(samplesDir)
          .filter((f) => fs.statSync(path.join(samplesDir, f)).isFile());
        similar_photos = files.slice(0, 6).map((name) => ({
          url: `${baseUrl}/reference-images/${encodeURIComponent(primaryClass)}/${encodeURIComponent(name)}`,
          label: primaryClass,
          source: "PlantDoc reference collection",
        }));
      }
    } catch (err) {
      similar_photos = [];
    }
    emitProgress(
      requestId,
      "references_ready",
      "Reference examples ready",
      similar_photos.length
        ? `Prepared ${similar_photos.length} comparison photos.`
        : "No comparison photos were found.",
      70,
    );

    // 6) The Agents SDK validates its structured response with the Zod schema.
    let ai_analysis = null;
    try {
      emitProgress(
        requestId,
        "analysis_running",
        "Preparing treatment guidance",
        "Generating causes, symptoms, treatment, and prevention.",
        80,
      );
      ai_analysis = await createDiagnosis({
        prediction,
        selected_field: selectedField,
        field_profile: fieldProfile,
        weather,
        reference_photos: similar_photos,
        nearby_resources,
      });
    } catch (err) {
      console.error("OpenAI diagnosis agent failed:", err.message);
    }

    if (ai_analysis?.video_references?.length) {
      const enrichedVideos = await Promise.all(
        ai_analysis.video_references.map(async (video) => {
          const meta = await resolveYouTubeVideoMeta(
            video.youtube_search_query || video.title,
          );
          return {
            ...video,
            ...meta,
          };
        }),
      );
      ai_analysis = {
        ...ai_analysis,
        video_references: enrichedVideos,
      };
    }

    emitProgress(
      requestId,
      "analysis_ready",
      "Analysis complete",
      "All steps have been assembled for the mobile guide.",
      100,
    );

    // 7) return aggregated response
    return res.status(200).json({
      message: "File uploaded, predicted and analyzed successfully",
      fileUrl,
      userId,
      requestId,
      prediction,
      field_profile: fieldProfile,
      weather,
      weather_error,
      nearby_resources,
      selected_field: selectedField,
      similar_photos,
      ai_analysis,
      ai_available: Boolean(ai_analysis),
    });
  } catch (error) {
    console.error("Diagnosis pipeline failed:", error);
    return res.status(500).json({
      error: "Diagnosis pipeline failed",
      detail: error.message,
    });
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res
    .status(err.statusCode || 500)
    .json({ error: err.message || "Internal Server Error" });
});

export default app;
