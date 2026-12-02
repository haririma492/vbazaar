import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGES, SITE_NAME, indexable, siteJsonLd } from "@/lib/seo";
import { readDirectory } from "@/lib/stores/directory";
import HomeBehaviour from "./HomeBehaviour";
import { PlacesAndStores } from "./BazaarDirectory";
import SiteHeader from "./SiteHeader";
import "@/content/olgoo-vca/vca.css";
import "./home.css";

// The Virtual Bazaar page (/bazaar in Farsi, /en/bazaar in English), reached from the menu (owner, 2026-12-02): the
// places to walk into and the other stores first, then olgoo.com's VCA copy as it was on the main page
// (scripts/import-olgoo-vca.mjs writes it to content/olgoo-vca/), with its FAQ, pilot form and packages.
type Lang = "fa" | "en";

const DIR = join(process.cwd(), "content", "olgoo-vca");
const FAQ = JSON.parse(readFileSync(join(DIR, "faq.json"), "utf8")) as Record<Lang, { q: string; a: string }[]>;
const BODY: Record<Lang, string> = {
  fa: readFileSync(join(DIR, "home.fa.html"), "utf8"),
  en: readFileSync(join(DIR, "home.en.html"), "utf8"),
};

const T = {
  fa: { news: ["ثبت‌نام آغاز شد", "به‌زودی نخستین راسته باز می‌شود"], by: "ساخت الگو", aboutHref: "/about", olgoo: "https://olgoo.com/fa/", contact: "https://olgoo.com/fa/contact", contactL: "تماس", tm: "VCA™‎ علامت تجاری Olgoo Enterprise Services Inc. است." },
  en: { news: ["Registration has begun", "Soon the first alley — Raasteh — opens"], by: "Made by Olgoo", aboutHref: "/en/about", olgoo: "https://olgoo.com/", contact: "https://olgoo.com/contact", contactL: "Contact", tm: "VCA™ is a trademark of Olgoo Enterprise Services Inc." },
} as const;

export function bazaarMetadata(lang: Lang): Metadata {
  const page = lang === "fa" ? PAGES.bazaar : PAGES.bazaarEn;
  const base = indexable(page);
  return {
    ...base,
    alternates: { canonical: page.path, languages: { fa: PAGES.bazaar.path, en: PAGES.bazaarEn.path, "x-default": PAGES.bazaar.path } },
    openGraph: { ...base.openGraph, locale: lang === "fa" ? "fa_IR" : "en_CA", alternateLocale: lang === "fa" ? "en_CA" : "fa_IR" },
  };
}

export default async function BazaarPage({ lang }: { lang: Lang }) {
  const directory = await readDirectory();
  const t = T[lang];
  const page = lang === "fa" ? PAGES.bazaar : PAGES.bazaarEn;
  const body = BODY[lang].replace("{{H1}}", `<span class="vb-h1-term">${page.h1}</span>`);
  return (
    <div className="ovca vb-home vb-bazaar" lang={lang} dir={lang === "fa" ? "rtl" : "ltr"}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap" />
      {lang === "fa" && <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700&display=swap" />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd(lang, page, { service: true, faq: FAQ[lang] })) }} />
      <SiteHeader lang={lang} />
      <div className="vb-logo">
        {/* Beside the logo's place: registration is open; the line leads to the sign-up form (#pilot). */}
        <a href="#pilot" className="vb-news" dir={lang === "fa" ? "rtl" : "ltr"}>
          <b>{t.news[0]}</b>
          <span>{t.news[1]}</span>
        </a>
      </div>
      <PlacesAndStores lang={lang} dir={directory} />
      <main dangerouslySetInnerHTML={{ __html: body }} />
      <footer className="vb-foot">
        <p><a href={t.aboutHref}>{lang === "fa" ? "درباره ما" : "About us"}</a> · <a href={t.olgoo}>{t.by}</a> · <a href={t.contact}>{t.contactL}</a></p>
        <p dir="ltr">Olgoo · 238 Doris Ave, North York, ON M2N 6W1 · <a href="tel:+14168001418">+1-416-800-1418</a> · <a href="mailto:admin@olgoo.com">admin@olgoo.com</a></p>
        <p>{t.tm}</p>
      </footer>
      <HomeBehaviour lang={lang} />
    </div>
  );
}
