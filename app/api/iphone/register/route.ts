import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { readMastersText, updateMastersJson } from "@/lib/splats/r2";
import { isOperator } from "@/lib/stores/auth";
import { slugOf } from "@/lib/stores/store";
import { RESERVED_SLUGS } from "@/lib/stores/productLink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const key = "iphone/store-registration-requests.json";
const field = (max: number) => z.string().trim().min(1).max(max);
const application = z.object({
  nameEn: field(80), nameFa: field(80), category: field(80), contact: field(80),
  phone: z.string().trim().min(7).max(40).refine(v => v.replace(/\D/g, "").length >= 7),
  email: z.string().trim().email().max(120), address: field(200),
  hours: z.string().trim().max(120), website: z.string().trim().max(200),
});
type Application = z.infer<typeof application> & { id: string; createdAt: string };
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({ error: "JSON required." }, 415);
  if (req.headers.get("origin") !== req.nextUrl.origin && req.headers.get("origin") !== "https://vbazaar.app") return reply({ error: "Invalid origin." }, 403);
  const raw = await req.text();
  if (raw.length > 4000) return reply({ error: "Registration is too large." }, 413);
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return reply({ error: "Invalid registration." }, 400); }
  const parsed = application.safeParse(input);
  if (!parsed.success) return reply({ error: "Please check all required fields." }, 400);
  const slug = slugOf(parsed.data.nameEn);
  if (!slug || RESERVED_SLUGS.has(slug) || slug.startsWith("area-")) return reply({ error: "Please enter a valid English store name." }, 400);
  const record: Application = { ...parsed.data, id: randomUUID(), createdAt: new Date().toISOString() };
  try {
    const records = await updateMastersJson<Application[]>(key, [], current => {
      const duplicate = current.some(x => slugOf(x.nameEn) === slug && x.email.toLowerCase() === record.email.toLowerCase());
      if (duplicate) return current;
      if (current.length >= 500) return current;
      return [record, ...current];
    });
    if (!records.some(x => x.id === record.id) && !records.some(x => slugOf(x.nameEn) === slug && x.email.toLowerCase() === record.email.toLowerCase())) return reply({ error: "Registration queue is full. Please try again later." }, 503);
    return reply({ ok: true });
  } catch { return reply({ error: "Registration could not be saved. Try again." }, 503); }
}
export async function GET(req: NextRequest) {
  if (!isOperator(req)) return reply({ error: "Unauthorized" }, 401);
  try { return reply({ applications: JSON.parse(await readMastersText(key) || "[]") }); }
  catch { return reply({ error: "Could not load registration requests." }, 503); }
}
