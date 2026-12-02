import BazaarPage, { bazaarMetadata } from "@/components/home/BazaarPage";

// The Virtual Bazaar page in Farsi (/bazaar), reached from the menu. English is /en/bazaar.
export const revalidate = 60;
export const metadata = bazaarMetadata("fa");

export default function Bazaar() {
  return <BazaarPage lang="fa" />;
}
