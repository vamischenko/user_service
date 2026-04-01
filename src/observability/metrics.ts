import type { RequestHandler, Request } from "express";
import client from "prom-client";

const register = new client.Registry();
client.collectDefaultMetrics({ register });

export const httpRequestDurationSeconds = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status_code"] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
});

register.registerMetric(httpRequestDurationSeconds);

function getRouteLabel(req: Request): string {
  const routePath = (req as unknown as { route?: { path?: string } }).route?.path;
  const baseUrl = req.baseUrl ?? "";
  if (routePath) return `${baseUrl}${routePath}`;
  return req.originalUrl?.split("?")[0] ?? "unknown";
}

export const metricsMiddleware: RequestHandler = (req, res, next) => {
  const end = httpRequestDurationSeconds.startTimer();
  res.on("finish", () => {
    end({
      method: req.method,
      route: getRouteLabel(req),
      status_code: String(res.statusCode)
    });
  });
  next();
};

export async function metricsSnapshot(): Promise<{ contentType: string; body: string }> {
  return { contentType: register.contentType, body: await register.metrics() };
}

