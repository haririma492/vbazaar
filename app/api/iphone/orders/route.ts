import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readStore } from "@/lib/stores/bucket";
import { whoIs } from "@/lib/stores/auth";
import { launchShop, launchShops } from "@/lib/iphone/release";
import { createOrder, eraseShopper, OrderError, ordersFor, sendOrderMessage, sessionSeconds, shopperCookie, shopperSession, signedInShopper, verifyPhone } from "@/lib/iphone/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
const shop = z.string().transform((value) => launchShop(value)?.slug).pipe(z.enum(["nuttime", "oranous-bakery"]));
// Only local paths or HTTPS images; never executable URLs.
const productImage = z.string().max(600).refine((value) =>
  (/^\/(?![\/\\])/.test(value) && !value.includes("\\")) || /^https:\/\//i.test(value)
);
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sendCode"), phone }),
  z.object({ action: z.literal("checkCode"), phone, code: z.string().regex(/^\d{4,10}$/) }),
  z.object({ action: z.literal("signOut") }),
  z.object({ action: z.literal("deleteAccount") }),
  z.object({ action: z.literal("order"), shop, id: z.uuid(),
    items: z.array(z.object({ label: z.string().trim().min(1).max(200), quantity: z.number().int().min(1).max(99), detail: z.string().max(200).optional(), imageUrl: productImage.optional() })).min(1).max(80),
    fulfillment: z.enum(["pickup", "delivery"]), details: z.string().trim().max(1000) }),
  z.object({ action: z.literal("message"), shop, orderId: z.uuid(), id: z.uuid(),
    asShop: z.boolean(), text: z.string().trim().min(1).max(2000) }),
]);

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function failed(error: unknown) {
  if (error instanceof OrderError) return reply({ error: error.message }, error.status);
  return reply({ error: "Orders are temporarily unavailable. Try again." }, 503);
}

const shopperOf = (request: NextRequest) => signedInShopper(request.cookies.get(shopperCookie)?.value);

export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get("shop");
    if (slug) {
      const shop = launchShop(slug);
      if (!shop || !whoIs(request, slug)) return reply({ error: "Shop sign-in required." }, 401);
      const orders = await ordersFor(shop.slug);
      return reply({ orders: orders.map(({ shopper, ...order }) => order) });
    }
    const shopper = await shopperOf(request);
    if (!shopper) return reply({ shopper: null, orders: [] });
    const lists = await Promise.all(launchShops.map(({ slug }) => ordersFor(slug, shopper.id)));
    const orders = lists.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return reply({ shopper: { lastFour: shopper.lastFour }, orders: orders.map(({ shopper, ...order }) => order) });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({ error: "JSON required." }, 415);
  const raw = await request.text();
  if (raw.length > 100_000) return reply({ error: "Order request is too large." }, 413);
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return reply({ error: "Invalid request." }, 400); }
  const body = command.safeParse(json);
  if (!body.success) return reply({ error: "Check the information you entered and try again." }, 400);
  const input = body.data;
  try {
    if (input.action === "sendCode") {
      await verifyPhone(input.phone);
      return reply({ ok: true });
    }
    if (input.action === "checkCode") {
      await verifyPhone(input.phone, input.code);
      const response = reply({ ok: true });
      response.cookies.set(shopperCookie, await shopperSession(input.phone), { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: sessionSeconds });
      return response;
    }
    if (input.action === "message" && input.asShop) {
      if (!whoIs(request, input.shop)) return reply({ error: "Shop sign-in required." }, 401);
      await sendOrderMessage(input.shop, input.orderId, null, { id: input.id, text: input.text, author: "shop", createdAt: new Date().toISOString() });
      return reply({ ok: true });
    }
    const shopper = await shopperOf(request);
    if (input.action === "signOut" || input.action === "deleteAccount") {
      if (input.action === "deleteAccount") {
        if (!shopper) return reply({ error: "Phone sign-in required." }, 401);
        await eraseShopper(shopper);
      }
      const response = reply({ ok: true });
      response.cookies.set(shopperCookie, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
      return response;
    }
    if (!shopper) return reply({ error: "Phone sign-in required." }, 401);
    if (input.action === "order") {
      const store = await readStore(input.shop);
      if (!store?.live) return reply({ error: "This bakery is unavailable for order requests." }, 404);
      const order = await createOrder({ id: input.id, shop: input.shop, shopper: shopper.id, items: input.items, fulfillment: input.fulfillment, details: input.details });
      return reply({ id: order.id }, 201);
    }
    await sendOrderMessage(input.shop, input.orderId, shopper.id, { id: input.id, text: input.text, author: "shopper", createdAt: new Date().toISOString() });
    return reply({ ok: true });
  } catch (error) {
    return failed(error);
  }
}
