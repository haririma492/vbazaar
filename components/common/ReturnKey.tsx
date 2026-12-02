"use client";

import { usePathname } from "next/navigation";
import { isShortWalkPath } from "@/lib/stores/productLink";

// A clear way back from a tour to the main page (owner, 2026-12-02: "when going to any of these tours, place a clear
// Return key so they can come back to the main page"). Shown on the walks, the 3D bazaar, the demo and each store's
// own tour; never on the pages that are not tours (the main page, the Virtual Bazaar page, About, the operator's).
const TOUR_PAGES = ["/vca", "/vr", "/chinastore", "/demo", "/vb"];

export function isTourPath(path: string): boolean {
  if (TOUR_PAGES.some((p) => path === p || path.startsWith(`${p}/`))) return true;
  return isShortWalkPath(path); // a store's own tour: /<store>, /<store>/vtour1, /walk/<store>
}

export default function ReturnKey() {
  const path = usePathname() || "/";
  if (!isTourPath(path)) return null;
  return (
    <a href="/" className="vb-return" aria-label="Return to the main page · بازگشت به صفحه اصلی">
      <span aria-hidden>↩</span> بازگشت · Return
    </a>
  );
}
