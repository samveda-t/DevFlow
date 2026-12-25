import type { CookieOptions, Response } from "express";
import { getConfig } from "../../config/env.js";

const ACCESS_COOKIE = "devflow_access";
const REFRESH_COOKIE = "devflow_refresh";
const CSRF_COOKIE = "devflow_csrf";
const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function cookieOptions(path: string, httpOnly: boolean): CookieOptions {
  const config = getConfig();
  return {
    httpOnly,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path,
    ...(config.cookieDomain ? { domain: config.cookieDomain } : {})
  };
}

export function setSessionCookies(response: Response, accessToken: string, refreshToken: string, csrfToken: string) {
  response.cookie(ACCESS_COOKIE, accessToken, { ...cookieOptions("/api/v1", true), maxAge: ACCESS_TTL_MS });
  response.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions("/api/v1/auth", true), maxAge: REFRESH_TTL_MS });
  response.cookie(CSRF_COOKIE, csrfToken, { ...cookieOptions("/", false), maxAge: REFRESH_TTL_MS });
}

export function clearSessionCookies(response: Response) {
  response.clearCookie(ACCESS_COOKIE, cookieOptions("/api/v1", true));
  response.clearCookie(REFRESH_COOKIE, cookieOptions("/api/v1/auth", true));
  response.clearCookie(CSRF_COOKIE, cookieOptions("/", false));
}

export const refreshCookieName = REFRESH_COOKIE;
