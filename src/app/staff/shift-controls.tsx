"use client";

import { CalendarPlus } from "lucide-react";
import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { AssignmentDialog, type AssignmentDraft, type AssignmentNurse } from "@/features/schedule/assignment-dialog";
import { tehranJalaliDate } from "@/lib/calendar/jalali";
import type { JalaliMonth } from "@/lib/calendar/month-selection";
import styles from "./staff.module.css";

const OpenAssignment = createContext<((nurse: AssignmentNurse) => void) | null>(null);

export function StaffShiftControls({ month, children }: { month: JalaliMonth; children: ReactNode }) {
  const [selected, setSelected] = useState<{ nurse: AssignmentNurse; draft: AssignmentDraft } | null>(null);
  const [notice, setNotice] = useState("");

  function open(nurse: AssignmentNurse) {
    const { jy, jm, jd } = tehranJalaliDate();
    const day = month.year === jy && month.month === jm ? jd : 1;
    setNotice("");
    setSelected({ nurse, draft: { nurseId: nurse.id, date: { ...month, day } } });
  }

  return (
    <OpenAssignment.Provider value={open}>
      {notice && <p className="assignment-notice" role="status">{notice}</p>}
      {children}
      {selected && <AssignmentDialog fromStaff roster={[selected.nurse]} draft={selected.draft}
        onClose={() => setSelected(null)}
        onSaved={(message) => { setSelected(null); setNotice(message); }} />}
    </OpenAssignment.Provider>
  );
}

export function StaffShiftButton({ name, nurse }: { name: string; nurse: Omit<AssignmentNurse, "name"> | null }) {
  const open = useContext(OpenAssignment);
  const tooltip = useId();

  return (
    <>
      <button className={styles.action} type="button" aria-disabled={nurse?.isActive ? undefined : true}
        aria-haspopup={nurse?.isActive ? "dialog" : undefined}
        aria-label={`تعریف شیفت برای ${name}`} aria-describedby={tooltip}
        onClick={() => { if (nurse?.isActive) open?.({ ...nurse, name }); }}>
        <CalendarPlus size={18} aria-hidden />
      </button>
      <span className={styles.tooltip} id={tooltip} role="tooltip">
        {nurse?.isActive ? "تعریف شیفت" : "برای تعریف شیفت، پروندهٔ پرستاری فعال لازم است."}
      </span>
    </>
  );
}
