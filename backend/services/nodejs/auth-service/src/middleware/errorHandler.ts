import type { Request, Response, NextFunction } from "express";

export function errorHandler(
  err: Error & { statusCode?: number; code?: string; detail?: string },
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  // jsonwebtoken throws these for a bad, tampered or expired token. They are
  // the caller's problem, not a server fault: answer 401 so the app can tell
  // the user their session ended (it used to surface as a 500).
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError" || err.name === "NotBeforeError") {
    const expired = err.name === "TokenExpiredError";
    res.status(401).json({ success: false, message: expired ? "Session expired" : "Invalid token", code: expired ? "token_expired" : "token_invalid" });
    return;
  }
  const status = err.statusCode || 500;
  console.error(`[error] ${err.message}`, err.stack);
  // `code` is a stable machine-readable reason (e.g. account_pending) so the
  // frontend can show the message in the reader's language.
  res.status(status).json({ success: false, message: err.message || "Internal server error", ...(err.code ? { code: err.code } : {}), ...(err.detail ? { detail: err.detail } : {}) });
}
