import { CalendarDays } from "lucide-react";
import { redirect } from "next/navigation";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { Legend } from "@/features/schedule/legend";
import { Overview } from "@/features/schedule/overview";
import { SearchableRoster } from "@/features/schedule/searchable-roster";
import { MonthNavigation } from "@/features/schedule/month-navigation";
import { monthQuery } from "@/lib/calendar/month-selection";
import { jalaliDayToDatabaseDate, monthCalendar, tehranJalaliDate } from "@/lib/calendar/jalali";
import { currentUser, requireScheduleUser } from "@/server/auth/session";
import { appConfig } from "@/lib/config/app";
import { readMonthlyRoster } from "@/server/schedule/month";
import { UserRole } from "@/generated/prisma/enums";
import { readPersonalSchedule } from "@/server/nurse-dashboard/personal-schedule";
import { PersonalDashboard } from "@/features/nurse-dashboard/personal-dashboard";

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const selection = monthQuery.safeParse(params);
  if (!selection.success && (params.year !== undefined || params.month !== undefined)) redirect("/");
  const now = new Date();
  const { jy, jm, jd } = tehranJalaliDate(now);
  const month = selection.data ?? { year: jy, month: jm };
  const sessionUser = await currentUser();
  if (sessionUser?.role === UserRole.NURSE) {
    const personal = await readPersonalSchedule(month);
    const todayLabel = new Intl.DateTimeFormat("fa-IR", { dateStyle: "full", timeZone: appConfig.timeZone }).format(now);
    return (
      <>
        <a href="#personal-dashboard" className="skip-link">رفتن به تقویم شیفت‌ها</a>
        <DashboardHeader name={personal.name} role="پرسنل" />
        <div id="personal-dashboard">
          <PersonalDashboard {...personal} month={month} todayLabel={todayLabel} />
        </div>
      </>
    );
  }
  const user = await requireScheduleUser(selection.data);
  const calendar = monthCalendar(month.year, month.month);
  const roster = await readMonthlyRoster(month.year, month.month);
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
          <SearchableRoster roster={roster} calendar={calendar} todayKey={todayKey} assignmentCount={assignments}>
            <MonthNavigation month={month} label={calendar.label} />
          </SearchableRoster>
          <Legend />
        </section>
      </main>
    </>
  );
}
