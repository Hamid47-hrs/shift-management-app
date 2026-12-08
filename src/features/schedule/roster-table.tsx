import { Pencil, UsersRound } from "lucide-react";
import type { ShiftType } from "@/generated/prisma/enums";
import { monthCalendar, persianNumber } from "@/lib/calendar/jalali";
import type { Roster } from "@/server/schedule/month";
import { ShiftBadge, shiftStyles } from "./shift-types";
import type { AssignmentDraft } from "./assignment-dialog";

export type RosterProps = { roster: Roster; calendar: ReturnType<typeof monthCalendar>; todayKey: string };
type Props = RosterProps & {
  pending: boolean;
  onChangeShift: (draft: AssignmentDraft, shiftType: ShiftType) => void;
  onEdit: (draft: AssignmentDraft) => void;
};

const nextShift: Record<ShiftType, ShiftType> = {
  DAY: "EVENING", EVENING: "NIGHT", NIGHT: "LONG", LONG: "LEAVE", LEAVE: "DAY",
};

export function RosterTable({ roster, calendar, todayKey, pending, onChangeShift, onEdit }: Props) {
  if (!roster.length) return (
    <div className="empty-view"><UsersRound size={28} aria-hidden /><h3>هنوز پرستاری ثبت نشده است</h3></div>
  );
  return (
      <div className="roster-scroll" role="region" aria-label="جدول برنامهٔ شیفت‌ها؛ قابل پیمایش افقی" tabIndex={0}>
        <table className="roster-table" aria-busy={pending}>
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
                  const next = shift ? nextShift[shift.shiftType] : "DAY";
                  const draft = { nurseId: nurse.id, date: { year: calendar.year, month: calendar.month, day: day.number }, shift };
                  const cellLabel = `${nurse.name}، ${persianNumber.format(day.number)} ${calendar.label}`;
                  const actionLabel = shift ? `تغییر شیفت ${shiftStyles[shift.shiftType].label} به ${shiftStyles[next].label}` : "ثبت شیفت روز";
                  return <td key={day.key} data-today={day.key === todayKey || undefined} data-friday={day.friday || undefined}>
                    {shift?.isNightRestDay ? <ShiftBadge type={shift.shiftType} />
                      : shift || nurse.isActive ? <button type="button" className="cell-action" disabled={pending}
                      aria-label={`${actionLabel}، ${cellLabel}`} title={actionLabel} onClick={() => onChangeShift(draft, next)}>
                      {shift ? <ShiftBadge type={shift.shiftType} /> : <span className="sr-only">شیفت آزاد</span>}
                    </button> : <span className="sr-only">شیفت آزاد</span>}
                    {shift && !shift.isNightRestDay && <button type="button" className="cell-edit" disabled={pending}
                      aria-label={`ویرایش شیفت، ${cellLabel}`} title="ویرایش، انتقال یا حذف شیفت" onClick={() => onEdit(draft)}>
                      <Pencil size={14} aria-hidden />
                    </button>}
                  </td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  );
}
