import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { isHttpError } from "./errors.js";

function getRequestId(req: Parameters<ErrorRequestHandler>[1]): string | undefined {
  const header = req.headers["x-request-id"];
  const headerValue = Array.isArray(header) ? header[0] : header;
  return req.id ?? headerValue;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = getRequestId(req);
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: err.flatten()
      },
      requestId
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return res.status(409).json({
        error: {
          code: "CONFLICT",
          message: "Resource already exists"
        },
        requestId
      });
    }
    if (err.code === "P2025") {
      return res.status(404).json({
        error: {
          code: "NOT_FOUND",
          message: "Resource not found"
        },
        requestId
      });
    }
  }

  if (isHttpError(err)) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message
      },
      requestId
    });
  }

  // eslint-disable-next-line no-console
  console.error(err);
  return res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Internal server error"
    },
    requestId
  });
};

