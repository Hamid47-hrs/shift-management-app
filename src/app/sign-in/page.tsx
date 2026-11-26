import { redirect } from "next/navigation";
import { Brand } from "@/components/ui/brand";
import { canViewSchedule, currentUser } from "@/server/auth/session";
import { SignInForm } from "./form";
import { monthHref, monthQuery } from "@/lib/calendar/month-selection";

export const metadata = { title: "ورود | سامانه مدیریت شیفت" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { data: month } = monthQuery.safeParse(await searchParams);
  const user = await currentUser();
  if (user && canViewSchedule(user.role)) redirect(month ? monthHref(month) : "/");
  return (
    <main className="signin-layout">
      <section className="signin-card" aria-labelledby="signin-title">
        <Brand />
        <h1 id="signin-title">ورود به حساب کاربری</h1>
        <p>برای مشاهدهٔ برنامهٔ شیفت پرستاران وارد شوید.</p>
        <SignInForm month={month} />
      </section>
    </main>
  );
}
