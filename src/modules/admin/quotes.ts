"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { QUOTE_STATUSES } from "@/lib/format";

export async function changeStatus(id: string, fd: FormData) {
  await requireUser();
  const status = String(fd.get("status"));
  if (!QUOTE_STATUSES.some((x) => x.value === status)) return;
  const q = await db.quoteRequest.findUnique({ where: { id } });
  if (!q || q.status === status) return;
  await db.quoteRequest.update({ where: { id }, data: { status, history: { create: { status } } } });
  revalidatePath(`/admin/cotizaciones/${id}`);
  revalidatePath("/admin/cotizaciones");
}

export async function addNote(id: string, fd: FormData) {
  const u = await requireUser();
  const body = String(fd.get("body") ?? "").trim().slice(0, 3000);
  if (!body) return;
  await db.quoteNote.create({ data: { quoteId: id, userId: u.id, body } });
  revalidatePath(`/admin/cotizaciones/${id}`);
}

export async function assignDie(itemId: string, quoteId: string, fd: FormData) {
  await requireUser();
  const dieId = String(fd.get("dieId") ?? "");
  const newDie = fd.get("needsNewDie") === "on";
  await db.quoteItem.update({ where: { id: itemId }, data: { dieId: dieId || null, needsNewDie: newDie } });
  revalidatePath(`/admin/cotizaciones/${quoteId}`);
}
