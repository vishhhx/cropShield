import { asyncHandler } from "../utils/index.js";
import { FieldProfileModel } from "../models/fieldProfileModel.js";

const sanitizeFields = (fields = []) =>
  fields.map((field) => ({
    ...field,
    area: Number(field.area) || 0,
  }));

export const getFieldProfile = asyncHandler(async (req, res) => {
  // Mobile uses GET while internal services may use POST. Support both so the
  // selected field is always resolved from the farmer's saved profile.
  const userId = req.query.userId || req.body?.userId || req.headers["x-user-id"];

  if (!userId) {
    return res.status(400).json({ success: false, error: "userId is required" });
  }

  const profile = await FieldProfileModel.findOne({ userId }).lean();

  return res.status(200).json({
    success: true,
    profile: profile || null,
  });
});

export const createOrUpdateFieldProfile = asyncHandler(async (req, res) => {
  const { userId, ...data } = req.body;

  const normalized = { ...data, userId };

  // Only update properties the client intentionally sent. This prevents a
  // partial request from replacing saved farm fields with an empty array.
  if ("totalFarmArea" in data) normalized.totalFarmArea = Number(data.totalFarmArea) || 0;
  if ("numberOfFields" in data) normalized.numberOfFields = Number(data.numberOfFields) || 0;
  if ("irrigationAvailability" in data) {
    normalized.irrigationAvailability = Array.isArray(data.irrigationAvailability)
      ? data.irrigationAvailability
      : [];
  }
  if ("fields" in data) normalized.fields = sanitizeFields(data.fields || []);

  const profile = await FieldProfileModel.findOneAndUpdate(
    { userId },
    { $set: normalized },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  return res.status(200).json({
    success: true,
    profile,
  });
});

export const deleteFieldProfile = asyncHandler(async (req, res) => {
  const { userId } = req.body;

  await FieldProfileModel.deleteOne({ userId });

  return res
    .status(200)
    .json({ success: true, message: "Field profile deleted" });
});

export const getAllFieldProfiles = asyncHandler(async (req, res) => {
  const profiles = await FieldProfileModel.find({}).lean();

  return res.status(200).json({ success: true, profiles });
});
