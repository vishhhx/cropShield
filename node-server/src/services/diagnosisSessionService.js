import { DiagnosisSessionModel } from "../models/diagnosisSessionModel.js";

function serialiseSession(session) {
  const attemptsUsed = session.attempts.length;
  return {
    id: String(session._id),
    status: session.status,
    attemptsUsed,
    maxAttempts: session.maxAttempts,
    attemptsRemaining: Math.max(0, session.maxAttempts - attemptsUsed),
    selectedCrop: session.selectedCrop,
    evidencePhotos: session.evidencePhotos?.length ?? 0,
  };
}

export async function recordEvidencePhoto({
  session,
  photo,
  prediction,
  qualityValidation,
  plantValidation,
  predictionValidation,
}) {
  const evidencePhoto = {
    prediction,
  };
  session.evidencePhotos.push(evidencePhoto);
  session.attempts.push({
    attemptNumber: session.attempts.length + 1,
    outcome: "evidence",
    status: "photo_accepted",
    guidance: "Photo accepted as diagnosis evidence.",
    qualityValidation,
    plantValidation,
    predictionValidation,
    prediction,
    evidencePhoto,
  });
  await session.save();
  return serialiseSession(session);
}

export async function getOrCreateDiagnosisSession({
  sessionId,
  userId,
  selectedFieldId = "",
  selectedCrop = "",
}) {
  if (sessionId) {
    const existing = await DiagnosisSessionModel.findOne({
      _id: sessionId,
      userId,
    });
    if (existing && existing.status === "collecting") return existing;
  }

  return DiagnosisSessionModel.create({
    userId,
    selectedFieldId: selectedFieldId ? String(selectedFieldId) : "",
    selectedCrop: selectedCrop || "",
  });
}

export async function recordRejectedAttempt({
  session,
  status,
  guidance,
  qualityValidation = null,
  plantValidation = null,
  predictionValidation = null,
}) {
  const attemptNumber = session.attempts.length + 1;
  session.attempts.push({
    attemptNumber,
    outcome: "rejected",
    status,
    guidance,
    qualityValidation,
    plantValidation,
    predictionValidation,
  });
  if (attemptNumber >= session.maxAttempts) {
    session.status = "needs_expert_review";
  }
  await session.save();
  return serialiseSession(session);
}

export async function recordConfirmedDiagnosis({
  session,
  prediction,
  qualityValidation,
  plantValidation,
  predictionValidation,
  analysis,
}) {
  session.attempts.push({
    attemptNumber: session.attempts.length + 1,
    outcome: "confirmed",
    status: "confirmed",
    guidance: "A reliable diagnosis was generated.",
    qualityValidation,
    plantValidation,
    predictionValidation,
    prediction,
  });
  session.status = "complete";
  session.finalPrediction = prediction;
  session.finalAnalysis = analysis;
  await session.save();
  return serialiseSession(session);
}

export async function getDiagnosisSession({ sessionId, userId }) {
  const session = await DiagnosisSessionModel.findOne({
    _id: sessionId,
    userId,
  }).lean();
  if (!session) return null;
  return {
    ...serialiseSession(session),
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    finalPrediction: session.finalPrediction,
    finalAnalysis: session.finalAnalysis,
  };
}

export async function listDiagnosisSessions({ userId, limit = 20 }) {
  const sessions = await DiagnosisSessionModel.find({ userId })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean();
  return sessions.map((session) => ({
    ...serialiseSession(session),
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    finalPrediction: session.finalPrediction,
    finalAnalysis: session.finalAnalysis,
  }));
}
