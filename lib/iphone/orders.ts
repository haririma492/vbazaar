import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readMastersText, updateMastersJson } from "@/lib/splats/r2";
import { launchShops, type LaunchShop } from "./release";

export const shopperCookie = "vb_iphone_shopper";
export const sessionSeconds = 30 * 24 * 60 * 60;
const orderKey = (shop: LaunchShop) => `iphone/orders/${shop}.json`;
const shopperKey = (lookup: string) => `iphone/shoppers/${lookup}.json`;

type Shopper = { id: string; lastFour: string };
export type OrderItem = { label: string; quantity: number; detail?: string; imageUrl?: string };
export type OrderMessage = { id: string; author: "shop" | "shopper"; text: string; createdAt: string };
export type ShopOrder = {
  id: string; shopper: string; shop: LaunchShop; createdAt: string;
  items: OrderItem[]; fulfillment: "pickup" | "delivery"; details: string;
  messages: OrderMessage[];
};

export class OrderError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function signer(value: string) {
  const secret = (process.env.VB_SHOPPER_SECRET || process.env.STORE_SECRET || process.env.ADMIN_TOKEN || "").trim();
  if (!secret) throw new OrderError("Shopper sign-in is unavailable.", 503);
  return createHmac("sha256", secret).update(`iphone shopper v1:${value}`).digest("hex");
}

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await readMastersText(key);
  return raw ? JSON.parse(raw) as T : null;
}

export async function shopperSession(phone: string) {
  const lookup = signer(`phone:${phone}`);
  const profile = await updateMastersJson<Shopper | null>(shopperKey(lookup), null,
    (current) => current ?? { id: randomUUID(), lastFour: phone.slice(-4) });
  const payload = `${lookup}.${profile!.id}.${Date.now() + sessionSeconds * 1000}`;
  return `${payload}.${signer(payload)}`;
}

export async function signedInShopper(cookie: string | undefined) {
  const match = cookie?.match(/^([0-9a-f]{64})\.([0-9a-f-]{36})\.(\d{13})\.([0-9a-f]{64})$/);
  if (!match || Number(match[3]) <= Date.now()) return null;
  const [, lookup, id, expiry, signature] = match;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(signer(`${lookup}.${id}.${expiry}`)))) return null;
  const profile = await readJson<Shopper>(shopperKey(lookup));
  return profile?.id === id ? { ...profile, lookup } : null;
}

export async function eraseShopper(shopper: Shopper & { lookup: string }) {
  await Promise.all(launchShops.map(({ slug }) => updateMastersJson<ShopOrder[]>(orderKey(slug), [],
    (orders) => orders.filter((order) => order.shopper !== shopper.id))));
  await updateMastersJson<Shopper | null>(shopperKey(shopper.lookup), null,
    (current) => current?.id === shopper.id ? null : current);
}

export async function ordersFor(shop: LaunchShop, shopper?: string) {
  const orders = (await readJson<ShopOrder[]>(orderKey(shop))) ?? [];
  return (shopper ? orders.filter((order) => order.shopper === shopper) : orders).slice(0, 100);
}

export async function createOrder(order: Omit<ShopOrder, "messages" | "createdAt">) {
  const created = { ...order, createdAt: new Date().toISOString(), messages: [] };
  const result = await updateMastersJson<ShopOrder[]>(orderKey(order.shop), [], (orders) => {
    const existing = orders.find((item) => item.id === order.id);
    if (existing && existing.shopper !== order.shopper) throw new OrderError("Order reference is already in use.", 409);
    return existing ? orders : [created, ...orders];
  });
  return result.find((item) => item.id === order.id)!;
}

export async function sendOrderMessage(shop: LaunchShop, orderId: string, shopper: string | null, message: OrderMessage) {
  await updateMastersJson<ShopOrder[]>(orderKey(shop), [], (orders) => {
    const order = orders.find((item) => item.id === orderId && (!shopper || item.shopper === shopper));
    if (!order) throw new OrderError("Order not found.", 404);
    if (order.messages.some((entry) => entry.id === message.id)) return orders;
    return orders.map((item) => item === order ? { ...order, messages: [...order.messages, message] } : item);
  });
}

export async function verifyPhone(phone: string, code?: string) {
  const service = process.env.TWILIO_VERIFY_SERVICE_SID;
  const account = process.env.TWILIO_ACCOUNT_SID;
  const key = process.env.TWILIO_AUTH_TOKEN;
  if (!service || !account || !key) throw new OrderError("Phone verification is not configured.", 503);
  const endpoint = code ? "VerificationCheck" : "Verifications";
  const response = await fetch(`https://verify.twilio.com/v2/Services/${service}/${endpoint}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(12_000),
    headers: { Authorization: `Basic ${Buffer.from(`${account}:${key}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(code ? { To: phone, Code: code } : { To: phone, Channel: "sms" }),
  });
  if (response.status === 429) throw new OrderError("Please wait before trying again.", 429);
  if (!response.ok) {
    if (code && [400, 404].includes(response.status)) throw new OrderError("The code is invalid or expired.", 400);
    throw new OrderError("Could not verify that number. Check the number and try again.", 502);
  }
  if (code && (await response.json()).status !== "approved") throw new OrderError("The code is invalid or expired.", 400);
}
