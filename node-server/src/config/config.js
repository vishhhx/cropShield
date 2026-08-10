import mongoose from "mongoose";

const uri =
  process.env.MONGODB_URL ||
  "mongodb://admin:password@127.0.0.1:27017/Cropshiled?authSource=admin";

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection.db;
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  console.log("Connected to MongoDB:", uri);
  return mongoose.connection.db;
}

export function getDB() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error("MongoDB client is not connected. Call connectDB() first.");
  }
  return mongoose.connection.db;
}
