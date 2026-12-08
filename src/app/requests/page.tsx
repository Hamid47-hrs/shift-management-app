import { RequestCategory, RequestStatus, UserRole } from "@/generated/prisma/enums";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { categoryLabels, requesterRoleLabels, requestFilters, statusLabels } from "@/features/requests/request-fields";
import { RequestDecision, RequestForm } from "@/features/requests/request-forms";
import { RequestConversation } from "@/features/requests/request-conversation";
import { requestConversationInput } from "@/features/requests/conversation-fields";
import { listRequests } from "@/server/requests/list";
import { appConfig } from "@/lib/config/app";

export const metadata = { title: "درخواست‌ها | سامانه مدیریت شیفت" };

const submittedDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: appConfig.timeZone });

export default async function RequestsPage({ searchParams }: PageProps<"/requests">) {
  const params = await searchParams;
  const filters = requestFilters.parse(params);
  const conversation = requestConversationInput.safeParse({ requestId: params.conversation });
  const { user, requests } = await listRequests(filters);
  const reviewing = user.role === UserRole.HEAD_NURSE;

  return (
    <>
      <a className="skip-link" href="#requests">رفتن به درخواست‌ها</a>
      <DashboardHeader name={user.fullName} role={requesterRoleLabels[user.role]} scheduleCurrent={false} />
      <main id="requests" className="frame workspace request-page">
        <div className="page-heading"><h1>{reviewing ? "مدیریت درخواست‌ها" : "درخواست‌های من"}</h1></div>
        {!reviewing && <section className="schedule-panel request-panel" aria-labelledby="new-request">
          <h2 id="new-request">ثبت درخواست جدید</h2>
          <RequestForm key={filters.category ?? ""} initialCategory={filters.category} />
        </section>}
        <section className="schedule-panel request-panel" aria-labelledby="request-history">
          <h2 id="request-history">{reviewing ? "درخواست‌های ثبت‌شده" : "تاریخچهٔ درخواست‌ها"}</h2>
          {reviewing && <form className="request-filters" action="/requests" method="get">
            <label className="request-field">
              نوع درخواست
              <select name="category" defaultValue={filters.category ?? ""}>
                <option value="">همهٔ انواع</option>
                {Object.values(RequestCategory).map((item) => <option key={item} value={item}>{categoryLabels[item]}</option>)}
              </select>
            </label>
            <label className="request-field">
              وضعیت
              <select name="status" defaultValue={filters.status ?? ""}>
                <option value="">همهٔ وضعیت‌ها</option>
                {Object.values(RequestStatus).map((item) => <option key={item} value={item}>{statusLabels[item]}</option>)}
              </select>
            </label>
            <button className="secondary-button" type="submit">اعمال فیلتر</button>
          </form>}
          {requests.length ? <ul className="request-list">
            {requests.map((request) => <li className="request-card" id={`request-${request.id}`} key={request.id}>
              <header className="request-card-heading">
                <div>
                  <h3>{categoryLabels[request.category]}</h3>
                  {reviewing && <p className="request-meta">{request.requesterName} · {requesterRoleLabels[request.requesterRole]}</p>}
                  <time className="request-meta" dateTime={request.createdAt.toISOString()}>{submittedDate.format(request.createdAt)}</time>
                </div>
                <span className="request-status" data-status={request.status}>{statusLabels[request.status]}</span>
              </header>
              <p className="request-body" dir="auto">{request.body}</p>
              {reviewing && request.status === RequestStatus.PENDING && <RequestDecision id={request.id} />}
              <RequestConversation
                requestId={request.id}
                status={request.status}
                unreadCount={request.unreadMessageCount}
                initiallyOpen={conversation.success && conversation.data.requestId === request.id}
              />
            </li>)}
          </ul> : <p className="request-meta">درخواستی برای نمایش وجود ندارد.</p>}
        </section>
      </main>
    </>
  );
}
