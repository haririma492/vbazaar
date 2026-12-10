import { NextResponse } from "next/server";
import { readStore } from "@/lib/stores/bucket";
import { toMediaUrl } from "@/lib/splats/media";
import { launchShops } from "@/lib/iphone/release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const shops = await Promise.all(launchShops.map(async (shop) => {
    const store = await readStore(shop.slug);
    return { ...shop, image: store?.out.doorImage ? toMediaUrl(store.out.doorImage) : null,
      logo: store?.out.logoImage ? toMediaUrl(store.out.logoImage) : null,
      address: store?.live ? store.address : "", hours: store?.live ? store.hours : "" };
  })).catch(() => null);
  if (!shops) return NextResponse.json({ error: "Stores are temporarily unavailable." }, { status: 503 });
  return NextResponse.json({ shops }, { headers: { "Cache-Control": "public, max-age=60" } });
}
