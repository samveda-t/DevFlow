import { config as loadDotEnv } from "dotenv";
import { resolve } from "node:path";

loadDotEnv({ path: resolve(process.cwd(), "../../.env") });

const sameSiteValues = ["lax", "strict", "none"] as const;
export type SameSite = (typeof sameSiteValues)[number];

export function getConfig() {
  const accessSecret = process.env.AUTH_ACCESS_TOKEN_SECRET;
  if (!accessSecret || Buffer.byteLength(accessSecret, "utf8") < 32) {
    throw new Error("AUTH_ACCESS_TOKEN_SECRET must be configured with at least 32 bytes");
  }

  const sameSite = (process.env.COOKIE_SAME_SITE ?? "lax").toLowerCase();
  if (!sameSiteValues.includes(sameSite as SameSite)) {
    throw new Error("COOKIE_SAME_SITE must be lax, strict, or none");
  }

  const secure = process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true";
  if (sameSite === "none" && !secure) {
    throw new Error("COOKIE_SECURE must be true when COOKIE_SAME_SITE is none");
  }

  return {
    apiPort: Number(process.env.API_PORT ?? 4000),
    webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
    accessSecret,
    cookieSecure: secure,
    cookieSameSite: sameSite as SameSite,
    cookieDomain: process.env.COOKIE_DOMAIN || undefined
  };
}
