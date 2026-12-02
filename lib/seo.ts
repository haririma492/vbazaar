import type { Metadata } from "next";

/**
 * Search metadata for vbazaar.app's public pages (owner, 2026-10-30: "I want
 * all SEO indexing, strategy and Automatic agent optimization to be turned on
 * on vbazaar.app as well"). Pages are noindex by default (`app/layout.tsx`);
 * a page is indexed only by calling `indexable()`. Titles 50–65 characters,
 * descriptions 145–160 (olgoo-com CLAUDE.md, "Masoud SEO standards").
 * The site's own terms: "virtual bazaar" / «بازار مجازی». "3D virtual store",
 * "virtual mall" belong to olgoo.com/virtual-stores — one term, one page.
 */
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://vbazaar.app").replace(/\/+$/, "");
export const SITE_NAME = { fa: "بازار مجازی", en: "Virtual Bazaar" };

export const PAGES = {
  // The home page: olgoo.com's VCA page, carried here (owner, 2026-10-30), in
  // Farsi at / and English at /en. It leads with this site's term; "3D virtual
  // store" stays olgoo.com/virtual-stores' search term.
  home: {
    path: "/",
    title: "بازار مجازی | فروشگاه‌های نمونه، قدم بزنید و خرید کنید",
    description: "فروشگاه‌های نمونه بازار مجازی را ببینید: در هر فروشگاه قدم بزنید، بگردید و بدون اپ خرید کنید. شرایط خدمات تور مجازی و ویجت وب‌سایت را هم در همین صفحه ببینید.",
    h1: "بازار مجازی",
  },
  homeEn: {
    path: "/en",
    title: "Virtual Bazaar | Sample Stores You Can Walk Into Online",
    description: "Walk into the Virtual Bazaar's sample stores in any browser, browse and shop online. Read the terms: virtual tours and website widgets are free to use.",
    h1: "Virtual Bazaar",
  },
  // The Virtual Bazaar page (owner, 2026-12-02): the VCA copy, the places and the other stores, reached from the menu.
  bazaar: {
    path: "/bazaar",
    title: "بازار مجازی | مغازه و خیابانی که مشتری در آن قدم می‌زند و می‌خرد",
    description: "بازار مجازی VCA™‎: مغازه، خیابان یا پاساژ شما آنلاین؛ مشتری در آن قدم می‌زند، می‌گردد و می‌خرد، بدون اپ و در هر مرورگر. تور مجازی فروشگاه از ۳٬۵۰۰ دلار کانادا.",
    h1: "بازار مجازی",
  },
  bazaarEn: {
    path: "/en/bazaar",
    title: "Virtual Bazaar: Walk-in Stores & Shopping Streets Online | VCA™",
    description: "Virtual Bazaar by VCA™: your store, street or plaza online, where shoppers walk in, browse and buy in any browser. Virtual stores from $3,500 CAD.",
    h1: "Virtual Bazaar",
  },
  walk: {
    path: "/vca/walk",
    h1: "قدم زدن ۳۶۰° در بازار مجازی — Virtual Bazaar 360° walk",
    title: "قدم زدن ۳۶۰° در بازار مجازی | Virtual Bazaar 360° walk",
    description: "خیابان واقعی را در ویدیوی ۳۶۰ درجه قدم بزنید، به اطراف نگاه کنید و از در هر مغازه وارد شوید. Walk a real street in 360°, look around and step into a shop.",
  },
  bazaar3d: {
    path: "/vca",
    h1: "بازار مجازی سه‌بعدی: خیابان‌ها و مغازه‌ها — Virtual Bazaar in 3D",
    title: "بازار مجازی سه‌بعدی: خیابان و مغازه‌ها | Virtual Bazaar 3D",
    description: "بازار مجازی را سه‌بعدی ببینید: خیابان‌ها، مغازه‌ها و نشانی مجازی هر مغازه، با رفتن به داخل و خرید. See the Virtual Bazaar in 3D: its streets and its shops.",
  },
  address: {
    path: "/vb",
    h1: "میدان بازار مجازی: نشانی مجازی مغازه‌ها — Virtual Bazaar square",
    description: "نشانی مجازی در بازار مجازی: در بازار قدم بزنید، جلوی هر مغازه بایستید و از مغازه‌ها خرید کنید. Your virtual address in the Virtual Bazaar — walk in and shop.",
  },
  // About us (owner, 2026-11-15): who builds the bazaar, VCA™ in brief, and the CEO. Farsi /about, English /en/about.
  about: {
    path: "/about",
    title: "درباره بازار مجازی | تیم الگو در تورنتو و نشانی تجاری مجازی VCA™‎",
    description: "درباره بازار مجازی: تیم Olgoo در نورث یورک تورنتو، مدیرعامل فرید حریری، و VCA™‎ نشانی تجاری مجازی که در آن آنلاین قدم می‌زنید. از ۳٬۵۰۰ دلار کانادا.",
    h1: "درباره بازار مجازی",
  },
  aboutEn: {
    path: "/en/about",
    title: "About Virtual Bazaar: the Toronto Team Behind VCA™ Virtual Stores",
    description: "About Virtual Bazaar (vbazaar.app): Olgoo’s team in North York, Toronto, CEO Farid Hariri, and VCA™, the Virtual Commercial Address. Stores from $3,500 CAD.",
    h1: "About Virtual Bazaar",
  },
} as const;

