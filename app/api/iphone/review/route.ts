import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { launchShop, type LaunchShop } from "@/lib/iphone/release";
import { orderCommand } from "@/lib/iphone/orderCommands";
import type { ShopOrder } from "@/lib/iphone/orders";
import { openReviewSession, readReviewSession, reviewCookie, reviewSessionSeconds } from "@/lib/iphone/review";
import type { Product } from "@/lib/splats/catalogue";
import type { ShopShelf } from "@/lib/stores/kitRules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Order = Omit<ShopOrder, "shopper">;
type Catalogue = { products: Product[]; shelves: ShopShelf[] };
type Demo = {
  expiresAt: number; orders: Order[]; shops: Record<LaunchShop, Catalogue>;
  tourRequests: Partial<Record<LaunchShop, string>>;
};

const sessions = new Map<string, Demo>();
const photoLimit = 2 * 1024 * 1024;
const options = { httpOnly: true, secure: true, sameSite: "strict", path: "/" } as const;
const cookieFrom = (req: NextRequest) => readReviewSession(req.cookies.get(reviewCookie)?.value);
const login = z.object({ action: z.literal("login"), password: z.string().min(1).max(128) });
const storeCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("product"), n: z.number().int(), en: z.string().trim().min(1).max(120), fa: z.string().trim().min(1).max(120), price: z.string().trim().regex(/^(?:\d{1,5}(?:\.\d{1,2})?)?$/) }),
  z.object({ action: z.literal("message"), text: z.string().trim().min(1).max(500) }),
]);

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function sampleCatalogue(en: string, fa: string): Catalogue {
  return {
    products: [{ n: 1, en, fa, priceCents: 650, unit: "box" }],
    shelves: [{ id: "demo-shelf", n: 1, label: { en: "Pastry display", fa: "ویترین شیرینی" }, photo: null, outline: [], sections: [] }],
  };
}

function demoFor(session: NonNullable<ReturnType<typeof readReviewSession>>) {
  const existing = sessions.get(session.id);
  if (existing) return existing;
  for (const [id, demo] of sessions) if (demo.expiresAt <= Date.now()) sessions.delete(id);
  if (sessions.size >= 16) sessions.delete(sessions.keys().next().value!);
  const demo: Demo = {
    expiresAt: session.expiresAt, orders: [], tourRequests: {},
    shops: {
      nuttime: sampleCatalogue("Pistachio baklava", "باقلوا پسته‌ای"),
      "oranous-bakery": sampleCatalogue("Almond cookies", "شیرینی بادامی"),
    },
  };
  sessions.set(session.id, demo);
  return demo;
}

export function GET(req: NextRequest) {
  const session = cookieFrom(req);
  if (!session) return reply({ error: "App Review sign-in required." }, 401);
  const demo = demoFor(session);
  const shop = launchShop(req.nextUrl.searchParams.get("shop") || "");
  if (req.nextUrl.searchParams.get("section") === "catalogue") {
    return shop ? reply(demo.shops[shop.slug]) : reply({ error: "Choose a sample bakery." }, 404);
  }
  return shop ? reply({ orders: demo.orders.filter(order => order.shop === shop.slug) })
    : reply({ shopper: { lastFour: "0197" }, orders: demo.orders });
}

