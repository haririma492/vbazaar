import type { Metadata } from "next";
import { PAGES, SHARE_IMAGE, indexable, siteJsonLd } from "@/lib/seo";
import { readDirectory } from "@/lib/stores/directory";
import { SampleStores } from "./BazaarDirectory";
import SiteHeader from "./SiteHeader";
import Terms from "./Terms";
import ReadyToFilm from "./ReadyToFilm";
import "@/content/olgoo-vca/vca.css";
import "./home.css";

// The main page (/ in Farsi, /en in English) (owner, 2026-12-02: "add the sample stores, then the terms of service
// clearly under them, and assign the main page only to that"). Everything else is on /bazaar (BazaarPage.tsx),
// reached from the menu.
type Lang = "fa" | "en";

export function homeMetadata(lang: Lang): Metadata {
  const page = lang === "fa" ? PAGES.home : PAGES.homeEn;
  const base = indexable(page);
  const image = { ...SHARE_IMAGE };
  return {
    ...base,
    alternates: { canonical: page.path, languages: { fa: PAGES.home.path, en: PAGES.homeEn.path, "x-default": PAGES.home.path } },
    openGraph: { ...base.openGraph, images: [image], locale: lang === "fa" ? "fa_IR" : "en_CA", alternateLocale: lang === "fa" ? "en_CA" : "fa_IR" },
    twitter: { card: "summary_large_image", title: page.title, description: page.description, images: [image.url] },
  };
}

export default async function VcaHome({ lang }: { lang: Lang }) {
  const directory = await readDirectory();
  const page = lang === "fa" ? PAGES.home : PAGES.homeEn;
  return (
    <div className="ovca vb-home vb-main" lang={lang} dir={lang === "fa" ? "rtl" : "ltr"}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap" />
      {lang === "fa" && <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700&display=swap" />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd(lang, page)) }} />
      <SiteHeader lang={lang} />
      <main>
        <div className="vb-logo">
          <div style={{ width: "min(580px, 100%)", minWidth: 0, flexShrink: 1, textAlign: "center" }}>
          <img className="vb-app-banner" style={{ width: "100%" }} src="/media/brand/vbazaar-app-download.png" width={1671} height={941} fetchPriority="high"
            alt={lang === "fa" ? "دانلود برنامهٔ آیفون بازار مجازی از اپ استور" : "Download the VBazaar iPhone app from the App Store"} />
            <a href="https://apps.apple.com/ca/app/id6844884592" style={{ display: "inline-block", marginTop: 12, padding: "12px 20px", borderRadius: 10, background: "#075638", color: "#fff", fontWeight: 600, textDecoration: "underline" }}>
              {lang === "fa" ? "دانلود اپلیکیشن آیفون از App Store" : "Download VBazaar on the App Store"}
            </a>
          </div>
          <img className="vb-home-photo" src="/media/brand/vbazaar-logo-v2-1000.webp" srcSet="/media/brand/vbazaar-logo-v2-1000.webp 1000w, /media/brand/vbazaar-logo-v2-2000.webp 2000w"
            sizes="(max-width: 600px) min(240px, 54vw), min(328px, 31vw)" width={1000} height={734}
            alt={lang === "fa" ? "بازار مجازی تورنتو — vbazaar.app" : "Virtual Bazaar of Toronto — vbazaar.app"} />
        </div>
        <h1 className="vb-sr-only">{page.h1}</h1>
        <SampleStores lang={lang} dir={directory} />
        <Terms lang={lang} />
        <ReadyToFilm lang={lang} />
      </main>
      <footer className="vb-foot">
        <p><a href={lang === "fa" ? PAGES.bazaar.path : PAGES.bazaarEn.path}>{lang === "fa" ? "بازار مجازی" : "Virtual Bazaar"}</a> · <a href={lang === "fa" ? "/about" : "/en/about"}>{lang === "fa" ? "درباره ما" : "About us"}</a> · <a href={lang === "fa" ? "https://olgoo.com/fa/contact" : "https://olgoo.com/contact"}>{lang === "fa" ? "تماس" : "Contact"}</a></p>
        <p dir="ltr">Olgoo · <a href="tel:+14168001418">+1-416-800-1418</a> · <a href="mailto:admin@olgoo.com">admin@olgoo.com</a></p>
        <p>{lang === "fa" ? `VCA™ علامت تجاری Olgoo Enterprise Services Inc. است.` : "VCA™ is a trademark of Olgoo Enterprise Services Inc."}</p>
      </footer>
    </div>
  );
}
