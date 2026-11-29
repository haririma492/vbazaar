"use client";

/**
 * `/stores/<slug>` — ONE STORE'S OWN PAGE (owner, 2026-10-30: "each store
 * will have a clear, very straightforward URL address, so the store owner can
 * examine, make comments, and also upload … the store page will be a
 * self-sufficient thing").
 *
 * Opened with the store's password (the owner) or the admin token (the
 * operator, already in this browser from /operator). On it: what the crew is
 * doing, the report, the walk to look at, the uploads (the video for the
 * operator only), the store's details, music for the walk, the message box
 * to the crew, and for the operator «Publish».
 *
 * The owner sees two things only (owner, 2026-11-02: "Owners's view is for
 * two things only: 1) list of product photos … price and name to be added
 * 2) مشخصات فروشگاه"): the store's details and the products. Everything else
 * — walk link, Publish, the crew, the report, messages, uploads, music, the
 * password — is the operator's; the operator can look at the page as the
 * owner sees it («View as the store owner»).
 */

import GooglePhotosCard from "./GooglePhotosCard";
import WebsitePhotosStrip from "./WebsitePhotosStrip";
import PhotoLibrary from "./PhotoLibrary";
import { useCallback, useEffect, useState } from "react";
import { ACTIVE_STEPS, BUDGET_CENTS, STEPS, STEP_SAY, isBookStore, type StoreRecord } from "@/lib/stores/store";
import type { Product } from "@/lib/splats/catalogue";
import { formatCents } from "@/lib/splats/catalogue";
import { getJson, postJson, uploadInParts } from "./upload";
import { UPLOAD_CARDS } from "./Intake";
import Products from "./Products";
import RouteCard from "./RouteCard";
import TourCard from "./TourCard";
import MapCard from "./MapCard";
import TitlesCard from "./TitlesCard";
import KitCard from "./KitCard";
import DemoCard from "./DemoCard";
import TidyCard from "./TidyCard";
import WalkFrame from "./WalkFrame";
import InstagramCard from "./InstagramCard";
import MusicCard, { type Track } from "./MusicCard";
import type { Walk } from "@/lib/splats/walks";
import type { RadioSource } from "@/lib/radio";
import { Bi, Card, FIELD, FilePick, KEY, QUIET, Said, Steps, Thread, type StepView } from "./ui";

type Page = {
  who: "owner" | "operator";
  store: Omit<StoreRecord, "passwordHash">;
  status: { en: string; fa: string; tone: string };
  products: Product[];
  walkUrl: string | null;
  smoothWalk?: { ready: boolean; busy: boolean; note: string | null } | null;
  walkProjection: Walk["projection"] | null;
  editUrl?: string | null;
  music?: Track[];
  radio?: RadioSource | null;
  radios?: RadioSource[];
};

const TONE: Record<string, string> = { work: "text-amber-200", you: "text-rose-200", ready: "text-emerald-200", live: "text-emerald-300" };

function SignIn({ slug, done }: { slug: string; done: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card className="mx-auto mt-10 max-w-sm">
      <form onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        try {
          await postJson(`/api/stores/${slug}/login`, { password: pw });
          done();
        } catch (x) {
          setErr((x as Error).message);
        } finally {
          setBusy(false);
        }
      }}>
        <Bi fa="رمز فروشگاه" en="The store's password" className="text-[18px] font-bold text-amber-100" />
        <input type="password" autoFocus autoComplete="current-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} className={`${FIELD} mt-3`} />
        <Said text={err} />
        <button type="submit" disabled={busy || !pw.trim()} className={`${KEY} mt-3 w-full`}>ورود · Sign in</button>
      </form>
    </Card>
  );
}

