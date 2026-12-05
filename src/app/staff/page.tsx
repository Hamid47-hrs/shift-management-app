import { Pencil, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { requesterRoleLabels } from "@/features/requests/request-fields";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { MonthNavigation } from "@/features/schedule/month-navigation";
import { monthCalendar, persianNumber } from "@/lib/calendar/jalali";
import { monthQuery } from "@/lib/calendar/month-selection";
import { maxMonthlyWorkingShifts } from "@/lib/config/schedule";
import { listStaff } from "@/server/staff/list";
import { StaffShiftButton, StaffShiftControls } from "./shift-controls";
import styles from "./staff.module.css";

export const metadata = { title: "لیست پرسنل | سامانه مدیریت شیفت" };

const columns = ["ردیف", "نام و نام خانوادگی", "سمت", "کد نظام", "سابقه (سال)", "ساعات موظفی ماهانه", "تعداد شیفت کاری", "اقدامات"];
const actions = [
  { key: "edit", label: "ویرایش اطلاعات", Icon: Pencil },
  { key: "delete", label: "حذف پرسنل", Icon: Trash2 },
];

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const params = await searchParams;
  const selection = monthQuery.safeParse(params);
  const { user, month, people } = await listStaff(selection.data);
  const { label } = monthCalendar(month.year, month.month);

  return (
    <>
      <a className="skip-link" href="#staff">رفتن به لیست پرسنل</a>
      <DashboardHeader name={user.fullName} role={requesterRoleLabels[user.role]} scheduleCurrent={false} staffCurrent />
      <main id="staff" className={`frame workspace ${styles.page}`}>
        <div className="page-heading">
          <h1>لیست پرسنل</h1>
          <Link href="/staff/new" className="primary-button"><UserPlus size={18} aria-hidden />ثبت پرسنل جدید</Link>
        </div>
        {params.created === "1" && <p className="assignment-notice" role="status">پرسنل جدید با موفقیت ثبت شد.</p>}
        <StaffShiftControls month={month}>
        <section className="schedule-panel" aria-labelledby="schedule-month">
          <div className="schedule-toolbar">
            <MonthNavigation month={month} label={label} path="/staff" description="ماه محاسبهٔ شیفت‌ها" />
            <p className={styles.note}>سقف شیفت کاری ماهانه {persianNumber.format(maxMonthlyWorkingShifts)}</p>
          </div>
          <div className={styles.scroller} role="region" tabIndex={0} aria-label="جدول پرسنل؛ قابل پیمایش افقی">
            <table className={styles.table}>
              <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
              <tbody>
                {people.map((person, index) => {
                  const overLimit = person.workingShifts > maxMonthlyWorkingShifts;
                  return <tr key={person.id}>
                    <td>{persianNumber.format(index + 1)}</td>
                    <th scope="row">{person.fullName}</th>
                    <td>{person.jobTitle?.trim() || requesterRoleLabels[person.role]}</td>
                    <td>{person.professionalLicenseNumber ? <bdi dir="ltr">{person.professionalLicenseNumber}</bdi> : "ثبت نشده"}</td>
                    <td>{person.yearsOfExperience === null ? "ثبت نشده" : persianNumber.format(person.yearsOfExperience)}</td>
                    <td>{person.monthlyWorkingHours === null ? "ثبت نشده" : persianNumber.format(person.monthlyWorkingHours.toNumber())}</td>
                    <td className={overLimit ? styles.overLimit : undefined}>
                      {persianNumber.format(person.workingShifts)}
                      {overLimit && <span className="sr-only">، بیش از سقف ماهانه</span>}
                    </td>
                    <td><div className={styles.actions}>
                      <StaffShiftButton name={person.fullName} nurse={person.nurse} />
                      {actions.map(({ key, label: actionLabel, Icon }) => {
                        const tooltip = `staff-${person.id}-${key}`;
                        return <Fragment key={key}>
                          <button className={styles.action} type="button" aria-disabled="true"
                            aria-label={`${actionLabel} برای ${person.fullName}`} aria-describedby={tooltip}>
                            <Icon size={18} aria-hidden />
                          </button>
                          <span className={styles.tooltip} id={tooltip} role="tooltip">{actionLabel} · در دسترس نیست</span>
                        </Fragment>;
                      })}
                    </div></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        </section>
        </StaffShiftControls>
      </main>
    </>
  );
}
