import { z } from "../lib/zod.js";
import type { z as zod } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1),

  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().min(1).default("1h"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),

  CORS_ORIGIN: z.string().min(1).optional()
});

export type Env = zod.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);

