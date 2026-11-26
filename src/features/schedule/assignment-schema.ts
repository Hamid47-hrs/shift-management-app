import { isValidJalaaliDate } from "jalaali-js";
import { z } from "zod";
import { ShiftType } from "@/generated/prisma/enums";
import { monthQuery, queryInteger } from "@/lib/calendar/month-selection";

export const assignmentDate = monthQuery.extend({
  day: queryInteger.pipe(z.int().min(1).max(31)),
}).refine(({ year, month, day }) => isValidJalaaliDate(year, month, day), "تاریخ شمسی معتبر نیست.");

const target = {
  nurseId: z.uuid(),
  date: assignmentDate,
  shiftType: z.enum(ShiftType),
};
const version = {
  id: z.uuid(),
  revision: z.int().nonnegative().max(2147483647),
};

export const assignmentCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("create"), ...target }),
  z.object({ kind: z.literal("update"), ...version, ...target }),
  z.object({ kind: z.literal("delete"), ...version }),
]);

export type AssignmentCommand = z.output<typeof assignmentCommand>;
