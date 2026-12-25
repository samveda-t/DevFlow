import type { RequestHandler } from "express";
import { readAccessToken } from "../utils/tokens.js";
import { AppError } from "../utils/app-error.js";

export const authenticate: RequestHandler = async (request, _response, next) => {
  const token = request.cookies?.devflow_access;
  if (typeof token !== "string") {
    next(new AppError(401, "UNAUTHENTICATED", "Authentication is required"));
    return;
  }

  const userId = await readAccessToken(token);
  if (!userId) {
    next(new AppError(401, "UNAUTHENTICATED", "Authentication is required"));
    return;
  }

  request.auth = { userId };
  next();
};
