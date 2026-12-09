import { CalendarDays, CalendarCheck2 } from "lucide-react";
import Link from "next/link";
import { MonthNavigation } from "@/features/schedule/month-navigation";
import type { ShiftType } from "@/generated/prisma/enums";
import { monthCalendar, persianNumber } from "@/lib/calendar/jalali";
import type { JalaliMonth } from "@/lib/calendar/month-selection";
import {
  buildPersonalWeeks,
  leaveRequestHref,
  personalShiftPresentation,
  personalWeekdays,
} from "./personal-calendar";
import styles from "./personal-dashboard.module.css";

export function PersonalDashboard({
  name,
  month,
  todayLabel,
  shifts,
  workingShiftCount,
}: {
  name: string;
  month: JalaliMonth;
  todayLabel: string;
  shifts: Partial<Record<string, ShiftType>>;
  workingShiftCount: number;
}) {
  const calendar = monthCalendar(month.year, month.month);
  const weeks = buildPersonalWeeks(calendar.days);

  return (
    <main className={`frame workspace ${styles.dashboard}`}>
      <div className="page-heading">
        <h1>شیفت {name}</h1>
        <Link className="primary-button" href={leaveRequestHref}>
          ثبت درخواست
        </Link>
      </div>
      <div className={styles.layout}>
        <section
          className={`schedule-panel ${styles.calendarPanel}`}
          aria-labelledby="schedule-month"
        >
          <div className="schedule-toolbar">
            <MonthNavigation month={month} label={calendar.label} />
          </div>
          <div
            className={styles.calendarScroller}
            role="region"
            tabIndex={0}
            aria-label="تقویم شیفت‌های ماهانه؛ قابل پیمایش افقی"
          >
            <table className={styles.calendar}>
              <caption className="sr-only">
                تقویم هفتگی شیفت‌های {calendar.label}
              </caption>
              <thead>
                <tr>
                  {personalWeekdays.map((weekday) => (
                    <th scope="col" key={weekday}>
                      {weekday}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week, weekIndex) => (
                  <tr
                    key={weekIndex}
                    aria-label={`هفتهٔ ${persianNumber.format(weekIndex + 1)}`}
                  >
                    {week.map((day, weekdayIndex) => {
                      if (!day)
                        return (
                          <td
                            key={`empty-${weekIndex}-${weekdayIndex}`}
                            aria-hidden="true"
                          />
                        );
                      const shiftType = shifts[day.key];
                      const shift =
                        shiftType && personalShiftPresentation(shiftType);
                      return (
                        <td
                          key={day.key}
                          className={shift ? shift.className : undefined}
                        >
                          <div className={styles.day}>
                            <time dateTime={day.key}>
                              {persianNumber.format(day.number)}
                            </time>
                            {shift && (
                              <div className={styles.shift}>
                                <span aria-hidden="true" className={styles.shiftCode}>
                                  {shift.symbol}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside
          className={`schedule-panel ${styles.summary}`}
          aria-label="اطلاعات ماه جاری"
        >
          <div className={styles.summaryItem}>
            <span className="metric-icon mint" aria-hidden>
              <CalendarDays size={22} />
            </span>
            <div>
              <h2>تاریخ امروز</h2>
              <p>{todayLabel}</p>
            </div>
          </div>
          <div className={styles.summaryItem}>
            <span className="metric-icon violet" aria-hidden>
              <CalendarCheck2 size={22} />
            </span>
            <div>
              <h2>شیفت‌های کاری {calendar.label}</h2>
              <p className={styles.count}>
                {persianNumber.format(workingShiftCount)}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
