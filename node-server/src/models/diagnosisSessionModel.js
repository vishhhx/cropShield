import mongoose from "mongoose";

const scanAttemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true },
    outcome: {
      type: String,
      enum: ["rejected", "evidence", "confirmed"],
      required: true,
    },
    status: { type: String, required: true },
    guidance: { type: String, default: "" },
    qualityValidation: { type: mongoose.Schema.Types.Mixed, default: null },
    plantValidation: { type: mongoose.Schema.Types.Mixed, default: null },
    predictionValidation: { type: mongoose.Schema.Types.Mixed, default: null },
    prediction: { type: mongoose.Schema.Types.Mixed, default: null },
    evidencePhoto: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true, _id: false },
);

const diagnosisSessionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    selectedFieldId: { type: String, default: "" },
    selectedCrop: { type: String, default: "" },
    status: {
      type: String,
      enum: ["collecting", "complete", "needs_expert_review"],
      default: "collecting",
      index: true,
    },
    maxAttempts: { type: Number, default: 3 },
    attempts: { type: [scanAttemptSchema], default: [] },
    evidencePhotos: { type: [mongoose.Schema.Types.Mixed], default: [] },
    finalPrediction: { type: mongoose.Schema.Types.Mixed, default: null },
    finalAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

export const DiagnosisSessionModel =
  mongoose.models.DiagnosisSession ||
  mongoose.model("DiagnosisSession", diagnosisSessionSchema);
