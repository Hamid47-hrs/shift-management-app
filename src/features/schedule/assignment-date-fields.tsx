import { jalaaliMonthLength } from "jalaali-js";
import { monthNames, persianNumber } from "@/lib/calendar/jalali";
import { monthQuery } from "@/lib/calendar/month-selection";

type DateFields = { year: string; month: string; day: string };

export function AssignmentDateFields({ value, onChange }: { value: DateFields; onChange: (date: DateFields) => void }) {
  const selected = monthQuery.safeParse(value);
  const dayCount = selected.success ? jalaaliMonthLength(selected.data.year, selected.data.month) : 31;
  return (
    <fieldset className="assignment-date"><legend>تاریخ شمسی</legend>
      <div className="form-field">
        <label htmlFor="assignment-year">سال</label>
        <input id="assignment-year" dir="ltr" inputMode="numeric" maxLength={5} required value={value.year}
          onChange={(event) => onChange({ ...value, year: event.target.value })} />
      </div>
      <div className="form-field">
        <label htmlFor="assignment-month">ماه</label>
        <select id="assignment-month" value={value.month} onChange={(event) => onChange({ ...value, month: event.target.value })}>
          {monthNames.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
      </div>
      <div className="form-field">
        <label htmlFor="assignment-day">روز</label>
        <select id="assignment-day" required value={Number(value.day) > dayCount ? "" : value.day}
          onChange={(event) => onChange({ ...value, day: event.target.value })}>
          <option value="" disabled>انتخاب روز</option>
          {Array.from({ length: dayCount }, (_, i) => <option key={i} value={i + 1}>{persianNumber.format(i + 1)}</option>)}
        </select>
      </div>
    </fieldset>
  );
}
