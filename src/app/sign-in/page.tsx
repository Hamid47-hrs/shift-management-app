import { redirect } from "next/navigation";
import { Brand } from "@/components/ui/brand";
import { currentUser, signedInPath } from "@/server/auth/session";
import { SignInForm } from "./form";
import { monthQuery } from "@/lib/calendar/month-selection";

export const metadata = { title: "ورود | سامانه مدیریت شیفت" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { data: month } = monthQuery.safeParse(await searchParams);
  const user = await currentUser();
  const destination = user && signedInPath(user.role, month);
  if (destination) redirect(destination);
  return (
    <main className="signin-layout">
      <section className="signin-card" aria-labelledby="signin-title">
        <Brand />
        <h1 id="signin-title">ورود به حساب کاربری</h1>
        <SignInForm month={month} />
      </section>
    </main>
  );
}
