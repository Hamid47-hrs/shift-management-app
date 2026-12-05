import "server-only";
import sharp from "sharp";
import { photoFormats, photoInput } from "@/features/staff/personnel-fields";

export async function decodePersonnelPhoto(file: File) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "warning" });
  const { format } = await image.metadata();
  if (!Object.hasOwn(photoFormats, file.type) || format !== photoFormats[file.type as keyof typeof photoFormats]) {
    throw new Error("The photo content does not match the selected file type.");
  }
  return image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
}

export async function readPersonnelPhoto(upload: FormDataEntryValue | null) {
  if (upload === null || (upload instanceof File && !upload.name && !upload.size)) {
    return { ok: true, content: null } as const;
  }
  const file = photoInput.safeParse(upload);
  if (!file.success) return { ok: false, error: file.error.issues[0]?.message ?? "فایل عکس معتبر نیست." } as const;
  try {
    return { ok: true, content: await decodePersonnelPhoto(file.data) } as const;
  } catch {
    return { ok: false, error: "فایل انتخاب‌شده عکس معتبر نیست یا ابعاد آن بیش از حد بزرگ است." } as const;
  }
}
