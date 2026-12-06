import type { ShiftType } from "@/generated/prisma/enums";
import { shiftStyles } from "@/features/schedule/shift-types";

export const personalWeekdays = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
] as const;
export const leaveRequestHref = "/requests?category=LEAVE";

export type PersonalCalendarDay = {
  number: number;
  key: string;
};

export function buildPersonalWeeks(days: readonly PersonalCalendarDay[]) {
  if (!days.length) return [];
  const offset = (new Date(`${days[0].key}T00:00:00.000Z`).getUTCDay() + 1) % 7;
  const weekCount = Math.ceil((offset + days.length) / personalWeekdays.length);
  const cells: (PersonalCalendarDay | null)[] = Array(weekCount * personalWeekdays.length).fill(null);

  days.forEach((day, index) => {
    cells[offset + index] = day;
  });

  return Array.from({ length: weekCount }, (_, index) =>
    cells.slice(index * personalWeekdays.length, (index + 1) * personalWeekdays.length),
  );
}

export function personalShiftPresentation(type: ShiftType) {
  const { label, symbol } = shiftStyles[type];
  const name = type === "OFF" ? "تعطیل" : label;
  return {
    name,
    text: type === "OFF" || type === "LEAVE" ? name : `${name} (${symbol})`,
    symbol,
    className: shiftStyles[type].className,
  };
}
