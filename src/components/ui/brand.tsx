import { Cross } from "lucide-react";
import { appConfig } from "@/lib/config/app";

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark"><Cross size={23} strokeWidth={2.8} aria-hidden /></span>
      <span>{appConfig.title}</span>
    </div>
  );
}
