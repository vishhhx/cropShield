import http from "http";
import app from "./app.js";
import { connectDB } from "./config/config.js";
import { initializeRealtime } from "./realtime.js";

const PORT = process.env.PORT || 3000;

try {
  await connectDB();
  const server = http.createServer(app);
  initializeRealtime(server);
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    console.log(`Reachable on LAN at http://192.168.31.143:${PORT}`);
  });
} catch (error) {
  console.error("Failed to start server:", error);
  process.exit(1);
}
