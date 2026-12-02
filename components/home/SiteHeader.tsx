import TourBazaarLink from "@/components/brand/TourBazaarLink";
import { PAGES, SITE_NAME } from "@/lib/seo";

// The site's header and menu (owner, 2026-12-02: "move everything else to their own page that can be viewed only from
// menu, so add proper menu structure"). The menu is a <details> list, so it opens without JavaScript on any screen.
type Lang = "fa" | "en";

const T = {
  fa: {
    menu: "منو", visit: "بازدید", info: "اطلاعات", other: "English", otherLang: "en",
    home: PAGES.home.path, bazaar: PAGES.bazaar.path, aboutHref: "/about", termsHref: "/#terms",
    samples: "فروشگاه های نمونه", bazaarLink: "بازار مجازی", walk: "قدم بزنید", bazaar3d: "بازار سه‌بعدی", demo: "دمو",
    terms: "شرایط خدمات", about: "درباره ما", brand: `${SITE_NAME.fa} تورنتو`, otherHref: PAGES.homeEn.path,
  },
  en: {
    menu: "Menu", visit: "Visit", info: "Information", other: "فارسی", otherLang: "fa",
    home: PAGES.homeEn.path, bazaar: PAGES.bazaarEn.path, aboutHref: "/en/about", termsHref: "/en#terms",
    samples: "Sample stores", bazaarLink: "Virtual Bazaar", walk: "Walk it", bazaar3d: "3D bazaar", demo: "Demo",
    terms: "Terms of Service", about: "About us", brand: `${SITE_NAME.en} Toronto`, otherHref: PAGES.home.path,
  },
} as const;

export default function SiteHeader({ lang }: { lang: Lang }) {
  const t = T[lang];
  return (
    <header className="vb-nav">
      {/* The bazaar's sign, at the left end of the header in both languages (owner, 2026-11-10). */}
      <TourBazaarLink here={t.home} className="vb-sign" />
      <a href={t.home} className="vb-brand">{t.brand}</a>
      <div className="vb-nav-end">
        <a href={t.otherHref} hrefLang={t.otherLang} lang={t.otherLang} className="vb-lang">{t.other}</a>
        <details className="vb-menu">
          <summary>{t.menu}</summary>
          <nav className="vb-menu-panel" aria-label={t.menu}>
            <p className="vb-menu-group">{t.visit}</p>
            <a href={t.home}>{t.samples}</a>
            <a href={t.bazaar}>{t.bazaarLink}</a>
            <a href="/vca/walk">{t.walk}</a>
            <a href="/vca">{t.bazaar3d}</a>
            <a href="/demo">{t.demo}</a>
            <p className="vb-menu-group">{t.info}</p>
            <a href={t.termsHref}>{t.terms}</a>
            <a href={t.aboutHref}>{t.about}</a>
          </nav>
        </details>
      </div>
    </header>
  );
}
