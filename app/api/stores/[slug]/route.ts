/**
 * /api/stores/<slug> — one store's page (`/stores/<slug>`): its owner (the
 * store's cookie, `login`) or the operator (x-admin-token). `lib/stores/`.
 *
 *   GET                                         → { who, store, status, products, walkUrl }
 *   POST { action: "edit", edits }              (the store's details)
 *   POST { action: "upload", kind, name, … }    an upload in parts (`lib/stores/http.ts`):
 *        start { kind, name, size } → { key, uploadId, partSize, partCount }; then sign / parts /
 *        complete / abort with that key. Complete records it and the crew starts on it.
 *        kind: video (operator only) · sheet · photo · door · logo
 *   POST { action: "music", type, size }        → { key, url, headers } (PUT the .mp3/.m4a there)
 *   POST { action: "musicDone", key, slot }     (music 1–3: slot 0–2; played in order, then from 1)
 *   POST { action: "musicClear", slot }         (that track taken out)
 *   POST { action: "musicRadio", channel }      (tune in to Nikoo.tv channel 4; null = the uploaded tracks)
 *   POST { action: "musicRadio", source }       (any nikoo.tv channel, or a category / group of its music)
 *   POST { action: "musicChannels", ids, def }  (live channels shoppers may switch between; `def` plays first)
 *   POST { action: "message", text }            (to the crew; answered on the page)
 *   POST { action: "password", password }       (a new password for the store)
 *   POST { action: "publish" | "unpublish" }    (operator: shoppers see the store, or not)
 *   POST { action: "redo", step }               (operator: run a step again)
 *   POST { action: "product", n, unit?, price?, sku?, note?, en?, fa? }  a product's details, from the store's page
 *   POST { action: "productDrop", n }           not a product: off the list and off the walk
 *   POST { action: "productSame", n, into }     the same product as #into: its tags move there, #n goes
 *   POST { action: "instagram" }              (the Reel, the walk link, one link per lit product)
 *   POST { action: "reelMake" }               (the vertical Instagram Reel made again, in the background)
 *   POST { action: "tidy" }                     the Tidy agent (operator; spends from the store's budget, at most $2): clutter hidden behind products
 *   POST { action: "tidyState" }                → { run, covers, ceiling }: the run, and every object hidden (its photo, what stands there)
 *   POST { action: "tidyDrop", id }             «Bring it back» (operator): that cover off, and the spot left alone by later runs; id "all": every cover off
 *   POST { action: "tidyProduct", id, n }       product #n stands in that cover's place instead (operator)
 *   PUT ?key&uploadId&partNumber                (a part through this server, when the browser may not PUT to R2)
 */
import { mediaPath } from "@/lib/splats/media";
import { deleteMasterObject } from "@/lib/splats/r2";
import { filesAfterRemoval, removable, sizeOf } from "@/lib/stores/uploadsClear";
import { NextRequest } from "next/server";
import { MAX_WALK_AUDIO_BYTES, isWalkAudioKey, isWalkAudioType, walkAudioKey } from "@/lib/splats/keys";
import { presignDownload, presignGet, r2Config, readCatalogue, readMastersText, readWalks, signImageHeaders, signImagePutUrl, writeCatalogue, writeMastersBytes, writeWalks } from "@/lib/splats/r2";
import { UNITS, formatCents, readPrice, type Unit } from "@/lib/splats/catalogue";
import type { Projection } from "@/lib/splats/projection";
import { MAX_RADIOS, MAX_TRACKS, musicOf, radiosOf, setProjection, setRadio, setRadios, setTrack } from "@/lib/splats/walks";
import { radioSourceOf, sourceInCatalogue } from "@/lib/radio";
import { e164 } from "@/lib/stores/textRules";
import { radioCatalogue } from "@/lib/radioServer";
import { soundOnly } from "@/lib/stores/music";
import {
  EDITABLE, MIN_PASSWORD, SLUG_RE, STEPS, addToThread, addUpload, applyEdits, checkUploadName, forPage, isUploadKeyOf, redo, sceneOf, statusOf, uploadKey,
  type StepName, type UploadKind,
  hasShortAddress, MAX_ZOOM_PHOTOS, ZOOM_SET_RE,
} from "@/lib/stores/store";
import { readIndex, readStore, renameInIndex, updateStore } from "@/lib/stores/bucket";
import { hashPassword, whoIs } from "@/lib/stores/auth";
import { fail, ok, relayPart, uploadTurn, type UploadAsk } from "@/lib/stores/http";
import { kick, prepareDoorPhoto, prepareLogo, publish, queuePhotos, storePhotosState } from "@/lib/stores/crew";
import { planStoreRoute, readRoute } from "@/lib/stores/routeJob";
import { buildTour, readTour } from "@/lib/stores/tourJob";
import { buildShelfFilm } from "@/lib/stores/shelfFilm";
import { findShelves } from "@/lib/stores/shelfFinder";
import { buildShelves, readShelves } from "@/lib/stores/levelsJob";
import { buildStoreMap, readStoreMap } from "@/lib/stores/mapJob";
import { readJob } from "@/lib/stores/jobState";
import { cutJob, cutParts, startCutJob } from "@/lib/splats/cut-job";
import { nameFromTitles, readTitleList, readTitles } from "@/lib/stores/titles";
import { readShelfPhotos, readShelfTitles } from "@/lib/stores/shelfTitles";
import { readRefresh, skipRefreshStep, startRefreshAll } from "@/lib/stores/refreshAll";
import { refreshZooms, removeZoom, setZoomCrop, zoomsForPage } from "@/lib/stores/gigapan";
import { setsOf } from "@/lib/stores/gigapanRules";
import { setZoom } from "@/lib/splats/walks";
import { SPEED_MAX, SPEED_MIN } from "@/lib/splats/pace";
import { kitForPage, readKit, startKit, updateKit } from "@/lib/stores/kit";
import { KIT_ID_RE, MAX_KIT_PRODUCTS, MAX_SECTIONS, checkKitName, emptyKit, moveProduct, putPhoto, removeFromKit, setItems, setMatch, setPlace, setSectionName, type KitSlot } from "@/lib/stores/kitRules";
import { shelfLabel } from "@/lib/splats/shelves";
import { recordOwner } from "@/lib/stores/ownerVisits";
import { readReel, startReel } from "@/lib/stores/reel";
import { productLink, storeWalkPath, walkLink, shelfTourPath } from "@/lib/stores/productLink";
import { demoClear, demoCount, demoFill } from "@/lib/stores/demoFill";
import { coverProduct, dropCover, startTidy, tidyForPage } from "@/lib/stores/tidy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS: UploadKind[] = ["video", "sheet", "photo", "door", "logo", "raw", "shelf", "gigapan"];

async function open(req: NextRequest, slug: string) {
  if (!SLUG_RE.test(slug)) return { error: fail(404, "No such store.") };
  if (!r2Config().configured) return { error: fail(503, "R2 is not configured on this host.") };
  const who = whoIs(req, slug);
  if (!who) return { error: fail(401, "Sign in with the store's password. · با رمز فروشگاه وارد شوید.") };
  const s = await readStore(slug);
  if (!s) return { error: fail(404, "No such store.") };
  return { who, s };
}

