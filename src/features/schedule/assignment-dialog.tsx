"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Trash2, X } from "lucide-react";
import { ShiftType } from "@/generated/prisma/enums";
import { changeAssignment, changeStaffAssignment, readStaffAssignment } from "@/app/assignment-actions";
import { monthNames, persianNumber } from "@/lib/calendar/jalali";
import type { Roster, RosterShift } from "@/server/schedule/month";
import { assignmentDate } from "./assignment-schema";
import { AssignmentDateFields } from "./assignment-date-fields";
import { shiftStyles } from "./shift-types";

type DateParts = { year: number; month: number; day: number };
export type AssignmentDraft = { nurseId: string; date: DateParts; shift?: RosterShift };

function dateLabel({ year, month, day }: DateParts) {
  return `${persianNumber.format(day)} ${monthNames[month - 1]} ${persianNumber.format(year)}`;
}

export type AssignmentNurse = Pick<Roster[number], "id" | "name" | "employeeNumber" | "isActive">;
type Props = {
  roster: AssignmentNurse[];
  draft: AssignmentDraft;
  fromStaff?: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export function AssignmentDialog({ roster, draft, fromStaff = false, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [nurseId, setNurseId] = useState(draft.nurseId);
  const [fields, setFields] = useState({
    year: (draft.date.year < 0 ? "-" : "") + persianNumber.format(Math.abs(draft.date.year)),
    month: String(draft.date.month),
    day: String(draft.date.day),
  });
  const [shiftType, setShiftType] = useState<ShiftType>(draft.shift?.shiftType ?? ShiftType.DAY);
  const [step, setStep] = useState<"edit" | "move" | "delete" | "replace">("edit");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [snapshot, setSnapshot] = useState<{
    fields: typeof fields;
    nurseId: string;
    attempt: number;
    result: Awaited<ReturnType<typeof readStaffAssignment>>;
  } | null>(null);
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const sourceName = roster.find((nurse) => nurse.id === draft.nurseId)?.name;
  const targetName = roster.find((nurse) => nurse.id === nurseId)?.name;
  const date = assignmentDate.safeParse(fields);
  const original = draft.shift;
  const slot = snapshot?.fields === fields && snapshot.nurseId === nurseId && snapshot.attempt === lookupAttempt
    ? snapshot.result : null;
  const occupied = fromStaff && slot?.ok ? slot.shift : null;
  const checkingSlot = fromStaff && date.success && !slot;
  const sourceLabel = `${sourceName}، ${dateLabel(draft.date)}`;
  const targetLabel = date.success ? `${targetName}، ${dateLabel(date.data)}` : "";
  const title = step === "delete" ? "تأیید حذف شیفت" : step === "move" ? "تأیید انتقال شیفت"
    : step === "replace" ? "تأیید جایگزینی شیفت" : original ? "ویرایش شیفت" : "تعریف شیفت جدید";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (!fromStaff || !assignmentDate.safeParse(fields).success) return;
    let current = true;
    function finish(result: Awaited<ReturnType<typeof readStaffAssignment>>) {
      if (current) setSnapshot({ fields, nurseId, attempt: lookupAttempt, result });
    }
    void readStaffAssignment({ nurseId, date: fields }).then(finish,
      () => finish({ ok: false, message: "بررسی شیفت ممکن نشد. دوباره تلاش کنید." }));
    return () => { current = false; };
  }, [fromStaff, fields, nurseId, lookupAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const deleting = step === "delete" && original;
    if (!deleting && !date.success) {
      setError("تاریخ شمسی معتبر نیست. سال، ماه و روز را بررسی کنید.");
      return;
    }
    if (fromStaff && !slot?.ok) return;
    if (step === "edit" && occupied) {
      if (occupied.isNightRestDay) {
        setError("روز تعطیل پس از شیفت شب تا زمانی که شیفت شب برقرار است، قابل تغییر یا جایگزینی نیست.");
        return;
      }
      setStep("replace");
      return;
    }
    if (step === "edit" && original && date.success && (
      nurseId !== draft.nurseId || date.data.year !== draft.date.year ||
      date.data.month !== draft.date.month || date.data.day !== draft.date.day
    )) {
      setStep("move");
      return;
    }
    const existing = step === "replace" ? occupied : original;
    const version = existing && { id: existing.id, revision: existing.revision };
    const command = deleting ? { kind: "delete", ...version } : {
      kind: step === "replace" ? "replace" : original ? "update" : "create", ...version, nurseId, date: fields, shiftType,
    };
    setPending(true);
    try {
      const result = await (fromStaff ? changeStaffAssignment : changeAssignment)(command);
      if (!result.ok) {
        setError(result.message);
        setStep("edit");
        if (fromStaff) setLookupAttempt((attempt) => attempt + 1);
        return;
      }
      onSaved(deleting ? "شیفت حذف شد." : `شیفت ${shiftStyles[shiftType].label} برای ${targetLabel} ثبت شد.`);
    } catch {
      setError("ارتباط با سرور برقرار نشد. برنامه را بررسی کنید و دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} className="assignment-dialog" aria-labelledby="assignment-title"
      onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
      <header><h2 id="assignment-title">{title}</h2>
        <button type="button" className="icon-button" disabled={pending} aria-label="بستن فرم" onClick={onClose}><X size={19} aria-hidden /></button>
      </header>
      <form onSubmit={submit}>
        {step === "edit" ? <fieldset disabled={pending} className="assignment-fields">
          <div className="form-field"><label htmlFor="assignment-nurse">پرستار</label>
            <select id="assignment-nurse" value={nurseId} onChange={(e) => setNurseId(e.target.value)} required>
            {roster.filter((n) => n.isActive || (original && n.id === draft.nurseId)).map((n) =>
              <option key={n.id} value={n.id}>{n.name} · {n.employeeNumber}{n.isActive ? "" : " · غیرفعال"}</option>)}
            </select>
          </div>
          <AssignmentDateFields value={fields} onChange={(next) => {
            setFields(next);
            if (fromStaff) setError("");
          }} />
          <div className="form-field"><label htmlFor="assignment-type">نوع شیفت</label>
            <select id="assignment-type" value={shiftType} onChange={(e) => setShiftType(e.target.value as ShiftType)}>
            {Object.values(ShiftType).map((type) => <option key={type} value={type}>{shiftStyles[type].label} ({shiftStyles[type].symbol})</option>)}
            </select>
          </div>
        </fieldset> : <p className="confirmation" role="status">{step === "delete" && original
          ? `شیفت ${shiftStyles[original.shiftType].label} برای ${sourceLabel} حذف شود؟`
          : step === "replace" && occupied
            ? `شیفت «${shiftStyles[occupied.shiftType].label}» برای ${targetLabel} با «${shiftStyles[shiftType].label}» جایگزین شود؟`
            : `شیفت از ${sourceLabel} به ${targetLabel} با نوع «${shiftStyles[shiftType].label}» منتقل شود؟`}</p>}
        {checkingSlot && <p role="status">در حال بررسی شیفت…</p>}
        {step === "edit" && occupied && <p className="assignment-error" role="status">
          {occupied.isNightRestDay
            ? "روز تعطیل پس از شیفت شب تا زمانی که شیفت شب برقرار است، قابل تغییر یا جایگزینی نیست."
            : "برای این پرستار در تاریخ انتخاب‌شده شیفتی ثبت شده است. برای تغییر آن، جایگزینی را تأیید کنید."}
        </p>}
        {slot?.ok === false && <p className="assignment-error" role="alert">{slot.message}</p>}
        {error && <p className="assignment-error" role="alert">{error}</p>}
        <footer>
          <button className={step === "delete" ? "primary-button danger" : "primary-button"} type="submit"
            disabled={pending || (fromStaff && (!slot?.ok || occupied?.isNightRestDay))}>
            {pending ? "در حال ثبت…" : step === "delete" ? "حذف قطعی شیفت" : step === "move" ? "تأیید انتقال"
              : step === "replace" ? "تأیید جایگزینی" : "ذخیرهٔ شیفت"}
          </button>
          <button className="secondary-button" type="button" disabled={pending}
            onClick={() => step === "edit" ? onClose() : setStep("edit")}>{step === "edit" ? "انصراف" : "بازگشت"}</button>
          {step === "edit" && original && <button className="delete-link" type="button" disabled={pending}
            onClick={() => { setError(""); setStep("delete"); }}><Trash2 size={16} aria-hidden />حذف شیفت</button>}
        </footer>
      </form>
    </dialog>
  );
}
