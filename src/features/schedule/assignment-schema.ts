import { isValidJalaaliDate } from "jalaali-js";
import { z } from "zod";
import { ShiftType } from "@/generated/prisma/enums";
import { monthQuery, queryInteger } from "@/lib/calendar/month-selection";

export const assignmentDate = monthQuery.extend({
  day: queryInteger.pipe(z.int().min(1).max(31)),
}).refine(({ year, month, day }) => isValidJalaaliDate(year, month, day), "تاریخ شمسی معتبر نیست.");

export const assignmentSlot = z.object({
  nurseId: z.uuid(),
  date: assignmentDate,
});
const target = {
  ...assignmentSlot.shape,
  shiftType: z.enum(ShiftType),
};
const version = {
  id: z.uuid(),
  revision: z.int().nonnegative().max(2147483647),
};

const createAssignment = z.object({ kind: z.literal("create"), ...target });

export const assignmentCommand = z.discriminatedUnion("kind", [
  createAssignment,
  z.object({ kind: z.literal("update"), ...version, ...target }),
  z.object({ kind: z.literal("delete"), ...version }),
]);

export const staffAssignmentCommand = z.discriminatedUnion("kind", [
  createAssignment,
  z.object({ kind: z.literal("replace"), ...version, ...target }),
]);

export type AssignmentCommand = z.output<typeof assignmentCommand> | z.output<typeof staffAssignmentCommand>;
