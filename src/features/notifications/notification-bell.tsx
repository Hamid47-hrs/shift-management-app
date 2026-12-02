"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { persianNumber } from "@/lib/calendar/jalali";
import type { MessageSummary } from "./message-fields";
import { MessageDialog, MessageRows } from "./messages";

export function NotificationBell({ unreadCount, messages }: { unreadCount: number; messages: MessageSummary[] }) {
  const [mode, setMode] = useState<"hover" | "open" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useId();
  const count = persianNumber.format(unreadCount);
  const open = mode !== null;

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setMode(null);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (container.current?.contains(document.activeElement)) trigger.current?.focus();
      setMode(null);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="notification-bell" ref={container}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !selected) setMode((current) => current ?? "hover");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && !container.current?.contains(document.activeElement)) {
          setMode((current) => current === "hover" ? null : current);
        }
      }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMode(null); }}>
      <button type="button" className="notification-trigger" ref={trigger}
        aria-label={unreadCount ? `اعلان‌ها، ${count} پیام خوانده‌نشده` : "اعلان‌ها"}
        aria-controls={panel} aria-expanded={open} onClick={() => setMode((current) => current === "open" ? null : "open")}>
        <Bell size={20} aria-hidden />
        {unreadCount > 0 && <span className="notification-badge" aria-hidden>{count}</span>}
      </button>
      <section className="notification-preview" id={panel} aria-label="اعلان‌های خوانده‌نشده" hidden={!open}>
        <MessageRows messages={messages} tab="unread" compact onOpen={(id) => { setSelected(id); setMode(null); }} />
        <Link className="notification-all" href="/messages" onClick={() => setMode(null)}>نمایش همه پیام‌ها</Link>
      </section>
      {selected && <MessageDialog key={selected} id={selected}
        onClose={() => { setSelected(null); trigger.current?.focus(); }} />}
    </div>
  );
}
