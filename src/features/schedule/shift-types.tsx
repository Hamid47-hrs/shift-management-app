import type { ShiftType } from "@/generated/prisma/enums";

export const shiftStyles = {
  DAY: { symbol: "D", label: "روز", className: "shift-day" },
  EVENING: { symbol: "E", label: "عصر", className: "shift-evening" },
  NIGHT: { symbol: "N", label: "شب", className: "shift-night" },
  LONG: { symbol: "L", label: "شیفت بلند", className: "shift-long" },
  LEAVE: { symbol: "X", label: "مرخصی", className: "shift-leave" },
} satisfies Record<ShiftType, { symbol: string; label: string; className: string }>;

export function ShiftBadge({ type }: { type: ShiftType }) {
  const shift = shiftStyles[type];
  return <span dir="ltr" className={`shift-badge ${shift.className}`}><span aria-hidden>{shift.symbol}</span><span className="sr-only">{shift.label}</span></span>;
}
