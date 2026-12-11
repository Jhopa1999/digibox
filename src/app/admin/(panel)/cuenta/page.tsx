import { requireUser } from "@/lib/auth";
import { PageHead } from "@/components/admin/ui";
import { PasswordForm } from "./form";

export const metadata = { title: "Cambiar contraseña" };

export default async function Cuenta() {
  await requireUser();
  return (
    <div className="max-w-3xl">
      <PageHead title="Cambiar contraseña" />
      <PasswordForm />
    </div>
  );
}
