import { notFound } from "next/navigation";
import profile from "@/features/profile/personnel.module.css";
import { requesterRoleLabels } from "@/features/requests/request-fields";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { NewPersonnelForm } from "@/features/staff/new-personnel-form";
import { readPersonnelForEdit, updatePersonnel } from "@/server/staff/edit";

export const metadata = { title: "ویرایش اطلاعات پرسنل | سامانه مدیریت شیفت" };

export default async function EditStaffPage({ params }: PageProps<"/staff/[id]/edit">) {
  const person = await readPersonnelForEdit((await params).id);
  if (!person) notFound();
  const { user, id, updatedAt, values } = person;

  async function saveAction(form: FormData) {
    "use server";
    return updatePersonnel(id, updatedAt, form);
  }

  return (
    <>
      <a className="skip-link" href="#edit-personnel">رفتن به فرم ویرایش پرسنل</a>
      <DashboardHeader name={user.fullName} role={requesterRoleLabels[user.role]} scheduleCurrent={false} staffCurrent />
      <main id="edit-personnel" className={`frame workspace ${profile.page}`}>
        <div className="page-heading"><h1>ویرایش اطلاعات پرسنل</h1></div>
        <NewPersonnelForm key={id} initial={values} saveAction={saveAction} />
      </main>
    </>
  );
}
