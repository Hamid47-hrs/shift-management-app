import { CalendarDays, CalendarCheck2, UsersRound } from "lucide-react";
import { persianNumber } from "@/lib/calendar/jalali";

export function Overview({ nurses, days, assignments }: { nurses: number; days: number; assignments: number }) {
  const metrics = [
    { label: "پرستاران", value: nurses, icon: UsersRound, tone: "mint" },
    { label: "روزهای ماه", value: days, icon: CalendarDays, tone: "sky" },
    { label: "شیفت‌های ثبت‌شده", value: assignments, icon: CalendarCheck2, tone: "violet" },
  ];
  return (
    <dl className="metrics">
      {metrics.map(({ label, value, icon: Icon, tone }) => (
        <div className="metric" key={label}>
          <span aria-hidden className={`metric-icon ${tone}`}><Icon size={22} /></span>
          <div><dt>{label}</dt><dd>{persianNumber.format(value)}</dd></div>
        </div>
      ))}
    </dl>
  );
}
