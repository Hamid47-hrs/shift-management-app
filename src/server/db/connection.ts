import "server-only";
import { createPrismaClient } from "./client";

const runtime = globalThis as typeof globalThis & { shiftPrisma?: ReturnType<typeof createPrismaClient> };

export function database() {
  return runtime.shiftPrisma ??= createPrismaClient();
}