const DETAILS: Array<{ field: string; fa: string; en: string; get: (s: Page["store"]) => string }> = [
  { field: "nameEn", fa: "نام (انگلیسی)", en: "Name (English)", get: (s) => s.name.en },
  { field: "nameFa", fa: "نام (فارسی)", en: "Name (Farsi)", get: (s) => s.name.fa },
  { field: "category", fa: "نوع فروشگاه", en: "Kind of store", get: (s) => s.category },
  { field: "contact", fa: "فرد تماس", en: "Contact person", get: (s) => s.contact },
  { field: "phone", fa: "تلفن", en: "Phone", get: (s) => s.phone },
  { field: "email", fa: "ایمیل", en: "Email", get: (s) => s.email },
  { field: "address", fa: "نشانی", en: "Address", get: (s) => s.address },
  { field: "hours", fa: "ساعت کار", en: "Opening hours", get: (s) => s.hours },
  { field: "website", fa: "وبسایت", en: "Website", get: (s) => s.website ?? "" },
];

function Details({ page, save }: { page: Page; save: (edits: Record<string, string>) => Promise<void> }) {
  const [edit, setEdit] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div>
      <Bi fa="مشخصات فروشگاه" en="The store's details" className="text-[15px] font-bold text-amber-100" />
      <dl className="mt-3 space-y-2">
        {DETAILS.map((d) => (
          <div key={d.field} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <dt className="w-36 shrink-0 text-[12px] text-white/50">{d.fa} · {d.en}</dt>
            {edit === d.field ? (
              <dd className="flex min-w-0 flex-1 flex-wrap gap-2">
                <input autoFocus dir="auto" value={value} onChange={(e) => setValue(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
                <button type="button" className={KEY} onClick={async () => {
                  try { await save({ [d.field]: value }); setEdit(null); setSaid({ ok: true, text: "✓ Saved · ذخیره شد" }); }
                  catch (e) { setSaid({ ok: false, text: (e as Error).message }); }
                }}>ذخیره · Save</button>
                <button type="button" className={QUIET} onClick={() => setEdit(null)}>انصراف · Cancel</button>
              </dd>
            ) : (
              <dd className="flex min-w-0 flex-1 items-baseline gap-2">
                <span dir="auto" className="min-w-0 break-words text-[14px]">{d.get(page.store) || "—"}</span>
                <button type="button" className="text-[12px] text-amber-200/80 underline" onClick={() => { setEdit(d.field); setValue(d.get(page.store)); setSaid(null); }}>تغییر · change</button>
              </dd>
            )}
          </div>
        ))}
      </dl>
      {said && <Said ok={said.ok} text={said.text} />}
    </div>
  );
}

export default function StorePage({ slug }: { slug: string }) {
  const [page, setPage] = useState<Page | null>(null);
  const [state, setState] = useState<"loading" | "out" | "in" | "missing" | "error">("loading");
  const [err, setErr] = useState<string | null>(null);
  /** The operator looking at the page as the store's owner sees it. */
  const [asOwner, setAsOwner] = useState(false);
  const [savingFormat, setSavingFormat] = useState(false);
  const [formatError, setFormatError] = useState<string | null>(null);
  const api = `/api/stores/${slug}`;
  const agentRows = useAgentRows(api);

  const load = useCallback(async () => {
    try {
      setPage(await getJson<Page>(api));
      setState("in");
      setErr(null);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401) setState("out");
      else if (status === 404) setState("missing");
      else {
        setErr((e as Error).message);
        // A first load that failed says why; a later one keeps the page and shows the error on it.
        setState((was) => (was === "loading" ? "error" : was));
      }
    }
  }, [api]);

  useEffect(() => { void load(); }, [load]);
  // While the crew works, the page follows it.
  useEffect(() => {
    if (state !== "in") return;
    const id = setInterval(() => void load(), 8000);
    return () => clearInterval(id);
  }, [state, load]);

  if (state === "loading") return <p className="p-6 text-center text-white/50">…</p>;
  if (state === "error") return <Card className="mt-10"><Bi fa="صفحه باز نشد." en="The page could not be opened." /><Said text={err} /></Card>;
  if (state === "missing") return <Card className="mt-10"><Bi fa="فروشگاهی با این نشانی نیست." en="There is no store at this address." /></Card>;
  if (state === "out") return <SignIn slug={slug} done={() => void load()} />;
  if (!page) return <Said text={err} />;

  const s = page.store;
  const op = page.who === "operator" && !asOwner;
  const act = async (body: object) => {
    await postJson(api, body);
    await load();
  };
  return (
    <div className="space-y-4">
      <header>
        <h1 className="sk-font text-2xl font-bold text-amber-200">{s.name.fa || s.name.en}</h1>
        <p dir="ltr" className="text-left text-[14px] text-white/60">{s.name.en} · vbazaar.app/stores/{s.slug}</p>
        <p className={`mt-2 text-[15px] font-bold ${TONE[page.status.tone] ?? ""}`}>{page.status.fa} · {page.status.en}</p>
        {err && <Said text={err} />}
        {page.who === "operator" && (
          <button type="button" className={`${QUIET} mt-2`} onClick={() => setAsOwner(!asOwner)}>
            {asOwner ? "Back to the operator's view" : "View as the store owner · نمای صاحب فروشگاه"}
          </button>
        )}
      </header>

      {op && page.walkUrl && (
        <Card>
          <label htmlFor="walk-format" className="block text-[16px] font-bold">
            <Bi fa="نوع ویدیوی تور آزاد" en="Free Tour video format" />
          </label>
          <select
            id="walk-format"
            dir="ltr"
            className={`${FIELD} mt-2`}
            value={page.walkProjection ?? "auto"}
            disabled={savingFormat}
            onChange={async (event) => {
              const projection = event.target.value;
              setSavingFormat(true);
              setFormatError(null);
              try {
                await act({ action: "walkProjection", projection: projection === "auto" ? null : projection });
              } catch (error) {
                setFormatError((error as Error).message);
              } finally {
                setSavingFormat(false);
              }
            }}
          >
            <option value="auto">Auto detect · تشخیص خودکار</option>
            <option value="equirect">360° video (equirectangular) · ویدیوی ۳۶۰ درجه</option>
            <option value="eac">360° video (EAC)</option>
            <option value="flat">Flat video · ویدیوی معمولی</option>
          </select>
          <a href={page.walkUrl} target="_blank" rel="noreferrer" className={`${KEY} mt-3 inline-flex items-center`}>
            باز کردن تور آزاد · PlayCanvas Free Tour ↗
          </a>
          {page.smoothWalk && (
            <div className="mt-3">
              <button
                type="button"
                className={QUIET}
                disabled={savingFormat || page.smoothWalk.busy || page.smoothWalk.ready}
                onClick={async () => {
                  setSavingFormat(true);
                  setFormatError(null);
                  try { await act({ action: "smoothWalk" }); }
                  catch (error) { setFormatError((error as Error).message); }
                  finally { setSavingFormat(false); }
                }}
              >
                {page.smoothWalk.ready ? "Smooth Free Tour ready" : page.smoothWalk.busy ? "Generating smooth Free Tour…" : "Generate smooth Free Tour"}
              </button>
              {page.smoothWalk.note && <p className="mt-1 text-sm text-white/70">{page.smoothWalk.note}</p>}
            </div>
          )}
          {formatError && <Said text={formatError} />}
        </Card>
      )}
      {!op && page.walkUrl && <WalkFrame url={page.walkUrl} />}

      <Card><Details page={page} save={async (edits) => { await act({ action: "edit", edits }); }} /></Card>
      {/* The shelves (III), their sections (IV) and products (V): near the top, the operator's main work now (owner, 2026-11-16). */}
      <KitCard api={api} operator={op} editUrl={page.editUrl ?? null} />

      {op && <Card>
        <div className="flex flex-wrap items-center gap-2">
          {!page.walkUrl && <p className="text-[13px] text-white/55">The walk appears here once the Video agent has made it. · پس از آماده شدن ویدیو</p>}
          {op && page.editUrl && <a href={page.editUrl} target="_blank" rel="noreferrer" className={QUIET + " inline-flex items-center"}>Edit tags by hand ↗</a>}
          {op && !s.live && page.walkUrl && (
            <button type="button" className={KEY} onClick={() => void act({ action: "publish" })}>انتشار در بازار · Publish</button>
          )}
          {op && s.live && <button type="button" className={QUIET} onClick={() => void act({ action: "unpublish" })}>برداشتن از بازار · Unpublish</button>}
        </div>
        {page.walkUrl && (
          <label dir="ltr" className="mt-3 flex cursor-pointer items-center gap-2 text-left text-[13px] text-white/80">
            <input type="checkbox" className="h-5 w-5" checked={s.onTours === true} onChange={(e) => void act({ action: "toursShow", on: e.target.checked })} />
            <span>Show on the stores&apos; list (<a className="underline" href="/walk" target="_blank" rel="noreferrer">vbazaar.app/walk</a>){s.onTours === true || s.live ? <> · its address: <b>vbazaar.app/walk/{s.slug}</b></> : null}</span>
          </label>
        )}
        {op && (
          // «Send a text to store» (owner, 2026-11-17): shoppers' texts go to the owner's number until this is on.
          <label dir="ltr" className="mt-3 flex cursor-pointer items-center gap-2 text-left text-[13px] text-white/80">
            <input type="checkbox" className="h-5 w-5" checked={s.texting === true} onChange={(e) => void act({ action: "textingSet", on: e.target.checked })} />
            <span>💬 Shoppers&apos; texts go to the store&apos;s own phone{s.phone ? <> (<b>{s.phone}</b>)</> : null}. Off: they go to the bazaar owner&apos;s number. · پیامک خریداران به تلفن فروشگاه</span>
          </label>
        )}
        <p dir="ltr" className="mt-3 text-left text-[12px] text-white/45">AI spent on this store: ${(s.spentCents / 100).toFixed(2)} of ${(BUDGET_CENTS / 100).toFixed(2)}</p>
      </Card>}

      {op && (
        <Card>
          <Bi fa="کاوشگر وبسایت" en="Website Explorer" className="text-[16px] font-bold" />
          <p className="mt-1 text-[13px] text-white/60">Products, prices, descriptions and photos read from the store&apos;s own website.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`/stores/${slug}/website`} className={`${QUIET} inline-flex items-center`}>Open · باز کردن</a>
            <a href={`/stores/${slug}/website`} className={`${KEY} inline-flex items-center`}>All website photos · همهٔ عکس‌های وبسایت</a>
          </div>
          <p className="mt-2 text-[12px] text-white/45">Every photo the website has, before you add it to a shelf or after. The shelf picker is below under «Shelf photos for shopping».</p>
          <WebsitePhotosStrip slug={slug} />
        </Card>
      )}
      {op && <GooglePhotosCard slug={slug} />}
      {op && <PhotoLibrary slug={slug} />}
      {page.walkUrl && <InstagramCard api={api} name={page.store.name.en || page.store.name.fa} />}
      {/* «Refresh all agents» is off the page (owner, 2026-11-16: after the pastry redesign "number of these steps are
          obsolete"): its steps served the green lights and the filmed Shelf Tour. `RefreshAllCard.tsx` stays, unused. */}
      {op && page.walkUrl && page.products.length > 0 && <DemoCard api={api} onChange={load} />}

      {op && <Card>
        <Bi fa="کار تیم ساخت" en="What the crew is doing" className="mb-3 text-[15px] font-bold text-amber-100" />
        {/* Only the steps the crew still runs (owner, 2026-11-16: the Photo matcher, Tagger, Placer, Checker and Photo
            improver are obsolete); the product list only when a merchant's sheet was uploaded. */}
        <Steps steps={[...ACTIVE_STEPS.filter((n) => n !== "catalogue" || s.files.sheet).map((n) => [n, s.steps[n]] as [string, StepView]), ...agentRows.filter(([k]) => k !== "photosImprover")]} say={{ ...STEP_SAY, ...AGENT_SAY }} />
        {op && (
          <div className="mt-3 flex flex-wrap gap-2">
            {ACTIVE_STEPS.filter((n) => s.steps[n].state === "failed" || s.steps[n].state === "needs-you" || s.steps[n].state === "done").slice(0, 6).map((n) => (
              <button key={n} type="button" className="text-[12px] text-amber-200/80 underline" onClick={() => void act({ action: "redo", step: n })}>Run «{n}» again</button>
            ))}
          </div>
        )}
      </Card>}

      {op && <Card>
        <Thread
          entries={s.thread}
          hint={op ? "e.g. «price of #112 is $8.99» · «cut 1:20 to 1:45 out» · «tag on saffron is on the wrong jar»" : "مثلاً: «قیمت شماره ۱۱۲ را ۸٫۹۹ دلار کنید» · «price of #112 is $8.99»"}
          send={async (text) => { await act({ action: "message", text }); }}
        />
      </Card>}

      {op && s.report && (
        <Card>
          <Bi fa="گزارش" en={`The report — ${new Date(s.report.at).toLocaleString()}`} className="text-[15px] font-bold text-amber-100" />
          <ul dir="ltr" className="mt-3 space-y-1 text-left text-[14px]">
            <li>{s.report.products} products · {s.report.tagged} price tags pinned · {s.report.photosMatched} photos joined</li>
            {s.report.photosUnmatched.length > 0 && <li className="text-rose-200">Photos not placed: {s.report.photosUnmatched.join(", ")}</li>}
            {s.report.problems.map((p, i) => <li key={i} className="text-amber-200">• {p}</li>)}
          </ul>
        </Card>
      )}

      {op && <Card className="space-y-6">
        {UPLOAD_CARDS.filter((c) => op || c.kind !== "video").map((c) => (
          <FilePick
            key={c.kind}
            fa={c.fa} en={c.en} hint={c.hint} accept={c.accept} multiple={"multiple" in c && c.multiple}
            paste={"paste" in c && c.paste}
            current={c.kind === "photo" ? (s.files.photos.length ? `${s.files.photos.length} photos` : null) : s.files[c.kind as "video" | "sheet" | "door" | "logo"]?.name ?? null}
            send={async (file, onProgress) => { await uploadInParts(api, { action: "upload", kind: c.kind }, file, onProgress); await load(); }}
          />
        ))}
        {page.walkUrl && (
          <MusicCard api={api} tracks={page.music ?? []} radio={page.radio ?? null} radios={page.radios ?? []} reload={load} operator={page.who === "operator"} />
        )}
      </Card>}

      {/* The Photo improver's card is off the page (retired, owner 2026-11-16). `PhotosCard.tsx` stays, unused. */}
      {/* A shelf's three phone photos, stitched: shoppers zoom in until the labels can be read (owner, 2026-11-11). */}
      {page.walkUrl && <RouteCard api={api} operator={page.who === "operator"} />}
      {page.walkUrl && <TourCard api={api} operator={page.who === "operator"} />}
      {page.walkUrl && <MapCard api={api} operator={page.who === "operator"} />}
      {page.products.length > 0 && <TitlesCard api={api} operator={page.who === "operator"} products={page.products.length} spentCents={page.store.spentCents} budgetCents={BUDGET_CENTS} book={isBookStore(page.store.category)} />}

      {/* The Tidy agent and the objects it removed, at the end of the page (owner, 2026-11-06). */}
      {page.walkUrl && <TidyCard api={api} operator={op} products={page.products} spentCents={page.store.spentCents} budgetCents={BUDGET_CENTS} />}

      {op && <Card><ChangePassword api={api} /></Card>}
      {page.who === "owner" && <button type="button" className={QUIET} onClick={async () => { await fetch(`${api}/login`, { method: "DELETE" }); setState("out"); }}>خروج · Sign out</button>}

      {/* The product list, long, at the very end: everything else is seen first (owner, 2026-11-06). */}
      {page.products.length > 0 && <Products api={api} products={page.products} reload={load} book={isBookStore(page.store.category)} />}
    </div>
  );
}

