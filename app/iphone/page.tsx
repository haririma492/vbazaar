import { Suspense } from "react";
import { cookies } from "next/headers";
import IPhoneOrders from "@/components/iphone/IPhoneOrders";
import PrivacyPolicy from "@/components/iphone/PrivacyPolicy";
import ReviewAccess from "@/components/iphone/ReviewAccess";
import { readReviewSession, reviewCookie, reviewEnabled } from "@/lib/iphone/review";

export default function IPhonePage({ searchParams }: { searchParams: { view?: string; shop?: string } }) {
  if (searchParams.view === "privacy") return <PrivacyPolicy />;
  const canReview = reviewEnabled();
  if (searchParams.view === "review" && canReview) return <ReviewAccess />;
  const reviewing = canReview && Boolean(readReviewSession(cookies().get(reviewCookie)?.value));
  return <Suspense><IPhoneOrders owner={searchParams.view === "owner"} initialShop={searchParams.shop} reviewEnabled={canReview} reviewing={reviewing} /></Suspense>;
}
