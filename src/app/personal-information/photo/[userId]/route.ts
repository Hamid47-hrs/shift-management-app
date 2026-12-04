import { z } from "zod";
import { canManageStaff, currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const user = await currentUser();
  const id = z.uuid().safeParse((await params).userId);
  if (!user || !id.success || (user.id !== id.data && !canManageStaff(user.role))) {
    return new Response(null, { status: 404, headers });
  }
  const photo = await database().personnelPhoto.findUnique({ where: { userId: id.data }, select: { content: true } });
  if (!photo) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(photo.content), { headers: { ...headers, "Content-Type": "image/webp" } });
}
