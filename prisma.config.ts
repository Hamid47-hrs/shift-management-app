import { config } from "dotenv";
import { defineConfig } from "prisma/config";
import { databaseUrlSchema } from "./src/lib/config/database";

config({ quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrlSchema.optional().parse(process.env.DATABASE_URL),
  },
});
