import dotenv from "dotenv";

dotenv.config();

export const ENV = {
  PORT: process.env.PORT || 4000,
  MONGODB_URL: process.env.MONGODB_URL,
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET,
};
