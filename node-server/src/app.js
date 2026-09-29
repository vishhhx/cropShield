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
import { generateDiagnosisImage } from "./services/diagnosisImageService.js";
import { validatePlantLeafImage } from "./services/plantImageValidationService.js";
import {
  getDiagnosisSession,
  listDiagnosisSessions,
  getOrCreateDiagnosisSession,
  recordEvidencePhoto,
  recordConfirmedDiagnosis,
  recordRejectedAttempt,
} from "./services/diagnosisSessionService.js";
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

function numericSetting(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}

const MIN_DISEASE_CONFIDENCE = numericSetting("DISEASE_MIN_CONFIDENCE", 0.65);
const MIN_DISEASE_MARGIN = numericSetting("DISEASE_MIN_MARGIN", 0.15);
const REQUIRED_EVIDENCE_PHOTOS = 2;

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

async function loadSelectedFieldContext({
  userId,
  selectedFieldIndex,
  selectedFieldId,
}) {
  let fieldProfile = null;
  if (userId) {
    try {
      fieldProfile = await FieldProfileModel.findOne({ userId }).lean();
    } catch (error) {
      console.error(
        "Could not read field profile for diagnosis:",
        error.message,
      );
    }
  }

  let selectedField = null;
  if (fieldProfile && Array.isArray(fieldProfile.fields)) {
    if (
      selectedFieldIndex !== undefined &&
      fieldProfile.fields[selectedFieldIndex]
    ) {
      selectedField = fieldProfile.fields[selectedFieldIndex];
    } else if (selectedFieldId) {
      selectedField = fieldProfile.fields.find(
        (field) =>
          String(field._id) === String(selectedFieldId) ||
          String(field.id) === String(selectedFieldId),
      );
    }
  }

  return { fieldProfile, selectedField };
}

