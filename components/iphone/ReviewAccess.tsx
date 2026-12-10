"use client";

import { useState, type FormEvent } from "react";
import { request } from "./client";
import "./iphone.css";

export default function ReviewAccess() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await request("/api/iphone/review", { action: "login", password });
      window.location.replace("/iphone");
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return <main className="vb-iphone" dir="ltr" lang="en">
    <header className="vb-iphone-header"><h1>App Review sign-in</h1></header>
    <section>
      <p>Use the access code supplied in App Store Connect to try shopper orders and My Shop with sample data.</p>
      {error && <p role="alert" className="vb-iphone-error">{error}</p>}
      <form onSubmit={signIn}>
        <label>Review access code<input type="password" autoComplete="current-password" maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <button disabled={busy}>Open demo</button>
      </form>
    </section>
    <footer><a href="/iphone">Back to Orders</a></footer>
  </main>;
}
