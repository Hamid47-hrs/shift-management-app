import { CalendarDays, UsersRound } from "lucide-react";
import Link from "next/link";
import { UserRole } from "@/generated/prisma/enums";

export function DashboardNavigation({
  role,
  scheduleCurrent = true,
  staffCurrent = false,
}: {
  role: UserRole;
  scheduleCurrent?: boolean;
  staffCurrent?: boolean;
}) {
  if (role !== UserRole.NURSE && role !== UserRole.HEAD_NURSE && role !== UserRole.ADMIN) return null;
  const staffAccess = role === UserRole.HEAD_NURSE;

  return (
    <nav className={staffAccess ? "staff-navigation" : undefined} aria-label="ناوبری اصلی">
      <Link href="/" aria-current={scheduleCurrent ? "page" : undefined}>
        <CalendarDays size={16} aria-hidden />برنامهٔ شیفت‌ها
      </Link>
      {staffAccess && (
        <Link href="/staff" aria-current={staffCurrent ? "page" : undefined}>
          <UsersRound size={16} aria-hidden />لیست پرسنل
        </Link>
      )}
    </nav>
  );
}
