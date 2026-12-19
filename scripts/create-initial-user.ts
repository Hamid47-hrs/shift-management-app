import { config } from "dotenv";
import { UserRole } from "../src/generated/prisma/enums";
import { hashPassword } from "../src/server/auth/password";
import { createPrismaClient } from "../src/server/db/client";

config({ path: ".env.provision", override: true });

async function main() {
  const { INITIAL_USERNAME, INITIAL_FULL_NAME, INITIAL_PASSWORD } = process.env;
  if (!INITIAL_USERNAME || !INITIAL_FULL_NAME || !INITIAL_PASSWORD) {
    throw new Error("Set INITIAL_USERNAME, INITIAL_FULL_NAME, and INITIAL_PASSWORD in .env.provision.");
  }
  if (INITIAL_PASSWORD.length < 12 || INITIAL_PASSWORD.length > 128) {
    throw new Error("Password must be 12–128 characters.");
  }

  const prisma = createPrismaClient();
  try {
    await prisma.user.create({
      data: {
        username: INITIAL_USERNAME,
        fullName: INITIAL_FULL_NAME,
        role: UserRole.HEAD_NURSE,
        passwordHash: await hashPassword(INITIAL_PASSWORD),
      },
    });
    console.log(`Created Head Nurse account: ${INITIAL_USERNAME}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Initial user creation failed.");
  process.exitCode = 1;
});
