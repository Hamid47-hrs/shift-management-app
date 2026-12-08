"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { loadRequestConversation, sendRequestMessage } from "@/app/requests/conversation-actions";
import { RequestStatus } from "@/generated/prisma/enums";
import { persianNumber } from "@/lib/calendar/jalali";
import { appConfig } from "@/lib/config/app";
import { requestMessageBodyLimit, type RequestConversationMessage, type RequestConversationStatus } from "./conversation-fields";

const messageDate = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: appConfig.timeZone,
});

export function RequestConversation({
  requestId,
  status,
  unreadCount,
  initiallyOpen = false,
}: {
  requestId: string;
  status: RequestConversationStatus;
  unreadCount: number;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [statusState, setStatusState] = useState({ prop: status, current: status });
  const currentStatus = statusState.prop === status ? statusState.current : status;
  const [unread, setUnread] = useState(unreadCount);
  const [messages, setMessages] = useState<RequestConversationMessage[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const sendRevision = useRef(0);
  const hasLoaded = useRef(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let fetching = false;

    async function refresh() {
      if (fetching) return;
      fetching = true;
      if (!hasLoaded.current) setLoading(true);
      const revision = sendRevision.current;
      try {
        const result = await loadRequestConversation({ requestId });
        if (!active) return;
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setStatusState({ prop: status, current: result.status });
        setUnread(0);
        setError("");
        hasLoaded.current = true;
        if (revision === sendRevision.current) {
          setMessages(result.messages);
        }
      } catch {
        if (active) setError("گفت‌وگو بارگذاری نشد. دوباره تلاش کنید.");
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }

    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, requestId, status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingRef.current || !body.trim()) return;
    sendingRef.current = true;
    setSending(true);
    setError("");
    try {
      const result = await sendRequestMessage({ requestId, body });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      sendRevision.current += 1;
      setMessages((current) => {
        const byId = new Map(current.map((message) => [message.id, message]));
        byId.set(result.message.id, result.message);
        return [...byId.values()].sort((left, right) =>
          left.createdAt.getTime() - right.createdAt.getTime() || left.id.localeCompare(right.id));
      });
      hasLoaded.current = true;
      setBody("");
    } catch {
      setError("ارسال پیام ممکن نشد. دوباره تلاش کنید.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  const contentId = `request-conversation-${requestId}`;
  return (
    <section className="request-conversation">
      <button type="button" className="request-conversation-toggle" aria-expanded={open} aria-controls={contentId}
        onClick={() => setOpen((value) => !value)}>
        <span>گفت‌وگو</span>
        {unread > 0 && <span className="request-conversation-unread">{persianNumber.format(unread)} پیام جدید</span>}
      </button>
      {open && <div id={contentId} className="request-conversation-content" aria-label="گفت‌وگوی مربوط به این درخواست">
        {loading && messages.length === 0 && <p className="request-meta" role="status">در حال دریافت گفت‌وگو…</p>}
        {!loading && messages.length === 0 && !error && <p className="request-meta">هنوز پیامی در این گفت‌وگو ثبت نشده است.</p>}
        {messages.length > 0 && <ol className="request-message-list" aria-live="polite" aria-relevant="additions">
          {messages.map((message) => <li className="request-message" data-mine={message.mine || undefined} key={message.id}>
            <div className="request-message-heading">
              <strong>{message.senderName}</strong>
              <time className="request-meta" dateTime={message.createdAt.toISOString()}>{messageDate.format(message.createdAt)}</time>
            </div>
            <p dir="auto">{message.body}</p>
          </li>)}
        </ol>}
        {error && <p className="assignment-error" role="alert">{error}</p>}
        {currentStatus === RequestStatus.PENDING
          ? <form className="request-conversation-form" onSubmit={submit}>
            <label className="request-field">
              پیام
              <textarea name="message" rows={3} required maxLength={requestMessageBodyLimit} dir="auto"
                disabled={sending} value={body} onChange={(event) => setBody(event.target.value)} />
            </label>
            <button type="submit" className="primary-button" disabled={sending || !body.trim()}>
              {sending ? "در حال ارسال…" : "ارسال پیام"}
            </button>
          </form>
          : <p className="request-conversation-closed">این درخواست بررسی شده است؛ تاریخچهٔ گفت‌وگو همچنان در دسترس است.</p>}
      </div>}
    </section>
  );
}