export async function GET(req: NextRequest, { params }: { params: { slug: string } }) {
  const o = await open(req, params.slug);
  if ("error" in o) return o.error;
  kick();
  // The owner opening (or keeping open) their page: counted once a sitting (`lib/stores/ownerVisits.ts`). Never the operator.
  if (o.who === "owner") recordOwner(o.s.slug, "visit");
  const c = await readCatalogue(sceneOf(o.s.slug)).catch(() => null);
  const walk = o.s.out.walk ? (await readWalks().catch(() => null))?.walks[o.s.out.walk] : undefined;
  const base = r2Config().publicBase;
  return ok({
    music: musicOf(walk).map((key) => ({ key, url: base ? `${base}/${key}` : null })),
    radio: radioSourceOf(walk?.radio),
    radios: radiosOf(walk),
    who: o.who,
    store: forPage(o.s),
    status: statusOf(o.s),
    products: c?.products ?? [],
    // A published store's walk has its short address; the editor always opens the video by its key.
    walkProjection: walk?.projection ?? null,
    walkUrl: o.s.out.walk ? storeWalkPath(o.s.slug) : null,
    editUrl: o.s.out.walk ? `${storeWalkPath(o.s.slug)}?edit=1` : null,
  });
}

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const o = await open(req, params.slug);
  if ("error" in o) return o.error;
  const { who, s } = o;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown> & UploadAsk;
  const now = new Date();

  if (body.action === "edit") {
    const edits = (body.edits ?? {}) as Record<string, string>;
    let problems: string[] = [];
    const next = await updateStore(s.slug, (x) => {
      const r = applyEdits(x, Object.fromEntries(EDITABLE.filter((f) => typeof edits[f] === "string").map((f) => [f, edits[f]])));
      problems = r.problems;
      return problems.length ? null : r.store;
    });
    if (problems.length) return fail(400, problems.join(" · "));
    if (next) await renameInIndex(next.slug, next.name);
    if (next?.live) await updateStore(s.slug, (x) => redo(x, ["place"]));
    kick();
    return ok({ store: next ? forPage(next) : null });
  }

  // INSTAGRAM (owner, 2026-11-06: the Instagram pathway): the store's vertical Reel, the walk's link for the bio, and
  // one link per lit product (opens the walk facing it, its card open). The owner's too: it is their marketing.
  if (body.action === "instagram") {
    if (!s.out.walk) return ok({ reel: null, walkLink: null, products: [] });
    const [reel, walks, c] = await Promise.all([readReel(s.slug), readWalks().catch(() => null), readCatalogue(sceneOf(s.slug)).catch(() => null)]);
    const lit = new Set((walks?.walks[s.out.walk]?.items ?? []).filter((it) => it.n && it.pins.length).map((it) => it.n as number));
    const products = (c?.products ?? []).filter((p) => lit.has(p.n)).map((p) => ({
      n: p.n, name: p.en || p.fa || `#${p.n}`, fa: p.fa ?? null, photo: p.photo ?? null, link: productLink(s.out.walk!, p.n, undefined, s.slug),
    }));
    const download = reel?.key ? await presignDownload(reel.key, `${s.slug}-reel.mp4`).catch(() => null) : null;
    return ok({ reel: reel ? { ...reel, download } : null, walkLink: walkLink(s.out.walk, undefined, s.slug), products });
  }
  if (body.action === "reelMake") {
    if (!s.out.walk) return fail(409, "The store's walk is not made yet.");
    if (!startReel(s.slug, s.out.walk)) return fail(409, "Another store's Reel is being made right now; try again in a minute.");
    return ok({ started: true });
  }
  // «Show on the tours page» (owner, 2026-11-10): the store on vbazaar.app/tours with its short address, published or not.
  if (body.action === "textingSet") {
    // Shoppers' texts to the store's own phone, or (off) to the owner's (owner, 2026-11-17).
    if (who !== "operator") return fail(403, "The operator only.");
    if (body.on === true && !e164(s.phone)) return fail(400, "The store's phone number is not one a text can go to. Correct it in the store's details first.");
    const next = await updateStore(s.slug, (x) => ({ ...x, texting: body.on === true }));
    return ok({ texting: next?.texting === true, store: next ? forPage(next) : null });
  }

  if (body.action === "toursShow") {
    if (who !== "operator") return fail(403, "The operator only.");
    if (body.on === true && !s.out.walk) return fail(400, "This store has no walk yet.");
    const next = await updateStore(s.slug, (x) => ({ ...x, onTours: body.on === true }));
    return ok({ onTours: next?.onTours === true, store: next ? forPage(next) : null });
  }

  // A SHELF'S KIT (owner, 2026-11-15, the pastry redesign; `lib/stores/kit.ts`): the shelf's quality photo (Type III),
  // its sections (Type IV) and each section's products, for a shelf bordered on the walk. The operator only.
  // A photo from the store's photos already in the system (owner, 2026-11-23): a shelf's quality photo (Type III), a
  // section's photo (Type IV, the next free number) or a product's photo (Type V, the next free number of its section).
  // The same kit step as an upload from this computer.
  if (body.action === "kitShelfFromLibrary" || body.action === "kitFromLibrary") {
    if (who !== "operator") return fail(403, "The operator only.");
    const shelf = String(body.shelf ?? "");
    const url = String(body.url ?? "");
    const level = body.action === "kitShelfFromLibrary" ? "shelf" : String(body.level ?? "");
    if (!KIT_ID_RE.test(shelf)) return fail(400, "Which shelf? Mark it on the walk first (editor → «Shelves»).");
    if (!["shelf", "section", "product"].includes(level)) return fail(400, "Which photo is it: the shelf, a section or a product?");
    if (!url.startsWith(`${r2Config().publicBase}/`)) return fail(400, "Only a photo already in the store's storage.");
    const zooms = s.out.walk ? (await readWalks().catch(() => null))?.walks[s.out.walk]?.zooms ?? [] : [];
    const z = zooms.find((x) => x.id === shelf);
    const kitNow = await readKit(s.slug);
    const sh = kitNow?.shelves.find((x) => x.id === shelf);
    if (!z && !sh) return fail(400, "That shelf is not marked on the walk. Draw its 4 corners first (editor → «Shelves»).");
    const firstFree = (used: number[], max: number) => { for (let j = 1; j <= max; j++) if (!used.includes(j)) return j; return null; };
    let slot: KitSlot;
    if (level === "shelf") slot = { shelf };
    else if (level === "section") {
      const n = firstFree((sh?.sections ?? []).map((x) => x.i), MAX_SECTIONS);
      if (n === null) return fail(400, `This shelf already has ${MAX_SECTIONS} sections.`);
      slot = { shelf, section: n };
    } else {
      const sec = Number(body.section);
      const secObj = sh?.sections.find((x) => x.i === sec);
      if (!secObj) return fail(400, "Put the section's photo first, then its products.");
      const j = firstFree(secObj.products.map((p) => p.i), MAX_KIT_PRODUCTS);
      if (j === null) return fail(400, `This section already has ${MAX_KIT_PRODUCTS} products.`);
      slot = { shelf, section: sec, product: j };
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (!res || !res.ok) return fail(400, "That photo could not be read from the storage. Try another.");
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > 25 * 1024 * 1024) return fail(400, "That photo is empty or too big.");
    const now = new Date();
    const key = uploadKey(s.slug, "kit" as UploadKind, "from-library.jpg", now);
    await writeMastersBytes(key, bytes, "image/jpeg");
    let refusedWhy = "";
    const kit = await updateKit(s.slug, (k) => {
      const r = putPhoto(k, slot, { key, name: "from-library.jpg", size: bytes.length, at: now.toISOString() }, z?.n);
      if ("error" in r) { refusedWhy = r.error; return k; }
      return r.kit;
    });
    if (refusedWhy) return fail(400, refusedWhy);
    startKit(s.slug);
    return ok({ kit: kit.shelves.find((x) => x.id === shelf) ?? null });
  }
  if (body.action === "upload" && body.kind === "kit") {
    if (who !== "operator") return fail(403, "The operator only.");
    const shelf = String(body.shelf ?? "");
    const section = body.section === undefined || body.section === null ? undefined : Number(body.section);
    const product = body.product === undefined || body.product === null ? undefined : Number(body.product);
    if (!KIT_ID_RE.test(shelf)) return fail(400, "Which shelf? Mark it on the walk first (editor → «Shelves»).");
    const zooms = s.out.walk ? (await readWalks().catch(() => null))?.walks[s.out.walk]?.zooms ?? [] : [];
    const z = zooms.find((x) => x.id === shelf);
    if (!z && !(await readKit(s.slug))?.shelves.some((x) => x.id === shelf)) return fail(400, "That shelf is not marked on the walk. Draw its 4 corners first (editor → «Shelves»).");
    const name = String(body.name ?? "");
    let key = String(body.key ?? "");
    if (body.ask === "start" || !key) {
      const refused = checkKitName(name);
      if (refused) return fail(400, refused);
      key = uploadKey(s.slug, "kit" as UploadKind, name, now);
    } else if (!isUploadKeyOf(s.slug, key) || !key.includes("/uploads/kit/")) return fail(400, "Not this store's upload.");
    const turn = await uploadTurn(key, { ...body, action: String(body.ask ?? "") });
    if (turn) return turn;
    const slot: KitSlot = { shelf, ...(section !== undefined ? { section } : {}), ...(product !== undefined ? { product } : {}) };
    let refusedWhy = "";
    const kit = await updateKit(s.slug, (k) => {
      const r = putPhoto(k, slot, { key, name: name.slice(0, 120), size: Number(body.size) || 0, at: now.toISOString() }, z?.n);
      if ("error" in r) { refusedWhy = r.error; return k; }
      return r.kit;
    });
    if (refusedWhy) return fail(400, refusedWhy);
    startKit(s.slug);
    return ok({ kit: kit.shelves.find((x) => x.id === shelf) ?? null });
  }
  if (body.action === "kit") return ok(await kitForPage(s));
  if (body.action === "kitRun") { if (who !== "operator") return fail(403, "The operator only."); startKit(s.slug); return ok({ started: true }); }
  if (body.action === "kitMatch") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.product ?? ""), web = body.web === null ? null : String(body.web ?? "");
    if (!KIT_ID_RE.test(id) || (web !== null && !web)) return fail(400, "Which product, and which website product (or null for none)?");
    await updateKit(s.slug, (k) => setMatch(k, id, web));
    return ok();
  }
  // The store's website products assigned to a section (owner, 2026-11-16): `webs`, their keys in the order chosen.
  if (body.action === "kitItems") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.section ?? "");
    if (!KIT_ID_RE.test(id) || !Array.isArray(body.webs)) return fail(400, "Which section, and which website products?");
    const c = await readCatalogue(sceneOf(s.slug)).catch(() => null);
    const known = new Set<string>((c?.products ?? []).map((p) => p.web).filter((w): w is string => Boolean(w)));
    const next = await updateKit(s.slug, (k) => setItems(k, id, (body.webs as unknown[]).map(String), known));
    const sec = next.shelves.flatMap((x) => x.sections).find((x) => x.id === id);
    return ok({ items: sec?.items ?? [] });
  }
  // A product photo moved to another section of its shelf (owner, 2026-11-16: "which section IV has which products Vs").
  if (body.action === "kitMove") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.product ?? ""), to = Number(body.section);
    if (!KIT_ID_RE.test(id) || !Number.isInteger(to)) return fail(400, "Which product photo, and to which section?");
    let why = "";
    await updateKit(s.slug, (k) => { const r = moveProduct(k, id, to); if ("error" in r) { why = r.error; return k; } return r.kit; });
    return why ? fail(400, why) : ok();
  }
  // When the tray takes a shelf, and when it leaves it (owner, 2026-11-16): `at` (its start) and/or `end`, the walk's
  // seconds, each null to take it off. A field not sent is left as it is.
  // A shelf's number and names, and a section's names (owner, 2026-11-17: "on store page … allow operator to change the
  // metadata for each shelf / section (name, number ..)"). The shelf's live on the walk (its border), so a cut keeps them.
  if (body.action === "kitShelfMeta") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.shelf ?? "");
    if (!KIT_ID_RE.test(id)) return fail(400, "Which shelf?");
    if (!s.out.walk) return fail(409, "This store has no walk yet.");
    const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 60) : "");
    const n = body.n === null || body.n === "" || body.n === undefined ? undefined : Number(body.n);
    if (n !== undefined && !(Number.isInteger(n) && n >= 1 && n <= 999)) return fail(400, "The number is a whole number from 1 to 999.");
    const walks = await readWalks();
    const w = walks.walks[s.out.walk];
    const z = w?.zooms?.find((x) => x.id === id);
    if (!z) return fail(400, "That shelf is not marked on the walk.");
    if (n !== undefined && w!.zooms!.some((x) => x.id !== id && x.n === n)) return fail(409, `Shelf ${n} is another shelf's number: choose a free one.`);
    const en = clean(body.en), fa = clean(body.fa);
    const name = en || fa ? { en: en || fa, ...(fa ? { fa } : {}) } : undefined;
    const { n: _n, name: _nm, ...rest } = z;
    void _n; void _nm;
    const next = { ...rest, ...(n !== undefined ? { n } : {}), ...(name ? { name } : {}), label: shelfLabel(n, name) };
    const saved = await writeWalks(setZoom(walks, s.out.walk, next), walks);
    if (saved.conflicts.length) return fail(409, `Not saved: ${saved.conflicts.join(" ")}`);
    // The kit keeps the shelf's number too (photo names like shelf-03.jpg place themselves by it).
    await updateKit(s.slug, (k) => ({ ...k, shelves: k.shelves.map((x) => (x.id === id ? { ...x, ...(n !== undefined ? { n } : {}) } : x)) }));
    return ok({ label: next.label });
  }
  if (body.action === "kitSectionMeta") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.section ?? "");
    let why = "";
    await updateKit(s.slug, (k) => { const r = setSectionName(k, id, String(body.en ?? ""), String(body.fa ?? "")); if ("error" in r) { why = r.error; return k; } return r; });
    return why ? fail(400, why) : ok();
  }
  if (body.action === "kitTrayAt") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.shelf ?? "");
    const sec = (v: unknown) => (v === null ? null : Number(v));
    const ok2 = (v: number | null) => v === null || (Number.isFinite(v) && v >= 0 && v < 36000);
    const hasAt = "at" in body, hasEnd = "end" in body;
    const at = hasAt ? sec(body.at) : null, end = hasEnd ? sec(body.end) : null;
    if (!KIT_ID_RE.test(id) || (!hasAt && !hasEnd) || !ok2(at) || !ok2(end)) return fail(400, "Which shelf, and which second of the walk?");
    if (!s.out.walk) return fail(409, "This store has no walk yet.");
    const walks = await readWalks();
    const w = walks.walks[s.out.walk];
    const z = w?.zooms?.find((x) => x.id === id);
    if (!z) return fail(400, "That shelf is not marked on the walk.");
    const startAt = hasAt ? at : z.trayAt ?? null, endAt = hasEnd ? end : z.trayEnd ?? null;
    if (startAt !== null && endAt !== null && endAt <= startAt) return fail(400, "The shelf must end after it starts: play on past its start, then press «ends here».");
    const { trayAt: _old, trayEnd: _oldEnd, ...rest } = z;
    void _old; void _oldEnd;
    const next = { ...rest, ...(startAt !== null ? { trayAt: Math.round(startAt * 100) / 100 } : {}), ...(endAt !== null ? { trayEnd: Math.round(endAt * 100) / 100 } : {}) };
    const saved = await writeWalks(setZoom(walks, s.out.walk, next), walks);
    if (saved.conflicts.length) return fail(409, `Not saved: ${saved.conflicts.join(" ")}`);
    return ok();
  }
  if (body.action === "kitSpeed") {
    // The free walk's starting speed for THIS store (owner, 2026-11-26): null takes the standard 7 fps back.
    if (who !== "operator") return fail(403, "The operator only.");
    if (!s.out.walk) return fail(409, "This store has no walk yet.");
    const raw = body.speed === null || body.speed === undefined ? null : Number(body.speed);
    if (raw !== null && !(Number.isFinite(raw) && raw >= SPEED_MIN && raw <= SPEED_MAX)) return fail(400, `The speed must be on the bar (${SPEED_MIN}…${SPEED_MAX} m/s).`);
    const walks = await readWalks();
    const w = walks.walks[s.out.walk];
    if (!w) return fail(409, "This store's walk is not in the walks list yet.");
    const { speed: _old, ...rest } = w;
    void _old;
    const next = raw === null ? rest : { ...rest, speed: Math.round(raw * 1000) / 1000 };
    const saved = await writeWalks({ ...walks, walks: { ...walks.walks, [s.out.walk]: next } }, walks);
    if (saved.conflicts.length) return fail(409, `Not saved: ${saved.conflicts.join(" ")}`);
    return ok({ speed: raw === null ? null : Math.round(raw * 1000) / 1000 });
  }
  if (body.action === "kitPlace") {
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.section ?? "");
    if (!KIT_ID_RE.test(id)) return fail(400, "Which section?");
    const quad = Array.isArray(body.quad) ? (body.quad as unknown[]).map(Number) : null;
    if (quad && quad.length !== 8) return fail(400, "A section's place is its 4 corners.");
    await updateKit(s.slug, (k) => setPlace(k, id, quad));
    if (!quad) startKit(s.slug);
    return ok();
  }
  if (body.action === "kitRemove") {
    if (who !== "operator") return fail(403, "The operator only.");
    const shelf = String(body.shelf ?? "");
    if (!KIT_ID_RE.test(shelf)) return fail(400, "Which shelf?");
    const slot: KitSlot = { shelf, ...(body.section !== undefined ? { section: Number(body.section) } : {}), ...(body.product !== undefined ? { product: Number(body.product) } : {}) };
    await updateKit(s.slug, (k) => removeFromKit(k ?? emptyKit(s.slug), slot));
    return ok();
  }

  // «Remove all uploads» (2026-12-02, option 2): the store's uploaded source files are deleted from the private
  // masters bucket and taken off the record; the walk and what the crew built stay. Without `apply` it only counts.
  if (body.action === "uploadsClear") {
    if (who !== "operator") return fail(403, "Only the bazaar's operator removes a store's uploads.");
    const files = removable(s.slug, s.files);
    if (body.apply !== true) return ok({ count: files.length, bytes: sizeOf(files), names: files.slice(0, 8).map((u) => u.name) });
    const gone = new Set<string>();
    const failed: string[] = [];
    for (const u of files) {
      try { await deleteMasterObject(u.key); gone.add(u.key); } catch (e) { console.error("[uploads]", s.slug, u.key, e); failed.push(u.name); }
    }
    const at = new Date().toISOString();
    const next = await updateStore(s.slug, (x) => addToThread(
      { ...x, files: filesAfterRemoval(x.files, gone), updatedAt: at },
      { at, from: "crew", text: `Operator removed ${gone.size} uploaded file(s)${failed.length ? `; ${failed.length} could not be removed: ${failed.join(", ")}` : ""}.` },
    ));
    return ok({ removed: gone.size, failed, store: next ? forPage(next) : null });
  }

  if (body.action === "upload") {
    const kind = body.kind as UploadKind;
    if (!KINDS.includes(kind)) return fail(400, "Unknown upload kind.");
    if (kind === "raw" && who !== "operator") return fail(403, "The operator only.");
    if (kind === "video" && who !== "operator") return fail(403, "Only the bazaar's operator uploads the store's video. · ویدیو را اپراتور بارگذاری می‌کند.");
    const name = String(body.name ?? "");
    let key = String(body.key ?? "");
    // A shelf's zoom photos say which shelf they are of (`set`: the shelf chosen on the card, marked on the walk or new): at most 6 a shelf.
    const set = kind === "gigapan" ? String(body.set ?? "") : undefined;
    if (kind === "gigapan") {
      if (!ZOOM_SET_RE.test(set!)) return fail(400, "Which shelf is this photo of? Start from «Add a shelf's photos».");
      const had = setsOf(s.files.gigapan ?? []).find((x) => x.id === set)?.photos ?? [];
      if (body.ask === "start" && had.length >= MAX_ZOOM_PHOTOS && !had.some((p) => p.name === name)) return fail(400, `A shelf takes at most ${MAX_ZOOM_PHOTOS} photos. Remove the shelf's photos to start it again.`);
    }
    if (body.ask === "start" || !key) {
      const refused = checkUploadName(kind, name);
      if (refused) return fail(400, refused);
      key = uploadKey(s.slug, kind, name, now);
    } else if (!isUploadKeyOf(s.slug, key)) return fail(400, "Not this store's upload.");
    const turn = await uploadTurn(key, { ...body, action: String(body.ask ?? "") });
    if (turn) return turn;
    // Completed: recorded, and the crew starts on what it touches.
    let next = await updateStore(s.slug, (x) => addUpload(x, kind, { key, name: name.slice(0, 120), size: Number(body.size) || 0, at: now.toISOString() }, set));
    // DIAGNOSTIC (2026-11-23, the door photo filed as a product photo): every upload notes in the store's thread the kind
    // the server received and where it was filed, so a mis-filed upload shows on the store's page.
    if (next) {
      const filed = kind === "photo" ? "product photos" : kind === "gigapan" ? "shelf photos" : `the «${kind}» slot`;
      next = await updateStore(s.slug, (x) => addToThread(x, { at: now.toISOString(), from: "crew", text: `Upload received: kind «${kind}», «${name.slice(0, 80)}», filed under ${filed}.` })) ?? next;
    }
    // The logo goes straight onto the store's walk (both tours show it at the top left).
    if (kind === "logo" && next) { await prepareLogo(next).catch((e) => console.error("[logo]", s.slug, e)); next = (await readStore(s.slug)) ?? next; }
    // The door photo too (the Placer that did it is retired, 2026-11-16), once the walk is there.
    if (kind === "door" && next?.out.walk) { await prepareDoorPhoto(next).catch((e) => console.error("[door]", s.slug, e)); next = (await readStore(s.slug)) ?? next; }
    kick();
    return ok({ store: next ? forPage(next) : null });
  }

  if (body.action === "music") {
    const type = String(body.type ?? "");
    if (!isWalkAudioType(type)) return fail(400, "Music is an .mp3 or .m4a file.");
    if (!(Number(body.size) > 0 && Number(body.size) <= MAX_WALK_AUDIO_BYTES)) return fail(400, "That file is empty or bigger than 40 MB.");
    if (!s.out.walk) return fail(409, "The walk is not made yet: music can be added once the video is ready.");
    const key = walkAudioKey(sceneOf(s.slug), type, now);
    if (!key) return fail(400, "Music is an .mp3 or .m4a file.");
    return ok({ key, url: await signImagePutUrl(key, type), headers: signImageHeaders(type) });
  }
  if (body.action === "musicDone") {
    const key = String(body.key ?? "");
    if (!isWalkAudioKey(key) || !key.startsWith(`scenes/${sceneOf(s.slug)}/audio/`) || !s.out.walk) return fail(400, "Not this store's music.");
    const slot = body.slot === undefined ? 0 : Number(body.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_TRACKS) return fail(400, `Music 1 to ${MAX_TRACKS}.`);
    // Sound only (embedded cover pictures left out: they crashed Chrome and Edge, 2026-11-06).
    const clean = await soundOnly(key, sceneOf(s.slug)).catch((e) => { console.error("[music]", key, e); return key; });
    const walks = await readWalks();
    const base = walks.walks[s.out.walk] ? walks : { ...walks, walks: { ...walks.walks, [s.out.walk]: { doors: [] } } };
    await writeWalks(setTrack(base, s.out.walk, slot, clean), walks);
    return ok();
  }
  if (body.action === "musicClean") {
    // Operator: every track of the walk rewritten with its sound only (free).
    if (who !== "operator") return fail(403, "The operator only.");
    if (!s.out.walk) return fail(409, "No walk.");
    const walks = await readWalks();
    const tracks = musicOf(walks.walks[s.out.walk]);
    const clean = [] as string[];
    for (const k of tracks) clean.push(await soundOnly(k, sceneOf(s.slug)));
    let w2 = walks;
    clean.forEach((k, i) => { w2 = setTrack(w2, s.out.walk!, i, k); });
    await writeWalks(w2, walks);
    return ok({ before: tracks, after: clean });
  }
  if (body.action === "musicChannels") {
    // Several live channels a shopper may switch between in the Free Tour, one of them the default (owner, 2026-11-17).
    if (!s.out.walk) return fail(409, "No walk.");
    const ids = Array.isArray(body.ids) ? [...new Set((body.ids as unknown[]).map(String))] : [];
    if (!ids.length) return fail(400, "Tick at least one channel.");
    if (ids.length > MAX_RADIOS) return fail(400, `At most ${MAX_RADIOS} channels.`);
    let cat;
    try { cat = await radioCatalogue(); } catch (e) { return fail(502, `Not changed: the music list could not be read (${(e as Error).message}). Try again.`); }
    // A channel's id, or "m:<member>:<id>" for music played continuously (a group or a singer of nikoo.tv's music).
    const list = ids.map((id) => { const m = /^m:(iranmusic|worldmusic):(.+)$/.exec(id); return m ? sourceInCatalogue(cat, "music", m[2], m[1]) : sourceInCatalogue(cat, "channel", id); });
    if (list.some((x) => !x)) return fail(400, "No such music channel or music.");
    const radios = list as NonNullable<(typeof list)[number]>[];
    const def = radios.find((x) => x.id === body.def || (x.kind === "music" && `m:${x.member}:${x.id}` === body.def)) ?? radios[0];
    const walks = await readWalks();
    await writeWalks(setRadios(walks, s.out.walk, radios, def), walks);
    return ok({ def: def.id });
  }

  if (body.action === "musicRadio") {
    // { channel: 4 | null } as before, or { source: { kind: "channel", id } | { kind: "music", member, id } }:
    // any nikoo.tv channel, or a category / group of its Iranian or World Music (owner, 2026-11-13). The choice
    // is looked up in nikoo.tv's own list, so only what it has can be saved, under its own names.
    if (!s.out.walk) return fail(409, "No walk.");
    let radio: Parameters<typeof setRadio>[2] | undefined;
    if (body.source && typeof body.source === "object") {
      const src = body.source as Record<string, unknown>;
      let cat;
      try { cat = await radioCatalogue(); } catch (e) { return fail(502, `Not changed: the music list could not be read (${(e as Error).message}). Try again.`); }
      radio = sourceInCatalogue(cat, src.kind, src.id, src.member) ?? undefined;
      if (!radio) return fail(400, "No such music channel or category.");
    } else radio = body.channel === null ? null : body.channel === 4 ? 4 : undefined;
    if (radio === undefined) return fail(400, "A music channel or category, or null for the store's own tracks.");
    const walks = await readWalks();
    await writeWalks(setRadio(walks, s.out.walk, radio), walks);
    return ok();
  }
  // THE MUSIC SETUP, COPIED OR NEW (owner, 2026-11-23: "let each store music copy the music selections and setup from
  // another store (to save time) or setup a new set of choices"). Only the CHOICES are copied (live channels, World
  // Music, the default): a store's uploaded tracks are its own files and stay as they are.
  if (body.action === "musicSources") {
    if (who !== "operator") return fail(403, "Only the operator copies a music setup from another store.");
    const out: Array<{ slug: string; name: string; choices: number; def: string | null }> = [];
    const walks = await readWalks().catch(() => null);
    for (const e of await readIndex()) {
      if (e.slug === s.slug) continue;
      const other = await readStore(e.slug);
      const w = other?.out.walk ? walks?.walks[other.out.walk] : undefined;
      const list = w ? radiosOf(w) : [];
      const def = radioSourceOf(w?.radio);
      if (!def && !list.length) continue;
      out.push({ slug: e.slug, name: other?.name.en || other?.name.fa || e.slug, choices: list.length || 1, def: def?.en || null });
    }
    return ok({ stores: out });
  }
  if (body.action === "musicCopy") {
    if (who !== "operator") return fail(403, "Only the operator copies a music setup from another store.");
    if (!s.out.walk) return fail(409, "No walk.");
    const from = typeof body.from === "string" ? body.from : "";
    if (!SLUG_RE.test(from) || from === s.slug) return fail(400, "Copy from another store.");
    const other = await readStore(from);
    if (!other?.out.walk) return fail(404, "That store has no walk.");
    const walks = await readWalks();
    const src = walks.walks[other.out.walk];
    const list = radiosOf(src);
    const def = radioSourceOf(src?.radio);
    const fromName = other.name.en || other.name.fa || from;
    if (!def && !list.length) {
      await writeWalks(setRadio(walks, s.out.walk, null), walks);
      return ok({ copied: 0, from: fromName });
    }
    if (list.length > 1) {
      const d = def && list.some((x) => x.id === def.id) ? def : list[0];
      await writeWalks(setRadios(walks, s.out.walk, list, d), walks);
    } else {
      await writeWalks(setRadio(walks, s.out.walk, def ?? list[0] ?? null), walks);
    }
    return ok({ copied: list.length || 1, from: fromName });
  }
  if (body.action === "musicNew") {
    // A new set: no live channels, no World Music, the store's own tracks until the operator or owner picks again.
    if (!s.out.walk) return fail(409, "No walk.");
    const walks = await readWalks();
    await writeWalks(setRadio(walks, s.out.walk, null), walks);
    return ok();
  }
  if (body.action === "musicClear") {
    const slot = Number(body.slot);
    if (!s.out.walk || !Number.isInteger(slot) || slot < 0 || slot >= MAX_TRACKS) return fail(400, `Music 1 to ${MAX_TRACKS}.`);
    const walks = await readWalks();
    if (walks.walks[s.out.walk]) await writeWalks(setTrack(walks, s.out.walk, slot, null), walks);
    return ok();
  }

  // ── The products, as the owner fills them in (owner, 2026-11-01: unit, price, item #, description) ──
  if (body.action === "product" || body.action === "productDrop" || body.action === "productSame") {
    const c = await readCatalogue(sceneOf(s.slug));
    const n = Number(body.n);
    const p = c?.products.find((x) => x.n === n);
    if (!c || !p) return fail(404, "No such product.");
    if (body.action === "product") {
      const next = { ...p };
      if (body.unit !== undefined) {
        if (!UNITS.includes(body.unit as Unit)) return fail(400, "Sold by: piece, set, pack, box, kg, g or lb.");
        next.unit = body.unit as Unit;
      }
      if (body.price !== undefined) {
        if (body.price === null || String(body.price).trim() === "") next.priceCents = null;
        else {
          const cents = readPrice(body.price);
          if (cents === null) return fail(400, `«${String(body.price)}» is not a price (e.g. 12.99).`);
          next.priceCents = cents;
        }
      }
      for (const f of ["sku", "note", "en", "fa"] as const) {
        if (body[f] === undefined) continue;
        const v = String(body[f] ?? "").trim().slice(0, f === "note" ? 600 : f === "sku" ? 40 : 120);
        if (v) next[f] = v;
        else delete next[f];
      }
      if (!next.en && !next.fa && next.by !== "video") return fail(400, "A product needs a name.");
      // What its owner (or the operator) saved by hand is no longer a demo name and price.
      delete next.demo;
      // A product found in the video keeps what the crew saw, to find it again in a new video (never shown).
      if (next.by === "video" && !next.seen && (p.en || p.fa)) next.seen = p.en || p.fa;
      const saved = await writeCatalogue({ ...c, products: c.products.map((x) => (x.n === n ? next : x)) });
      await updateStore(s.slug, (x) => redo(x, ["check"]));
      kick();
      return ok({ product: saved.products.find((x) => x.n === n) ?? next });
    }
    const into = Number(body.into);
    if (body.action === "productSame" && (!c.products.some((x) => x.n === into) || into === n)) return fail(400, "Choose the product it is the same as.");
    await writeCatalogue({ ...c, products: c.products.filter((x) => x.n !== n) });
    if (s.out.walk) {
      const walks = await readWalks();
      const w = walks.walks[s.out.walk];
      if (w?.items?.some((it) => it.n === n)) {
        const items = body.action === "productDrop"
          ? w.items.filter((it) => it.n !== n)
          : w.items.map((it) => (it.n === n ? { ...it, n: into, id: `${it.id}-as-${into}` } : it));
        await writeWalks({ ...walks, walks: { ...walks.walks, [s.out.walk]: { ...w, items } } }, walks);
      }
    }
    await updateStore(s.slug, (x) => redo(x, ["check"]));
    kick();
    return ok();
  }

  if (body.action === "message") {
    const text = String(body.text ?? "").trim();
    if (!text) return fail(400, "Write the message first.");
    const next = await updateStore(s.slug, (x) => addToThread(x, { at: now.toISOString(), from: who, text, open: true }));
    kick();
    return ok({ store: next ? forPage(next) : null });
  }

  if (body.action === "password") {
    const password = String(body.password ?? "").trim();
    if (password.length < MIN_PASSWORD) return fail(400, `At least ${MIN_PASSWORD} characters. · دست‌کم ${MIN_PASSWORD} حرف.`);
    await updateStore(s.slug, (x) => ({ ...x, passwordHash: hashPassword(password), updatedAt: now.toISOString() }));
    return ok();
  }

  if (who !== "operator") return fail(403, "Only the bazaar's operator can do that.");

  if (body.action === "walkProjection") {
    if (!s.out.walk) return fail(409, "The store's walk is not made yet.");
    const raw = body.projection;
    if (raw !== null && raw !== "equirect" && raw !== "eac" && raw !== "flat") {
      return fail(400, "Choose auto detect, 360° video, 360° EAC, or flat video.");
    }
    const projection = raw as Projection | null;
    const walks = await readWalks();
    const walk = walks.walks[s.out.walk];
    if (!walk) return fail(409, "The store's walk settings are not ready yet.");
    if ((walk.projection ?? null) !== projection) {
      await writeWalks(setProjection(walks, s.out.walk, projection), walks);
    }
    return ok();
  }

  if (body.action === "publish") {
    if (!s.out.walk) return fail(409, "The store's walk is not made yet.");
    const next = await publish(s.slug);
    return ok({ store: next ? forPage(next) : null });
  }
  if (body.action === "unpublish") {
    const next = await updateStore(s.slug, (x) => redo({ ...x, live: false }, ["place"]));
    kick();
    return ok({ store: next ? forPage(next) : null });
  }
  if (body.action === "redo") {
    const step = String(body.step ?? "") as StepName;
    if (!STEPS.includes(step)) return fail(400, "Unknown step.");
    // Tagging again a walk whose products were found in it: the Tagger runs this time (re-pins, re-cuts photos).
    const next = await updateStore(s.slug, (x) => {
      // The Lock agent touches only the walk's locks: nothing after it needs doing again.
      const r = redo(x, step === "lock" ? ["lock"] : STEPS.slice(STEPS.indexOf(step)));
      return step === "tag" ? { ...r, out: { ...r.out, found: undefined } } : r;
    });
    kick();
    return ok({ store: next ? forPage(next) : null });
  }
  if (body.action === "doorPhoto") {
    // Operator: the door photo made public and set as the walk's opening photo (free).
    if (who !== "operator") return fail(403, "The operator only.");
    return ok({ image: (await prepareDoorPhoto(s)) ?? null });
  }
  if (body.action === "titlesName") {
    // Operator: the unnamed products take their titles read in full (free; owners' names untouched).
    if (who !== "operator") return fail(403, "The operator only.");
    return ok({ named: await nameFromTitles(s.slug) });
  }
  // DEMO NAMES AND PRICES (owner, 2026-11-10; `lib/stores/demoFill.ts`): every lit product with neither a name nor a
  // price takes a made-up one that fits the store's kind. Without `apply` it only counts. Free; the operator's.
  if (body.action === "demoFill" || body.action === "demoClear") {
    if (who !== "operator") return fail(403, "The operator only.");
    const c = await readCatalogue(sceneOf(s.slug));
    if (!c) return ok({ filled: 0, skipped: 0, lit: 0, demo: 0, kind: "", say: "" });
    if (body.action === "demoClear") {
      const r = demoClear(c.products);
      if (r.cleared) { await writeCatalogue({ ...c, products: r.products }); await updateStore(s.slug, (x) => redo(x, ["check"])); kick(); }
      return ok({ cleared: r.cleared });
    }
    const items = s.out.walk ? (await readWalks().catch(() => null))?.walks[s.out.walk]?.items ?? [] : [];
    // Shown to shoppers: a light on the walk, or a place in the Shelf Tour.
    const lit = new Set<number>(items.filter((it) => it.n && it.pins.length).map((it) => it.n as number));
    for (const clip of (await readTour(s.slug).catch(() => null))?.clips ?? []) for (const n of clip.products) lit.add(n);
    const r = demoFill(c.products, lit, { slug: s.slug, category: s.category, nameEn: s.name.en, nameFa: s.name.fa });
    if (body.apply === true && r.filled) { await writeCatalogue({ ...c, products: r.products }); await updateStore(s.slug, (x) => redo(x, ["check"])); kick(); }
    const sample = r.products.filter((p, i) => p.demo && !c.products[i].demo).slice(0, 4).map((p) => `${p.en || p.fa} · ${formatCents(p.priceCents ?? 0)}`);
    return ok({ filled: r.filled, skipped: r.skipped, lit: lit.size, demo: demoCount(body.apply === true ? r.products : c.products), kind: r.kind, say: r.say, sample, applied: body.apply === true });
  }
  if (body.action === "refreshAll") {
    // Operator: every agent in order (`refreshAll.ts`), in the background. Spends a little, asked on the card.
    if (who !== "operator") return fail(403, "The operator only.");
    return ok({ note: startRefreshAll(s.slug, body.skip) });
  }
  if (body.action === "refreshSkip") {
    // Operator: leave one step out of the run now going (the one being worked on too; `refreshAll.ts`).
    if (who !== "operator") return fail(403, "The operator only.");
    return ok({ note: await skipRefreshStep(s.slug, body.step) });
  }
  // A SHELF'S ZOOM PHOTOS (owner, 2026-11-11; `lib/stores/gigapan.ts`): where each shelf stands; «Stitch now» (free,
  // no AI: the owner's too); a shelf taken away.
  if (body.action === "zooms") return ok(await zoomsForPage(s));
  if (body.action === "zoomLinks") {
    // Operator: a shelf's uploaded photos, each with a private link good for 1 h (to look at photos that did not
    // join). Reads only; nothing changes.
    if (who !== "operator") return fail(403, "The operator only.");
    return ok({ photos: await Promise.all((s.files.gigapan ?? []).map(async (f) => ({ set: f.set, name: f.name, size: f.size, url: await presignGet(f.key, "master", 3600) }))) });
  }
  if (body.action === "zoomStitch") {
    if (!(s.files.gigapan ?? []).length) return fail(400, "No shelf zoom photos uploaded yet.");
    // Stitch what waits, then find each shelf in the walk and border it. `relocate`: look in the walk again.
    void refreshZooms(s.slug, { force: body.force === true, relocate: body.relocate === true }).then((note) => console.log("[zoom]", s.slug, note)).catch((e) => console.error("[zoom]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "zoomCrop") {
    // Operator: the part of a shelf's photo shoppers see (`crop`: x, y, w, h as fractions; null: the whole photo).
    if (who !== "operator") return fail(403, "The operator only.");
    const id = String(body.set ?? "");
    if (!ZOOM_SET_RE.test(id) || !(s.files.gigapan ?? []).some((p) => p.set === id)) return fail(400, "No such shelf.");
    const crop = await setZoomCrop(s.slug, id, body.crop);
    void refreshZooms(s.slug).then((note) => console.log("[zoom]", s.slug, note)).catch((e) => console.error("[zoom]", s.slug, e));
    return ok({ crop, started: true });
  }
  if (body.action === "zoomRemove") {
    const id = String(body.set ?? "");
    if (!ZOOM_SET_RE.test(id)) return fail(400, "No such shelf.");
    const next = await removeZoom(s.slug, id);
    return ok({ store: next ? forPage(next) : null });
  }
  if (body.action === "refreshState") {
    return ok({ run: await readRefresh(s.slug) });
  }
  if (body.action === "shelfTitlesRead") {
    // Operator: read every spine in the shelf photos not read yet (spends from the store's budget). Background.
    if (who !== "operator") return fail(403, "The operator only.");
    void readShelfPhotos(s.slug).then((note) => console.log("[spines]", s.slug, note)).catch((e) => console.error("[spines]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "titlesRead") {
    // Operator: the title reader on up to «limit» products not read yet (spends from the store's budget). Background.
    if (who !== "operator") return fail(403, "The operator only.");
    const limit = Number(body.limit) > 0 ? Math.floor(Number(body.limit)) : undefined;
    void readTitles(s.slug, limit, { escalate: body.escalate === true }).then((note) => console.log("[titles]", s.slug, note)).catch((e) => console.error("[titles]", s.slug, e));
    return ok({ started: true, limit: limit ?? "all" });
  }
  if (body.action === "tourBuild") {
    // Operator: the Shelf tour builder (free: ffmpeg on the sightings already found). Background.
    if (who !== "operator") return fail(403, "The operator only.");
    // The film by shelf and level when the Shelf finder has looked at the shelves; else the camera's-path tour.
    void (async () => {
      const filmed = await buildShelfFilm(s.slug);
      console.log("[tour]", s.slug, filmed);
      if (/^No shelf pictures/.test(filmed)) console.log("[tour]", s.slug, await buildTour(s.slug));
    })().catch((e) => console.error("[tour]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "shelfFind") {
    // Operator, on the owner's yes (it spends from the store's AI budget): the Shelf finder. Background.
    if (who !== "operator") return fail(403, "The operator only.");
    // «mode: "gaps"»: only where the walk saw products no shelf picture holds yet, at most «max» pictures (~$0.07 each).
    const mode = body.mode === "gaps" ? "gaps" : "tour";
    const max = Number(body.max) > 0 ? Math.min(80, Math.floor(Number(body.max))) : undefined;
    void findShelves(s.slug, { mode, max }).then((note) => console.log("[shelf-find]", s.slug, note)).catch((e) => console.error("[shelf-find]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "shelfFindState") {
    const job = await readJob("shelfFind");
    return ok({ working: Boolean(job?.busy && job.key === s.out.walk && Date.now() - Date.parse(job.at) < 3 * 3600_000), note: job?.note ?? "" });
  }
  if (body.action === "tour") {
    const r = await readTour(s.slug);
    const job = await readJob("tour");
    const working = Boolean(job?.busy && job.key === s.out.walk && Date.now() - Date.parse(job.at) < 3 * 3600_000);
    return ok({
      tour: r ? { made: r.made, seconds: r.seconds, shelves: r.clips.length, products: r.items.length, video: r.video, walk: r.walk } : null,
      working, note: working ? job?.note ?? "" : "", page: shelfTourPath(s.slug),
    });
  }
  if (body.action === "shelvesBuild") {
    // Operator: the Shelf Tour by shelf and level (free: ffmpeg on the Shelf finder's boxes). Background.
    if (who !== "operator") return fail(403, "The operator only.");
    void buildShelves(s.slug).then((note) => console.log("[shelves]", s.slug, note)).catch((e) => console.error("[shelves]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "shelves") {
    const m = await readShelves(s.slug);
    const job = await readJob("shelves");
    const working = Boolean(job?.busy && job.key === s.slug && Date.now() - Date.parse(job.at) < 3 * 3600_000);
    return ok({
      shelves: m ? { made: m.made, shelves: m.shelves.length, levels: m.shelves.reduce((x, sh) => x + sh.levels.length, 0) } : null,
      working, note: working ? job?.note ?? "" : "", page: shelfTourPath(s.slug),
    });
  }
  if (body.action === "mapBuild") {
    // Operator: the store map (free: the camera's motion, the sightings, our own code; no AI). Background.
    if (who !== "operator") return fail(403, "The operator only.");
    void buildStoreMap(s.slug).then((note) => console.log("[map]", s.slug, note)).catch((e) => console.error("[map]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "map") {
    // The store map (owner or operator): shelves, products, the camera's path, the tour's order, what to review.
    const m = await readStoreMap(s.slug);
    const job = await readJob("map");
    const working = Boolean(job?.busy && job.key === s.slug && Date.now() - Date.parse(job.at) < 3 * 3600_000);
    return ok({ map: m, working, note: working ? job?.note ?? "" : "" });
  }
  if (body.action === "sightingsDump") {
    // Operator: the store's sightings as kept (read only), for checking the planners.
    if (who !== "operator") return fail(403, "The operator only.");
    const read = async (k: string) => { const t = await readMastersText(k).catch(() => null); return t ? JSON.parse(t) : null; };
    return ok({ shelf: await read(`stores/${s.slug}/shelf-sightings.json`), finder: await read(`stores/${s.slug}/sightings.json`) });
  }
  if (body.action === "rawLinks") {
    // Operator: the store's raw .insv upload(s), each with a private link good for 6 h (the agents' test of
    // the camera's gyro and picture, owner 2026-11-05). Reads only; nothing changes.
    if (who !== "operator") return fail(403, "The operator only.");
    const raw = s.files.raw ?? [];
    // The video upload too (2026-11-16: to read a new upload's size and codec when the Video agent cannot make it).
    const video = s.files.video ? { ...s.files.video, url: await presignGet(s.files.video.key, "master", 6 * 3600) } : null;
    return ok({ raw: await Promise.all(raw.map(async (f) => ({ ...f, url: await presignGet(f.key, "master", 6 * 3600) }))), video });
  }
  if (body.action === "titles") {
    // The titles read so far (owner or operator).
    // …and the titles read off the shelf photos (`shelfTitles.ts`), with how many photos are read.
    const shelf = await readShelfTitles(s.slug);
    const job = await readJob("shelfTitles");
    const reading = Boolean(job?.busy && job.key === s.slug && Date.now() - Date.parse(job.at) < 3 * 3600_000);
    return ok({
      titles: await readTitleList(s.slug),
      shelf: { rows: shelf?.rows ?? [], done: shelf?.done.length ?? 0, photos: (s.files.shelf ?? []).length, updated: shelf?.updated ?? null, reading, note: reading ? job?.note ?? "" : "" },
    });
  }
  if (body.action === "photosRecut") {
    // Operator: the product photos cut again, framed on each product (free, no AI). Runs in the background.
    if (who !== "operator") return fail(403, "The operator only.");
    await queuePhotos([s.slug]);
    return ok({ started: true });
  }
  if (body.action === "photos") {
    // The Photo improver on this store (owner or operator).
    return ok({ photos: await storePhotosState(s.slug) });
  }
  if (body.action === "routePlan") {
    // Operator: the Route optimizer plans this store's walk (free, nothing cut; the proposal and its preview are kept).
    if (who !== "operator") return fail(403, "The operator only.");
    void planStoreRoute(s.slug).then((note) => console.log("[route]", s.slug, note)).catch((e) => console.error("[route]", s.slug, e));
    return ok({ started: true });
  }
  if (body.action === "route") {
    const r = await readRoute(s.slug);
    const job = await readJob("route");
    // Working only while the planner is heard from: it writes its state as it goes (every 5 preview
    // slices), so a state 45 minutes old is a plan a restart cut off (resumed at server start, `resumeRoute`).
    const working = Boolean(job?.busy && job.key === s.out.walk && Date.now() - Date.parse(job.at) < 45 * 60_000);
    // ⚠️ APPLIED (owner, 2026-11-05: "why after 20 hours still … says waiting for me"): once the walk is cut to
    // this proposal, nothing waits for the owner. Known by the walk's cut record matching the proposal's parts.
    let applied = false, cutting = false;
    if (r && r.walk === s.out.walk) {
      const done = await cutParts(r.walk).catch(() => []);
      applied = done.length === r.parts.length && done.every((p, i) => Math.abs(p.from - r.parts[i].from) < 0.05 && Math.abs(p.to - r.parts[i].to) < 0.05);
      const cj = cutJob(r.walk);
      cutting = Boolean(cj && cj.state !== "done" && cj.state !== "failed");
    }
    return ok({
      route: r && r.walk === s.out.walk ? { ...r, applied, cutting, previewUrl: r.preview ? mediaPath(r.preview) : null } : null,
      working, note: working ? job?.note ?? "" : "",
    });
  }
  if (body.action === "tidy") {
    // Operator, on the owner's yes (it spends from the store's AI budget, at most $2): the Tidy agent. Background.
    if (who !== "operator") return fail(403, "The operator only.");
    const why = await startTidy(s.slug);
    return why ? fail(409, why) : ok({ started: true });
  }
  if (body.action === "tidyState") {
    return ok(await tidyForPage(s.slug, s.out.walk));
  }
  if (body.action === "tidyDrop") {
    // The owner sees the Tidy agent's result; changing it is the operator's (owner, 2026-11-06).
    if (who !== "operator") return fail(403, "The operator only.");
    if (typeof body.id !== "string" || !body.id) return fail(400, "Which cover?");
    return ok({ note: await dropCover(s.slug, body.id) });
  }
  if (body.action === "tidyProduct") {
    if (who !== "operator") return fail(403, "The operator only.");
    const n = Number(body.n);
    if (typeof body.id !== "string" || !body.id || !Number.isInteger(n) || n < 1) return fail(400, "Which cover, and which product number?");
    return ok({ note: await coverProduct(s.slug, body.id, n) });
  }
  if (body.action === "routeApply") {
    // Operator, on the owner's yes: the proposal is cut (the walk editor's cut: lights and doors move, the original kept).
    if (who !== "operator") return fail(403, "The operator only.");
    const r = await readRoute(s.slug);
    if (!r || r.walk !== s.out.walk) return fail(409, "No route proposal for this walk: plan it first.");
    return ok({ job: startCutJob(r.walk, r.parts) });
  }
  return fail(400, "Unknown action.");
}

export async function PUT(req: NextRequest, { params }: { params: { slug: string } }) {
  const o = await open(req, params.slug);
  if ("error" in o) return o.error;
  const q = req.nextUrl.searchParams;
  const key = q.get("key") || "";
  if (!isUploadKeyOf(o.s.slug, key)) return fail(400, "Not this store's upload.");
  if ((key.includes("/uploads/video/") || key.includes("/uploads/raw/")) && o.who !== "operator") return fail(403, "Only the operator uploads the video.");
  const n = Number(q.get("partNumber"));
  if (!Number.isInteger(n) || n < 1 || n > 10_000) return fail(400, "Part number 1–10000.");
  try {
    return await relayPart(key, q.get("uploadId") || "", n, new Uint8Array(await req.arrayBuffer()));
  } catch (e) {
    return fail(500, `R2 refused the part: ${(e as Error).message}`);
  }
}
