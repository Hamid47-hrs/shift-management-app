"use client";

import { ChevronDown, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { UserRole } from "@/generated/prisma/enums";

export function ProfileMenu({
  name,
  roleLabel,
  role,
}: {
  name: string;
  roleLabel: string;
  role: UserRole;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div
      className="profile-dropdown"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="profile-trigger"
        ref={trigger}
        aria-label={`منوی حساب کاربری ${name}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
      >
        <span className="profile-icon" aria-hidden>
          <UserRound size={18} />
        </span>
        <span>
          <strong>{name}</strong>
          <small>{roleLabel}</small>
        </span>
        <ChevronDown size={14} aria-hidden />
      </button>
      <ul className="profile-menu" id={menuId} hidden={!open}>
        <li>
          <Link href="/personal-information" onClick={() => setOpen(false)}>
            اطلاعات پرسنلی
          </Link>
        </li>
        {role === UserRole.HEAD_NURSE && (
          <li>
            <Link href="/requests" onClick={() => setOpen(false)}>
              درخواست‌ها
            </Link>
          </li>
        )}
        {role === UserRole.NURSE && (
          <li>
            <Link
              href="/requests?category=LEAVE"
              onClick={() => setOpen(false)}
            >
              ثبت درخواست
            </Link>
          </li>
        )}
      </ul>
    </div>
  );
}
