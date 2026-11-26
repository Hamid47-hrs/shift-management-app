import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { databaseUrlSchema } from "../../lib/config/database";

export function createPrismaClient() {
  const connectionString = databaseUrlSchema.parse(process.env.DATABASE_URL);
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
