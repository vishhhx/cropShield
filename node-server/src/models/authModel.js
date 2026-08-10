import mongoose from "mongoose";

// Local projection of the Clerk user used by the webhook. Authentication itself
// remains with Clerk; this collection only stores app-specific profile metadata.
const authSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, default: "", trim: true },
    avatarUrl: { type: String, default: "" },
    services: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const AuthModel = mongoose.models.Auth || mongoose.model("Auth", authSchema);
