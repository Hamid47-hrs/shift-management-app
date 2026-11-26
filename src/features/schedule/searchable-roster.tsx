"use client";

import { CalendarDays, Search, SearchX, X } from "lucide-react";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { persianNumber } from "@/lib/calendar/jalali";
import { filterNurses } from "./nurse-search";
import { RosterTable } from "./roster-table";

type Props = ComponentProps<typeof RosterTable> & { children: ReactNode; assignmentCount: number };

export function SearchableRoster({ children, assignmentCount, roster, calendar, todayKey }: Props) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const visible = filterNurses(roster, query);
  const noMatches = roster.length > 0 && visible.length === 0;

  return (
    <>
      <div className="schedule-toolbar">
        {children}
        <div role="search" className="nurse-search">
          <Search size={17} aria-hidden />
          <input ref={input} type="search" aria-label="جست‌وجوی پرستار" placeholder="جست‌وجوی نام پرستار"
            value={query} onChange={(event) => setQuery(event.target.value)} />
          {query && <button type="button" aria-label="پاک کردن جست‌وجو" title="پاک کردن جست‌وجو"
            onClick={() => { setQuery(""); input.current?.focus(); }}><X size={16} aria-hidden /></button>}
        </div>
      </div>
      <p role="status" className="sr-only">
        {query && `${persianNumber.format(visible.length)} پرستار پیدا شد.`}
      </p>
      {noMatches ? (
        <div className="empty-view"><SearchX size={28} aria-hidden /><h3>پرستاری با این نام پیدا نشد</h3></div>
      ) : (
        <>
          {roster.length > 0 && assignmentCount === 0 && (
            <p className="empty-month"><CalendarDays size={16} aria-hidden />برای این ماه هنوز شیفتی ثبت نشده است.</p>
          )}
          <RosterTable roster={visible} calendar={calendar} todayKey={todayKey} />
        </>
      )}
    </>
  );
}
