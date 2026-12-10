"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useBasket } from "@/components/basket/useBasket";
import { launchShop, launchShops, type LaunchShop } from "@/lib/iphone/release";
import type { ShopOrder } from "@/lib/iphone/orders";
import ShopMaintenance from "./ShopMaintenance";
import StoreRegistration from "./StoreRegistration";
import { request } from "./client";
import "./iphone.css";

type Order = Omit<ShopOrder, "shopper">;
type OrdersResponse = { shopper?: { lastFour: string } | null; orders: Order[] };

const reviewApi = "/api/iphone/review";

function phoneNumber(text: string) {
  const n = text.trim().replace(/[\s().-]/g, "");
  return /^\d{10}$/.test(n) ? `+1${n}` : n.startsWith("+") ? n : `+${n}`;
}

function ProductThumbnail({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return <span className="vb-iphone-thumb" aria-hidden="true">
    {src && !failed ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <span>—</span>}
  </span>;
}

function MessageText({ text }: { text: string }) {
  return <>{text.split(/(https:\/\/[^\s<>]+)/g).map((part, i) => part.startsWith("https://")
    ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part)}</>;
}

export default function IPhoneOrders({ owner, initialShop, reviewing, reviewEnabled }: {
  owner: boolean; initialShop?: string; reviewing: boolean; reviewEnabled: boolean;
}) {
  const api = reviewing ? reviewApi : "/api/iphone/orders";
  const [shop, setShop] = useState<LaunchShop>(launchShop(initialShop ?? "")?.slug ?? "nuttime");
  const [session, setSession] = useState<OrdersResponse>({ orders: [] });
  const [logos, setLogos] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let active = true;
    void request<{ shops: { slug: string; logo?: string | null }[] }>("/api/iphone/shops").then(({ shops }) => {
      if (active) setLogos(Object.fromEntries(shops.map((s) => [s.slug, s.logo ?? null])));
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const [registering, setRegistering] = useState(false);
  const [ownerSigned, setOwnerSigned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [accountSettings, setAccountSettings] = useState(false);
  const [confirmDeletion, setConfirmDeletion] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [phone, setPhone] = useState("");
  const [sentPhone, setSentPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [details, setDetails] = useState("");
  const refreshSequence = useRef(0);
  const submission = useRef<{ signature: string; id: string }>();
  const outbox = useRef<{ signature: string; id: string }>();
  const basket = useBasket();
  const selected = launchShop(shop)!;
  useEffect(() => {
    if (!session.shopper || owner) { setAccountSettings(false); setConfirmDeletion(false); }
  }, [session.shopper?.lastFour, owner]);
  useEffect(() => {
    const next = launchShop(initialShop ?? "")?.slug;
    if (next) setShop(next);
  }, [initialShop]);
  const shopNames: string[] = [selected.en, selected.fa];
  if (shop === "nuttime") shopNames.push("Nut Time"); // Baskets saved before store slugs may contain the old label.
  const picked = basket.lines.filter((line) => line.storeSlug === shop || (!line.storeSlug && shopNames.includes(line.merchant ?? "")));
  const opened = session.orders.find((order) => order.id === orderId);

  const refresh = useCallback(async (interactive = false) => {
    const sequence = ++refreshSequence.current;
    try {
      const next = await request<OrdersResponse>(owner ? `${api}?shop=${shop}` : api);
      if (sequence !== refreshSequence.current) return;
      setSession(next);
      if (owner) setOwnerSigned(true);
    } catch (error) {
      if (sequence !== refreshSequence.current) return;
      if (reviewing && (error as Error).message === "App Review sign-in required.") {
        window.location.replace("/iphone?view=review");
      } else if (owner && (error as Error).message === "Shop sign-in required.") {
        setOwnerSigned(false);
        setSession({ orders: [] });
      } else if (interactive) setError((error as Error).message);
    } finally {
      if (sequence === refreshSequence.current) setLoading(false);
    }
  }, [api, owner, reviewing, shop]);

  useEffect(() => {
    void refresh(true);
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 7000);
    const wake = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", wake);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", wake); };
  }, [refresh]);

  async function act(event: FormEvent | null, run: () => Promise<void>) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try { await run(); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  function changeShop(slug: LaunchShop) {
    refreshSequence.current++;
    setShop(slug);
    setPassword("");
    setOrderId(null);
    setDraft("");
    setDetails("");
    if (owner) { setOwnerSigned(false); setLoading(true); setSession({ orders: [] }); }
  }

  async function placeOrder() {
    const items = picked.map((line) => ({ label: line.label, detail: line.sub, quantity: line.qty, imageUrl: line.imageUrl && !line.imageUrl.includes("\\") && (/^\/(?![\/\\])/.test(line.imageUrl) || /^https:\/\//i.test(line.imageUrl)) ? line.imageUrl : undefined }));
    if (reviewing && items.length === 0) {
      items.push({ label: "Sample pastry box", quantity: 1, detail: undefined, imageUrl: undefined });
    }
    const order = { action: "order", shop, items, fulfillment, details };
    const signature = JSON.stringify(order);
    if (submission.current?.signature !== signature) submission.current = { signature, id: crypto.randomUUID() };
    const result = await request<{ id: string }>(api, { ...order, id: submission.current.id });
    if (!reviewing) for (const line of picked) basket.setQty(line.id, 0);
    submission.current = undefined;
    setDetails("");
    setOrderId(result.id);
    await refresh();
  }

  async function sendMessage() {
    if (!opened) return;
    const input = { action: "message", shop: opened.shop, orderId: opened.id, asShop: owner, text: draft };
    const signature = JSON.stringify(input);
    if (outbox.current?.signature !== signature) outbox.current = { signature, id: crypto.randomUUID() };
    await request(api, { ...input, id: outbox.current.id });
    outbox.current = undefined;
    setDraft("");
    await refresh();
  }

  if (owner && registering) return <main className="vb-iphone" dir="ltr" lang="en"><StoreRegistration onBack={() => setRegistering(false)} /></main>;

  return <main className="vb-iphone" dir="ltr" lang="en">
    <header className="vb-iphone-header">
      {logos[shop] && <img src={logos[shop]!} alt={`${selected.en} logo`} style={{ width: 96, height: 64, objectFit: "contain", background: "white", borderRadius: 8 }} />}
      <h1>{owner ? selected.en : "Your orders"}</h1>
      {owner && <p lang="fa" dir="rtl">{selected.fa} · فروشگاه من</p>}
    </header>
    {reviewing && <p role="status">App Review demo. Orders and edits use sample data.</p>}
    {error && <p role="alert" className="vb-iphone-error">{error}</p>}
    {!opened && <label>Bakery<select value={shop} onChange={(e) => changeShop(e.target.value as LaunchShop)}>
      {launchShops.map((item) => <option key={item.slug} value={item.slug}>{item.en} · {item.fa}</option>)}
    </select></label>}
    {loading && <p role="status">Loading…</p>}

    {owner && !loading && !ownerSigned && <form onSubmit={(event) => act(event, async () => {
      await request(`/api/stores/${shop}/login`, { password });
      setPassword("");
      await refresh(true);
    })}>
      <label>Shop password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button disabled={busy}>Sign in to {selected.en}</button>
    </form>}

    {owner && !ownerSigned && <section>
      <h2>New to VBazaar? · فروشگاه جدید</h2>
      <button type="button" className="secondary" onClick={() => setRegistering(true)}>+ Register a new store · ثبت فروشگاه جدید</button>
    </section>}
    {!owner && !opened && <section>
      <h2>Order from {selected.en}</h2>
      {picked.length || reviewing ? <>
        {reviewing && picked.length === 0 && <p>Sample pastry box · 1</p>}
        <ul className="vb-iphone-list">{picked.map((line) => <li key={line.id}>
          <ProductThumbnail src={line.imageUrl} /><span>{line.label}{line.sub && <small>{line.sub}</small>}</span>
          <label className="vb-iphone-quantity">Qty <input type="number" aria-label={`Quantity for ${line.label}`} min={1} max={99} value={line.qty} onChange={(e) => basket.setQty(line.id, Number(e.target.value) || 1)} /></label>
          <button type="button" className="secondary" onClick={() => basket.setQty(line.id, 0)}>Remove</button>
        </li>)}</ul>
        <form onSubmit={(event) => act(event, placeOrder)}>
          <label>Pickup or delivery<select value={fulfillment} onChange={(e) => setFulfillment(e.target.value as typeof fulfillment)}>
            <option value="pickup">Pickup</option><option value="delivery">Delivery</option>
          </select></label>
          <label>Order details<textarea value={details} maxLength={1000} placeholder={fulfillment === "pickup" ? "Preferred pickup time" : "Delivery address and preferred time"} onChange={(e) => setDetails(e.target.value)} /></label>
          {session.shopper ? <button disabled={busy}>Send order to {selected.en}</button> : <p>Sign in with your phone number to send this order.</p>}
        </form>
      </> : <p>Choose pastries during the Shelf Tour or Free Tour to add them to your order.</p>}
      {!session.shopper && !loading && <form onSubmit={(event) => act(event, async () => {
        if (sentPhone) {
          await request(api, { action: "checkCode", phone: sentPhone, code });
          setCode("");
          setSentPhone("");
          await refresh(true);
        } else {
          const normalized = phoneNumber(phone);
          await request(api, { action: "sendCode", phone: normalized });
          setSentPhone(normalized);
        }
      })}>
        {sentPhone ? <>
          <label>Text message code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4,10}" value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <button disabled={busy}>Verify and sign in</button>
          <button type="button" className="secondary" onClick={() => { setSentPhone(""); setCode(""); }}>Change number or resend</button>
        </> : <>
          <label>Phone number<input required type="tel" autoComplete="tel" placeholder="+1 416 555 0100" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <button disabled={busy}>Send sign-in code</button>
        </>}
      </form>}
    </section>}

    {!opened && (ownerSigned || session.shopper) && <section>
      <h2>{owner ? `${selected.en} orders` : "Order conversations"}</h2>
      {session.orders.length ? <ul className="vb-iphone-list">{session.orders.map((order) => <li key={order.id}>
        <button className="secondary vb-iphone-order-link" onClick={() => { setOrderId(order.id); setDraft(""); }}>
          <span className="vb-iphone-order-summary"><ProductThumbnail src={order.items[0]?.imageUrl} /><span>{owner ? order.items[0]?.label || "Order" : launchShop(order.shop)?.en} · {order.fulfillment} · #{order.id.slice(0, 8)}
          <small>{new Date(order.createdAt).toLocaleString()} · {order.messages.length} messages</small></span></span>
        </button>
      </li>)}</ul> : <p>No orders yet.</p>}
    </section>}

    {opened && <section>
      <button className="secondary" onClick={() => { setOrderId(null); setDraft(""); }}>Back to orders</button>
      <h2>{launchShop(opened.shop)?.en} · #{opened.id.slice(0, 8)}</h2>
      <p>{opened.fulfillment === "pickup" ? "Pickup" : "Delivery"}{opened.details ? ` · ${opened.details}` : ""}</p>
      <ul className="vb-iphone-list">{opened.items.map((item, i) => <li key={i}><ProductThumbnail src={item.imageUrl} /><span>{item.quantity} × {item.label}{item.detail && <small>{item.detail}</small>}</span></li>)}</ul>
      <h3>Order chat</h3>
      <ol className="vb-iphone-messages" aria-live="polite">{opened.messages.map((message) => <li key={message.id} data-outgoing={message.author === (owner ? "shop" : "shopper")}>
        <small>{message.author === "shop" ? launchShop(opened.shop)?.en : "Shopper"} · {new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>
        <MessageText text={message.text} />
      </li>)}</ol>
      <form onSubmit={(event) => act(event, sendMessage)}>
        <label>Message<textarea required maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
        <button disabled={busy}>Send message</button>
      </form>
    </section>}

    {ownerSigned && !opened && <>
      <ShopMaintenance key={shop} shop={shop} reviewing={reviewing} />
      {!reviewing && <button className="secondary" disabled={busy} onClick={() => act(null, async () => {
        await fetch(`/api/stores/${shop}/login`, { method: "DELETE" });
        await refresh(true);
      })}>Sign out of {selected.en}</button>}
    </>}

    {!owner && session.shopper && !opened && <section className="vb-iphone-account">
      <h2>Account</h2>
      <p>Signed in with number ending in {session.shopper.lastFour}.</p>
      {!reviewing && <button className="secondary" disabled={busy} onClick={() => act(null, async () => { await request(api, { action: "signOut" }); await refresh(true); })}>Sign out</button>}
      <button type="button" className="secondary" aria-expanded={accountSettings} aria-controls="shopper-account-settings" disabled={busy}
        onClick={() => { setAccountSettings(!accountSettings); setConfirmDeletion(false); }}>Account settings</button>
      {accountSettings && <div id="shopper-account-settings" className="vb-iphone-account-settings">
        <h3>Privacy and account</h3>
        {confirmDeletion ? <div className="vb-iphone-delete">
          <p><strong>Permanently delete your account?</strong></p>
          <p>This removes your VBazaar account, order requests and chats. It cannot be undone.</p>
          <button type="button" className="secondary" disabled={busy} onClick={() => setConfirmDeletion(false)}>Cancel</button>
          <button type="button" className="danger" disabled={busy} onClick={() => act(null, async () => {
            await request(api, { action: "deleteAccount" });
            if (reviewing) { window.location.replace("/iphone?view=review"); return; }
            setConfirmDeletion(false);
            setAccountSettings(false);
            await refresh(true);
          })}>Delete permanently</button>
        </div> : <button type="button" className="vb-iphone-delete-link" disabled={busy} onClick={() => setConfirmDeletion(true)}>Delete account</button>}
      </div>}
    </section>}
    <footer className="vb-iphone-footer">
      <a href="/iphone?view=privacy">Privacy Policy</a>
      {reviewEnabled && !reviewing && <a href="/iphone?view=review">App Review access</a>}
      {reviewing && <button type="button" className="secondary" disabled={busy} onClick={() => act(null, async () => {
        await request(reviewApi, { action: "signOut" });
        window.location.replace(owner ? "/iphone?view=owner" : "/iphone");
      })}>Exit App Review demo</button>}
    </footer>
  </main>;
}
