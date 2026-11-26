import { CalendarDays } from "lucide-react";

export default function Loading() {
  return <div className="status-page" role="status"><CalendarDays size={26} aria-hidden /><p>در حال دریافت اطلاعات…</p></div>;
}
