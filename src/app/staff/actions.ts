"use server";

import { deletePersonnel as deletePersonnelRecord } from "@/server/staff/delete";

export async function deletePersonnel(input: unknown) {
  return deletePersonnelRecord(input);
}
