import { CalendarDays, LogOut } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import { signOut } from "@/app/sign-in/actions";
import { canViewSchedule, currentUser } from "@/server/auth/session";
import { notificationPreview } from "@/server/notifications/read";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { ProfileMenu } from "./profile-menu";

export async function DashboardHeader({ name, role, scheduleCurrent = true }: {
  name: string;
  role: string;
  scheduleCurrent?: boolean;
}) {
  const user = await currentUser();
  const notifications = user && await notificationPreview();
  return (
    <header className="topbar"><div className="frame topbar-inner">
      <Brand />
      {user && canViewSchedule(user.role) &&
        <nav aria-label="ناوبری اصلی"><Link href="/" aria-current={scheduleCurrent ? "page" : undefined}><CalendarDays size={16} aria-hidden />برنامهٔ شیفت‌ها</Link></nav>}
      {user && <div className="profile">
        {notifications && <NotificationBell {...notifications} />}
        <ProfileMenu name={name} roleLabel={role} role={user.role} />
        <form action={signOut}><button className="exit" title="خروج از حساب" aria-label="خروج از حساب"><LogOut size={19} /></button></form>
      </div>}
    </div></header>
  );
}
