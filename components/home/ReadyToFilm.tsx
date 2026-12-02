"use client";

import { useState } from "react";

// The main page's last block (owner, 2026-12-02): a simple contact form with four fields. It posts to
// /api/lead as a VCA pilot request (the store-package offer, the only one the form sends).
type Lang = "fa" | "en";
const T = {
  fa: {
    title: "تماس", lead: "بگذارید خریداران آنلاین در فروشگاه شما قدم بزنند.",
    name: "نام", store: "نام فروشگاه", phone: "شماره تلفن", email: "ایمیل", send: "ارسال",
    ok: "دریافت شد. به‌زودی با شما تماس می‌گیریم.", missing: "ایمیل خود را بنویسید.", fail: "مشکلی پیش آمد — دوباره امتحان کنید.",
  },
  en: {
    title: "Contact", lead: "Let online shoppers walk through your store.",
    name: "Name", store: "Store Name", phone: "Phone Number", email: "Email", send: "Send",
    ok: "Received. We will be in touch soon.", missing: "Enter your email.", fail: "Something went wrong — please try again.",
  },
} as const;

export default function ReadyToFilm({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim();
    setMsg(""); setErr("");
    if (!email) { setErr(t.missing); return; }
    setBusy(true);
    try {
      const r = await fetch("/api/lead", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offer: "vca_store",
          name: String(f.get("name") || "").trim(),
          business: String(f.get("store") || "").trim(),
          phone: String(f.get("phone") || "").trim(),
          email,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || t.fail);
      setMsg(t.ok);
      e.currentTarget.reset();
    } catch (x) {
      setErr((x as Error).message || t.fail);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="ready" className="vb-ready" aria-labelledby="vb-ready-h">
      <h2 id="vb-ready-h">{t.title}</h2>
      <p>{t.lead}</p>
      <form onSubmit={submit} className="vb-ready-form" noValidate>
        <label>{t.name}<input name="name" type="text" autoComplete="name" maxLength={120} /></label>
        <label>{t.store}<input name="store" type="text" autoComplete="organization" maxLength={200} /></label>
        <label>{t.phone}<input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        <label>{t.email}<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        <button type="submit" disabled={busy}>{t.send}</button>
        {msg && <p className="vb-ready-ok" role="status">{msg}</p>}
        {err && <p className="vb-ready-err" role="alert">{err}</p>}
      </form>
    </section>
  );
}
