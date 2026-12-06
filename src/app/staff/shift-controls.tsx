"use client";

import { CalendarPlus, Trash2, X } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { deletePersonnel } from "@/app/staff/actions";
import {
  AssignmentDialog,
  type AssignmentDraft,
  type AssignmentNurse,
} from "@/features/schedule/assignment-dialog";
import { tehranJalaliDate } from "@/lib/calendar/jalali";
import type { JalaliMonth } from "@/lib/calendar/month-selection";
import styles from "./staff.module.css";

const OpenAssignment = createContext<((nurse: AssignmentNurse) => void) | null>(
  null,
);

export function StaffShiftControls({
  month,
  children,
}: {
  month: JalaliMonth;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<{
    nurse: AssignmentNurse;
    draft: AssignmentDraft;
  } | null>(null);
  const [notice, setNotice] = useState("");

  function open(nurse: AssignmentNurse) {
    const { jy, jm, jd } = tehranJalaliDate();
    const day = month.year === jy && month.month === jm ? jd : 1;
    setNotice("");
    setSelected({
      nurse,
      draft: { nurseId: nurse.id, date: { ...month, day } },
    });
  }

  return (
    <OpenAssignment.Provider value={open}>
      {notice && (
        <p className="assignment-notice" role="status">
          {notice}
        </p>
      )}
      {children}
      {selected && (
        <AssignmentDialog
          fromStaff
          roster={[selected.nurse]}
          draft={selected.draft}
          onClose={() => setSelected(null)}
          onSaved={(message) => {
            setSelected(null);
            setNotice(message);
          }}
        />
      )}
    </OpenAssignment.Provider>
  );
}

export function StaffShiftButton({
  name,
  nurse,
}: {
  name: string;
  nurse: Omit<AssignmentNurse, "name"> | null;
}) {
  const open = useContext(OpenAssignment);
  const tooltip = useId();

  return (
    <>
      <button
        className={styles.action}
        type="button"
        aria-disabled={nurse?.isActive ? undefined : true}
        aria-haspopup={nurse?.isActive ? "dialog" : undefined}
        aria-label={`تعریف شیفت برای ${name}`}
        aria-describedby={tooltip}
        onClick={() => {
          if (nurse?.isActive) open?.({ ...nurse, name });
        }}
      >
        <CalendarPlus size={18} aria-hidden />
      </button>
      <span className={styles.tooltip} id={tooltip} role="tooltip">
        {nurse?.isActive
          ? "تعریف شیفت"
          : "برای تعریف شیفت، پروندهٔ پرستاری فعال لازم است."}
      </span>
    </>
  );
}

export function StaffDeleteButton({
  id,
  name,
  protectedPerson,
}: {
  id: string;
  name: string;
  protectedPerson: boolean;
}) {
  const tooltip = useId();
  const title = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setPending(true);
    setError("");
    const result = await deletePersonnel(id);
    setPending(false);
    if (result.ok) {
      setOpen(false);
      window.location.assign("/staff?deleted=1");
    } else {
      setError(result.error);
    }
  }

  return (
    <>
      <button
        className={styles.action}
        type="button"
        aria-disabled={protectedPerson ? true : undefined}
        aria-haspopup={protectedPerson ? undefined : "dialog"}
        aria-label={`حذف پرسنل برای ${name}`}
        aria-describedby={tooltip}
        onClick={() => {
          if (!protectedPerson) setOpen(true);
        }}
      >
        <Trash2 size={18} aria-hidden />
      </button>
      <span className={styles.tooltip} id={tooltip} role="tooltip">
        {protectedPerson ? "حساب‌های حفاظت‌شده قابل حذف نیستند." : "حذف پرسنل"}
      </span>
      {open && (
        <PersonnelDeleteDialog
          name={name}
          titleId={title}
          pending={pending}
          error={error}
          onCancel={() => {
            if (!pending) setOpen(false);
          }}
          onConfirm={confirm}
        />
      )}
    </>
  );
}

function PersonnelDeleteDialog({
  name,
  titleId,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  name: string;
  titleId: string;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={`assignment-dialog ${styles.deleteDialog}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <header>
        <h2 id={titleId}>تأیید حذف پرسنل</h2>
        <button
          className="icon-button"
          type="button"
          aria-label="بستن"
          disabled={pending}
          onClick={onCancel}
        >
          <X size={19} aria-hidden />
        </button>
      </header>
      <p className={`confirmation ${styles.deleteConfirmation}`} role="alert">
        حساب «{name}» و تمام اطلاعات پرسنلی، درخواست‌ها، اعلان‌ها، شیفت‌ها و جلسات مرتبط به‌طور دائم حذف شوند؟
      </p>
      {error && <p className="assignment-error" role="alert">{error}</p>}
      <footer>
        <button
          className="primary-button danger"
          type="button"
          disabled={pending}
          onClick={onConfirm}
        >
          {pending ? "در حال حذف…" : "حذف قطعی پرسنل"}
        </button>
        <button
          className="secondary-button"
          type="button"
          disabled={pending}
          onClick={onCancel}
        >
          انصراف
        </button>
      </footer>
    </dialog>
  );
}
