"use client";
import Link from "next/link";
import { startTransition, useActionState, useEffect } from "react";
import { changeCustomerPassword, loginCustomer, registerCustomer, saveAddress, updateBilling, updateProfile, type CState } from "@/modules/customers";

const init: CState = { ok: false };
type Act = (s: CState, fd: FormData) => Promise<CState>;

/** Envía por JS (como QuoteForm) y deja que el servidor responda con errores por campo. */
function useForm(action: Act) {
  const [s, run, pending] = useActionState(action, init);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => run(fd));
  };
  return { s, pending, onSubmit };
}

function Input({ id, name, label, s, type = "text", required, hint, autoComplete, defaultValue, className = "", inputMode }: {
  id: string; name: string; label: string; s: CState; type?: string; required?: boolean; hint?: string; autoComplete?: string; defaultValue?: string; className?: string; inputMode?: "numeric" | "tel" | "text";
}) {
  const err = s.fieldErrors?.[name];
  const secret = type === "password";
  const describedBy = [hint ? `${id}-help` : "", err ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}{required && " *"}</label>
      <input id={id} name={name} type={type} required={required} autoComplete={autoComplete} inputMode={inputMode}
        defaultValue={secret ? undefined : (s.values?.[name] ?? defaultValue ?? "")} className="field"
        aria-invalid={err ? true : undefined} aria-describedby={describedBy} />
      {hint && <p id={`${id}-help`} className="help">{hint}</p>}
      {err && <p id={`${id}-err`} className="error-text">{err}</p>}
    </div>
  );
}

function Status({ s, okText }: { s: CState; okText: string }) {
  if (s.error) return <p role="alert" className="alert alert-error text-sm">{s.error}</p>;
  if (s.ok) return <p role="status" className="alert alert-success text-sm">{okText}</p>;
  return null;
}

export function RegisterForm() {
  const { s, pending, onSubmit } = useForm(registerCustomer);
  if (s.ok) {
    return (
      <div role="status" className="alert alert-success mt-8 !p-8">
        <h2 className="text-2xl">Recibimos tu solicitud de registro</h2>
        <p className="mt-3">Nuestro equipo revisará los datos de tu empresa y aprobará tu cuenta manualmente. Te avisaremos por correo. Mientras tanto puedes <Link href="/cuenta/ingresar" className="font-semibold underline">ingresar</Link> para ver el estado.</p>
        <p className="mt-3 text-sm">Si ya tenías una cuenta con este correo o NIT, no se creó una nueva. Ingresa con tus datos habituales.</p>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input id="r-company" name="companyName" label="Razón social" s={s} required autoComplete="organization" className="sm:col-span-2" />
        <Input id="r-trade" name="tradeName" label="Nombre comercial" s={s} />
        <Input id="r-nit" name="nit" label="NIT" s={s} required inputMode="numeric" hint="Con o sin dígito de verificación. Ej.: 900123456-8" />
        <Input id="r-contact" name="contactName" label="Nombre de contacto" s={s} required autoComplete="name" />
        <Input id="r-phone" name="phone" label="Teléfono / WhatsApp" s={s} type="tel" required autoComplete="tel" />
        <Input id="r-email" name="email" label="Correo electrónico" s={s} type="email" required autoComplete="email" />
        <Input id="r-pass" name="password" label="Contraseña" s={s} type="password" required autoComplete="new-password" hint="Mínimo 10 caracteres." />
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="terms" id="r-terms" className="mt-1 h-5 w-5 accent-jade" aria-invalid={s.fieldErrors?.terms ? true : undefined} aria-describedby={s.fieldErrors?.terms ? "r-terms-err" : undefined} />
          <span>Autorizo el tratamiento de mis datos personales y los de mi empresa para gestionar mi cuenta y mis pedidos, según la Ley 1581 de 2012.</span>
        </label>
        {s.fieldErrors?.terms && <p id="r-terms-err" className="error-text">{s.fieldErrors.terms}</p>}
      </div>
      <Status s={s} okText="" />
      <button className="btn btn-primary" disabled={pending}>{pending ? "Enviando…" : "Solicitar registro"}</button>
    </form>
  );
}

export function LoginForm() {
  const { s, pending, onSubmit } = useForm(loginCustomer);
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5">
      <Input id="l-email" name="email" label="Correo electrónico" s={s} type="email" required autoComplete="email" />
      <Input id="l-pass" name="password" label="Contraseña" s={s} type="password" required autoComplete="current-password" />
      <Status s={s} okText="" />
      <button className="btn btn-primary" disabled={pending}>{pending ? "Ingresando…" : "Ingresar"}</button>
    </form>
  );
}

