// THE MAIN PAGE'S FIRST THING (owner, 2026-11-01): the places to walk into,
// then the stores. Each card opens its fixed address (/p/<place>, /<store>).
// Nothing is drawn until a place has a walk or a store is published.
//
// Owner, 2026-12-02: the three bakeries (Helo Golub, Oranous, Nut Time) lead the page as links and
// tombstones, each to its own address (vbazaar.app/<slug>), in that order. A store that is not
// in the directory yet still gets its tombstone, with the name and no photo.
import type { Directory } from "@/lib/stores/directory";

type Lang = "fa" | "en";
const T = {
  fa: { places: "قدم بزنید", placesSub: "یک مرکز خرید را انتخاب کنید و وارد شوید.", stores: "فروشگاه‌ها", walkIn: "ورود ←", n: (k: number) => `${k.toLocaleString("fa-IR")} فروشگاه`, enter: "ورود ←" },
  en: { places: "Walk in", placesSub: "Choose a place and step inside.", stores: "Stores", walkIn: "Walk in →", n: (k: number) => `${k} store${k === 1 ? "" : "s"}`, enter: "Enter →" },
} as const;

/** The three bakeries that lead the page, in order, each at its own address. */
const FEATURED: Array<{ slug: string; name: { en: string; fa: string } }> = [
  { slug: "helogolab", name: { en: "Helo Golub", fa: "شیرینی هل و گلاب" } },
  { slug: "oranous-bakery", name: { en: "Oranous Bakery", fa: "شیرینی اورانوس" } },
  { slug: "nuttime", name: { en: "Nut Time", fa: "نات تایم" } },
];

export default function BazaarDirectory({ lang, dir }: { lang: Lang; dir: Directory }) {
  const t = T[lang];
  const nameIn = (n: { en: string; fa: string }) => (lang === "fa" ? n.fa || n.en : n.en || n.fa);
  const placeName = (id?: string) => { const p = dir.places.find((x) => x.id === id); return p ? nameIn(p.name) : ""; };
  const featured = FEATURED.map((f) => {
    const s = dir.stores.find((x) => x.slug === f.slug);
    return { slug: f.slug, name: f.name, doorImage: s?.doorImage, meta: s ? [s.category, placeName(s.place)].filter(Boolean).join(" · ") : "Pastry" };
  });
  const others = dir.stores.filter((s) => !FEATURED.some((f) => f.slug === s.slug));
  if (!dir.places.length && !dir.stores.length && !featured.length) return null;
  return (
    <section className="vb-dir" aria-label={t.stores}>
      <nav className="vb-dir-links" aria-label={t.stores}>
        {featured.map((f) => (
          <a key={f.slug} href={`/${f.slug}`} className="vb-dir-link">{nameIn(f.name)}</a>
        ))}
      </nav>
      <h2>{t.stores}</h2>
      <div className="vb-dir-grid">
        {featured.map((f) => (
          <a key={f.slug} href={`/${f.slug}`} className="vb-dir-card vb-dir-store vb-dir-tomb">
            {f.doorImage
              // eslint-disable-next-line @next/next/no-img-element -- the store's own door photo
              ? <img src={f.doorImage} alt="" loading="lazy" className="vb-dir-door" />
              : <span className="vb-dir-door vb-dir-door-none" aria-hidden>{nameIn(f.name).slice(0, 1)}</span>}
            <span className="vb-dir-name">{nameIn(f.name)}</span>
            <span className="vb-dir-meta">{f.meta}</span>
            <span className="vb-dir-go">{t.enter}</span>
          </a>
        ))}
        {others.map((s) => (
          <a key={s.slug} href={`/${s.slug}`} className="vb-dir-card vb-dir-store">
            {s.doorImage
              // eslint-disable-next-line @next/next/no-img-element -- the store's own door photo
              ? <img src={s.doorImage} alt="" loading="lazy" className="vb-dir-door" />
              : <span className="vb-dir-door vb-dir-door-none" aria-hidden>🚪</span>}
            <span className="vb-dir-name">{nameIn(s.name)}</span>
            <span className="vb-dir-meta">{[s.category, placeName(s.place)].filter(Boolean).join(" · ")}</span>
          </a>
        ))}
      </div>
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
    </section>
  );
}
