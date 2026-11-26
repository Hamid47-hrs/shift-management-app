import { CalendarDays, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import { signOut } from "@/app/sign-in/actions";

export function DashboardHeader({ name, role }: { name: string; role: string }) {
  return (
    <header className="topbar"><div className="frame topbar-inner">
      <Brand />
      <nav aria-label="ناوبری اصلی"><Link href="/" aria-current="page"><CalendarDays size={16} aria-hidden />برنامهٔ شیفت‌ها</Link></nav>
      <div className="profile">
        <span className="profile-icon" aria-hidden><UserRound size={18} /></span>
        <div><strong>{name}</strong><small>{role}</small></div>
        <form action={signOut}><button className="exit" title="خروج از حساب" aria-label="خروج از حساب"><LogOut size={19} /></button></form>
      </div>
    </div></header>
  );
}
