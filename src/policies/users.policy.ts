import type { AuthUser } from "../middlewares/auth.js";

export function canReadUser(auth: AuthUser, userId: string): boolean {
  return auth.role === "admin" || auth.id === userId;
}

export function canBlockUser(auth: AuthUser, userId: string): boolean {
  return auth.role === "admin" || auth.id === userId;
}

export function canUpdateUserStatus(auth: AuthUser, userId: string): boolean {
  return auth.role === "admin" || auth.id === userId;
}

export function canChangePassword(auth: AuthUser, userId: string): boolean {
  return auth.role === "admin" || auth.id === userId;
}

