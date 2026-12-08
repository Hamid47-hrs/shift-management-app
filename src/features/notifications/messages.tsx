"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { changeMessage, openMessage } from "@/app/messages/actions";
import { appConfig } from "@/lib/config/app";
import { requestConversationHref, type MessageAction, type MessageSummary, type MessageTab } from "./message-fields";

const messageDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: appConfig.timeZone });
const emptyLabels = {
  unread: "پیام خوانده‌نشده‌ای ندارید.",
  read: "پیام خوانده‌شده‌ای ندارید.",
  deleted: "پیام حذف‌شده‌ای ندارید.",
};

function useMessageChange() {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const saving = useRef(false);

  function change(id: string, action: MessageAction, onSaved?: () => void) {
    if (saving.current || pending) return;
    saving.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await changeMessage({ id, action });
        if (result.ok) onSaved?.();
        else setError(result.error);
      } catch {
        setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
      } finally {
        saving.current = false;
      }
    });
  }

  return { change, error, pending };
}

export function MessageDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof openMessage>> | null>(null);
  const { change, pending, error } = useMessageChange();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let dismissed = false;
    async function load() {
      try {
        const result = await openMessage(id);
        if (!dismissed) setDetail(result);
      } catch {
        if (!dismissed) setDetail({ ok: false, error: "ارتباط با سرور برقرار نشد. دوباره تلاش کنید." });
      }
    }
    void load();
    return () => { dismissed = true; };
  }, [id]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog className="assignment-dialog message-dialog" aria-labelledby={title} ref={dialog}
      onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}>
      <header>
        <h2 id={title} dir="auto">{detail?.ok ? detail.message.summary : "نمایش پیام"}</h2>
        <button className="icon-button" type="button" aria-label="بستن پیام" disabled={pending} onClick={close}>
          <X size={19} aria-hidden />
        </button>
      </header>
      {detail === null ? <p role="status">در حال دریافت پیام…</p> : detail.ok ? <>
        <time className="message-meta" dateTime={detail.message.createdAt.toISOString()}>{messageDate.format(detail.message.createdAt)}</time>
        <p className="message-body" dir="auto">{detail.message.body}</p>
      </> : <p className="assignment-error" role="alert">{detail.error}</p>}
      {error && <p className="assignment-error" role="alert">{error}</p>}
      {detail?.ok && detail.message.unread && <footer>
        <button type="button" className="primary-button" disabled={pending} onClick={() => change(id, "read", close)}>
          {pending ? "در حال ثبت…" : "مشاهده شد"}
        </button>
      </footer>}
    </dialog>
  );
}

function MessageRow({ message, tab, compact, onOpen }: {
  message: MessageSummary;
  tab: MessageTab;
  compact: boolean;
  onOpen: (id: string) => void;
}) {
  const { change, pending, error } = useMessageChange();
  const { id, summary, createdAt } = message;
  const conversationHref = requestConversationHref(message);
  return (
    <li className="message-row" aria-busy={pending}>
      {conversationHref
        ? <Link className="message-summary" dir="auto" title={summary} href={conversationHref}>{summary}</Link>
        : <button type="button" className="message-summary" dir="auto" title={summary} onClick={() => onOpen(id)} disabled={pending}>
          {summary}
        </button>}
      {!compact && <time className="message-meta" dateTime={createdAt.toISOString()}>{messageDate.format(createdAt)}</time>}
      <div className="message-actions">
        {tab === "unread" && !compact && <button className="secondary-button" type="button" disabled={pending}
          onClick={() => change(id, "read")}>خوانده شد</button>}
        {tab === "deleted" ? <button className="secondary-button" type="button" disabled={pending}
          onClick={() => change(id, "restore")}>برگشت به خوانده نشده</button> :
          <button className="message-delete" type="button" disabled={pending} aria-label={`حذف پیام ${summary}`}
            onClick={() => change(id, "delete")}>حذف</button>}
      </div>
      {error && <p className="assignment-error" role="alert">{error}</p>}
    </li>
  );
}

export function MessageRows({ messages, tab, compact = false, onOpen }: {
  messages: MessageSummary[];
  tab: MessageTab;
  compact?: boolean;
  onOpen: (id: string) => void;
}) {
  if (!messages.length) return <p className="message-empty">{emptyLabels[tab]}</p>;
  return <ul className="message-list">
    {messages.map((message) => <MessageRow key={message.id} message={message} tab={tab} compact={compact} onOpen={onOpen} />)}
  </ul>;
}

export function Inbox({ messages, tab }: { messages: MessageSummary[]; tab: MessageTab }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <MessageRows messages={messages} tab={tab} onOpen={setSelected} />
      {selected && <MessageDialog key={selected} id={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
