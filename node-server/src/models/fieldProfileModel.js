import mongoose from "mongoose";

const fieldSchema = new mongoose.Schema(
  {
    fieldName: {
      type: String,
      trim: true,
      default: "",
    },
    area: {
      type: Number,
      default: 0,
    },
    crop: {
      type: String,
      trim: true,
      default: "",
    },
    variety: {
      type: String,
      trim: true,
      default: "",
    },
    sowingDate: {
      type: String,
      trim: true,
      default: "",
    },
    expectedHarvestDate: {
      type: String,
      trim: true,
      default: "",
    },
    growthStage: {
      type: String,
      trim: true,
      default: "",
    },
    irrigationMethod: {
      type: String,
      trim: true,
      default: "",
    },
    irrigationFrequency: {
      type: String,
      trim: true,
      default: "",
    },
    waterSource: {
      type: String,
      trim: true,
      default: "",
    },
    previousCrop: {
      type: String,
      trim: true,
      default: "",
    },
    fertilizer: {
      type: String,
      trim: true,
      default: "",
    },
    pesticides: {
      type: String,
      trim: true,
      default: "",
    },
    diseaseHistory: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

const fieldProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    farmLocation: {
      type: String,
      trim: true,
      default: "",
    },
    totalFarmArea: {
      type: Number,
      default: 0,
    },
    numberOfFields: {
      type: Number,
      default: 0,
    },
    irrigationAvailability: {
      type: [String],
      default: [],
    },
    waterAvailability: {
      type: String,
      trim: true,
      default: "",
    },
    soilType: {
      type: String,
      trim: true,
      default: "",
    },
    soilTest: {
      type: {
        hasReport: { type: Boolean, default: false },
        ph: { type: String, default: "" },
        nitrogen: { type: String, default: "" },
        phosphorus: { type: String, default: "" },
        potassium: { type: String, default: "" },
        organicCarbon: { type: String, default: "" },
        electricalConductivity: { type: String, default: "" },
      },
      default: null,
    },
    fields: {
      type: [fieldSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export const FieldProfileModel = mongoose.model(
  "FieldProfile",
  fieldProfileSchema,
);
