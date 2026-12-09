export const launchShops = [
  { slug: "nuttime", en: "Nut Time", fa: "نات تایم", path: "/nuttime" },
  { slug: "oranous-bakery", en: "Oranous Bakery", fa: "شیرینی اورانوس", path: "/oranous" },
] as const;

export type LaunchShop = (typeof launchShops)[number]["slug"];

export function launchShop(slug: string) {
  return launchShops.find((shop) => shop.slug === slug);
}
