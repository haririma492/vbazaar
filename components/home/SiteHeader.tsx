import TourBazaarLink from "@/components/brand/TourBazaarLink";
import { PAGES, SITE_NAME } from "@/lib/seo";

type Lang = "fa" | "en";

const T = {
  fa: {
    menu: "منو", visit: "بازدید", info: "اطلاعات", other: "English", otherLang: "en",
    home: PAGES.home.path, bazaar: PAGES.bazaar.path, aboutHref: "/about", termsHref: "/#terms",
    samples: "فروشگاه های نمونه", bazaarLink: "بازار مجازی", walk: "قدم بزنید", bazaar3d: "بازار سه‌بعدی",
    bazaarMenu: "گزینه‌های بازار مجازی",
    terms: "شرایط خدمات", about: "درباره ما", brand: `${SITE_NAME.fa} تورنتو`, otherHref: PAGES.homeEn.path,
  },
  en: {
    menu: "Menu", visit: "Visit", info: "Information", other: "فارسی", otherLang: "fa",
    home: PAGES.homeEn.path, bazaar: PAGES.bazaarEn.path, aboutHref: "/en/about", termsHref: "/en#terms",
    samples: "Sample stores", bazaarLink: "Virtual Bazaar", walk: "Walk it", bazaar3d: "3D bazaar",
    bazaarMenu: "Virtual Bazaar options",
    terms: "Terms of Service", about: "About us", brand: `${SITE_NAME.en} Toronto`, otherHref: PAGES.home.path,
  },
} as const;

export default function SiteHeader({ lang }: { lang: Lang }) {
  const t = T[lang];
  return (
    <>
      <header className="vb-nav">
        {/* The bazaar's sign, at the left end of the header in both languages (owner, 2026-11-10). */}
        <TourBazaarLink here={t.home} className="vb-sign" />
        <a href={t.home} className="vb-brand">{t.brand}</a>
        <a href={t.otherHref} hrefLang={t.otherLang} lang={t.otherLang} className="vb-lang">{t.other}</a>
      </header>
      <nav className="vb-menu-bar" aria-label={t.menu}>
        <a href={t.home}>{t.samples}</a>
        <div className="vb-menu-group">
          <a href={t.bazaar}>{t.bazaarLink}</a>
          <details className="vb-menu-disclosure">
            <summary className="vb-menu-toggle" aria-label={t.bazaarMenu}><span aria-hidden /></summary>
            <div className="vb-menu-submenu">
              <a href={PAGES.bazaar3d.path}>{t.bazaar3d}</a>
            </div>
          </details>
        </div>
        <a href="/vca/walk">{t.walk}</a>
        <span className="vb-menu-sep" aria-hidden />
        <a href={t.termsHref}>{t.terms}</a>
        <a href={t.aboutHref}>{t.about}</a>
      </nav>
    </>
  );
}
