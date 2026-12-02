import BazaarPage, { bazaarMetadata } from "@/components/home/BazaarPage";

// The Virtual Bazaar page in English (/en/bazaar), reached from the menu.
export const revalidate = 60;
export const metadata = bazaarMetadata("en");

export default function BazaarEn() {
  return <BazaarPage lang="en" />;
}
