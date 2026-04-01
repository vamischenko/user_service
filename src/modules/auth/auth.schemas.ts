import { z } from "../../lib/zod.js";

export const registerSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  birthDate: z
    .string()
    .date()
    .transform((s) => new Date(s)),
  email: z.string().trim().toLowerCase().email().max(320),
  password: z
    .string()
    .min(10)
    .max(200)
    .refine((p) => /[a-z]/i.test(p) && /\d/.test(p), "Password must contain letters and numbers")
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  password: z.string().min(1).max(200)
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20)
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(20)
});

