export const authMiddleware = (req, res, next) => {
  const isPublicRoute =
    req.path === "/health" ||
    req.path === "/" ||
    req.path.startsWith("/api/auth") ||
    req.path.startsWith("/api/weather");

  if (isPublicRoute) {
    return next();
  }

  const userId =
    req.headers["x-user-id"] || req.body?.userId || req.query?.userId;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized: userId is required" });
  }

  req.body = {
    ...req.body,
    userId,
  };

  next();
};
