import type { RequestHandler } from "express";
import { getConfig } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { secureCompare } from "../utils/tokens.js";

export const enforceOrigin: RequestHandler = (request, _response, next) => {
  const origin = request.get("origin");
  if (!origin || origin !== getConfig().webOrigin) {
    next(new AppError(403, "ORIGIN_NOT_ALLOWED", "A valid request origin is required"));
    return;
  }
  next();
};

export const requireCsrf: RequestHandler = (request, _response, next) => {
  const cookieToken = request.cookies?.devflow_csrf;
  const headerToken = request.get("x-csrf-token");
  if (!cookieToken || !headerToken || !secureCompare(cookieToken, headerToken)) {
    next(new AppError(403, "CSRF_VALIDATION_FAILED", "CSRF token is missing or invalid"));
    return;
  }
  next();
};
