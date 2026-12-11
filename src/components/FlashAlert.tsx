"use client";
import Link from "next/link";
import { useEffect } from "react";
import type { Flash } from "@/lib/flash";

export function FlashAlert({ flash }: { flash: Flash }) {
  useEffect(() => {
    fetch("/api/flash", { method: "DELETE", credentials: "same-origin" }).catch(() => {});
  }, []);
  const err = flash.kind === "error";
  return (
    <p role={err ? "alert" : "status"} className={`mb-6 alert text-sm ${err ? "alert-error" : "alert-success"}`}>
      {flash.text}
      {flash.href && <> <Link href={flash.href} target="_blank" className="underline">{flash.linkLabel || "Ver"}</Link></>}
    </p>
  );
}
