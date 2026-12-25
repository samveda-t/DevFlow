import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { HealthResponse } from "@devflow/shared";
import { getConfig } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { organizationRouter } from "./modules/organizations/organization.routes.js";

export const app = express();
const config = getConfig();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: config.webOrigin, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api/v1", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/api/v1/health", (_request, response) => {
  const payload: HealthResponse = {
    status: "ok",
    service: "devflow-api",
    timestamp: new Date().toISOString()
  };
  response.status(200).json(payload);
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/organizations", organizationRouter);
app.use((_request, response) => {
  response.status(404).json({ error: { code: "NOT_FOUND", message: "Route was not found" } });
});

app.use(errorHandler);
