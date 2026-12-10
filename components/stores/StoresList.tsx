"use client";

/** `/stores` — the operator's list: every store, what the crew is doing with it, and the way to a new one and to the bazaar's areas. */

import { useEffect, useState } from "react";
import { STEPS } from "@/lib/stores/store";
import { getJson } from "./upload";
import { Bi, Card, KEY, QUIET, Said } from "./ui";
import { stayOf, type OwnerSession } from "@/lib/stores/ownerVisitsRules";

/** «Thu 6 Nov, 14:05» — when a visit began, on the operator's clock. */
const when = (at: string) => new Date(at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * ONE LINE PER VISIT, WITH ITS STAY (owner, 2026-11-06: "create one record per visit and indicate the stay on the
 * site on each instance"). Newest first; the stay is to the minute (the page is seen every 8 s, stored once a minute).
 */
function Visits({ sessions }: { sessions: OwnerSession[] }) {
  if (!sessions.length) return null;
  return (
    <details className="mt-1 px-4 pb-3 text-[12px]" dir="ltr">
      <summary className="cursor-pointer text-left text-sky-200/80">Visits by the owner ({sessions.length}) · بازدیدها</summary>
      <table className="mt-1 w-full text-left text-white/75">
        <thead className="text-white/45"><tr><th className="py-0.5 pr-3 font-normal">Came</th><th className="py-0.5 pr-3 font-normal">Stayed</th><th className="py-0.5 font-normal">Signed in</th></tr></thead>
        <tbody>
          {sessions.map((v) => (
            <tr key={v.start} className="border-t border-white/5">
              <td className="py-0.5 pr-3">{when(v.start)}</td>
              <td className="py-0.5 pr-3">{stayOf(v)}</td>
              <td className="py-0.5">{v.login ? "with the password" : "already signed in"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

type Row = { slug: string; name: { en: string; fa: string }; status: { en: string; fa: string; tone: string }; live: boolean; spot: string | null; spent: number; steps: Record<string, { state: string }>; owner?: Owner };
type Owner = { logins: number; visits: number; lastLogin: string | null; lastVisit: string | null; sessions?: OwnerSession[] };

/** "3 h ago" — when the owner was last here. */
function ago(at: string | null): string {
  if (!at) return "never";
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

const TONE: Record<string, string> = { work: "text-amber-200", you: "text-rose-200", ready: "text-emerald-200", live: "text-emerald-300" };

export default function StoresList() {
  const [applications, setApplications] = useState<Array<{ id: string; nameEn: string; nameFa: string; category: string; contact: string; phone: string; email: string; address: string; hours: string; website: string; createdAt: string }>>([]);
  const [applicationError, setApplicationError] = useState<string | null>(null);
  useEffect(() => {
    const load = () => getJson<{ applications: typeof applications }>("/api/iphone/register").then(o => { setApplications(o.applications); setApplicationError(null); }).catch(e => setApplicationError((e as Error).message));
    void load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const load = () => getJson<{ stores: Row[] }>("/api/stores").then((o) => { setRows(o.stores); setErr(null); }).catch((e) => setErr((e as Error).message));
    void load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sk-font text-2xl font-bold text-amber-200">فروشگاه‌های بازار</h1>
          <p dir="ltr" className="text-left text-[13px] text-white/50">The bazaar's stores — the Store Builder crew</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/stores/areas" className={`${QUIET} inline-flex items-center`}>بیرون، لابی، راهرو · Areas</a>
          <a href="/stores/new" className={`${KEY} inline-flex items-center`}>+ فروشگاه تازه · New store</a>
        </div>
      </header>
      <Said text={err} />
      <Card>
        <Bi fa="درخواست‌های ثبت فروشگاه" en={`New store applications (${applications.length})`} className="text-[16px] font-bold text-amber-100" />
        <Said text={applicationError} />
        {applications.map(a => <div key={a.id} dir="ltr" className="mt-3 border-t border-white/10 pt-3 text-left text-[13px]">
          <p className="font-bold">{a.nameEn} · {a.nameFa}</p>
          <p>{a.category} · {a.contact}</p><p>{a.phone} · {a.email}</p>
          <p>{a.address} · {a.hours}</p><p>{a.website}</p><p>{when(a.createdAt)}</p>
          <a href="/stores/new" className="text-amber-200 underline">Verify and create store using existing onboarding</a>
        </div>)}
      </Card>
      {/* How the owners use their pages (owner, 2026-11-06: "count store owners using their password and visiting
          their page"). A visit is a sitting: the page is open, then 30 min with nothing. The operator is never counted. */}
      {rows && rows.length > 0 && (() => {
        const o = rows.map((r) => r.owner);
        const logins = o.reduce((a, x) => a + (x?.logins ?? 0), 0), visits = o.reduce((a, x) => a + (x?.visits ?? 0), 0);
        const came = o.filter((x) => (x?.visits ?? 0) > 0).length;
        return (
          <Card>
            <Bi fa="صاحبان فروشگاه‌ها" en="Store owners" className="text-[15px] font-bold text-amber-100" />
            <p dir="ltr" className="mt-1 text-left text-[13px] text-white/70">
              {came} of {rows.length} owners have opened their page · {logins} sign-ins with the password · {visits} visits in all
            </p>
            <p dir="ltr" className="mt-0.5 text-left text-[11px] text-white/40">A visit counts once, then again after 30 min away; under each store, every visit with how long the owner stayed (recorded from 6 Nov 2026, the stay from this change on). Your own visits (operator) are not counted.</p>
          </Card>
        );
      })()}
      {rows && rows.length === 0 && <Card><Bi fa="هنوز فروشگاهی نیست." en="No stores yet. «New store» asks its questions one at a time." /></Card>}
      {rows?.map((r) => {
        const done = STEPS.filter((n) => r.steps[n]?.state === "done").length;
        return (
          <div key={r.slug}>
          <a href={`/stores/${r.slug}`} className="block">
            <Card className="transition hover:bg-white/[0.07]">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="sk-font text-[17px] font-bold">{r.name.fa || r.name.en} <span dir="ltr" className="text-[13px] font-normal text-white/50">· {r.name.en}</span></span>
                <span className={`text-[13px] font-bold ${TONE[r.status.tone] ?? ""}`}>{r.status.fa} · {r.status.en}</span>
              </div>
              <p dir="ltr" className="mt-1 text-left text-[12px] text-white/45">
                {done}/{STEPS.length} steps · {r.spot ? `hallway ${r.spot}` : "no spot yet"} · AI ${(r.spent / 100).toFixed(2)}
              </p>
              <p dir="ltr" className={`mt-0.5 text-left text-[12px] ${r.owner?.visits ? "text-sky-200/80" : "text-white/35"}`}>
                Owner: {r.owner?.logins ?? 0} sign-ins · {r.owner?.visits ?? 0} visits · last here {ago(r.owner?.lastVisit ?? null)}
              </p>
            </Card>
          </a>
          <Visits sessions={r.owner?.sessions ?? []} />
          </div>
        );
      })}
    </div>
  );
}
