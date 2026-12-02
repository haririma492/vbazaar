/**
 * The order of the main page's store cards (owner, 2026-12-02: "add these stores to vbazaar.app main page on top:
 * Helogolab, Uranus (Oranous Bakery), Nuttime"). These stand first, in this order; every other published store follows
 * in its usual order. Pure.
 */
export const FEATURED_SLUGS = ["helogolab", "oranous-bakery", "nuttime"] as const;

export function featuredFirst<T extends { slug: string }>(stores: T[], featured: readonly string[] = FEATURED_SLUGS): T[] {
  const rank = (slug: string) => {
    const i = featured.indexOf(slug);
    return i < 0 ? Number.POSITIVE_INFINITY : i;
  };
  // Array.prototype.sort is stable, so the others keep their order.
  return [...stores].sort((a, b) => rank(a.slug) - rank(b.slug));
}
