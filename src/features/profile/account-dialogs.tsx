"use client";

import { Check, Circle, X } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { changePassword, changePhoneNumber, type ProfileResult } from "@/app/personal-information/actions";
import { passwordLengthLimit, passwordRequirements } from "./profile-fields";
import styles from "./personnel.module.css";

type Mode = "phone" | "password";
const titles = { phone: "تغییر شماره تماس", password: "تغییر رمز عبور" };

function AccountDialog({ mode, phone, onClose, onPhoneSaved }: {
  mode: Mode;
  phone: string | null;
  onClose: () => void;
  onPhoneSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const guidance = useId();
  const [phoneInput, setPhoneInput] = useState("");
  const [password, setPassword] = useState("");
  const [result, action, pending] = useActionState(mode === "password" ? changePassword :
    async (_previous: ProfileResult | null, form: FormData) => {
      const response = await changePhoneNumber(form);
      if (response.ok) onPhoneSaved();
      return response;
    }, null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog className="assignment-dialog" aria-labelledby={title} ref={dialog}
      onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
      <header>
        <h2 id={title}>{titles[mode]}</h2>
        <button className="icon-button" type="button" aria-label="بستن" disabled={pending} onClick={onClose}>
          <X size={19} aria-hidden />
        </button>
      </header>
      <form action={action}>
        <fieldset className="assignment-fields" disabled={pending}>
          {mode === "phone" ? <>
            <p>شماره تماس فعلی <strong>{phone ? <bdi dir="ltr">{phone}</bdi> : "ثبت نشده"}</strong></p>
            <label className="form-field">
              شماره تماس جدید
              <input name="phone" type="tel" dir="ltr" autoComplete="tel" required maxLength={40}
                value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} />
            </label>
            <label className={styles.confirmation}>
              <input type="checkbox" name="confirmed" required />
              شمارهٔ جدید را تأیید می‌کنم.
            </label>
          </> : <>
            <label className="form-field">
              رمز عبور فعلی
              <input name="currentPassword" type="password" dir="ltr" autoComplete="current-password" required maxLength={passwordLengthLimit} />
            </label>
            <label className="form-field">
              رمز عبور جدید
              <input name="newPassword" type="password" dir="ltr" autoComplete="new-password" required maxLength={passwordLengthLimit}
                value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby={guidance} />
            </label>
            <ul id={guidance} className={styles.checklist} aria-label="شرایط رمز عبور جدید">
              {passwordRequirements.map(({ label, met }) => {
                const satisfied = met(password);
                const Icon = satisfied ? Check : Circle;
                return <li key={label} data-met={satisfied}><Icon size={15} aria-hidden />
                  <span>{label}<span className="sr-only">{satisfied ? "، رعایت شده" : "، رعایت نشده"}</span></span>
                </li>;
              })}
            </ul>
            <label className="form-field">
              تکرار رمز عبور جدید
              <input name="confirmation" type="password" dir="ltr" autoComplete="new-password" required maxLength={passwordLengthLimit} />
            </label>
            <p className={styles.hint}>پس از تغییر رمز، با رمز جدید دوباره وارد شوید.</p>
          </>}
        </fieldset>
        {result && !result.ok && <p className="assignment-error" role="alert">{result.error}</p>}
        <footer>
          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? "در حال ذخیره…" : mode === "phone" ? "تأیید و ذخیره" : "ذخیرهٔ رمز جدید"}
          </button>
          <button type="button" className="secondary-button" disabled={pending} onClick={onClose}>انصراف</button>
        </footer>
      </form>
    </dialog>
  );
}

export function AccountDialogs({ phone }: { phone: string | null }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [notice, setNotice] = useState("");

  return (
    <>
      <div className={styles.actions}>
        <button type="button" className="secondary-button" onClick={() => { setNotice(""); setMode("phone"); }}>{titles.phone}</button>
        <button type="button" className="secondary-button" onClick={() => { setNotice(""); setMode("password"); }}>{titles.password}</button>
      </div>
      {notice && <p className="assignment-notice" role="status">{notice}</p>}
      {mode && <AccountDialog key={mode} mode={mode} phone={phone} onClose={() => setMode(null)}
        onPhoneSaved={() => { setMode(null); setNotice("شماره تماس ذخیره شد."); }} />}
    </>
  );
}
