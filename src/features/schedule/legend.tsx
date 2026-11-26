import { Info } from "lucide-react";
import { ShiftType } from "@/generated/prisma/enums";
import { ShiftBadge, shiftStyles } from "./shift-types";

export function Legend() {
  return (
    <footer className="legend">
      <div className="legend-items">
        <strong>راهنمای شیفت‌ها</strong>
        {Object.values(ShiftType).map((type) => (
          <span className="legend-item" key={type}><span aria-hidden><ShiftBadge type={type} /></span>{shiftStyles[type].label}</span>
        ))}
      </div>
      <p className="legend-note"><Info size={15} aria-hidden />خانهٔ خالی یعنی شیفتی ثبت نشده است.</p>
    </footer>
  );
}
