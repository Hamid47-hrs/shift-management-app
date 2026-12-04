"use client";

import { Check, UserRound, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import { createPersonnel } from "@/app/staff/new/actions";
import { normalizeDigits, passwordLengthLimit, passwordRequirements } from "@/features/profile/profile-fields";
import profile from "@/features/profile/personnel.module.css";
import { BirthDatePicker } from "./birth-date-picker";
import { jobTitles, monthlyWorkingHoursInput, nationalIdInput, photoFormats, photoInput } from "./personnel-fields";
import styles from "./new-personnel.module.css";

export function NewPersonnelForm() {
  const [preview, setPreview] = useState<string>();
  const [photoError, setPhotoError] = useState("");
  const [error, setError] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [workingHours, setWorkingHours] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const nationalIdResult = nationalIdInput.safeParse(nationalId);
  const nationalIdError = nationalIdResult.error?.issues[0]?.message;
  const hours = monthlyWorkingHoursInput.safeParse(workingHours);
  const showHoursWarning = hours.success && Number(hours.data) > 24;
  const passwordsMatch = password === confirmation;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setPhotoError("");
    if (!file) {
      setPreview(undefined);
      return;
    }
    const parsed = photoInput.safeParse(file);
    if (!parsed.success) {
      setPhotoError(parsed.error.issues[0]?.message ?? "فایل عکس معتبر نیست.");
      setPreview(undefined);
      event.currentTarget.value = "";
      return;
    }
    setPreview(URL.createObjectURL(file));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || pending) return;
    if (!nationalIdResult.success) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name="nationalId"]')?.focus();
      return;
    }
    const form = new FormData(event.currentTarget);
    submitting.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await createPersonnel(form);
        setError(result?.error ?? "");
      } catch {
        setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
      } finally {
        submitting.current = false;
      }
    });
  }

  return (
    <form className={profile.layout} onSubmit={submit}>
      <section className={`schedule-panel ${profile.picture}`} aria-labelledby="personnel-photo">
        {preview
          ? <Image src={preview} alt="پیش‌نمایش عکس پرسنلی" width={168} height={168} unoptimized className={profile.portrait} />
          : <div className={profile.portrait} aria-hidden><UserRound size={80} /></div>}
        <label id="personnel-photo" className={styles.photoLabel}>
          عکس پرسنلی
          <input type="file" name="photo" accept={Object.keys(photoFormats).join(",")} onChange={selectPhoto} disabled={pending} />
        </label>
        <p className={profile.hint}>JPEG، PNG یا WebP، حداکثر ۹۰۰ کیلوبایت</p>
        {photoError && <p className="assignment-error" role="alert">{photoError}</p>}
      </section>
      <div className={`schedule-panel ${profile.details}`}>
        <fieldset className={styles.group} disabled={pending}>
          <legend>اطلاعات پرسنلی</legend>
          <div className={styles.fields}>
            <label className="request-field">نام<input name="firstName" required maxLength={80} /></label>
            <label className="request-field">نام خانوادگی<input name="lastName" required maxLength={100} /></label>
            <label className="request-field">سمت
              <select name="jobTitle" required defaultValue="">
                <option value="" disabled hidden>انتخاب سمت</option>
                {jobTitles.map((title) => <option key={title}>{title}</option>)}
              </select>
            </label>
            <label className="request-field">کد نظام<input name="professionalLicenseNumber" dir="ltr" maxLength={64} /></label>
            <label className="request-field">کد ملی
              <input name="nationalId" dir="ltr" inputMode="numeric" value={nationalId}
                onChange={(event) => setNationalId(normalizeDigits(event.target.value))}
                aria-invalid={Boolean(nationalIdError)} aria-describedby={nationalIdError ? "staff-national-id-error" : undefined} />
              {nationalIdError && <span className={profile.hint} id="staff-national-id-error" role="status">{nationalIdError}</span>}
            </label>
            <BirthDatePicker disabled={pending} />
            <label className="request-field">سابقهٔ کار (سال)<input name="yearsOfExperience" inputMode="numeric" maxLength={10} /></label>
            <label className="request-field">ساعات موظفی ماهانه
              <input name="monthlyWorkingHours" inputMode="decimal" maxLength={7} value={workingHours}
                onChange={(event) => setWorkingHours(event.target.value)}
                aria-describedby={showHoursWarning ? "staff-working-hours-warning" : undefined} />
              {showHoursWarning && <span className={profile.hint} id="staff-working-hours-warning" role="status">
                هشدار: ساعات موظفی ماهانه بیش از ۲۴ ساعت است. ثبت پرسنل همچنان امکان‌پذیر است.
              </span>}
            </label>
            <label className="request-field">شماره تماس<input name="phoneNumber" type="tel" dir="ltr" maxLength={40} /></label>
            <label className={`request-field ${styles.fullWidth}`}>نشانی منزل<textarea name="homeAddress" rows={2} maxLength={500} /></label>
          </div>
        </fieldset>
        <fieldset className={styles.group} disabled={pending}>
          <legend>حساب کاربری</legend>
          <p className={profile.hint}>حساب با دسترسی پرستار ایجاد می‌شود.</p>
          <div className={styles.fields}>
            <label className="request-field">نام کاربری<input name="username" dir="ltr" required maxLength={128} autoComplete="off" /></label>
            <label className="request-field">شمارهٔ پرسنلی<input name="employeeNumber" dir="ltr" required maxLength={64} /></label>
            <label className="request-field">رمز عبور اولیه<input name="newPassword" dir="ltr" type="password" autoComplete="new-password"
              required minLength={12} maxLength={passwordLengthLimit} aria-describedby="staff-password-rules"
              value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <label className="request-field">تکرار رمز عبور
              <input name="confirmation" dir="ltr" type="password" autoComplete="new-password" required
                maxLength={passwordLengthLimit} value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
                aria-invalid={Boolean(confirmation) && !passwordsMatch}
                aria-describedby={confirmation ? "staff-password-match" : undefined} />
              {confirmation && <span className={profile.hint} id="staff-password-match" role="status">
                {passwordsMatch ? "رمز عبور و تکرار آن مطابقت دارند." : "تکرار رمز عبور با رمز عبور مطابقت ندارد."}
              </span>}
            </label>
          </div>
          <ul id="staff-password-rules" className={profile.checklist} aria-label="شرایط رمز عبور">
            {passwordRequirements.map(({ label, met }) => {
              const satisfied = met(password);
              const Icon = satisfied ? Check : X;
              return <li key={label} data-met={satisfied}><Icon size={15} aria-hidden />
                <span>{label}<span className="sr-only">{satisfied ? "، رعایت شده" : "، رعایت نشده"}</span></span>
              </li>;
            })}
          </ul>
        </fieldset>
        {error && <p className="assignment-error" role="alert">{error}</p>}
        <div className={profile.actions}>
          <button type="submit" className="primary-button" disabled={pending}>{pending ? "در حال ثبت…" : "ثبت پرسنل"}</button>
          <Link href="/staff" className="secondary-button">انصراف</Link>
        </div>
      </div>
    </form>
  );
}
