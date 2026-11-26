"use client";

import { useActionState } from "react";
import { ArrowLeft } from "lucide-react";
import { signIn } from "./actions";
import type { JalaliMonth } from "@/lib/calendar/month-selection";

export function SignInForm({ month }: { month?: JalaliMonth }) {
  const [message, action, pending] = useActionState(signIn, "");
  return (
    <form action={action} className="signin-form">
      {month && <>
        <input type="hidden" name="year" value={month.year} />
        <input type="hidden" name="month" value={month.month} />
      </>}
      <label htmlFor="username">نام کاربری</label>
      <input id="username" name="username" dir="auto" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={128} required />
      <label htmlFor="password">گذرواژه</label>
      <input id="password" name="password" type="password" dir="ltr" autoComplete="current-password" maxLength={128} required />
      {message && <p className="form-error" role="alert">{message}</p>}
      <button className="primary-button" disabled={pending}>{pending ? "در حال ورود…" : "ورود به داشبورد"}<ArrowLeft size={18} aria-hidden /></button>
    </form>
  );
}