export function validateDiseasePrediction(prediction) {
  const confidence = Number(prediction?.confidence);
  const topPredictions = Array.isArray(prediction?.top_predictions)
    ? prediction.top_predictions
    : [];
  const secondScore = Number(topPredictions[1]?.score);
  const margin =
    Number.isFinite(confidence) && Number.isFinite(secondScore)
      ? confidence - secondScore
      : null;

  if (!Number.isFinite(confidence)) {
    return {
      accepted: false,
      status: "needs_another_leaf_photo",
      message:
        "We could not get a reliable result from this leaf photo. Please take another close photo of one affected leaf.",
    };
  }
  if (confidence < MIN_DISEASE_CONFIDENCE) {
    return {
      accepted: false,
      status: "needs_another_leaf_photo",
      confidence,
      margin,
      message:
        "The disease result is not certain enough. Please take a closer photo of one affected leaf in good light.",
    };
  }
  if (margin !== null && margin < MIN_DISEASE_MARGIN) {
    return {
      accepted: false,
      status: "needs_another_leaf_photo",
      confidence,
      margin,
      message:
        "Two possible leaf conditions look too similar. Please photograph a different affected leaf, including both healthy and damaged areas.",
    };
  }
  return {
    accepted: true,
    confidence,
    margin,
  };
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

app.get("/api/diagnosis-sessions/:sessionId", async (req, res) => {
  try {
    const session = await getDiagnosisSession({
      sessionId: req.params.sessionId,
      userId: req.body.userId,
    });
    if (!session)
      return res.status(404).json({ error: "Diagnosis session not found." });
    return res.json({ session });
  } catch (error) {
    return res.status(400).json({ error: "Could not load diagnosis session." });
  }
});

app.get("/api/diagnosis-sessions", async (req, res) => {
  try {
    const sessions = await listDiagnosisSessions({ userId: req.body.userId });
    return res.json({ sessions });
  } catch (error) {
    return res.status(400).json({ error: "Could not load saved diagnoses." });
  }
});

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
  let fieldProfile = null;
  let selectedField = null;
  let diagnosisSession = null;

  try {
    ({ fieldProfile, selectedField } = await loadSelectedFieldContext({
      userId,
      selectedFieldIndex: req.body.selectedFieldIndex,
      selectedFieldId: req.body.selectedFieldId,
    }));
    diagnosisSession = await getOrCreateDiagnosisSession({
      sessionId: req.body.diagnosisSessionId,
      userId,
      selectedFieldId: selectedField?._id,
      selectedCrop: selectedField?.crop || "",
    });
  } catch (error) {
    console.error("Could not start diagnosis session:", error.message);
    await fs.promises.unlink(uploadPath).catch(() => {});
    return res.status(503).json({
      error:
        "We could not start the diagnosis session. Please try again shortly.",
    });
  }

  emitProgress(
    requestId,
    "upload_received",
    "Upload received",
    "Reading the uploaded leaf image.",
    5,
  );

  try {
    // 1) Check whether the photo is usable before asking the disease model to
    // classify it. The disease classifier is closed-set, so it cannot safely
    // decide that a dark, blurred, or unrelated image is "none of the above".
    let validationResponse;
    try {
      emitProgress(
        requestId,
        "photo_validation",
        "Checking photo quality",
        "Making sure the leaf details are visible before analysis.",
        10,
      );
      validationResponse = await fetch(
        `${pythonBaseUrl}/validate-image?image_path=${encodeURIComponent(uploadPath)}`,
      );
    } catch (error) {
      return res.status(503).json({
        error: "Photo validation service is offline.",
        detail: `Could not reach Python server at ${pythonBaseUrl}. Start python-server/run_server.sh and try again.`,
      });
    }

    const validation = await validationResponse.json().catch(() => ({}));
    if (!validationResponse.ok) {
      return res.status(502).json({
        error: "Photo validation server error",
        detail: validation,
      });
    }
    if (!validation.accepted) {
      // The image was only stored temporarily by Multer. Do not retain a photo
      // that cannot enter the diagnostic workflow.
      await fs.promises.unlink(uploadPath).catch(() => {});
      emitProgress(
        requestId,
        "photo_retake_needed",
        "Please retake the photo",
        validation.message || "The photo needs to be retaken before analysis.",
        10,
      );
      const session = await recordRejectedAttempt({
        session: diagnosisSession,
        status: validation.status || "retake_photo",
        guidance:
          validation.message || "Please retake the photo before analysis.",
        qualityValidation: validation,
      });
      const needsExpertReview = session.status === "needs_expert_review";
      return res.status(422).json({
        error: needsExpertReview
          ? "We could not get a reliable leaf photo after three attempts. This scan is ready for expert review."
          : validation.message || "Please retake the photo before analysis.",
        status: needsExpertReview
          ? "needs_expert_review"
          : validation.status || "retake_photo",
        validation,
        session,
      });
    }
    emitProgress(
      requestId,
      "photo_validated",
      "Photo quality confirmed",
      "Leaf details are clear enough for disease analysis.",
      15,
    );

    // 2) Confirm this is an inspectable crop leaf. Quality checks alone cannot
    // distinguish a clear photo of a mouse, sky, or tool from a leaf photo.
    let plant_validation;
    try {
      emitProgress(
        requestId,
        "plant_validation",
        "Checking for a crop leaf",
        "Confirming that this photo contains an inspectable crop leaf.",
        18,
      );
      plant_validation = await validatePlantLeafImage({
        openai,
        imagePath: uploadPath,
        expectedCrop: selectedField?.crop || "",
      });
    } catch (error) {
      console.error("Plant image validation failed:", error.message);
      await fs.promises.unlink(uploadPath).catch(() => {});
      return res.status(503).json({
        error:
          "We could not verify that this is a crop leaf. Please try again shortly.",
        status: "plant_validation_unavailable",
      });
    }
    if (!plant_validation.accepted) {
      await fs.promises.unlink(uploadPath).catch(() => {});
      emitProgress(
        requestId,
        "leaf_retake_needed",
        plant_validation.status === "confirm_field_crop"
          ? "Check the selected field"
          : "Please take a crop leaf photo",
        plant_validation.message,
        18,
      );
      const session = await recordRejectedAttempt({
        session: diagnosisSession,
        status: plant_validation.status,
        guidance: plant_validation.message,
        qualityValidation: validation,
        plantValidation: plant_validation,
      });
      const needsExpertReview = session.status === "needs_expert_review";
      return res.status(422).json({
        error: needsExpertReview
          ? "We could not verify a suitable crop leaf after three attempts. This scan is ready for expert review."
          : plant_validation.message,
        status: needsExpertReview
          ? "needs_expert_review"
          : plant_validation.status,
        validation,
        plant_validation,
        session,
      });
    }
    emitProgress(
      requestId,
      "crop_leaf_confirmed",
      "Crop leaf confirmed",
      "The photo is ready for disease classification.",
      20,
    );

    // 3) Call the disease classifier only after photo and crop-leaf validation.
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

    // 4) A leaf photo can be valid while its disease classification is still
    // uncertain. Do not turn a weak model guess into treatment guidance.
    const predictionValidation = validateDiseasePrediction(prediction);
    if (!predictionValidation.accepted) {
      if (req.body.collectingBatch === "true") {
        const evidenceSession = await recordEvidencePhoto({
          session: diagnosisSession,
          photo: { path: uploadPath },
          prediction,
          qualityValidation: validation,
          plantValidation: plant_validation,
          predictionValidation,
        });
        await fs.promises.unlink(uploadPath).catch(() => {});
        return res.status(202).json({
          status: "more_photos_needed",
          message:
            "This angle was saved as supporting evidence. Continue with another clear angle so we can confirm the diagnosis.",
          session: evidenceSession,
          prediction,
          validation,
          plant_validation,
          prediction_validation: predictionValidation,
        });
      }
      await fs.promises.unlink(uploadPath).catch(() => {});
      emitProgress(
        requestId,
        "another_leaf_photo_needed",
        "Please take another leaf photo",
        predictionValidation.message,
        28,
      );
      const session = await recordRejectedAttempt({
        session: diagnosisSession,
        status: predictionValidation.status,
        guidance: predictionValidation.message,
        qualityValidation: validation,
        plantValidation: plant_validation,
        predictionValidation,
      });
      const needsExpertReview = session.status === "needs_expert_review";
      return res.status(422).json({
        error: needsExpertReview
          ? "We could not get a confident disease result after three leaf photos. This scan is ready for expert review."
          : predictionValidation.message,
        status: needsExpertReview
          ? "needs_expert_review"
          : predictionValidation.status,
        validation,
        plant_validation,
        prediction_validation: predictionValidation,
        session,
      });
    }
    emitProgress(
      requestId,
      "prediction_confirmed",
      "Disease result confirmed",
      "The result is clear enough to prepare guidance.",
      30,
    );

    const evidenceSession = await recordEvidencePhoto({
      session: diagnosisSession,
      photo: {
        path: uploadPath,
        url: `${req.protocol}://${req.get("host")}${fileUrl}`,
      },
      prediction,
      qualityValidation: validation,
      plantValidation: plant_validation,
      predictionValidation,
    });
    if (evidenceSession.evidencePhotos < REQUIRED_EVIDENCE_PHOTOS) {
      await fs.promises.unlink(uploadPath).catch(() => {});
      const remaining =
        REQUIRED_EVIDENCE_PHOTOS - evidenceSession.evidencePhotos;
      emitProgress(
        requestId,
        "more_photos_needed",
        "Upload another leaf photo",
        `Please add ${remaining} more angle${remaining === 1 ? "" : "s"} so the diagnosis is more precise.`,
        35,
      );
      return res.status(202).json({
        status: "more_photos_needed",
        message: `This photo is usable. Please upload ${remaining} more leaf photo${remaining === 1 ? "" : "s"} from a different angle or distance.`,
        session: evidenceSession,
        prediction,
        validation,
        plant_validation,
        prediction_validation: predictionValidation,
      });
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

    // 5) Obtain weather: prefer client-supplied, otherwise call our weather route if lat/lon supplied.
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

    // 6) Fetch nearby real-world crop-care resources from Google Places.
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

    // 7) Serve matching examples from the local PlantDoc reference collection.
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

    // 8) The Agents SDK validates its structured response with the Zod schema.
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
        evidence_photos: diagnosisSession.evidencePhotos,
        selected_field: selectedField,
        field_profile: fieldProfile,
        weather,
        reference_photos: similar_photos,
        nearby_resources,
      });
    } catch (err) {
      console.error("OpenAI diagnosis agent failed:", err.message);
    }

    if (!ai_analysis) {
      await fs.promises.unlink(uploadPath).catch(() => {});
      return res.status(502).json({
        error:
          "The confirmed scan could not receive a structured OpenAI explanation. Please try again.",
        status: "explanation_unavailable",
        session: await recordRejectedAttempt({
          session: diagnosisSession,
          status: "explanation_unavailable",
          guidance:
            "The scan was classified, but the final explanation was unavailable. Please try again.",
          qualityValidation: validation,
          plantValidation: plant_validation,
          predictionValidation,
        }),
      });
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

    let generated_image;
    try {
      emitProgress(
        requestId,
        "image_generation",
        "Creating the visual explanation",
        "Generating a labeled symptom illustration from the confirmed result.",
        92,
      );
      generated_image = await generateDiagnosisImage({
        openai,
        imagePath: uploadPath,
        diagnosis: ai_analysis,
        prediction,
        selectedField,
        outputDirectory: path.join(
          projectRoot,
          "public",
          "generated-diagnosis",
        ),
        publicBaseUrl: `${req.protocol}://${req.get("host")}`,
      });
      ai_analysis = { ...ai_analysis, generated_image };
      await fs.promises.unlink(uploadPath).catch(() => {});
    } catch (err) {
      console.error("OpenAI diagnosis image generation failed:", err.message);
      await fs.promises.unlink(uploadPath).catch(() => {});
      return res.status(502).json({
        error:
          "The confirmed scan could not receive its final generated image. Please try again.",
        status: "image_generation_unavailable",
        detail: err.message,
      });
    }

    emitProgress(
      requestId,
      "analysis_ready",
      "Analysis complete",
      "All steps have been assembled for the mobile guide.",
      100,
    );

    const session = await recordConfirmedDiagnosis({
      session: diagnosisSession,
      prediction,
      qualityValidation: validation,
      plantValidation: plant_validation,
      predictionValidation,
      analysis: ai_analysis,
    });

    // 9) Return the aggregated response.
    return res.status(200).json({
      message: "File uploaded, predicted and analyzed successfully",
      fileUrl,
      userId,
      requestId,
      session,
      validation,
      plant_validation,
      prediction_validation: predictionValidation,
      prediction,
      field_profile: fieldProfile,
      weather,
      weather_error,
      nearby_resources,
      selected_field: selectedField,
      similar_photos,
      generated_image,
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
