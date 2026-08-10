import { Webhook } from "svix";
import { asyncHandler } from "../utils/index.js";
import { createAccount } from "../services/authService.js";

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

const verifyClerkWebhook = (payload, headers) => {
  if (!WEBHOOK_SECRET) {
    throw new Error("Missing WEBHOOK_SECRET in environment variables");
  }

  const wh = new Webhook(WEBHOOK_SECRET);
  return wh.verify(JSON.stringify(payload), headers);
};

export const registerUser = asyncHandler(async (req, res) => {
  console.log("webhook received");

  const payload = req.body;
  const headers = req.headers;

  try {
    const msg = verifyClerkWebhook(payload, headers);
    const { id, email_addresses, image_url, username } = msg.data || {};
    const email = email_addresses?.[0]?.email_address;

    if (!id || !email) {
      return res
        .status(400)
        .json({ error: "Invalid user data in webhook payload" });
    }

    await createAccount({
      email,
      name: username || email.split("@")[0],
      userId: id,
      avatarUrl: image_url || "",
      services: [],
    });

    return res.status(200).json({ message: "Webhook received successfully!" });
  } catch (error) {
    console.error("Webhook verification failed:", error);
    return res.status(400).json({ error: "Invalid webhook signature" });
  }
});
