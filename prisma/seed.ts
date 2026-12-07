import { randomBytes } from "node:crypto";
import { UserRole } from "../src/generated/prisma/enums";
import { currentJalaliMonth, jalaliDayToDatabaseDate } from "../src/lib/calendar/jalali";
import { seedEnvironmentSchema } from "../src/lib/config/database";
import { hashPassword } from "../src/server/auth/password";
import { createPrismaClient } from "../src/server/db/client";
import { ensureNightRest } from "../src/server/schedule/write-assignment";
import { demoNotifications, demoNurses, demoRequests, headNurse } from "./dev-data";

async function seed() {
  if (process.env.NODE_ENV === "production") throw new Error("The development seed requires a non-production environment.");

  const { SEED_HEAD_NURSE_PASSWORD } = seedEnvironmentSchema.parse(process.env);
  const accounts = await Promise.all([
    {
      ...headNurse,
      role: UserRole.HEAD_NURSE,
      password: SEED_HEAD_NURSE_PASSWORD,
    },
    ...demoNurses.map(({ username, fullName }) => ({
      username,
      fullName,
      role: UserRole.NURSE,
      password: randomBytes(32).toString("hex"),
    })),
  ].map(async ({ password, ...account }) => ({ ...account, passwordHash: await hashPassword(password) })));

  const month = currentJalaliMonth();
  const prisma = createPrismaClient();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.createMany({ data: accounts, skipDuplicates: true });
      const users = await tx.user.findMany({
        where: { username: { in: accounts.map(({ username }) => username) } },
        select: { id: true, username: true, fullName: true, role: true },
      });
      const userByUsername = new Map(users.map((user) => [user.username, user]));

      for (const account of accounts) {
        if (userByUsername.get(account.username)?.role !== account.role) {
          throw new Error(`Seed account ${account.username} has an unexpected role.`);
        }
      }

      await tx.shiftSchedule.createMany({ data: [month], skipDuplicates: true });
      const schedule = await tx.shiftSchedule.findUniqueOrThrow({ where: { year_month: month } });

      for (const { username, employeeNumber, shifts } of demoNurses) {
        const user = userByUsername.get(username);
        if (!user) throw new Error(`Seed account ${username} is missing.`);

        await tx.nurse.createMany({ data: [{ userId: user.id, employeeNumber }], skipDuplicates: true });
        const nurse = await tx.nurse.findUniqueOrThrow({ where: { userId: user.id } });
        if (nurse.employeeNumber !== employeeNumber) {
          throw new Error(`Seed account ${username} has an unexpected employee number.`);
        }
        if (!nurse.isActive) continue;

        await tx.shiftAssignment.createMany({
          data: shifts.map(({ day, shiftType }) => ({
            scheduleId: schedule.id,
            nurseId: nurse.id,
            date: jalaliDayToDatabaseDate(month.year, month.month, day),
            shiftType,
          })),
          skipDuplicates: true,
        });
        const nights = await tx.shiftAssignment.findMany({
          where: { nurseId: nurse.id, scheduleId: schedule.id, shiftType: "NIGHT" },
          select: { id: true, nurseId: true, date: true },
        });
        for (const night of nights) {
          await ensureNightRest(tx, night.id, night.nurseId, night.date);
        }
      }

      function demoUser(username: string) {
        const user = userByUsername.get(username);
        if (!user) throw new Error(`Seed account ${username} is missing.`);
        return user;
      }

      const reviewer = demoUser(headNurse.username);
      await tx.request.createMany({
        data: demoRequests.map(({ requesterUsername, ...request }) => {
          const requester = demoUser(requesterUsername);
          return {
            ...request,
            requesterId: requester.id,
            requesterName: requester.fullName,
            requesterRole: requester.role,
            reviewerId: request.decidedAt ? reviewer.id : null,
          };
        }),
        skipDuplicates: true,
      });
      await tx.notification.createMany({
        data: demoNotifications.map(({ recipientUsername, ...notification }) => ({
          ...notification, recipientId: demoUser(recipientUsername).id,
        })),
        skipDuplicates: true,
      });
    });
  } finally {
    await prisma.$disconnect();
  }

  console.log(`Development data is ready for Jalali ${month.year}/${month.month}. Head Nurse username: ${headNurse.username}.`);
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The development seed failed.");
  process.exitCode = 1;
});