async function savePhoto(req: NextRequest, catalogue: Catalogue) {
  if (Number(req.headers.get("content-length")) > photoLimit + 16384) return reply({ error: "Choose a JPEG under 2 MB." }, 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!file || typeof file === "string" || file.size > photoLimit || file.type !== "image/jpeg") {
    return reply({ error: "Choose a JPEG under 2 MB." }, 400);
  }
  const photo = Buffer.from(await file.arrayBuffer());
  if (photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) return reply({ error: "Choose a valid JPEG." }, 415);
  const url = "data:image/jpeg;base64," + photo.toString("base64");
  if (form?.get("kind") === "product") {
    const product = catalogue.products.find(item => item.n === Number(form.get("product")));
    if (!product) return reply({ error: "Choose a catalogue product." }, 404);
    product.photo = url;
    return reply({ ok: true });
  }
  const shelf = catalogue.shelves.find(item => item.id === form?.get("shelf"));
  if (form?.get("kind") !== "shelf" || !shelf) return reply({ error: "Choose a sample shelf." }, 404);
  const products = z.array(z.number().int()).max(catalogue.products.length)
    .safeParse(await Promise.resolve().then(() => JSON.parse(String(form.get("products")))).catch(() => null));
  if (!products.success || products.data.some(n => !catalogue.products.some(item => item.n === n))) {
    return reply({ error: "Choose products from the sample catalogue." }, 400);
  }
  shelf.photo = { url, thumb: url, w: 0, h: 0 };
  shelf.sections = [{
    id: shelf.id, i: 0, url, thumb: url, w: 0, h: 0, quad: null,
    products: catalogue.products.filter(item => products.data.includes(item.n)).map(item => ({
      id: String(item.n), catalogueNumber: item.n, en: item.en ?? "", fa: item.fa ?? "",
      photo: item.photo ?? url, thumb: item.photo ?? url, more: [], priceCents: item.priceCents, unit: item.unit,
    })),
  }];
  return reply({ ok: true });
}

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin && req.headers.get("origin") !== "https://vbazaar.app") {
    return reply({ error: "Invalid origin." }, 403);
  }
  const contentType = req.headers.get("content-type")?.split(";")[0];
  const session = cookieFrom(req);
  const shop = launchShop(req.nextUrl.searchParams.get("shop") || "");
  if (contentType === "multipart/form-data" && req.nextUrl.searchParams.get("section") === "catalogue") {
    if (!session) return reply({ error: "App Review sign-in required." }, 401);
    return shop ? savePhoto(req, demoFor(session).shops[shop.slug]) : reply({ error: "Choose a sample bakery." }, 404);
  }
  if (contentType !== "application/json") return reply({ error: "JSON required." }, 415);
  if (Number(req.headers.get("content-length")) > 100_000) return reply({ error: "Request is too large." }, 413);
  const raw = await req.text();
  if (raw.length > 100_000) return reply({ error: "Request is too large." }, 413);
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return reply({ error: "Invalid request." }, 400); }

  const credentials = login.safeParse(json);
  if (credentials.success) {
    const cookie = openReviewSession(credentials.data.password);
    if (!cookie) return reply({ error: "Check the App Review access code." }, 401);
    const response = reply({ ok: true });
    response.cookies.set(reviewCookie, cookie, { ...options, maxAge: reviewSessionSeconds });
    return response;
  }
  if (!session) return reply({ error: "App Review sign-in required." }, 401);
  const demo = demoFor(session);
  if (req.nextUrl.searchParams.get("section") === "catalogue" && shop) {
    const parsed = storeCommand.safeParse(json);
    if (!parsed.success) return reply({ error: "Check the information you entered." }, 400);
    const input = parsed.data;
    if (input.action === "message") {
      demo.tourRequests[shop.slug] = input.text;
      return reply({ ok: true });
    }
    const product = demo.shops[shop.slug].products.find(item => item.n === input.n);
    if (!product) return reply({ error: "Choose a catalogue product." }, 404);
    Object.assign(product, { en: input.en, fa: input.fa, priceCents: input.price ? Math.round(Number(input.price) * 100) : null });
    return reply({ ok: true });
  }

  const parsed = orderCommand.safeParse(json);
  if (!parsed.success) return reply({ error: "Check the information you entered." }, 400);
  const input = parsed.data;
  if (input.action === "signOut" || input.action === "deleteAccount") {
    sessions.delete(session.id);
    const response = reply({ ok: true });
    response.cookies.set(reviewCookie, "", { ...options, maxAge: 0 });
    return response;
  }
  if (input.action === "order") {
    const orders = demo.orders;
    const existing = orders.find(order => order.id === input.id);
    if (!existing) {
      const { id, shop, items, fulfillment, details } = input;
      if (!shop) return reply({ error: "Choose a sample bakery." }, 400);
      orders.unshift({ id, shop, items, fulfillment, details, messages: [], createdAt: new Date().toISOString() });
      if (orders.length > 10) orders.pop();
    }
    return reply({ id: input.id }, 201);
  }
  if (input.action === "message") {
    const order = demo.orders.find(item => item.shop === input.shop && item.id === input.orderId);
    if (!order) return reply({ error: "Order not found." }, 404);
    if (!order.messages.some(msg => msg.id === input.id)) {
      order.messages.push({ id: input.id, text: input.text, author: input.asShop ? "shop" : "shopper", createdAt: new Date().toISOString() });
      if (order.messages.length > 25) order.messages.shift();
    }
    return reply({ ok: true });
  }
  return reply({ error: "Use the App Review access code for this demo." }, 400);
}