/** The site's 1200×630 share image, for every page that has none of its own. */
export const SHARE_IMAGE = { url: "/media/og/vbazaar.jpg", width: 1200, height: 630, alt: `${SITE_NAME.fa} · ${SITE_NAME.en}` };

/** Metadata for an indexed page: its own canonical, and the same text and picture on share cards. */
export function indexable({ path, title, description }: { path: string; title: string; description: string }): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, title, description, siteName: SITE_NAME.fa, locale: "fa_IR", images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE.url] },
    robots: { index: true, follow: true },
  };
}

/** One JSON-LD @graph for a page other than the home page: the business, the site, the page and its breadcrumb. */
export function pageJsonLd({ path, title, description }: { path: string; title: string; description: string }) {
  const url = `${SITE}${path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      ORG,
      { "@type": "WebSite", "@id": `${SITE}/#website`, url: `${SITE}/`, name: SITE_NAME.fa, alternateName: SITE_NAME.en, inLanguage: ["fa", "en"], publisher: { "@id": ORG["@id"] } },
      { "@type": "WebPage", "@id": `${url}#webpage`, url, name: title, description, isPartOf: { "@id": `${SITE}/#website` }, inLanguage: "fa", primaryImageOfPage: `${SITE}${SHARE_IMAGE.url}` },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME.fa, item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: title, item: url },
      ] },
    ],
  };
}

/** The business, character for character as on its Google Business Profile (olgoo-com CLAUDE.md). */
export const ORG = {
  "@type": ["Organization", "ProfessionalService"],
  "@id": "https://olgoo.com/#org",
  name: "Olgoo",
  url: "https://olgoo.com/",
  telephone: "+1-416-800-1418",
  address: { "@type": "PostalAddress", streetAddress: "238 Doris Ave", addressLocality: "North York", addressRegion: "ON", postalCode: "M2N 6W1", addressCountry: "CA" },
};

/**
 * A page's JSON-LD @graph, in its language. `service` adds the VCA service and its offer (the Virtual Bazaar page);
 * `faq` adds a FAQPage built from the visible FAQ on that page (content/olgoo-vca/faq.json).
 */
export function siteJsonLd(lang: "fa" | "en", page: { path: string; title: string; description: string }, opts: { service?: boolean; faq?: { q: string; a: string }[] } = {}) {
  const url = `${SITE}${page.path}`;
  const graph: unknown[] = [
    ORG,
    { "@type": "WebSite", "@id": `${SITE}/#website`, url: `${SITE}/`, name: SITE_NAME.fa, alternateName: SITE_NAME.en, inLanguage: ["fa", "en"], publisher: { "@id": ORG["@id"] } },
    { "@type": "WebPage", "@id": `${url}#webpage`, url, name: page.title, description: page.description, isPartOf: { "@id": `${SITE}/#website` }, inLanguage: lang, ...(opts.service ? { about: { "@id": `${url}#service` } } : {}) },
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: lang === "fa" ? SITE_NAME.fa : SITE_NAME.en, item: url }] },
  ];
  if (opts.service) {
    graph.push({
      "@type": "Service", "@id": `${url}#service`, name: lang === "fa" ? "بازار مجازی VCA™‎ — تور مجازی فروشگاه" : "VCA™ Virtual Bazaar — walk-in virtual stores",
      serviceType: lang === "fa" ? "فروشگاه مجازی" : "Virtual store", provider: { "@id": ORG["@id"] }, areaServed: { "@type": "Country", name: "Canada" },
      offers: { "@type": "Offer", price: "3500", priceCurrency: "CAD", url: `${url}#packages` },
    });
  }
  if (opts.faq?.length) graph.push({ "@type": "FAQPage", mainEntity: opts.faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  return { "@context": "https://schema.org", "@graph": graph };
}
