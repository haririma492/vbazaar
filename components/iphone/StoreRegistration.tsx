"use client";
import { useState, type FormEvent } from "react";
import { request } from "./client";

const fields = [
  ["nameEn", "Store name (English)", "نام انگلیسی فروشگاه", 80],
  ["nameFa", "Store name (Farsi)", "نام فارسی فروشگاه", 80],
  ["category", "Store category", "نوع فروشگاه", 80],
  ["contact", "Contact person", "نام مسئول", 80],
  ["phone", "Phone", "تلفن", 40],
  ["email", "Email", "ایمیل", 120],
  ["address", "Store address", "نشانی فروشگاه", 200],
  ["hours", "Business hours (optional)", "ساعت کار (اختیاری)", 120],
  ["website", "Website or Instagram (optional)", "وبسایت یا اینستاگرام (اختیاری)", 200],
] as const;

export default function StoreRegistration({ onBack }: { onBack: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(([key]) => [key, ""])));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { await request("/api/iphone/register", values); setDone(true); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section>
    <button type="button" className="secondary" onClick={onBack} disabled={busy}>← Back to My Shop · بازگشت</button>
    <h2>Register a new store · ثبت فروشگاه جدید</h2>
    {done ? <p role="status">Your request has been received. VBazaar will contact you to verify the store and arrange your logo, password and onboarding. درخواست شما ثبت شد.</p> :
      <form onSubmit={submit}>
        <p>Apply to join VBazaar. Your contact details will be shared only with the VBazaar onboarding team.</p>
        {fields.map(([key, en, fa, max]) => <label key={key}>{en} · {fa}<input required={key !== "hours" && key !== "website"} maxLength={max}
          type={key === "email" ? "email" : key === "phone" ? "tel" : "text"} dir={key === "nameFa" ? "rtl" : "auto"}
          value={values[key]} onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} /></label>)}
        {error && <p role="alert" className="vb-iphone-error">{error}</p>}
        <button disabled={busy}>{busy ? "Submitting…" : "Submit registration · ثبت درخواست"}</button>
      </form>}
  </section>;
}
