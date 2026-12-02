"use client";

import { useActionState, useState } from "react";
import { reviewRequest, submitRequest, type RequestResult } from "@/app/requests/actions";
import { RequestCategory, RequestStatus } from "@/generated/prisma/enums";
import { categoryLabels, requestBodyLimit } from "./request-fields";

export function RequestForm({ initialCategory }: { initialCategory?: RequestCategory }) {
  const [category, setCategory] = useState<string>(initialCategory ?? "");
  const [body, setBody] = useState("");
  const [result, action, pending] = useActionState(async (_previous: RequestResult | null, form: FormData) => {
    const response = await submitRequest({ category: form.get("category"), body: form.get("body") });
    if (response.ok) setBody("");
    return response;
  }, null);

  return (
    <form className="request-form" action={action}>
      <label className="request-field">
        نوع درخواست
        <select name="category" required disabled={pending} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="" disabled>انتخاب نوع درخواست</option>
          {Object.values(RequestCategory).map((item) => <option key={item} value={item}>{categoryLabels[item]}</option>)}
        </select>
      </label>
      <label className="request-field">
        متن درخواست
        <textarea name="body" rows={4} required disabled={pending} maxLength={requestBodyLimit}
          value={body} onChange={(event) => setBody(event.target.value)} />
      </label>
      <button className="primary-button" type="submit" disabled={pending}>{pending ? "در حال ثبت…" : "ثبت درخواست"}</button>
      {result && <p className={result.ok ? "assignment-notice" : "assignment-error"} role={result.ok ? "status" : "alert"}>
        {result.message}
      </p>}
    </form>
  );
}

export function RequestDecision({ id }: { id: string }) {
  const [result, action, pending] = useActionState(async (_previous: RequestResult | null, form: FormData) =>
    reviewRequest({ id, decision: form.get("decision") }), null);

  return (
    <form action={action}>
      <div className="request-actions">
        <button className="primary-button" type="submit" name="decision" value={RequestStatus.APPROVED} disabled={pending}>
          تأیید درخواست
        </button>
        <button className="secondary-button" type="submit" name="decision" value={RequestStatus.REJECTED} disabled={pending}>
          رد درخواست
        </button>
        {pending && <p role="status">در حال ثبت نتیجه…</p>}
      </div>
      {result && !result.ok && <p className="assignment-error" role="alert">{result.message}</p>}
    </form>
  );
}
