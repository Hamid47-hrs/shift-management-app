import { jalaaliMonthLength, toGregorian, toJalaali } from "jalaali-js";
import { appConfig } from "../config/app";

const tehranGregorianDate = new Intl.DateTimeFormat("en-CA", {
  calendar: "gregory",
  numberingSystem: "latn",
  timeZone: appConfig.timeZone,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function tehranJalaliDate(now = new Date()) {
  const parts = new Map(tehranGregorianDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return toJalaali(Number(parts.get("year")), Number(parts.get("month")), Number(parts.get("day")));
}

export function currentJalaliMonth(now = new Date()) {
  const date = tehranJalaliDate(now);
  return { year: date.jy, month: date.jm };
}

export function jalaliDayToDatabaseDate(year: number, month: number, day: number) {
  const { gy, gm, gd } = toGregorian(year, month, day);
  return new Date(Date.UTC(gy, gm - 1, gd));
}

export function jalaliMonthDateRange(year: number, month: number) {
  const firstDay = jalaliDayToDatabaseDate(year, month, 1);
  const dayMs = 86_400_000;
  return {
    gte: firstDay,
    lt: new Date(firstDay.getTime() + jalaaliMonthLength(year, month) * dayMs),
  };
}

export const persianNumber = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const weekdayFormat = new Intl.DateTimeFormat("fa-IR", { weekday: "long", timeZone: "UTC" });
export const monthNames = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];

export function monthCalendar(year: number, month: number) {
  const days = Array.from({ length: jalaaliMonthLength(year, month) }, (_, i) => {
    const date = jalaliDayToDatabaseDate(year, month, i + 1);
    return { number: i + 1, key: date.toISOString().slice(0, 10), weekday: weekdayFormat.format(date), friday: date.getUTCDay() === 5 };
  });
  return { year, month, label: monthNames[month - 1] + " " + persianNumber.format(year), days };
}
