import type { Metadata } from "next";
import styles from "./reels.module.css";

const reel = "/media/reels/nutime-vbazaar-reel.mp4";

const shareTitle = "Instagram Reel";
const shareDescription = "Watch or download the 60-second Nutime reel on VBazaar.";
const shareImage = {
  url: "https://vbazaar.app/media/reels/nutime-instagram-reel-share.png",
  width: 1200,
  height: 630,
  alt: "Nutime and VBazaar logos above the words Instagram Reel",
};

export const metadata: Metadata = {
  title: "Nutime Reel · Virtual Bazaar",
  description: shareDescription,
  robots: { index: false, follow: true },
  openGraph: {
    type: "website",
    url: "https://vbazaar.app/nuttime/reels",
    title: shareTitle,
    description: shareDescription,
    siteName: "VBazaar",
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    title: shareTitle,
    description: shareDescription,
    images: [shareImage],
  },
};

export default function NutimeReelsPage() {
  return (
    <main className={styles.main}>
      <div className={styles.content}>
        <header className={styles.header}>
          <a href="/nuttime" className={styles.back}>← Nutime tour</a>
          <h1>Nutime Reel</h1>
          <p lang="fa" dir="rtl">ویدیوی کوتاه نات‌تایم</p>
        </header>
        <video
          className={styles.player}
          aria-label="60-second Nutime walkthrough reel"
          controls
          playsInline
          preload="none"
          poster="/media/reels/nutime-vbazaar-poster.webp"
          width={720}
          height={1280}
        >
          <source src={reel} type="video/mp4" />
          Your browser does not support video playback. Use the download button below.
        </video>
        <a className={styles.download} href={reel + "?download=1"} download="Nutime-VBazaar-Reel.mp4">
          <span>Download MP4</span>
          <span lang="fa" dir="rtl">دانلود ویدیو</span>
        </a>
        <p className={styles.details}>60 seconds · 14.4 MB · No audio</p>
      </div>
    </main>
  );
}
