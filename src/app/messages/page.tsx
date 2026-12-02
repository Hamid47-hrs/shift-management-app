import Link from "next/link";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { requesterRoleLabels } from "@/features/requests/request-fields";
import { messageTab } from "@/features/notifications/message-fields";
import { Inbox } from "@/features/notifications/messages";
import { listMessages } from "@/server/notifications/read";

export const metadata = { title: "پیام‌ها | سامانه مدیریت شیفت" };

const tabs = {
  unread: "پیام‌های خوانده نشده",
  read: "پیام‌های خوانده شده",
  deleted: "پیام‌های حذف شده",
};
const selectedTab = messageTab.catch("unread");

export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const tab = selectedTab.parse((await searchParams).tab);
  const { user, messages } = await listMessages(tab);
  return (
    <>
      <a className="skip-link" href="#messages">رفتن به پیام‌ها</a>
      <DashboardHeader name={user.fullName} role={requesterRoleLabels[user.role]} scheduleCurrent={false} />
      <main id="messages" className="frame workspace message-page">
        <div className="page-heading"><h1>پیام‌ها</h1></div>
        <section className="schedule-panel message-panel" aria-label={tabs[tab]}>
          <nav className="message-tabs" aria-label="دسته‌بندی پیام‌ها">
            {messageTab.options.map((item) => <Link key={item} href={`/messages?tab=${item}`}
              aria-current={item === tab ? "page" : undefined}>{tabs[item]}</Link>)}
          </nav>
          <Inbox key={tab} messages={messages} tab={tab} />
        </section>
      </main>
    </>
  );
}
