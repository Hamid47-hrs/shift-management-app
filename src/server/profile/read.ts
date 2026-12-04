import "server-only";
import { redirect } from "next/navigation";
import { currentUser } from "../auth/session";
import { database } from "../db/connection";

export async function readOwnProfile() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const profile = await database().user.findUnique({
    where: { id: user.id },
    select: {
      fullName: true,
      firstName: true,
      lastName: true,
      role: true,
      jobTitle: true,
      profileImageUrl: true,
      professionalLicenseNumber: true,
      nationalId: true,
      dateOfBirth: true,
      yearsOfExperience: true,
      monthlyWorkingHours: true,
      phoneNumber: true,
      homeAddress: true,
    },
  });
  if (!profile) redirect("/sign-in");
  return profile;
}
