import { MAX_JALAALI_YEAR, MIN_JALAALI_YEAR } from "jalaali-js";
import { z } from "zod";

export const queryInteger = z.string().max(5).transform((text) => text
  .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
  .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660)))
  .pipe(z.string().regex(/^-?\d+$/)).transform(Number);

export const monthQuery = z.object({
  year: queryInteger.pipe(z.int().min(MIN_JALAALI_YEAR).max(MAX_JALAALI_YEAR)),
  month: queryInteger.pipe(z.int().min(1).max(12)),
});

export type JalaliMonth = z.output<typeof monthQuery>;

export function monthHref(month: JalaliMonth, path: "/" | "/sign-in" | "/staff" = "/") {
  return `${path}?year=${month.year}&month=${month.month}`;
}

export function adjacentMonth({ year, month }: JalaliMonth, direction: -1 | 1): JalaliMonth | null {
  const index = year * 12 + month - 1 + direction;
  const nextYear = Math.floor(index / 12);
  if (nextYear < MIN_JALAALI_YEAR || nextYear > MAX_JALAALI_YEAR) return null;
  return { year: nextYear, month: index - nextYear * 12 + 1 };
}