type Profile = { companyName: string; tradeName: string; contactName: string; phone: string };
export function ProfileForm({ c }: { c: Profile }) {
  const { s, pending, onSubmit } = useForm(updateProfile);
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input id="p-company" name="companyName" label="Razón social" s={s} required defaultValue={c.companyName} className="sm:col-span-2" />
        <Input id="p-trade" name="tradeName" label="Nombre comercial" s={s} defaultValue={c.tradeName} />
        <Input id="p-contact" name="contactName" label="Nombre de contacto" s={s} required defaultValue={c.contactName} autoComplete="name" />
        <Input id="p-phone" name="phone" label="Teléfono / WhatsApp" s={s} type="tel" required defaultValue={c.phone} autoComplete="tel" />
      </div>
      <Status s={s} okText="Perfil actualizado." />
      <button className="btn btn-primary" disabled={pending}>{pending ? "Guardando…" : "Guardar perfil"}</button>
    </form>
  );
}

type Billing = { billingName: string; billingNit: string; billingDv: string; billingEmail: string; billingAddress: string; billingCity: string; billingDept: string; taxResponsibility: string };
export function BillingForm({ c }: { c: Billing }) {
  const { s, pending, onSubmit } = useForm(updateBilling);
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input id="b-name" name="billingName" label="Razón social de facturación" s={s} required defaultValue={c.billingName} className="sm:col-span-2" />
        <Input id="b-nit" name="billingNit" label="NIT" s={s} required defaultValue={c.billingNit} inputMode="numeric" hint="Sin dígito de verificación." />
        <Input id="b-dv" name="billingDv" label="Dígito de verificación" s={s} defaultValue={c.billingDv} inputMode="numeric" />
        <Input id="b-email" name="billingEmail" label="Correo para facturación electrónica" s={s} type="email" required defaultValue={c.billingEmail} className="sm:col-span-2" />
        <Input id="b-addr" name="billingAddress" label="Dirección fiscal" s={s} required defaultValue={c.billingAddress} className="sm:col-span-2" autoComplete="street-address" />
        <Input id="b-city" name="billingCity" label="Ciudad" s={s} required defaultValue={c.billingCity} />
        <Input id="b-dept" name="billingDept" label="Departamento" s={s} required defaultValue={c.billingDept} />
        <Input id="b-tax" name="taxResponsibility" label="Responsabilidad tributaria (opcional)" s={s} defaultValue={c.taxResponsibility} className="sm:col-span-2" hint="Ej.: O-13 Gran contribuyente, R-99-PN No responsable de IVA." />
      </div>
      <Status s={s} okText="Datos de facturación guardados." />
      <button className="btn btn-primary" disabled={pending}>{pending ? "Guardando…" : "Guardar facturación"}</button>
    </form>
  );
}

export function PasswordForm() {
  const { s, pending, onSubmit } = useForm(changeCustomerPassword);
  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-md space-y-5" noValidate>
      <Input id="s-cur" name="currentPassword" label="Contraseña actual" s={s} type="password" required autoComplete="current-password" />
      <Input id="s-new" name="newPassword" label="Contraseña nueva" s={s} type="password" required autoComplete="new-password" hint="Mínimo 10 caracteres." />
      <Input id="s-conf" name="confirmPassword" label="Confirma la contraseña nueva" s={s} type="password" required autoComplete="new-password" />
      <Status s={s} okText="Contraseña actualizada." />
      <button className="btn btn-primary" disabled={pending}>{pending ? "Guardando…" : "Cambiar contraseña"}</button>
    </form>
  );
}

type Addr = { id: string; label: string; contactName: string; phone: string; department: string; city: string; line1: string; line2: string; notes: string; isDefault: boolean };
export function AddressForm({ a, onSaved }: { a?: Addr; onSaved?: () => void }) {
  const { s, pending, onSubmit } = useForm(saveAddress);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.ok) onSaved?.(); }, [s]);
  const p = a?.id ?? "new";
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input id={`a-${p}-label`} name="label" label="Nombre de la dirección" s={s} required defaultValue={a?.label} hint="Ej.: Bodega principal" className="sm:col-span-2" />
        <Input id={`a-${p}-contact`} name="contactName" label="Quién recibe" s={s} required defaultValue={a?.contactName} />
        <Input id={`a-${p}-phone`} name="phone" label="Teléfono" s={s} type="tel" required defaultValue={a?.phone} />
        <Input id={`a-${p}-dept`} name="department" label="Departamento" s={s} required defaultValue={a?.department} />
        <Input id={`a-${p}-city`} name="city" label="Ciudad" s={s} required defaultValue={a?.city} />
        <Input id={`a-${p}-l1`} name="line1" label="Dirección" s={s} required defaultValue={a?.line1} className="sm:col-span-2" />
        <Input id={`a-${p}-l2`} name="line2" label="Complemento (bodega, oficina, torre)" s={s} defaultValue={a?.line2} className="sm:col-span-2" />
        <Input id={`a-${p}-notes`} name="notes" label="Indicaciones de entrega" s={s} defaultValue={a?.notes} className="sm:col-span-2" />
      </div>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="isDefault" defaultChecked={a?.isDefault} className="h-5 w-5 accent-jade" /> Usar como dirección principal</label>
      <Status s={s} okText="Dirección guardada." />
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Guardando…" : a ? "Guardar cambios" : "Agregar dirección"}</button>
    </form>
  );
}
