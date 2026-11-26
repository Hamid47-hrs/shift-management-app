import type { Metadata } from "next";
import type { ReactNode } from "react";
import { appConfig } from "@/lib/config/app";
import "./globals.css";

export const metadata: Metadata = {
  title: appConfig.title,
  description: "سامانه زمان‌بندی شیفت پرستاران بیمارستان",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={appConfig.language} dir={appConfig.direction}>
      <body className="bg-slate-50 font-sans text-slate-900 antialiased">{children}</body>
    </html>
  );
}
