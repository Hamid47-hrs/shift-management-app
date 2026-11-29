"use client";

import { CalendarDays, Plus, Search, SearchX, X } from "lucide-react";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { changeAssignment } from "@/app/assignment-actions";
import type { ShiftType } from "@/generated/prisma/enums";
import { persianNumber } from "@/lib/calendar/jalali";
import { filterNurses } from "./nurse-search";
import { RosterTable, type RosterProps } from "./roster-table";
import { AssignmentDialog, type AssignmentDraft } from "./assignment-dialog";

type Props = RosterProps & { children: ReactNode; assignmentCount: number };

export function SearchableRoster({ children, assignmentCount, roster, calendar, todayKey }: Props) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const visible = filterNurses(roster, query);
  const noMatches = roster.length > 0 && visible.length === 0;
  const [draft, setDraft] = useState<AssignmentDraft | null>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const firstActive = visible.find((n) => n.isActive) ?? roster.find((n) => n.isActive);

  function openDraft(next: AssignmentDraft) {
    setNotice(null);
    setDraft(next);
  }

  function changeCell({ nurseId, date, shift }: AssignmentDraft, shiftType: ShiftType) {
    if (submitting.current || pending) return;
    submitting.current = true;
    startTransition(async () => {
      try {
        const result = await changeAssignment({
          ...(shift ? { kind: "update", id: shift.id, revision: shift.revision } : { kind: "create" }),
          nurseId, shiftType, date: { year: String(date.year), month: String(date.month), day: String(date.day) },
        });
        setNotice(result.ok ? null : { message: result.message, error: true });
      } catch {
        setNotice({ message: "ارتباط با سرور برقرار نشد. برنامه را بررسی کنید و دوباره تلاش کنید.", error: true });
      } finally {
        submitting.current = false;
      }
    });
  }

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
        <button type="button" className="primary-button" disabled={!firstActive}
          title={firstActive ? undefined : "برای ثبت شیفت به پرستار فعال نیاز است."}
          onClick={() => firstActive && openDraft({ nurseId: firstActive.id,
            date: { year: calendar.year, month: calendar.month, day: calendar.days.find((d) => d.key === todayKey)?.number ?? 1 } })}>
          <Plus size={18} aria-hidden />تعریف شیفت جدید
        </button>
      </div>
      {notice && <p className={notice.error ? "assignment-error roster-error" : "assignment-notice"}
        role={notice.error ? "alert" : "status"}>{notice.message}</p>}
      {draft && <AssignmentDialog roster={roster} draft={draft} onClose={() => setDraft(null)}
        onSaved={(message) => { setDraft(null); setNotice({ message, error: false }); }} />}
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
          <RosterTable roster={visible} calendar={calendar} todayKey={todayKey} pending={pending}
            onChangeShift={changeCell} onEdit={openDraft} />
        </>
      )}
    </>
  );
}
