import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import type { RequestHandler } from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./http/error-handler.js";
import { authRouter } from "./modules/auth/auth.router.js";
import { usersRouter } from "./modules/users/users.router.js";
import { getOpenApiDocument } from "./openapi/openapi.js";
import { metricsMiddleware, metricsSnapshot } from "./observability/metrics.js";
import { randomUUID } from "node:crypto";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet() as unknown as RequestHandler);
  app.use(
    cors({
      origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(",").map((s: string) => s.trim()) : undefined
    })
  );
  app.use(((req, res, next) => {
    const incoming = req.header("x-request-id");
    const id = incoming && incoming.length > 0 ? incoming : randomUUID();
    req.id = id;
    res.setHeader("x-request-id", id);
    next();
  }) as RequestHandler);
  app.use(express.json({ limit: "1mb" }) as unknown as RequestHandler);
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 200,
      standardHeaders: true,
      legacyHeaders: false
    })
  );
  app.use(metricsMiddleware as RequestHandler);
  if (env.NODE_ENV !== "test") {
    app.use(
      pinoHttp({
        quietReqLogger: true,
        genReqId: (req) => req.id ?? randomUUID()
      })
    );
  }

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/metrics", async (_req, res, next) => {
    try {
      const m = await metricsSnapshot();
      res.setHeader("content-type", m.contentType);
      res.status(200).send(m.body);
    } catch (e) {
      next(e);
    }
  });
  app.get("/openapi.json", (_req, res) => res.json(getOpenApiDocument()));
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(getOpenApiDocument()));
  // Versioned API
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);

  // Backward-compatible aliases
  app.use("/api/auth", authRouter);
  app.use("/api/users", usersRouter);

  app.use(errorHandler);
  return app;
}

