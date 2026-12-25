import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../middleware/authenticate.js";
import { enforceOrigin, requireCsrf } from "../../middleware/security.js";
import * as controller from "./auth.controller.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) => {
    response.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many authentication attempts" } });
  }
});

authRouter.use(authLimiter);
authRouter.post("/register", enforceOrigin, controller.register);
authRouter.post("/login", enforceOrigin, controller.login);
authRouter.post("/refresh", enforceOrigin, requireCsrf, controller.refresh);
authRouter.post("/logout", enforceOrigin, requireCsrf, controller.logout);
authRouter.get("/me", authenticate, controller.me);
