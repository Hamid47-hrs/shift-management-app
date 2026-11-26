"use client";

import { CircleAlert } from "lucide-react";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="status-page" role="alert">
    <CircleAlert size={28} aria-hidden /><h1>دریافت اطلاعات ممکن نشد</h1>
    <p>لطفاً دوباره تلاش کنید.</p>
    <button className="primary-button" onClick={retry}>تلاش دوباره</button>
  </main>;
}
