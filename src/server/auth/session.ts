import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { UserRole } from "@/generated/prisma/enums";
import { monthHref, type JalaliMonth } from "@/lib/calendar/month-selection";
import { database } from "../db/connection";

const cookieName = "shift_session";
const sessionDuration = 12 * 60 * 60 * 1000;

export function canViewSchedule(role: UserRole) {
  return role === UserRole.HEAD_NURSE || role === UserRole.ADMIN;
}

export function canManageStaff(role: UserRole) {
  return role === UserRole.HEAD_NURSE;
}

export function signedInPath(role: UserRole, month?: JalaliMonth) {
  if (role === UserRole.NURSE) return month ? monthHref(month) : "/";
  if (canViewSchedule(role)) return month ? monthHref(month) : "/";
  return null;
}

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export const currentUser = cache(async () => {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await database().session.findFirst({
    where: { tokenHash: digest(token), expiresAt: { gt: new Date() } },
    select: { user: { select: { id: true, fullName: true, role: true, jobTitle: true } } },
  });
  return session?.user ?? null;
});

export async function requireScheduleUser(month?: JalaliMonth) {
  const user = await currentUser();
  if (!user || !canViewSchedule(user.role)) redirect(month ? monthHref(month, "/sign-in") : "/sign-in");
  return user;
}

export async function requireStaffUser() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!canManageStaff(user.role)) redirect(signedInPath(user.role) ?? "/sign-in");
  return user;
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + sessionDuration);
  const jar = await cookies();
  const previous = jar.get(cookieName)?.value;
  await database().$transaction([
    database().session.deleteMany({
      where: { OR: [{ expiresAt: { lte: new Date() } }, ...(previous ? [{ tokenHash: digest(previous) }] : [])] },
    }),
    database().session.create({ data: { tokenHash: digest(token), userId, expiresAt } }),
  ]);
  jar.set(cookieName, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await database().session.deleteMany({ where: { tokenHash: digest(token) } });
  jar.delete(cookieName);
}

export async function clearSessionCookie() {
  (await cookies()).delete(cookieName);
}