function ChangePassword({ api }: { api: string }) {
  const [pw, setPw] = useState("");
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      try { await postJson(api, { action: "password", password: pw }); setPw(""); setSaid({ ok: true, text: "✓ The new password is set · رمز جدید ذخیره شد" }); }
      catch (x) { setSaid({ ok: false, text: (x as Error).message }); }
    }}>
      <Bi fa="رمز جدید" en="A new password for the store" className="text-[14px] font-bold" />
      <div className="mt-2 flex gap-2">
        <input dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
        <button type="submit" disabled={pw.trim().length < 6} className={QUIET}>ذخیره · Save</button>
      </div>
      {said && <Said ok={said.ok} text={said.text} />}
    </form>
  );
}

/**
 * THE TWO AGENTS THAT WORK AFTER THE CREW, IN THE CREW'S LIST (owner, 2026-11-04:
 * "let me see these two new agents in /stores/saraye-bamdad"): 8, the Photo
 * improver (by itself, for every store); 9, the Route optimizer (it plans; the
 * cut waits for the owner's yes, so a plan ready reads «needs you»).
 */
const AGENT_SAY: Record<string, { en: string; fa: string }> = {
  photosImprover: { en: "Photo improver — each product's photo at the moment the finder saw it, at its sharpest", fa: "بهبود عکس محصولات" },
  routeOptimizer: { en: "Route optimizer — a smooth forward walk, no back and forth", fa: "مسیر بهینه" },
  shelfTour: { en: "Shelf Tour builder — the camera on each shelf in turn, tap to add to basket", fa: "گشت قفسه‌به‌قفسه" },
};
function useAgentRows(api: string): Array<[string, StepView]> {
  const [rows, setRows] = useState<Array<[string, StepView]>>([]);
  useEffect(() => {
    let gone = false;
    const load = async () => {
      try {
        const [ph, rt, tr] = await Promise.all([
          postJson<{ photos: { state: string; done: number; total: number; at: string | null } }>(api, { action: "photos" }),
          postJson<{ route: { kept: number; seconds: number; parts: unknown[]; joins: Array<{ smooth: boolean }>; lost: number[]; made: string; applied?: boolean; cutting?: boolean } | null; working: boolean; note: string }>(api, { action: "route" }),
          postJson<{ tour: { made: string; seconds: number; shelves: number; products: number } | null; working: boolean; note: string }>(api, { action: "tour" }),
        ]);
        const p = ph.photos, r = rt.route;
        const mm = (x: number) => `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, "0")}`;
        const photo: StepView = {
          state: p.state === "working" ? "working" : p.state === "waiting" ? "todo" : p.total && p.done >= p.total ? "done" : "todo",
          tries: 0, at: p.at,
          note: `${p.done} of ${p.total} photos made, each where the finder saw it.${p.state === "working" ? " Working now, about 40 s a product." : p.state === "waiting" ? " Waiting its turn." : p.done < p.total ? " Runs by itself; «Run it now» below to start it." : ""}`,
        };
        const route: StepView = rt.working
          ? { state: "working", tries: 0, at: null, note: `Planning: ${rt.note || "…"}` }
          : r?.cutting
            ? { state: "working", tries: 0, at: null, note: "Cutting the walk to the route you approved; the lights and doors move with it." }
          : r?.applied
            ? { state: "done", tries: 0, at: r.made, note: `Done: the walk is cut to the route you approved — ${mm(r.kept)} of ${mm(r.seconds)}, every product still shown. Nothing waits for you. The original is kept («Put the original back» in the walk editor).` }
          : r
            ? { state: "needs-you", tries: 0, at: r.made, note: `Planned: keeps ${mm(r.kept)} of ${mm(r.seconds)} in ${r.parts.length} parts, ${r.lost.length ? `${r.lost.length} products would be lost` : "every product still shown"}; ${r.joins.filter((j) => j.smooth).length} seamless joins, ${r.joins.filter((j) => !j.smooth).length} with a short dip. Watch the preview below («Route optimizer»), then say yes to cut — or plan again.` }
            : { state: "todo", tries: 0, at: null, note: "Not planned yet: «Plan the route» below." };
        const t = tr.tour;
        const tour: StepView = tr.working
          ? { state: "working", tries: 0, at: null, note: `Building: ${tr.note || "…"}` }
          : t ? { state: "done", tries: 0, at: t.made, note: `Made: ${t.shelves} shelves, ${mm(t.seconds)}, ${t.products} products lit. Watch it below («Shelf Tour»).` }
            : { state: "todo", tries: 0, at: null, note: "Not built yet: «Build the Shelf Tour» below." };
        if (!gone) setRows([["photosImprover", photo], ["routeOptimizer", route], ["shelfTour", tour]]);
      } catch { /* the list shows the crew alone */ }
    };
    void load();
    const id = setInterval(load, 15000);
    return () => { gone = true; clearInterval(id); };
  }, [api]);
  return rows;
}
