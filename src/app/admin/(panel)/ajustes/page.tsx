import { requireUser } from "@/lib/auth";
import { getShippingFlat } from "@/lib/settings";
import { PageHead } from "@/components/admin/ui";
import { SettingsForm } from "./form";

export const metadata = { title: "Ajustes" };
export const dynamic = "force-dynamic";

export default async function Ajustes() {
  await requireUser(["ADMIN"]);
  return (
    <div className="max-w-3xl">
      <PageHead title="Ajustes" />
      <SettingsForm shipping={await getShippingFlat()} />
    </div>
  );
}
