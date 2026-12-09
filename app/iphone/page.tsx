import { Suspense } from "react";
import IPhoneOrders from "@/components/iphone/IPhoneOrders";

export default function IPhonePage({ searchParams }: { searchParams: { view?: string; shop?: string } }) {
  return <Suspense><IPhoneOrders owner={searchParams.view === "owner"} initialShop={searchParams.shop} /></Suspense>;
}
