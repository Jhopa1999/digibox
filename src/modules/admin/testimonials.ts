"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { setFlash } from "@/lib/flash";

const bust = () => {
  revalidatePath("/");
  revalidatePath("/admin/casos");
};
const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

export async function saveTestimonial(fd: FormData) {
  await requireUser();
  const id = text(fd, "id", 40);
  const quote = text(fd, "quote", 600);
  if (!quote) {
    await setFlash({ kind: "error", text: "Escribe el texto del caso o testimonio." });
    redirect("/admin/casos");
  }
  const data = {
    quote,
    author: text(fd, "author", 120),
    company: text(fd, "company", 120),
    active: fd.get("active") === "on",
    sortOrder: Math.max(0, Math.min(9999, Math.trunc(Number(fd.get("sortOrder")) || 0))),
  };
  if (id) await db.testimonial.updateMany({ where: { id }, data });
  else await db.testimonial.create({ data });
  bust();
  await setFlash({ kind: "ok", text: "Cambios guardados." });
  redirect("/admin/casos");
}

export async function deleteTestimonial(fd: FormData) {
  await requireUser();
  const id = text(fd, "id", 40);
  if (id) await db.testimonial.deleteMany({ where: { id } });
  bust();
  await setFlash({ kind: "ok", text: "Cambios guardados." });
  redirect("/admin/casos");
}
