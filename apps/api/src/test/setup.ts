import { randomBytes } from "node:crypto";

if (!process.env.AUTH_ACCESS_TOKEN_SECRET || process.env.AUTH_ACCESS_TOKEN_SECRET.length < 32) {
  process.env.AUTH_ACCESS_TOKEN_SECRET = randomBytes(32).toString("hex");
}
process.env.WEB_ORIGIN ??= "http://localhost:5173";
process.env.COOKIE_SECURE ??= "false";
