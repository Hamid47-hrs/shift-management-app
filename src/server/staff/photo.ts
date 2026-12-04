import "server-only";
import sharp from "sharp";
import { photoFormats } from "@/features/staff/personnel-fields";

export async function decodePersonnelPhoto(file: File) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "warning" });
  const { format } = await image.metadata();
  if (!Object.hasOwn(photoFormats, file.type) || format !== photoFormats[file.type as keyof typeof photoFormats]) {
    throw new Error("The photo content does not match the selected file type.");
  }
  return image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
}
