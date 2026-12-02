// The stores on the two pages (owner, 2026-12-02): the SAMPLE STORES (FEATURED_SLUGS) on the main page, and the places
// to walk into with every other published store on the Virtual Bazaar page. Each card opens its fixed address
// (/p/<place>, /s/<store>). Nothing is drawn until there is something to show.
import type { Directory, DirStore } from "@/lib/stores/directory";
import { FEATURED_SLUGS } from "@/lib/stores/directoryRules";

type Lang = "fa" | "en";
const T = {
  fa: { samples: "فروشگاه های نمونه", none: "به‌زودی فروشگاه‌های نمونه بیشتری اضافه می‌شود.", places: "قدم بزنید", placesSub: "یک مرکز خرید را انتخاب کنید و وارد شوید.", stores: "فروشگاه‌ها", walkIn: "ورود ←", n: (k: number) => `${k.toLocaleString("fa-IR")} فروشگاه` },
  en: { samples: "Sample stores", none: "More sample stores are coming soon.", places: "Walk in", placesSub: "Choose a place and step inside.", stores: "Stores", walkIn: "Walk in →", n: (k: number) => `${k} store${k === 1 ? "" : "s"}` },
} as const;

const nameIn = (lang: Lang, n: { en: string; fa: string }) => (lang === "fa" ? n.fa || n.en : n.en || n.fa);

function StoreCards({ lang, list, placeName }: { lang: Lang; list: DirStore[]; placeName: (id?: string) => string }) {
  return (
    <div className="vb-dir-grid">
      {list.map((s) => (
        <a key={s.slug} href={`/s/${s.slug}`} className="vb-dir-card vb-dir-store">
          {s.doorImage
            // eslint-disable-next-line @next/next/no-img-element -- the store's own door photo
            ? <img src={s.doorImage} alt="" loading="lazy" className="vb-dir-door" />
            : <span className="vb-dir-door vb-dir-door-none" aria-hidden>🚪</span>}
          <span className="vb-dir-name">{nameIn(lang, s.name)}</span>
          <span className="vb-dir-meta">{[s.category, placeName(s.place)].filter(Boolean).join(" · ")}</span>
        </a>
      ))}
    </div>
  );
}

function placeName(dir: Directory, lang: Lang, id?: string) {
  const p = dir.places.find((x) => x.id === id);
  return p ? nameIn(lang, p.name) : "";
}

/** The main page's sample stores, in FEATURED_SLUGS' order. */
export function SampleStores({ lang, dir }: { lang: Lang; dir: Directory }) {
  const t = T[lang];
  const samples = FEATURED_SLUGS.map((slug) => dir.stores.find((x) => x.slug === slug)).filter((x): x is DirStore => Boolean(x));
  return (
    <section className="vb-dir vb-samples" aria-labelledby="vb-samples-h">
      <h2 id="vb-samples-h">{t.samples}</h2>
      {samples.length ? <StoreCards lang={lang} list={samples} placeName={(id) => placeName(dir, lang, id)} /> : <p className="vb-dir-sub">{t.none}</p>}
    </section>
  );
}

/** The Virtual Bazaar page's places, then every other published store. */
export function PlacesAndStores({ lang, dir }: { lang: Lang; dir: Directory }) {
  const t = T[lang];
  const others = dir.stores.filter((x) => !FEATURED_SLUGS.includes(x.slug as (typeof FEATURED_SLUGS)[number]));
  if (!dir.places.length && !others.length) return null;
  return (
    <section className="vb-dir" aria-label={t.places}>
      {dir.places.length > 0 && (<>
        <h2>{t.places}</h2>
        <p className="vb-dir-sub">{t.placesSub}</p>
        <div className="vb-dir-grid vb-dir-places">
          {dir.places.map((p) => (
            <a key={p.id} href={`/p/${p.id}`} className="vb-dir-card vb-dir-place">
              <span className="vb-dir-name">{nameIn(lang, p.name)}</span>
              {p.stores > 0 && <span className="vb-dir-meta">{t.n(p.stores)}</span>}
              <span className="vb-dir-go">{t.walkIn}</span>
            </a>
          ))}
        </div>
      </>)}
      {others.length > 0 && (<>
        <h2>{t.stores}</h2>
        <StoreCards lang={lang} list={others} placeName={(id) => placeName(dir, lang, id)} />
      </>)}
    </section>
  );
}
