import { CalendarDays, UsersRound } from "lucide-react";
import { monthCalendar, persianNumber } from "@/lib/calendar/jalali";
import type { Roster } from "@/server/schedule/month";
import { ShiftBadge } from "./shift-types";

type Props = { roster: Roster; calendar: ReturnType<typeof monthCalendar>; todayKey: string };

export function RosterTable({ roster, calendar, todayKey }: Props) {
  if (!roster.length) return (
    <div className="empty-view"><UsersRound size={28} aria-hidden /><h3>هنوز پرستاری ثبت نشده است</h3></div>
  );
  return (
    <>
      {roster.every((nurse) => Object.keys(nurse.shifts).length === 0) && (
        <p className="empty-month"><CalendarDays size={16} aria-hidden />برای این ماه هنوز شیفتی ثبت نشده است.</p>
      )}
      <div className="roster-scroll" role="region" aria-label="جدول برنامهٔ شیفت‌ها؛ قابل پیمایش افقی" tabIndex={0}>
        <table className="roster-table">
          <caption className="sr-only">برنامهٔ شیفت پرستاران در {calendar.label}</caption>
          <thead>
            <tr>
              <th scope="col" className="nurse-cell"><span className="inline-flex items-center gap-2"><UsersRound size={16} aria-hidden />مشخصات پرستار</span></th>
              {calendar.days.map((day) => (
                <th scope="col" key={day.key} data-today={day.key === todayKey || undefined} data-friday={day.friday || undefined}>
                  <span className="day-label" aria-current={day.key === todayKey ? "date" : undefined}>
                    <span className="weekday">{day.weekday}</span>
                    <span className="day-number">{persianNumber.format(day.number)}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roster.map((nurse) => (
              <tr key={nurse.id}>
                <th scope="row" className="nurse-cell">
                  <div className="nurse-identity">
                    <span className="initial" aria-hidden>{nurse.name.trim().charAt(0)}</span>
                    <div><span className="nurse-name">{nurse.name}</span><bdi className="employee-number">{nurse.employeeNumber}</bdi>
                      {!nurse.isActive && <span className="inactive">غیرفعال</span>}
                    </div>
                  </div>
                </th>
                {calendar.days.map((day) => {
                  const shift = nurse.shifts[day.key];
                  return <td key={day.key} data-today={day.key === todayKey || undefined} data-friday={day.friday || undefined}>
                    {shift ? <ShiftBadge type={shift} /> : <span className="sr-only">ثبت نشده</span>}
                  </td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
