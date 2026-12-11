import { NextResponse } from "next/server";
import { FLASH_COOKIE } from "@/lib/flash";

/** Borra el aviso de un solo uso después de mostrarlo. */
export async function DELETE() {
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(FLASH_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
