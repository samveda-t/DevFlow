import type { RequestHandler } from "express";
import { AppError } from "../../utils/app-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { clearSessionCookies, refreshCookieName, setSessionCookies } from "./auth.cookies.js";
import * as authService from "./auth.service.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";

function setNoStore(response: Parameters<RequestHandler>[1]) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Pragma", "no-cache");
}

export const register: RequestHandler = asyncHandler(async (request, response) => {
  const input = registerSchema.parse(request.body);
  const result = await authService.register(input);
  setSessionCookies(response, result.session.accessToken, result.session.refreshToken, result.session.csrfToken);
  setNoStore(response);
  response.status(201).json({ data: { user: result.user } });
});

export const login: RequestHandler = asyncHandler(async (request, response) => {
  const input = loginSchema.parse(request.body);
  const result = await authService.login(input);
  setSessionCookies(response, result.session.accessToken, result.session.refreshToken, result.session.csrfToken);
  setNoStore(response);
  response.status(200).json({ data: { user: result.user } });
});

export const refresh: RequestHandler = asyncHandler(async (request, response) => {
  const token = request.cookies?.[refreshCookieName];
  if (typeof token !== "string" || token.length < 32) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh session is invalid or expired");
  }
  const result = await authService.refresh(token);
  setSessionCookies(response, result.session.accessToken, result.session.refreshToken, result.session.csrfToken);
  setNoStore(response);
  response.status(200).json({ data: { user: result.user } });
});

export const logout: RequestHandler = asyncHandler(async (request, response) => {
  const token = request.cookies?.[refreshCookieName];
  await authService.logout(typeof token === "string" ? token : undefined);
  clearSessionCookies(response);
  setNoStore(response);
  response.status(200).json({ data: { loggedOut: true } });
});

export const me: RequestHandler = asyncHandler(async (request, response) => {
  if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
  const user = await authService.getCurrentUser(request.auth.userId);
  setNoStore(response);
  response.status(200).json({ data: { user } });
});
