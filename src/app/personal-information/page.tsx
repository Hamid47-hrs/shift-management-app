import Image from "next/image";
import { UserRound } from "lucide-react";
import { DashboardHeader } from "@/features/schedule/dashboard-header";
import { requesterRoleLabels } from "@/features/requests/request-fields";
import { AccountDialogs } from "@/features/profile/account-dialogs";
import styles from "@/features/profile/personnel.module.css";
import { readOwnProfile } from "@/server/profile/read";

export const metadata = { title: "اطلاعات پرسنلی | سامانه مدیریت شیفت" };

const birthDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC",
});
const number = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });

function formatBirthDate(date: Date) {
  const parts = birthDate.formatToParts(date);
  return ["day", "month", "year"].map((part) => parts.find(({ type }) => type === part)?.value).join("/");
}

export default async function PersonalInformationPage() {
  const profile = await readOwnProfile();
  const role = requesterRoleLabels[profile.role];
  const photo = profile.profileImageUrl?.trim();
  const photoUrl = photo && /^(?:\/(?![/\\])|https:\/\/)/i.test(photo) ? photo : null;
  const fields = [
    { label: "نام", value: profile.firstName },
    { label: "نام خانوادگی", value: profile.lastName },
    { label: "سمت", value: profile.jobTitle?.trim() || role },
    { label: "کد نظام", value: profile.professionalLicenseNumber, ltr: true },
    { label: "کد ملی", value: profile.nationalId, ltr: true },
    { label: "تاریخ تولد (روز / ماه / سال)", value: profile.dateOfBirth ? formatBirthDate(profile.dateOfBirth) : null, ltr: true },
    { label: "سابقهٔ کار (سال)", value: profile.yearsOfExperience === null ? null : number.format(profile.yearsOfExperience) },
    { label: "ساعات موظفی ماهانه", value: profile.monthlyWorkingHours === null ? null : number.format(profile.monthlyWorkingHours.toNumber()) },
    { label: "شماره تماس", value: profile.phoneNumber, ltr: true },
    { label: "نشانی منزل", value: profile.homeAddress, fullWidth: true },
  ];

  return (
    <>
      <a href="#personal-information" className="skip-link">رفتن به اطلاعات پرسنلی</a>
      <DashboardHeader name={profile.fullName} role={role} scheduleCurrent={false} />
      <main id="personal-information" className={`frame workspace ${styles.page}`}>
        <div className="page-heading"><h1>اطلاعات پرسنلی</h1></div>
        <div className={styles.layout}>
          <section className={`schedule-panel ${styles.picture}`} aria-label="عکس پرسنلی">
            {photoUrl
              ? <Image className={styles.portrait} src={photoUrl} width={168} height={168}
                alt={`عکس پرسنلی ${profile.fullName}`} referrerPolicy="no-referrer" unoptimized />
              : <div className={styles.portrait} role="img" aria-label="عکس پرسنلی ثبت نشده"><UserRound size={80} aria-hidden /></div>}
            <p className={styles.name}>{profile.fullName}</p>
          </section>
          <div className={`schedule-panel ${styles.details}`}>
            <dl className={styles.fields}>
              {fields.map(({ label, value, ltr, fullWidth }) => <div key={label} className={fullWidth ? styles.fullWidth : undefined}>
                <dt>{label}</dt>
                <dd>{value?.trim() ? <bdi dir={ltr ? "ltr" : "auto"}>{value}</bdi> : <span className={styles.missing}>ثبت نشده</span>}</dd>
              </div>)}
            </dl>
            <AccountDialogs phone={profile.phoneNumber} />
          </div>
        </div>
      </main>
    </>
  );
}
