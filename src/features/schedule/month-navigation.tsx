import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { adjacentMonth, monthHref, type JalaliMonth } from "@/lib/calendar/month-selection";

export function MonthNavigation({ month, label, path = "/", description = "جدول ماهانهٔ شیفت‌ها" }: {
  month: JalaliMonth;
  label: string;
  path?: "/" | "/staff";
  description?: string;
}) {
  return (
    <div className="panel-heading">
      <span className="panel-icon" aria-hidden><CalendarRange size={23} /></span>
      <div><p>{description}</p><h2 id="schedule-month" aria-live="polite">{label}</h2></div>
      <nav aria-label="انتخاب ماه" className="month-buttons">
        {([-1, 1] as const).map((direction) => {
          const target = adjacentMonth(month, direction);
          const title = direction === -1 ? "ماه قبل" : "ماه بعد";
          const Icon = direction === -1 ? ChevronRight : ChevronLeft;
          return target ? (
            <Link key={direction} href={monthHref(target, path)} prefetch={false} scroll={false} aria-label={title} title={title}>
              <Icon size={18} aria-hidden />
            </Link>
          ) : (
            <button key={direction} type="button" disabled aria-label={title}><Icon size={18} aria-hidden /></button>
          );
        })}
      </nav>
    </div>
  );
}
