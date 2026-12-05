"use client";

import { isValidJalaaliDate, j2d, MIN_JALAALI_YEAR, MAX_JALAALI_YEAR } from "jalaali-js";
import { X } from "lucide-react";
import { useState } from "react";
import persian from "react-date-object/calendars/persian";
import persianFa from "react-date-object/locales/persian_fa";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { tehranJalaliDate } from "@/lib/calendar/jalali";
import styles from "./new-personnel.module.css";

const calendar = {
  ...persian,
  isLeap: (year: number) => isValidJalaaliDate(year, 12, 30),
  getAllDays(date: DateObject) {
    const { year, month, day } = date;
    if (year < MIN_JALAALI_YEAR || year > MAX_JALAALI_YEAR) return persian.getAllDays(date);
    // DateObject's civil Julian day is one less than the number returned by j2d.
    return j2d(year, month.number, day) - 1 - persian.epoch;
  },
};
const minDate = new DateObject({ calendar, year: MIN_JALAALI_YEAR, month: 1, day: 1 });

export function BirthDatePicker({ disabled, initialDate }: {
  disabled: boolean;
  initialDate?: { year: number; month: number; day: number } | null;
}) {
  const [selected, setSelected] = useState(() => initialDate ? new DateObject({ calendar, ...initialDate }) : null);
  const [today] = useState(() => {
    const { jy, jm, jd } = tehranJalaliDate();
    return new DateObject({ calendar, year: jy, month: jm, day: jd });
  });

  return (
    <div className="request-field">
      <label htmlFor="staff-birth-date">تاریخ تولد شمسی</label>
      <div className={styles.birthDate}>
        <DatePicker value={selected} onChange={setSelected}
          calendar={calendar} locale={persianFa} currentDate={today} maxDate={today} minDate={minDate}
          format="DD/MM/YYYY" onOpenPickNewDate={false} containerClassName={styles.birthPicker}
          render={(value, openCalendar) => (
            <button type="button" id="staff-birth-date" className={styles.birthInput}
              aria-haspopup="dialog" disabled={disabled} onClick={openCalendar}>
              {value ? <bdi dir="ltr">{value}</bdi> : "انتخاب تاریخ تولد"}
            </button>
          )} />
        {selected && <button type="button" className="icon-button" aria-label="پاک کردن تاریخ تولد"
          title="پاک کردن تاریخ تولد" onClick={() => setSelected(null)}><X size={16} aria-hidden /></button>}
      </div>
      <input type="hidden" name="birthDay" value={selected?.day ?? ""} />
      <input type="hidden" name="birthMonth" value={selected?.month.number ?? ""} />
      <input type="hidden" name="birthYear" value={selected?.year ?? ""} />
    </div>
  );
}
