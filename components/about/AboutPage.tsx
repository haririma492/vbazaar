import SiteHeader from "@/components/home/SiteHeader";
import type { Metadata } from "next";
import { ORG, PAGES, SITE, SITE_NAME, SHARE_IMAGE, indexable } from "@/lib/seo";
import "@/content/olgoo-vca/vca.css";
import "@/components/home/home.css";
import "./about.css";

type Lang = "fa" | "en";

const T = {
  fa: {
    page: PAGES.about, home: PAGES.home.path, other: "English", otherHref: PAGES.aboutEn.path, otherLang: "en",
    walk: "قدم بزنید", demo: "دمو",
    kicker: "درباره ما",
    lead: "بازار مجازی (vbazaar.app) جایی است که خیابان‌ها، پاساژها و مغازه‌های واقعی تورنتو را آنلاین قدم می‌زنید، وارد مغازه می‌شوید و خرید می‌کنید. آن را Olgoo Enterprise Services Inc. ساخته است، تیمی کوچک در نورث یورک تورنتو که از ۲۰۲۲ کسب‌وکارها را آنلاین می‌کند.",
    vcaK: "VCA™‎ در چند جمله",
    vcaH: "نشانی تجاری مجازی",
    vca: [
      "VCA™‎ (Virtual Commercial Address، نشانی تجاری مجازی) مقصدی در دنیای دیجیتال است که با یک مکان تجاری واقعی، یعنی یک خیابان، پاساژ یا مغازه، یکی است؛ مردم آنلاین به آن می‌رسند، در آن قدم می‌زنند، وارد مغازه‌ها می‌شوند و می‌خرند.",
      "فرقش با تور مجازی این است که تور یک جا را نشان می‌دهد و VCA جاها را به هم وصل می‌کند: مغازه کنار مغازه، روی خیابان واقعی خودش، و هر کالا را می‌شود لمس کرد و به سبد افزود. خرید است، نه فقط تماشا.",
      "بدون اپ و بدون عینک واقعیت مجازی، در هر مرورگر روی کامپیوتر، تلفن یا تبلت. تور مجازی هر فروشگاه با قیمتی که با شما تعیین می‌شود.",
    ],
    facts: ["تأسیس ۲۰۲۲ · نورث یورک، تورنتو", "ثبت اختراع VCA™‎ در CIPO", "علائم تجاری VCA™‎ و Simourgh™‎"],
    walkCta: "در بازار قدم بزنید", joinCta: "مغازه‌تان را بیاورید",
    contactH: "تماس", by: "ساخت الگو", olgoo: "https://olgoo.com/fa/about",
    tm: "VCA™‎ علامت تجاری Olgoo Enterprise Services Inc. است.",
  },
  en: {
    page: PAGES.aboutEn, home: PAGES.homeEn.path, other: "فارسی", otherHref: PAGES.about.path, otherLang: "fa",
    walk: "Walk it", demo: "Demo",
    kicker: "About us",
    lead: "Virtual Bazaar (vbazaar.app) is where you walk Toronto’s real shopping streets, plazas and stores online, step into a store and buy. It is built by Olgoo Enterprise Services Inc., a small team in North York, Toronto, that has been putting businesses online since 2022.",
    vcaK: "VCA™ in brief",
    vcaH: "The Virtual Commercial Address",
    vca: [
      "VCA™ (Virtual Commercial Address) is a destination in the digital world that corresponds to a real commercial place — a street, mall or store — so people can arrive online, walk through it, step into stores and buy.",
      "A tour shows one place; VCA connects places. Stores sit beside stores on their real streets, and every product can be tapped and added to the basket — it’s shopping, not just a view.",
      "No app and no VR headset: it runs in any modern browser on a computer, phone or tablet. Each walk-in virtual store is quoted with you.",
    ],
    facts: ["Founded 2022 · North York, Toronto", "VCA™ patent filed with CIPO", "VCA™ and Simourgh™ trademarks"],
    walkCta: "Walk the bazaar", joinCta: "Bring your store",
    contactH: "Contact", by: "Made by Olgoo", olgoo: "https://olgoo.com/about",
    tm: "VCA™ is a trademark of Olgoo Enterprise Services Inc.",
  },
} as const;

