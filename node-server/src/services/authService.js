import { AuthModel } from "../models/authModel.js";

export async function createAccount({
  email,
  name,
  userId,
  avatarUrl,
  services,
}) {
  const existing = await AuthModel.findOne({ userId });
  if (existing) {
    return existing;
  }

  const account = await AuthModel.create({
    email,
    name,
    userId,
    avatarUrl: avatarUrl || "",
    services: services || [],
  });

  return account;
}
