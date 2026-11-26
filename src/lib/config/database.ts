import { z } from "zod";

export const databaseUrlSchema = z.url({
  protocol: /^postgres(?:ql)?$/,
  error: "DATABASE_URL must be a PostgreSQL connection URL.",
});

export const seedEnvironmentSchema = z.object({
  SEED_HEAD_NURSE_PASSWORD: z.string().min(12).max(128),
});
