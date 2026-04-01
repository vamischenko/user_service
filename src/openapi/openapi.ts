import { buildOpenApiDocument } from "./document.js";

let cached: Record<string, unknown> | null = null;

export function getOpenApiDocument(): Record<string, unknown> {
  if (!cached) {
    cached = buildOpenApiDocument() as unknown as Record<string, unknown>;
  }
  return cached;
}