export function aboutMetadata(lang: Lang): Metadata {
  const page = T[lang].page;
  const base = indexable(page);
  return {
    ...base,
    alternates: { canonical: page.path, languages: { fa: PAGES.about.path, en: PAGES.aboutEn.path, "x-default": PAGES.about.path } },
    openGraph: { ...base.openGraph, locale: lang === "fa" ? "fa_IR" : "en_CA", alternateLocale: lang === "fa" ? "en_CA" : "fa_IR" },
  };
}

function jsonLd(lang: Lang) {
  const t = T[lang];
  const url = `${SITE}${t.page.path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      ORG,
      { "@type": "WebSite", "@id": `${SITE}/#website`, url: `${SITE}/`, name: SITE_NAME.fa, alternateName: SITE_NAME.en, inLanguage: ["fa", "en"], publisher: { "@id": ORG["@id"] } },
      { "@type": "AboutPage", "@id": `${url}#webpage`, url, name: t.page.title, description: t.page.description, inLanguage: lang, isPartOf: { "@id": `${SITE}/#website` }, about: { "@id": ORG["@id"] }, primaryImageOfPage: `${SITE}${SHARE_IMAGE.url}` },
      {
        "@type": "DefinedTerm", "@id": `${SITE}/about#vca`, name: "Virtual Commercial Address (VCA™)", alternateName: "نشانی تجاری مجازی",
        description: T.en.vca[0], inDefinedTermSet: "https://olgoo.com/virtual-commercial-address",
      },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: lang === "fa" ? SITE_NAME.fa : SITE_NAME.en, item: `${SITE}${t.home}` },
        { "@type": "ListItem", position: 2, name: t.page.h1, item: url },
      ] },
    ],
  };
}

export default function AboutPage({ lang }: { lang: Lang }) {
  const t = T[lang];
  return (
    <div className="ovca vb-home vb-about" lang={lang} dir={lang === "fa" ? "rtl" : "ltr"}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap" />
      {lang === "fa" && <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700&display=swap" />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(lang)) }} />
      <SiteHeader lang={lang} />
      <main>
        <section className="ab-sec ab-hero">
          <div className="hm-wrap">
            <p className="hm-kicker">{t.kicker}</p>
            <h1 className="ab-h1">{t.page.h1}</h1>
            <p className="ab-lead">{t.lead}</p>
          </div>
        </section>
        <section className="ab-sec" aria-labelledby="ab-vca">
          <div className="hm-wrap">
            <p className="hm-kicker">{t.vcaK}</p>
            <h2 className="vs-h3" id="ab-vca">{t.vcaH}</h2>
            {t.vca.map((p) => <p key={p} className="ab-text">{p}</p>)}
            <ul className="ab-facts">{t.facts.map((f) => <li key={f}>{f}</li>)}</ul>
            <p className="ab-ctas">
              <a href="/vca/walk" className="ab-btn gold">{t.walkCta}</a>
              <a href={`${t.home}#pilot`} className="ab-btn ghost">{t.joinCta}</a>
            </p>
          </div>
        </section>
        <section className="ab-sec" aria-labelledby="ab-contact">
          <div className="hm-wrap">
            <h2 className="vs-h3" id="ab-contact">{t.contactH}</h2>
            <p className="ab-text" dir="ltr">Olgoo Enterprise Services Inc. · <a href="tel:+14168001418">+1-416-800-1418</a> · <a href="mailto:admin@olgoo.com">admin@olgoo.com</a></p>
          </div>
        </section>
      </main>
      <footer className="vb-foot">
        <p><a href={t.olgoo}>{t.by}</a></p>
        <p>{t.tm}</p>
      </footer>
    </div>
  );
}
