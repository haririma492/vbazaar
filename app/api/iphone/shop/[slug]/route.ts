import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { launchShop } from "@/lib/iphone/release";
import { publishShelfPhoto } from "@/lib/iphone/shelves";
import { imageTypeOf } from "@/lib/splats/keys";
import { putSignImage, r2Config, readCatalogue, writeCatalogue, writeMastersBytes } from "@/lib/splats/r2";
import { whoIs } from "@/lib/stores/auth";
import { readStore } from "@/lib/stores/bucket";
import { shopKit } from "@/lib/stores/kit";
import { jpegOf, run } from "@/lib/stores/media";
import { sceneOf } from "@/lib/stores/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const limit = 8 * 1024 * 1024;
const selection = z.array(z.number().int().min(1).max(999)).max(300);

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest, { params }: { params: { slug: string } }) {
  const { slug } = params;
  if (!launchShop(slug) || !whoIs(request, slug)) return reply({ error: "Shop sign-in required." }, 401);
  const store = await readStore(slug);
  if (!store) return reply({ error: "Shop not found." }, 404);
  const [catalogue, kit] = await Promise.all([readCatalogue(sceneOf(slug)), shopKit(store)]);
  return reply({ products: catalogue?.products ?? [], shelves: kit?.shelves ?? [] });
}

export async function POST(request: NextRequest, { params }: { params: { slug: string } }) {
  const { slug } = params;
  if (!launchShop(slug) || !whoIs(request, slug)) return reply({ error: "Shop sign-in required." }, 401);
  if (Number(request.headers.get("content-length")) > limit + 65536) return reply({ error: "Choose a photo under 8 MB." }, 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("photo");
  if (!file || typeof file === "string" || file.size > limit || !file.size) return reply({ error: "Choose a photo under 8 MB." }, 400);
  const input = new Uint8Array(await file.arrayBuffer());
  if (!imageTypeOf(input)) return reply({ error: "Choose a JPG, PNG, or WebP photo." }, 415);
  const store = await readStore(slug);
  const catalogue = await readCatalogue(sceneOf(slug));
  if (!store || !catalogue) return reply({ error: "This bakery's catalogue is unavailable." }, 404);
  const kind = form!.get("kind");
  try {
    if (kind === "product") {
      const n = Number(form!.get("product"));
      const product = catalogue.products.find((item) => item.n === n);
      const { publicBase } = r2Config();
      if (!product) return reply({ error: "Choose a catalogue product." }, 404);
      if (!publicBase) return reply({ error: "The storefront image host is unavailable." }, 503);
      const key = `scenes/${sceneOf(slug)}/iphone-products/${n}-${randomUUID()}.jpg`;
      await putSignImage(key, "image/jpeg", await jpegOf(input, 1600));
      const current = await readCatalogue(sceneOf(slug));
      if (!current?.products.some((item) => item.n === n)) return reply({ error: "This product changed. Reload the catalogue." }, 409);
      await writeCatalogue({ ...current, products: current.products.map((item) => item.n === n ? { ...item, photo: `${publicBase}/${key}` } : item) });
      return reply({ ok: true });
    }
    if (kind !== "shelf") return reply({ error: "Choose a product or shelf photo." }, 400);
    const shelf = (await shopKit(store))?.shelves.find((item) => item.id === form!.get("shelf"));
    if (!shelf) return reply({ error: "Choose an existing shelf." }, 404);
    const products = selection.safeParse(await Promise.resolve().then(() => JSON.parse(String(form!.get("products")))).catch(() => null));
    if (!products.success || !products.data.every((n) => catalogue.products.some((p) => p.n === n))) return reply({ error: "Choose products from the current catalogue." }, 400);
    const image = await jpegOf(input, 2200);
    const size = (await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", "-i", "pipe:0"], { input: image })).toString().trim();
    const [width, height] = size.split("x").map(Number);
    if (!width || !height) return reply({ error: "The photo could not be read." }, 400);
    const key = `stores/${slug}/iphone-shelf-photos/${randomUUID()}.jpg`;
    await writeMastersBytes(key, image, "image/jpeg");
    await publishShelfPhoto(slug, shelf.id, { key, takenAt: new Date().toISOString(), width, height, products: [...new Set(products.data)] });
    return reply({ ok: true });
  } catch {
    return reply({ error: "The photo could not be published. Check the image and try again." }, 503);
  }
}
