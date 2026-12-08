import type { ShiftType } from "@/generated/prisma/enums";

export const maxMonthlyWorkingShifts = 24;
export const workingShiftTypes: ShiftType[] = ["DAY", "EVENING", "NIGHT", "LONG"];
