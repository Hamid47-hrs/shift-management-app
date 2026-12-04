import { requesterRoleLabels } from "@/features/requests/request-fields";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { NewPersonnelForm } from "@/features/staff/new-personnel-form";
import profile from "@/features/profile/personnel.module.css";
import { requireStaffUser } from "@/server/auth/session";

export const metadata = { title: "ثبت پرسنل جدید | سامانه مدیریت شیفت" };

export default async function NewStaffPage() {
  const user = await requireStaffUser();
  return (
    <>
      <a className="skip-link" href="#new-personnel">رفتن به فرم ثبت پرسنل</a>
      <DashboardHeader name={user.fullName} role={requesterRoleLabels[user.role]} scheduleCurrent={false} staffCurrent />
      <main id="new-personnel" className={`frame workspace ${profile.page}`}>
        <div className="page-heading"><h1>ثبت پرسنل جدید</h1></div>
        <NewPersonnelForm />
      </main>
    </>
  );
}
