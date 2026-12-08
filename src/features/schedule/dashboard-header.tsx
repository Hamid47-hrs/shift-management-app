import { LogOut } from "lucide-react";
import { Brand } from "@/components/ui/brand";
import { signOut } from "@/app/sign-in/actions";
import { currentUser } from "@/server/auth/session";
import { notificationPreview } from "@/server/notifications/read";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { ProfileMenu } from "./profile-menu";
import { DashboardNavigation } from "./dashboard-navigation";
import { personnelTitle } from "./personnel-title";

export async function DashboardHeader({ name, role, scheduleCurrent = true, staffCurrent = false }: {
  name: string;
  role: string;
  scheduleCurrent?: boolean;
  staffCurrent?: boolean;
}) {
  const user = await currentUser();
  const notifications = user && await notificationPreview();
  return (
    <header className="topbar"><div className="frame topbar-inner">
      <Brand />
      {user && <DashboardNavigation
        role={user.role}
        scheduleCurrent={scheduleCurrent}
        staffCurrent={staffCurrent}
      />}
      {user && <div className="profile">
        {notifications && <NotificationBell {...notifications} />}
        <ProfileMenu name={name} roleLabel={personnelTitle(user.jobTitle, role)} role={user.role} />
        <form action={signOut}><button className="exit" title="خروج از حساب" aria-label="خروج از حساب"><LogOut size={19} /></button></form>
      </div>}
    </div></header>
  );
}
