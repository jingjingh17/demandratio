import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";

const cookieName = "demand_radar_session";

function sessionToken(password: string) {
  return createHash("sha256").update(`demand-radar:${password}`).digest("hex");
}

function safeEquals(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function isPasswordConfigured() {
  return Boolean(getEnv().APP_PASSWORD);
}

export async function isAuthenticated() {
  const password = getEnv().APP_PASSWORD;
  if (!password) {
    return false;
  }

  const cookieStore = await cookies();
  const value = cookieStore.get(cookieName)?.value;
  return Boolean(value && safeEquals(value, sessionToken(password)));
}

export async function verifyPassword(input: string) {
  const password = getEnv().APP_PASSWORD;
  if (!password) {
    return false;
  }

  return safeEquals(input, password);
}

export async function setAuthCookie() {
  const password = getEnv().APP_PASSWORD;
  if (!password) {
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(cookieName, sessionToken(password), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
}

export async function clearAuthCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}
