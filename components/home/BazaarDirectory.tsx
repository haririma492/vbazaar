// THE MAIN PAGE'S FIRST THING (owner, 2026-11-01): the places to walk into,
// then the stores. Each card opens its fixed address (/p/<place>, /<store>).
// Nothing is drawn until a place has a walk or a store is published.
//
// Owner, 2026-12-02: the featured stores (`FEATURED_SLUGS`, in that order) stand at the very top, as a row of links
// and a tombstone each, to their own addresses (vbazaar.app/<slug>). A featured store not in the directory yet still
// gets its links and tombstone, with the name and no photo. The other stores follow the places, as before.
import type { Directory, DirStore } from "@/lib/stores/directory";
import { FEATURED_SLUGS } from "@/lib/stores/directoryRules";

type Lang = "fa" | "en";
const T = {
  fa: { places: "قدم بزنید", placesSub: "یک مرکز خرید را انتخاب کنید و وارد شوید.", stores: "فروشگاه‌ها", walkIn: "ورود ←", n: (k: number) => `${k.toLocaleString("fa-IR")} فروشگاه`, enter: "ورود ←" },
  en: { places: "Walk in", placesSub: "Choose a place and step inside.", stores: "Stores", walkIn: "Walk in →", n: (k: number) => `${k} store${k === 1 ? "" : "s"}`, enter: "Enter →" },
} as const;

/** The featured stores' names, for the links and tombstones (a store not in the directory yet is named here). */
const FEATURED_NAMES: Record<string, { en: string; fa: string }> = {
  helogolab: { en: "Helo Golub", fa: "شیرینی هل و گلاب" },
  "oranous-bakery": { en: "Oranous Bakery", fa: "شیرینی اورانوس" },
  nuttime: { en: "Nut Time", fa: "نات تایم" },
};

/** The three featured stores as links, at the very top of the page, above the logo (owner, 2026-12-02). */
export function FeaturedLinks({ lang }: { lang: Lang }) {
  const nameIn = (n: { en: string; fa: string }) => (lang === "fa" ? n.fa || n.en : n.en || n.fa);
  return (
    <nav className="vb-dir-links" aria-label={lang === "fa" ? "فروشگاه‌ها" : "Stores"}>
      {FEATURED_SLUGS.map((slug) => (
        <a key={slug} href={`/${slug}`} className="vb-dir-link">{nameIn(FEATURED_NAMES[slug] ?? { en: slug, fa: slug })}</a>
      ))}
    </nav>
  );
}

export default function BazaarDirectory({ lang, dir }: { lang: Lang; dir: Directory }) {
  if (!dir.places.length && !dir.stores.length) return null;
  const t = T[lang];
  const nameIn = (n: { en: string; fa: string }) => (lang === "fa" ? n.fa || n.en : n.en || n.fa);
  const placeName = (id?: string) => { const p = dir.places.find((x) => x.id === id); return p ? nameIn(p.name) : ""; };
  const featured = FEATURED_SLUGS.map((slug) => ({ slug, store: dir.stores.find((x) => x.slug === slug) }));
  const others = dir.stores.filter((x) => !(FEATURED_SLUGS as readonly string[]).includes(x.slug));
  const storeCard = (s: DirStore) => (
    <a key={s.slug} href={`/${s.slug}`} className="vb-dir-card vb-dir-store">
      {s.doorImage
        // eslint-disable-next-line @next/next/no-img-element -- the store's own door photo
        ? <img src={s.doorImage} alt="" loading="lazy" className="vb-dir-door" />
        : <span className="vb-dir-door vb-dir-door-none" aria-hidden>🚪</span>}
      <span className="vb-dir-name">{nameIn(s.name)}</span>
      <span className="vb-dir-meta">{[s.category, placeName(s.place)].filter(Boolean).join(" · ")}</span>
    </a>
  );
  return (
    <section className="vb-dir" aria-label={t.stores}>
      {featured.length > 0 && (<>
        <h2>{t.stores}</h2>
        <div className="vb-dir-grid">
          {featured.map(({ slug, store }) => {
            const name = FEATURED_NAMES[slug] ?? { en: slug, fa: slug };
            return (
              <a key={slug} href={`/${slug}`} className="vb-dir-card vb-dir-store vb-dir-tomb">
                {store?.doorImage
                  // eslint-disable-next-line @next/next/no-img-element -- the store's own door photo
                  ? <img src={store.doorImage} alt="" loading="lazy" className="vb-dir-door" />
                  : <span className="vb-dir-door vb-dir-door-none" aria-hidden>{nameIn(name).slice(0, 1)}</span>}
                <span className="vb-dir-name">{nameIn(name)}</span>
                <span className="vb-dir-meta">{store ? [store.category, placeName(store.place)].filter(Boolean).join(" · ") : "Pastry"}</span>
                <span className="vb-dir-go">{t.enter}</span>
              </a>
            );
          })}
        </div>
      </>)}
      {dir.places.length > 0 && (<>
        <h2>{t.places}</h2>
        <p className="vb-dir-sub">{t.placesSub}</p>
        <div className="vb-dir-grid vb-dir-places">
          {dir.places.map((p) => (
            <a key={p.id} href={`/p/${p.id}`} className="vb-dir-card vb-dir-place">
              <span className="vb-dir-name">{nameIn(p.name)}</span>
              {p.stores > 0 && <span className="vb-dir-meta">{t.n(p.stores)}</span>}
              <span className="vb-dir-go">{t.walkIn}</span>
            </a>
          ))}
        </div>
      </>)}
      {others.length > 0 && (<>
        <h2>{t.stores}</h2>
        <div className="vb-dir-grid">{others.map(storeCard)}</div>
      </>)}
    </section>
  );
}
