import type { ShiftType } from "@/generated/prisma/enums";

const shiftWeights: Record<ShiftType, number> = {
  DAY: 1,
  EVENING: 1,
  NIGHT: 2,
  LONG: 2,
  LEAVE: 0,
};

export function countMonthlyShiftUnits(assignments: readonly { shiftType: ShiftType }[]) {
  return assignments.reduce((total, { shiftType }) => total + shiftWeights[shiftType], 0);
}
