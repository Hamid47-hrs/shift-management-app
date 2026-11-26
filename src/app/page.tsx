import { CalendarDays, CalendarRange } from "lucide-react";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { Legend } from "@/features/schedule/legend";
import { Overview } from "@/features/schedule/overview";
import { RosterTable } from "@/features/schedule/roster-table";
import { jalaliDayToDatabaseDate, monthCalendar, tehranJalaliDate } from "@/lib/calendar/jalali";
import { requireScheduleUser } from "@/server/auth/session";
import { appConfig } from "@/lib/config/app";
import { readMonthlyRoster } from "@/server/schedule/month";

export default async function DashboardPage() {
  const user = await requireScheduleUser();
  const now = new Date();
  const { jy, jm, jd } = tehranJalaliDate(now);
  const calendar = monthCalendar(jy, jm);
  const roster = await readMonthlyRoster(jy, jm);
  const todayKey = jalaliDayToDatabaseDate(jy, jm, jd).toISOString().slice(0, 10);
  const todayLabel = new Intl.DateTimeFormat("fa-IR", { dateStyle: "full", timeZone: appConfig.timeZone }).format(now);
  const assignments = roster.reduce((total, nurse) => total + Object.keys(nurse.shifts).length, 0);
  const role = user.role === "ADMIN" ? "مدیر سامانه" : "سرپرستار";
  return (
    <>
      <a href="#dashboard" className="skip-link">رفتن به برنامهٔ شیفت‌ها</a>
      <DashboardHeader name={user.fullName} role={role} />
      <main id="dashboard" className="frame workspace">
        <div className="page-heading"><h1>برنامهٔ شیفت پرستاران</h1>
          <div className="today"><CalendarDays size={17} aria-hidden />{todayLabel}</div>
        </div>
        <Overview nurses={roster.length} days={calendar.days.length} assignments={assignments} />
        <section className="schedule-panel" aria-labelledby="schedule-month">
          <div className="panel-heading">
            <span className="panel-icon" aria-hidden><CalendarRange size={23} /></span>
            <div><p>جدول ماهانهٔ شیفت‌ها</p><h2 id="schedule-month">{calendar.label}</h2></div>
          </div>
          <RosterTable roster={roster} calendar={calendar} todayKey={todayKey} />
          <Legend />
        </section>
      </main>
    </>
  );
}
