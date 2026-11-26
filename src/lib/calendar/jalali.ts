import { toGregorian, toJalaali } from "jalaali-js";
import { appConfig } from "../config/app";

const tehranGregorianDate = new Intl.DateTimeFormat("en-CA", {
  calendar: "gregory",
  numberingSystem: "latn",
  timeZone: appConfig.timeZone,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function currentJalaliMonth(now = new Date()) {
  const parts = new Map(tehranGregorianDate.formatToParts(now).map(({ type, value }) => [type, value]));
  const date = toJalaali(Number(parts.get("year")), Number(parts.get("month")), Number(parts.get("day")));
  return { year: date.jy, month: date.jm };
}

export function jalaliDayToDatabaseDate(year: number, month: number, day: number) {
  const { gy, gm, gd } = toGregorian(year, month, day);
  return new Date(Date.UTC(gy, gm - 1, gd));
}
