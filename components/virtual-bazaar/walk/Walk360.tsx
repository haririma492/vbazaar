"use client";

/**
 * THE 360° WALK — the real video, not a reconstruction.
 *
 * The operator walked the place with an Insta360; this plays that walk back as
 * an equirectangular video wrapped round the visitor, at the camera's own
 * quality. The visitor cannot step off the path the camera took, but along it
 * everything is exactly as filmed:
 *
 *   stick up      walk on (the video plays forward; further up, faster)
 *   stick down    walk back (it plays backward)
 *   let go        stand still (it pauses)
 *   stick ←/→, a finger, or the phone itself   look round
 *   the bar at the bottom                      jump along the path
 *
 * ⚠️ BACKWARD IS SEEKING, NOT PLAYING. No browser plays a video in reverse, so
 * walking back steps `currentTime` down one seek at a time. It is only smooth
 * when the video has a keyframe every few frames: `scripts/splats/walk-video.md`
 * gives the ffmpeg line (`-g 10`). A camera's own file (a keyframe every
 * second or two) walks back in jerks.
 *
 * STEPPING INTO A SHOP (founder, 2026-10-10: "360 video mp4 quality and choice
 * to break away and enter in a shop"). `scenes/walks.json`
 * (`lib/splats/walks.ts`) puts DOORS on a walk: a moment of the video and a
 * direction in it. Near one, looking its way, «Step inside» cross-fades to
 * the shop's own video at its start; «Back to the street» cross-fades back to
 * the street at the door, still facing the row of shops. The shop's video starts loading
 * 6 s before its door, so the step is immediate.
 *
 *   ⚠️ ONE VIDEO PLAYS AT A TIME. The next one only loads (paused) while the
 *   visitor nears a door; the one left behind is released — its decoder
 *   memory too — as soon as the cross-fade ends. Two 8K videos at once crash
 *   a phone.
 *
 *   ⚠️ THE SPHERE TURNS, NOT THE VISITOR. Each video's sphere has a `spin`, so
 *   whatever the visitor faces when they step in becomes the shop video's
 *   forward: the view never jumps. Coming back out, the visitor faces what
 *   they faced going in — the shops, not the far side of the street. Doors are stored in the video's OWN frame (`yaw`, positive right),
 *   so `videoYaw = heading + spin`.
 *
 *   A SHOP FILMED WITH A PHONE (founder, 2026-10-10: the first interiors are
 *   iPhone videos) is FLAT, not 360°: a door to a phone video (`.mov`, kept
 *   privately by the uploader and shown through `/api/splats/walks/video`),
 *   a door ticked «flat», or any video that is not 2:1 is shown full screen
 *   as a plain <video> over the sphere — the same stick, the same fades, no
 *   looking round.
 *
 *   /vca/walk                               the walk visitors start on (walks.json `start`, else `startOf`'s street)
 *   /vca/walk?v=scenes/<scene>/<file>.mp4   a video in the scenes bucket
 *   /vca/walk?src=<url>                     any video (https, or this site); no doors
 *   …&debug=1                               resolution, buffering, rate
 *   …&edit=1                                place doors (operator token, like /vca/splat)
 */

import StoreLogo from "@/components/brand/StoreLogo";
import TourBazaarLink from "@/components/brand/TourBazaarLink";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import SteeringWheel from "./SteeringWheel";
import { ItemCard, ItemsEditor, PRODUCTS_PANEL_SHIFT } from "./WalkItems";
import { ProductCard } from "@/components/stores/Products";
import { isBookStore } from "@/lib/stores/store";
import { SoundEditor, WalkSound, sayAloud, usePhoneOneChannel } from "./WalkSound";
import WalkStats from "./WalkStats";
import { useAdminMode } from "@/lib/admin/useAdminMode";
import { productParam, shelfTourPath } from "@/lib/stores/productLink";
import { CutEditor } from "./WalkCut";
import { ShadowEditor } from "./WalkShadow";
import { ShelfEditor } from "./WalkShelves";
import { quadPoints, shelfNear } from "@/lib/splats/shelves";
import { coverOf, readKitShare, sharedSection, shelfMoment, trayByTime, trayCross, trayInside, wholeShelf, faShelfOrdinal, type KitShare, type ShopSection, type ShopShelf } from "@/lib/stores/kitRules";
import { noSave } from "@/components/kit/noSave";
import { isShortWalkPath } from "@/lib/stores/productLink";
import Watermark from "@/components/kit/Watermark";
import { useKit } from "@/components/kit/useKit";
import KitPanel, { type Lang as KitLang } from "@/components/kit/KitPanel";
import KitTray from "@/components/kit/KitTray";
import MusicPicker, { NO_MUSIC } from "@/components/kit/MusicPicker";
import StoreText from "@/components/brand/StoreText";
import TourSwitch from "@/components/brand/TourSwitch";
/** A store's slug from its walk's key (`scenes/store-<slug>/…`). */
const storeSlugOf = (key: string | null | undefined) => (key && /^scenes\/store-([a-z0-9-]+)\//.exec(key)?.[1]) || null;
import { radioSourceOf, type RadioSource } from "@/lib/radio";
import KitBridge from "@/components/kit/KitBridge";
import DeepZoom from "@/components/zoom/DeepZoom";
import { track } from "@/lib/visitors/track";
import { EAC_GLSL, type Projection } from "@/lib/splats/projection";
import { isPrivateVideoKey, mediaPath, toMediaUrl } from "@/lib/splats/media";
import { directMediaUrl, forgetDirectMedia } from "@/lib/splats/directMedia";
import { STORE_RE, checkCatalogue, productOf, storeOfScene, unitPriceSay, type Aisle, type Catalogue, type Product } from "@/lib/splats/catalogue";
import { TURN_COLS, bandProfile, ringShift, turnRate } from "@/lib/splats/walkTurn";
import { FILM_FPS, SPEED_DEFAULT, defaultSpeedOf, driveRate, placeOf, speedAt } from "@/lib/splats/pace";
import { deviceQuaternion, hasDeviceOrientation, requestDeviceOrientation, screenAngle } from "../scene/deviceOrientation";
import { armAdminMode, readAdminToken } from "@/lib/admin/useAdminMode";
import { followZoneThroughWalk } from "./followZone";
import {
  DEFAULT_PITCH, DOOR_PHOTO_MS, musicOf, DOOR_SIZE, PRELOAD_DT, addDoor, angleDiff, doorsAround, signAt, sortPins, startOf, type SignPin, doorsNear, emptyWalks, isFlatDoor, isSiteOnlyDoor, isSiteUrl, isPhoneCopy, isReverseCopy, reverseKeyOf, doorPhotoOf, logoOf, isPhoneVideoKey, isVideoKey, isWalkKey,
  entryOf, faceOf, storeFaceOf, itemHitAt, itemsAt, coversAt, zoomsAt, outlineAt, quadBox, type WalkZoom, specialSay, type ItemPin, type WalkItem, looksFlat, parseWalks, phoneKeyOf, removeDoor, returnPoint, setProjection, setHide, setTagsFrom, setTilt, hideFacing, hideAt, HIDE_WIDTH, HIDE_TOP, setStart, updateDoor, walkOf, wrapAngle, type WalkDoor, type Walks,
  radiosOf,
} from "@/lib/splats/walks";

/**
 * How fast the pedal plays the walk (1 = as filmed). One speed: the founder
 * (2026-10-10) found the Slow/Normal/Fast button extra next to self-drive's
 * slow and fast.
 */
const PEDAL_RATE = 1;
/**
 * SELF-DRIVE (founder, 2026-10-10: "add two self drive button below the
 * wheel one slow one faster however, still shopper can enter a store while
 * on self drive"): the walk plays on by itself; the wheel, the pedals and the
 * keys still work over it, and a tap on a door's sign still steps inside
 * (which ends the drive — the shop is looked round, not driven through).
 */
/**
 * ⚠️ THE SAME SPEED ON EVERY WALK (owner, 2026-11-03: "Slow and Fast … work
 * regardless of the speed of walk of photographer and is always standard").
 * ⚠️ A SPEED BAR, NOT SLOW AND FAST (owner, 2026-11-04: "Slow and Fast is not
 * good enough, the slow end of this bar should be really slow"): «Walk» or
 * «Back» drives, at the bar's speed in metres a second (`lib/splats/pace.ts`:
 * 0.05 m/s, a creep, to 1.6 m/s), turned into a rate from the walk's measured
 * `pace`. The bar's place is kept on the device.
 */
type Drive = "on" | "back";
// ".v2": the default changed (0.3 → 0.225 m/s, 2026-11-06); a speed kept from before would have hidden it.
/**
 * The view opens 15% closer than the 75° it was (owner, 2026-11-06: "lets make the free tour 15% closer to
 * shelves (I moved myself closer and the result is better)"): everything 15% bigger on screen, i.e.
 * tan(fov/2) ÷ 1.15 → 67.4°. Pinch and the wheel still zoom from there (30–100°).
 */
const START_FOV = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(75 / 2)) / 1.15));
/** How fast holding the wheel's middle zooms (the field of view changes by e^rate a second). */
const ZOOM_RATE = 0.8;
const SPEED_KEY = "vb.walk.speed.v4"; // v4: the default is 7 fps on every walk (owner, 2026-11-06), so everyone starts there
/**
 * The walk's reversed copy and who is in charge of the picture. «idle»: the
 * walk's own video; «entering»: the reversed copy is seeking to the same spot
 * (the picture stays on the walk's own frame); «on»: the reversed copy plays;
 * «leaving»: the walk's own video is seeking back to the spot (the picture
 * stays on the reversed copy's frame). The picture changes only once the video
 * taking over shows that very frame, so walking back never jumps or goes black.
 */
type Twin = { video: HTMLVideoElement; texture: THREE.VideoTexture | null; phase: "idle" | "entering" | "on" | "leaving"; since: number };
/** Full steering turns this fast (rad/s). */
const TURN_RATE = 0.8;
/** How long starting, stopping and turning take to settle (s). */
const EASE_S = 0.35;
/** Facing further than this from the video's forward (rad, ~100°), walking on plays the walk backwards; back under ~80°, forwards again. */
const FACE_BACK = 1.75;
/** Below this the walk stands still. */
const DEAD = 0.04;
/**
 * Forward slower than this is stepped by seeks. ⚠️ It was 0.25, and a walk
 * filmed at a brisk pace made Slow fall under it (0.3 m/s ÷ 2.25 m/s = 0.13):
 * Slow became a chain of seeks in a heavy video and froze (owner, 2026-11-03).
 * Every current browser plays a muted video down to 1/16 speed.
 */
const MIN_PLAY_RATE = 0.0625;
/** The cross-fade between the street and a shop (ms). */
const FADE_MS = 400;
/** A door's sign floats this far out, in the direction its pins give (`signAt`). */
const MARK_R = 20;
/**
 * ⚠️ THE OPERATOR UNDER THE CAMERA (founder, 2026-10-21: "remove my top of head
 * (the photographer) from this view … filming is done, block that view now").
 * The walks were filmed with the camera held over the head, so the head sits
 * straight down. A dark cap covers the floor this many degrees round it on
 * every 360° walk, solid inside `NADIR_SOLID` and fading out to the edge.
 * `?nadir=<deg>` tries another size (0 = off).
 */
const NADIR_DEG = 30;
const NADIR_SOLID = 0.7;
const UP = new THREE.Vector3(0, 1, 0);
/** `?v=` as it was always accepted (a little looser than `isWalkKey`). */
const V_RE = /^scenes\/[a-z0-9-]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.mp4$/;

function safeSrc(raw: string): string | null {
  try {
    const u = new URL(raw, window.location.href);
    if (u.protocol === "https:" || u.origin === window.location.origin) return u.href;
    if (u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname)) return u.href;
  } catch {
    /* fall through */
  }
  return null;
}

let basePromise: Promise<string | null> | null = null;
/** The scenes bucket's public address (`/api/splats/config`), asked once. */
function sceneBase(): Promise<string | null> {
  basePromise ??= fetch("/api/splats/config", { cache: "no-store" })
    .then((r) => r.json() as Promise<{ base: string | null }>)
    .then(({ base }) => (base ? base.replace(/\/+$/, "") : null))
    .catch(() => null);
  return basePromise;
}

/** A walk sound's address (`Walk.audio`), in the public bucket. */
async function soundSrc(key: string): Promise<string | null> {
  const base = await sceneBase();
  return base ? `${base}/${key}` : null;
}

const isTouch = () => (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches) ?? false;

const phoneCopies = new Map<string, Promise<boolean>>();
/** Whether the lighter phone copy (`<name>-phone.mp4`) was uploaded next to a walk: one HEAD, remembered. */
function hasPhoneCopy(url: string): Promise<boolean> {
  let p = phoneCopies.get(url);
  if (!p) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 3000);
    p = fetch(url, { method: "HEAD", signal: ac.signal, cache: "no-store" }).then((r) => r.ok).catch(() => false).finally(() => clearTimeout(timer));
    phoneCopies.set(url, p);
  }
  return p;
}

/**
 * Where a video key is played from. A phone (a touch screen) gets the 4K
 * `-phone.mp4` copy when one was uploaded next to the original — same
 * timeline, same frame, so the doors fit both. A phone video of a shop
 * (`masters/…`) comes through the server's short-lived link.
 */
/** `rev`: the walk's cut count (`Walk.rev`) — a cut video keeps its name, so the address changes instead. */
async function srcFor(key: string, rev?: number): Promise<string | null> {
  if (isPhoneVideoKey(key)) return `/api/splats/walks/video?key=${encodeURIComponent(key)}`;
  // ⚠️ THE WALK VIDEOS ARE PRIVATE (owner, 2026-11-06): every one is played
  // through `/api/media`, which hands this visitor a link that expires
  // (`lib/splats/media.ts`), never from the public bucket.
  const base = isPrivateVideoKey(key) ? "/api/media" : await sceneBase();
  if (!base) return null;
  const r = rev ? `?r=${rev}` : "";
  // ⚠️ EVERY SHOPPER WALKS THE 4K COPY (owner, 2026-11-03: "Easy & convenient
  // and seamless and no-brainer Maneuver inside the store is the make and break
  // of this business"). The full-size copy (5.7K–8K) is past what most
  // computers decode in hardware, so Fast stuttered and every seek stalled;
  // swapping copies mid-walk froze it worse. The 4K copy is the same walk, same
  // trim. The operator's pages (?edit=1, ?spots=1) keep the full-size copy.
  const operator = typeof window !== "undefined" && /[?&](edit|spots)=1\b/.test(window.location.search);
  if (!operator && !isPhoneCopy(key)) {
    const phone = `${base}/${phoneKeyOf(key)}${r}`;
    if (await hasPhoneCopy(phone)) return phone;
  }
  return `${base}/${key}${r}`;
}

async function loadWalks(): Promise<Walks> {
  try {
    const res = await fetch("/api/splats/walks", { cache: "no-store" });
    const json = await res.json();
    return json?.ok ? parseWalks(json.walks) : emptyWalks();
  } catch {
    // ⚠️ NO WALKS IS NOT AN ERROR: the single-video walk works without them.
    return emptyWalks();
  }
}

const mmss = (t: number) => (Number.isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : "–:––");
/** A shop's website, in a new tab that cannot reach back into the walk. */
function openSite(url: string | null | undefined) {
  if (isSiteUrl(url)) window.open(url, "_blank", "noopener,noreferrer");
}

const shortKey = (k: string | null) => (k ? k.replace(/^(scenes|masters)\//, "") : "(a video by address)");

/** One video on screen (or loading for it): a sphere round the visitor, or flat over everything. */
type Layer = {
  key: string | null;
  video: HTMLVideoElement;
  /** Flat by its door or its key; else decided by its shape when its size is known. */
  forcedFlat: boolean;
  flat: boolean;
  spin: number;
  texture: THREE.VideoTexture | null;
  material: THREE.MeshBasicMaterial | null;
  mesh: THREE.Mesh | null;
  ready: Promise<void>;
  fail: (why: string) => void;
  released: boolean;
  purpose: "main" | "door" | "back";
  /** How it holds its picture when its shape does not say (its walk's `projection`, or ?proj= to try one). */
  projection: Projection | null;
  /** The walk played backwards (`-reverse.mp4`), which «Back» plays instead of seeking (`lib/stores/reverse.ts`). */
  rev?: Twin;
};

/**
 * A PRICE TAG ON A STICK (founder, 2026-10-18: "the label need to be pined on
 * the product on top of product … we need like a stick that holds the price
 * tag up attached to the product"): the tag — name and price, or for a special
 * a red «SPECIAL» with the old price crossed out — held up on a stick whose
 * foot (a dot) is the product's own spot. Drawn once; `foot` is where that
 * spot is, as a share of the height from the bottom (`Sprite.center`).
 */
/**
 * ⚠️ A LIGHT, NOT A TAG (owner, 2026-11-04: "remove the tag on each book
 * because they are distracting replacing them by a light a circle that is
 * turned green and when shopper or owner … click anywhere on that product
 * (book) boundary … the option to add to basket (or for owner the option to
 * add info) will open"). A small glowing circle on the product's middle;
 * the whole product (`WalkItem.size`) is what a tap finds (`itemHitAt`).
 * Only a special keeps its big red tag. To its owner, a product still waiting
 * for a name or a price glows amber.
 */
export type Light = "green" | "amber";
const LIGHT_COLOUR: Record<Light, [string, string]> = { green: ["#5dff8f", "rgba(40,220,110,"], amber: ["#ffd24a", "rgba(245,170,20,"] };
const lightTextures = new Map<Light, THREE.CanvasTexture>();
function lightTexture(kind: Light): THREE.CanvasTexture {
  const had = lightTextures.get(kind);
  if (had) return had;
  // ⚠️ ONE GREEN DOT, NO GLOW (owner, 2026-11-04: "make the light on each book
  // green, with two nested circle (twice as large…)"; "remove the second larger
  // circle, leave the aura…"; then: "turn off the aura around the green circle
  // and make green circle 15% smaller"). A full green dot with a thin dark edge,
  // so it reads on a white spine; the canvas is the dot.
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const [core] = LIGHT_COLOUR[kind];
  g.beginPath();
  g.arc(n / 2, n / 2, n * 0.44, 0, Math.PI * 2);
  g.fillStyle = core;
  g.fill();
  g.lineWidth = n * 0.06;
  g.strokeStyle = "rgba(0,0,0,0.45)";
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  lightTextures.set(kind, t);
  return t;
}
/** The dot's width on the sphere (`MARK_R` away): about 1.25° across (15% smaller than the dot of the glowing light). */
const LIGHT_W = 0.47;

/**
 * A SHELF'S ZOOM PHOTO (owner, 2026-11-11: "once switch its focus on this shelf … zoom in and out and read labels";
 * `WalkZoom` in `lib/splats/walks.ts`): a white disc with a magnifying glass, pinned on the shelf like a light but
 * four times as wide, so it reads as a key and not as a product. A tap opens the shelf's stitched photo.
 */
const ZOOM_W = 1.9;
let zoomTex: THREE.CanvasTexture | null = null;
function drawZoomMark(g: CanvasRenderingContext2D, n: number) {
  g.beginPath();
  g.arc(n / 2, n / 2, n * 0.45, 0, Math.PI * 2);
  g.fillStyle = "rgba(255,255,255,0.94)";
  g.fill();
  g.lineWidth = n * 0.035;
  g.strokeStyle = "#0b7a43";
  g.stroke();
  // The glass: a ring, its handle, and a plus inside it.
  g.lineCap = "round";
  g.strokeStyle = "#0b3d2a";
  g.lineWidth = n * 0.07;
  g.beginPath();
  g.arc(n * 0.45, n * 0.45, n * 0.17, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(n * 0.58, n * 0.58);
  g.lineTo(n * 0.72, n * 0.72);
  g.stroke();
  g.lineWidth = n * 0.045;
  g.beginPath();
  g.moveTo(n * 0.37, n * 0.45); g.lineTo(n * 0.53, n * 0.45);
  g.moveTo(n * 0.45, n * 0.37); g.lineTo(n * 0.45, n * 0.53);
  g.stroke();
}
function zoomTexture(): THREE.CanvasTexture {
  if (zoomTex) return zoomTex;
  const n = 192, c = document.createElement("canvas");
  c.width = c.height = n;
  drawZoomMark(c.getContext("2d")!, n);
  zoomTex = new THREE.CanvasTexture(c);
  zoomTex.colorSpace = THREE.SRGBColorSpace;
  return zoomTex;
}

/**
 * THE TIDY AGENT'S COVERS (owner, 2026-11-06): a store product on a made-up stand, drawn over clutter in the video
 * (`lib/stores/tidy.ts`). One texture per picture, shared by every walk that shows it, so it is loaded once.
 */
const coverTextures = new Map<string, THREE.Texture>();
function coverTexture(url: string): THREE.Texture {
  const had = coverTextures.get(url);
  if (had) return had;
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  coverTextures.set(url, t);
  return t;
}

const TAG_W = 560;
/**
 * A SHELF'S NAME ON ITS BORDER (owner, 2026-11-12: "the borders of each shelf and their name will be visible to
 * them so shoppers can decide to approach or pass"): a green plate with the name in white, English and Farsi when
 * it has both, sitting in the border's top left corner.
 */
const SHELF_NAME_H = 1.15;
const shelfNameTex = new Map<string, { texture: THREE.CanvasTexture; aspect: number }>();
function shelfNameTexture(en: string, fa?: string): { texture: THREE.CanvasTexture; aspect: number } {
  const key = `${en}|${fa ?? ""}`;
  const had = shelfNameTex.get(key);
  if (had) return had;
  const cut = (v: string) => (v.length > 26 ? `${v.slice(0, 25)}…` : v);
  const text = fa && fa !== en ? `${cut(en)}  ·  ${cut(fa)}` : cut(en);
  const c = document.createElement("canvas");
  const h = 96, font = "800 54px system-ui, 'Vazirmatn', sans-serif";
  let g = c.getContext("2d")!;
  g.font = font;
  c.width = Math.min(2048, Math.ceil(g.measureText(text).width) + 56);
  c.height = h;
  g = c.getContext("2d")!;
  g.beginPath();
  g.roundRect(3, 3, c.width - 6, h - 6, 20);
  g.fillStyle = "rgba(14,110,58,0.94)";
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = "#35e07a";
  g.stroke();
  g.font = font;
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, h / 2 + 3, c.width - 30);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const made = { texture, aspect: c.width / h };
  shelfNameTex.set(key, made);
  return made;
}
function tagTexture(item: WalkItem, listPrice?: string): { texture: THREE.CanvasTexture; aspect: number; foot: number } {
  const sp = item.special;
  const en = item.label.en.length > 22 ? `${item.label.en.slice(0, 21)}…` : item.label.en;
  const price = sp?.now ?? listPrice ?? "";
  const tagH = sp ? 330 : price ? 220 : 140;
  const stick = 150, dot = 22;
  const c = document.createElement("canvas");
  c.width = TAG_W;
  c.height = tagH + stick + dot * 2;
  const g = c.getContext("2d")!;
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  };
  // The stick, then the foot on the product.
  const cx = TAG_W / 2, footY = tagH + stick + dot;
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.fillRect(cx - 5, tagH - 4, 14, stick + 4);
  g.fillStyle = "#f4f4f4";
  g.fillRect(cx - 7, tagH - 4, 14, stick + 4);
  g.beginPath();
  g.arc(cx, footY, dot, 0, Math.PI * 2);
  g.fillStyle = sp ? "#d61424" : "#00B8C8";
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = "#fff";
  g.stroke();
  // The tag.
  box(8, 8, TAG_W - 16, tagH - 16, 30);
  g.fillStyle = sp ? "rgba(214,20,36,0.95)" : "rgba(10,22,28,0.9)";
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = sp ? "#fff" : "#00B8C8";
  g.stroke();
  g.textAlign = "center";
  if (sp) {
    g.fillStyle = "#ffe14d";
    g.font = "900 64px system-ui, sans-serif";
    g.fillText("SPECIAL", cx, 84);
    g.fillStyle = "#fff";
    g.font = "700 40px system-ui, sans-serif";
    g.fillText(en, cx, 146);
    g.font = "600 44px system-ui, sans-serif";
    g.fillStyle = "rgba(255,255,255,0.8)";
    const wasW = g.measureText(sp.was).width;
    g.fillText(sp.was, cx, 210);
    g.fillRect(cx - wasW / 2 - 6, 194, wasW + 12, 5);
    g.fillStyle = "#fff";
    g.font = "900 84px system-ui, sans-serif";
    g.fillText(sp.now, cx, 298);
  } else {
    g.fillStyle = "#fff";
    g.font = "700 46px system-ui, sans-serif";
    g.fillText(en, cx, price ? 84 : 88);
    if (price) {
      g.fillStyle = "#ffd75e";
      g.font = "900 76px system-ui, sans-serif";
      g.fillText(price, cx, 176);
    }
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: c.height / c.width, foot: 1 - footY / c.height };
}

/** What the screen shows about the engine, a few times a second. */
type View = {
  key: string | null;
  inside: number;
  flat: boolean;
  near: WalkDoor[];
  /** Inside a shop: the website its door names, if any. */
  site: string | null;
  atEnd: boolean;
  busy: boolean;
};

type Engine = {
  video: () => HTMLVideoElement;
  setMove: (x: number, y: number) => void;
  /** The wheel's middle held: −1 zoom in, 1 zoom out, 0 not held. */
  setZoom: (z: number) => void;
  setGyro: (on: boolean) => void;
  /** Self-drive on or back (at `setSpeed`'s speed), or null: only the wheel's pedals and the keys walk. */
  setDrive: (drive: Drive | null) => void;
  /** The speed bar's speed, in metres a second. */
  setSpeed: (speed: number) => void;
  /** The bar: `exact` when the finger is lifted; while dragging, one seek at a time. */
  seekTo: (t: number, exact: boolean) => void;
  /** Inside a tap: start the video, so a phone that refuses play() without one lets it walk on. */
  kick: () => void;
  /** Hold the walk still for `ms` (the door photo is on screen). */
  hold: (ms: number) => void;
  /** The photographer's turn at this moment of the walk (rad/s, + right), read from the picture. */
  turn: () => number;
  setWalks: (w: Walks) => void;
  enter: (door: WalkDoor) => void;
  back: () => void;
  /** Cross-fade to another walk video from its start — the next or previous aisle of a store. */
  goToWalk: (key: string) => void;
  /** Where the visitor is, in the current video's own frame (the operator's «Door here»). */
  here: () => { key: string | null; t: number; yaw: number; pitch: number; flat: boolean; projection: Projection | null; halfFov: number };
  /** The locked zone (`Walk.hide`) off, while the operator sets it. */
  setLockOff: (off: boolean) => void;
  /** Jump to a door's moment and face it. */
  goTo: (door: WalkDoor) => void;
  /** Jump to a product's moment and face its light (a product link, `?p=`). */
  goToItem: (item: WalkItem) => void;
  /** The view on screen as a picture, taken right after the next frame is drawn (the «Share» key). */
  snapshot: () => Promise<Blob | null>;
  /** Edit mode: the next tap on the picture is a sign pin (null: taps are a visitor's again). */
  setPick: (f: ((pin: SignPin) => void) | null) => void;
  /** Edit mode: the door being placed, its sign shown as it is pinned. */
  setPreview: (door: WalkDoor | null) => void;
  /** Edit mode: the next tap on the picture is an item's pin (`ItemPin`: a fraction of a flat frame, or a direction). */
  setItemPick: (f: ((pin: ItemPin) => void) | null) => void;
  /** Edit mode: the item being placed, its dot shown as it is pinned. */
  setItemPreview: (item: WalkItem | null) => void;
  /** A shelf's zoom photo is open over the walk: the video stops and nothing is drawn or steered until it closes. */
  setPaused: (on: boolean) => void;
  /** The shelves' borders, names and 🔍 drawn on the picture: for the operator's editor only (`shelfMarks`). */
  setShelfMarks: (on: boolean) => void;
  /** A tap on an item's dot. */
  setOnItem: (f: ((item: WalkItem) => void) | null) => void;
  /** What an item's tag says as its price: the store's list where it has one (`productOf`), else its own. */
  setPriceText: (f: (item: WalkItem) => string | undefined) => void;
  /** What an item's tag says as its name: the store's list where it has one (the owner names products found in a video). */
  setLabelOf: (f: (item: WalkItem) => WalkItem["label"]) => void;
  /** Which light an item shows (`Light`): amber to the store's owner while it waits for a name or a price. */
  setLightOf: (f: (item: WalkItem) => Light) => void;
  /** The product whose card is open (its id), outlined on the picture so it is clear which one it is; null for none. */
  setHighlight: (id: string | null) => void;
  /** Turn smoothly to the way this walk should be faced on entering it (`faceOf`): a store's right-hand shelf. */
  faceIn: () => void;
  /** Jump to a moment of this video (stands there). */
  seek: (t: number) => void;
  /**
   * THE PASTRY REDESIGN (owner, 2026-11-15: "moving from a full virtual walk with odd and confusing looking labels
   * and green circles on items into … solid e-commerce features"). On: no product lights, tags or specials are drawn
   * or tapped, and a plain tap on the picture is `onPlainTap` (stop / walk on).
   */
  setKit: (on: boolean, onPlainTap: (() => void) | null) => void;
  /** The shelves the tray follows (their borders), and who is told when the shelf on screen changes (`trayShelf`). */
  setTray: (shelves: Array<{ id: string; outline: Array<{ t: number; c: number[] }>; trayAt?: number; trayEnd?: number }> | null, start: string | null, onChange: ((id: string | null, dir?: 1 | -1, hide?: boolean) => void) | null) => void;
  /** Where a shelf (or, with `quad`, a part of its photo) is on the screen now, in the walk area's pixels; null when out of view. */
  shelfOnScreen: (outline: Array<{ t: number; c: number[] }>, quad: number[] | null) => { poly: Array<[number, number]>; cover: number } | null;
  /** Turn to face a direction of this walk (yaw, pitch); nothing on a flat video. */
  face: (yaw: number, pitch: number) => void;
};

/**
 * THE STORE'S REAL DOOR on the hallway wall (owner, 2026-10-30: "the door of
 * the store should be EXACTLY as the real door of each store"): its photo,
 * `door.size` radians wide (`DOOR_SIZE` when not given), its height from the
 * photo's own shape once it has loaded. Until then it is a blank of a door's
 * shape, so nothing jumps.
 */
function doorTexture(door: WalkDoor, setSize: (w: number, h: number) => void): THREE.Texture {
  const w = 2 * MARK_R * Math.tan((door.size ?? DOOR_SIZE) / 2);
  setSize(w, w * 1.6);
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  const t = loader.load(door.image!, (tex) => {
    const img = tex.image as { width: number; height: number };
    if (img?.width) setSize(w, (w * img.height) / img.width);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A door's sign — «Step inside · name» (and the Persian name) on an amber card — drawn once. */
function signTexture(en: string, fa?: string, site = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 300;
  const g = c.getContext("2d")!;
  const r = 36;
  g.beginPath();
  g.moveTo(r, 8);
  g.arcTo(632, 8, 632, 292, r);
  g.arcTo(632, 292, 8, 292, r);
  g.arcTo(8, 292, 8, 8, r);
  g.arcTo(8, 8, 632, 8, r);
  g.closePath();
  g.fillStyle = "rgba(120,72,6,0.72)";
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = "rgba(252,211,77,0.95)";
  g.stroke();
  g.textAlign = "center";
  g.fillStyle = "rgba(255,251,235,1)";
  g.shadowColor = "rgba(0,0,0,0.8)";
  g.shadowBlur = 8;
  g.font = "700 54px system-ui, sans-serif";
  g.fillText(site ? "Visit website ↗" : "Step inside ›", 320, fa ? 92 : 112);
  g.font = "600 50px system-ui, sans-serif";
  g.fillText(en.length > 20 ? `${en.slice(0, 19)}…` : en, 320, fa ? 168 : 200);
  if (fa) {
    g.font = "600 46px system-ui, sans-serif";
    g.direction = "rtl";
    g.fillText(`${site ? "وبسایت" : "ورود"} · ${fa.length > 18 ? `${fa.slice(0, 17)}…` : fa}`, 320, 246);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** `walkKey`: the walk to open when the address names none (`/walk/<store>`, a published store's short address). */
export default function Walk360({ walkKey }: { walkKey?: string } = {}) {
  const keyProp = useRef(walkKey);
  const host = useRef<HTMLDivElement>(null);
  const flatHost = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "walking" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The store's door photo, up for its first `DOOR_PHOTO_MS` (3 s; owner, 2026-11-03, 2026-11-06 and 2026-11-23). */
  const [doorPhoto, setDoorPhoto] = useState<{ url: string; out: boolean } | null>(null);
  const doorShown = useRef<string | null>(null);
  /** A product link (`?p=<n>`, the Instagram pathway): open the walk facing that product, its card open. */
  const deepItem = useRef<number | null>(null);
  /** Set once for the whole visit: the door photo is skipped on a product link (`deepItem` is cleared once used). */
  const deepLinked = useRef(false);
  /** A share key's link (owner, 2026-11-15: "receivers should end up exactly on the same spot on walking tour and the
   *  same photo should be made open"): `?shelf=&section=&product=`. Kept in the address, like `?p=`. */
  const deepShare = useRef<KitShare | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    deepItem.current = productParam(q.get("p"));
    // A shared shelf, section or product (the pastry kit's share keys) skips the door photo too.
    deepShare.current = readKitShare(q);
    deepLinked.current = deepItem.current !== null || deepShare.current !== null;
  }, []);
  const [time, setTime] = useState({ now: 0, total: 0 });
  /** Where the shopper's finger holds the bar (null: not holding it). The bar shows this, never the video's catching-up time. */
  const [dragT, setDragT] = useState<number | null>(null);
  const [drive, setDrive] = useState<Drive | null>(null);
  const [speed, setSpeed] = useState(SPEED_DEFAULT);
  /** Whether the shopper chose a speed (kept on the device); until then the bar follows each walk's 7 fps. */
  const speedChosen = useRef(false);
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(SPEED_KEY));
      if (v > 0) { speedChosen.current = true; setSpeed(speedAt(placeOf(v))); }
    } catch { /* no storage: the bar starts at 7 fps */ }
  }, []);
  /** The item whose card is open (a tap on its dot). */
  const [card, setCard] = useState<WalkItem | null>(null);
  // A shelf's zoom photo, open over the walk: the walk stops drawing and steering until it is closed.
  const [zoomOpen, setZoomOpen] = useState<WalkZoom | null>(null);
  useEffect(() => { engine.current?.setPaused(Boolean(zoomOpen)); }, [zoomOpen]);
  /** The product whose card is open, outlined on the walk (`setHighlight`). */
  const [lit, setLit] = useState<string | null>(null);
  /** The product list of the store this video belongs to (`lib/splats/catalogue.ts`), or null. */
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  /**
   * THE STORE'S OWNER ON THE WALK (owner, 2026-11-04: "when shopper or owner
   * (for the reason of adding price and title) click anywhere on that product
   * … for owner the option to add info will open"). Signed in on the store's
   * page (its cookie), or the operator: a tap on a product opens its card of
   * questions (name, unit, price…), the same as on the store's page, and a
   * product still waiting for a name or a price glows amber.
   */
  const [owner, setOwner] = useState<{ api: string; products: Product[]; book?: boolean } | null>(null);
  const [ownerCard, setOwnerCard] = useState<number | null>(null);
  /**
   * THE OWNER SEES IT AS A SHOPPER (owner, 2026-11-10, showing the walk in a browser signed in as operator: "when
   * we click on a green label item it asks to enter the price and other info rather than Add to basket"). A switch
   * on the walk, only for the store's owner or the operator, kept on the device: a tap then opens the shopper's
   * card. `?shopper=1` on the link does the same for that visit.
   */
  // The operator starts in the shopper's view (owner, 2026-11-10: "we need Shoppers's view not owner's view"); a store's
  // owner, signed in with the store's password, starts in the owner's view. Either one's own choice is kept.
  const [asShopper, setAsShopper] = useState(false);
  const viewChosen = useRef(false);
  // The walk's PPD and FPS show only in admin mode (AAA, the admin token; owner, 2026-11-11).
  const adminMode = useAdminMode();
  const statsVideo = useCallback(() => engine.current?.video() ?? null, []);
  useEffect(() => {
    try {
      const kept = window.localStorage.getItem("vb.walk.asShopper");
      if (new URLSearchParams(window.location.search).get("shopper") === "1") { viewChosen.current = true; setAsShopper(true); }
      else if (kept === "1" || kept === "0") { viewChosen.current = true; setAsShopper(kept === "1"); }
    } catch { /* private window: the start for who is signed in */ }
  }, []);
  const asShopperRef = useRef(asShopper);
  asShopperRef.current = asShopper;
  /** The store's aisles (its shelf videos, in order), for Next / Previous. */
  const [aisles, setAisles] = useState<Aisle[]>([]);
  /** The store whose Shelf Tour exists (its slug), for the «Shelf Tour | Free Tour» switch. */
  const [tourOf, setTourOf] = useState<string | null>(null);
  const [debug, setDebug] = useState(false);
  const [info, setInfo] = useState("");
  const [diag, setDiag] = useState("");
  const [view, setView] = useState<View>({ key: null, inside: 0, flat: false, near: [], site: null, atEnd: false, busy: false });
  const [walks, setWalks] = useState<Walks>(emptyWalks());
  const [editing, setEditing] = useState(false);
  /** ?spots=1 (the operator, from /stores/areas): «Door spot here» marks where a store's door can go on the hallway. */
  const [spotMode, setSpotMode] = useState(false);
  useEffect(() => { engine.current?.setShelfMarks(editing); }, [editing, phase]);
  const [spotSaid, setSpotSaid] = useState<string | null>(null);
  /** ?edit=1 in a browser not signed in as operator: ask here, rather than show nothing. */
  const [needSignIn, setNeedSignIn] = useState(false);
  /** The walks as last read from (or saved to) the server: the `base` of a merged save. */
  const serverWalks = useRef<Walks>(emptyWalks());

  useEffect(() => {
    const el = host.current;
    const flatEl = flatHost.current;
    if (!el || !flatEl) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.get("v") && !params.get("src") && keyProp.current) params.set("v", keyProp.current);
    /** The address follows the walk on screen. Leaving a store's short address (/walk/<store>) for another walk, it becomes the long one. */
    const addressTo = (key: string) => {
      try {
        const u = new URL(window.location.href);
        if (isShortWalkPath(u.pathname)) { u.pathname = "/vca/walk"; u.searchParams.delete("p"); }
        u.searchParams.set("v", key);
        window.history.replaceState(null, "", u.toString());
      } catch { /* the address is a convenience */ }
    };
    /** The operator's pages read the walk's own video: no reversed twin there. */
    const noReverse = params.get("edit") === "1" || params.get("spots") === "1";
    const debugOn = params.get("debug") === "1";
    setDebug(debugOn);
    // ?debug=1&fade=<ms>: a slower cross-fade, to look at it (and screenshot it).
    const fadeMs = params.get("debug") === "1" && Number(params.get("fade")) > 0 ? Math.min(10000, Number(params.get("fade"))) : FADE_MS;
    setEditing(params.get("edit") === "1" && Boolean(readAdminToken()));
    // ⚠️ SAY SO (founder, 2026-10-12, on staging: "this does not have the panel …
    // although operator is logged in"). The sign-in is kept per site address;
    // without it the edit panel silently did not appear.
    setNeedSignIn((params.get("edit") === "1" || params.get("spots") === "1") && !readAdminToken());
    setSpotMode(params.get("spots") === "1" && Boolean(readAdminToken()));
    let disposed = false;

    // ⚠️ A browser that has turned off 3D graphics (Chrome does after its graphics process crashed a few times,
    // until it is restarted; or hardware acceleration is off) refuses the WebGL context. Said on the screen, never
    // a crash of the whole page (2026-11-06, the owner's Chrome: "Error creating WebGL context").
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false });
    } catch {
      setError("This browser has turned off 3D graphics, so the walk cannot be shown. Close the browser completely (every window) and open it again; if it still says this, turn on «Use graphics acceleration when available» in the browser's settings (System). · مرورگر گرافیک سه‌بعدی را خاموش کرده است: مرورگر را کامل ببندید و دوباره باز کنید.");
      setPhase("error");
      return;
    }
    // The graphics memory ran out mid-walk: the browser may give the picture back by itself; say what happened.
    renderer.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      setNotice("The browser ran out of graphics memory and paused the picture. Close other tabs or videos; if it stays black, reload the page.");
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(START_FOV, el.clientWidth / el.clientHeight, 0.1, 200);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const geometry = new THREE.SphereGeometry(50, 128, 64);
    geometry.scale(-1, 1, 1); // seen from inside

    // The cap over the operator's head (`NADIR_DEG`): over the videos (0, 1),
    // under the doors' signs and the price tags (10, 11).
    /** Edit mode, Lock tab open: the view turns freely, to find the photographer. */
    let lockOff = false;
    const nadirParam = params.get("nadir");
    const nadirDeg = nadirParam !== null && Number.isFinite(Number(nadirParam)) ? THREE.MathUtils.clamp(Number(nadirParam), 0, 90) : NADIR_DEG;
    const nadirRad = THREE.MathUtils.degToRad(nadirDeg);
    const nadirCanvas = document.createElement("canvas");
    nadirCanvas.width = 1;
    nadirCanvas.height = 64;
    const nctx = nadirCanvas.getContext("2d")!;
    // The canvas's top is the cap's edge, its bottom straight down.
    const ngrad = nctx.createLinearGradient(0, 0, 0, 64);
    ngrad.addColorStop(0, "rgba(22,22,24,0)");
    ngrad.addColorStop(1 - NADIR_SOLID, "rgba(22,22,24,1)");
    ngrad.addColorStop(1, "rgba(22,22,24,1)");
    nctx.fillStyle = ngrad;
    nctx.fillRect(0, 0, 1, 64);
    const nadirTexture = new THREE.CanvasTexture(nadirCanvas);
    nadirTexture.colorSpace = THREE.SRGBColorSpace;
    const nadirGeometry = new THREE.SphereGeometry(45, 64, 8, 0, Math.PI * 2, Math.PI - Math.max(nadirRad, 1e-3), Math.max(nadirRad, 1e-3));
    nadirGeometry.scale(-1, 1, 1);
    const nadirMaterial = new THREE.MeshBasicMaterial({ map: nadirTexture, transparent: true, depthTest: false, depthWrite: false });
    const nadir = new THREE.Mesh(nadirGeometry, nadirMaterial);
    nadir.renderOrder = 5;
    nadir.visible = false;
    scene.add(nadir);

    let walksNow: Walks = emptyWalks();
    let current: Layer | null = null;
    let pending: Layer | null = null;
    /** The doors stepped through, innermost last: «Back to the street» pops one. */
    const trail: Array<{ key: string; door: WalkDoor; yaw: number }> = [];
    let busy = false;
    let fade: { from: Layer; to: Layer; start: number; done: () => void } | null = null;

    // ── A video: made, loaded (paused, at its moment), shown, released ────
    const errorText = (l: Layer) => {
      if (l.key && /\.mov$/i.test(l.key)) {
        return "This browser cannot play this shop's video (an iPhone .mov, usually HEVC: Safari plays it, Chrome often does not). Export it from the iPhone as an .mp4 (H.264, «Most Compatible») and upload that.";
      }
      if (l.purpose === "main") return "The walk video could not be loaded. Is the bucket's CORS set, and is the file an MP4 (H.264)?";
      return "This video could not be loaded in this browser. An .mp4 in H.264 plays everywhere.";
    };

    /**
     * Why a walk video did not load: the bucket refusing this site (CORS), the
     * file not being in the bucket this site reads, or the file itself.
     */
    async function diagnose(src: string): Promise<string> {
      const host = (() => { try { return new URL(src).host; } catch { return src; } })();
      const site = window.location.origin;
      try {
        // A GET of one byte, never a HEAD: the link is signed for GET, and a HEAD is refused (403, with no CORS
        // headers), which read here as "the bucket does not let this site load its videos" (owner, 2026-11-17).
        const res = await fetch(src, { headers: { Range: "bytes=0-0" }, mode: "cors", cache: "no-store" });
        if (res.status === 404) return `The video is not in the bucket this site reads (${host}): 404 for ${src}. Upload it there, or point this site at the bucket that has it.`;
        if (res.status === 403) return "The video's link has run out. Reload the page.";
        if (!res.ok) return `The bucket (${host}) answered ${res.status} for the video.`;
        return "The video was found, but this browser cannot play it. An .mp4 in H.264 plays everywhere.";
      } catch {
        return `The bucket (${host}) does not let this site (${site}) load its videos. In Cloudflare → R2 → the bucket → Settings → CORS policy, add "${site}" to AllowedOrigins.`;
      }
    }

    function makeLayer(opts: { key: string | null; src?: string | null; t?: number; flat?: boolean; purpose: Layer["purpose"] }): Layer {
      const phoneVideo = Boolean(opts.key && isPhoneVideoKey(opts.key));
      const video = document.createElement("video");
      // A sphere's WebGL texture needs the bucket's CORS. A phone video is
      // only ever shown flat (a plain <video>), so it asks for none — its
      // signed link is to the private bucket.
      if (!phoneVideo) video.crossOrigin = "anonymous";
      video.muted = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "auto";
      video.loop = false;
      Object.assign(video.style, { position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "contain", background: "#000", opacity: "0" });
      const forcedFlat = Boolean(opts.flat) || phoneVideo;
      const at = Math.max(0, opts.t ?? 0);
      // ?proj= tries a projection on the video in the address (the operator's «Which looks right?»).
      const tried = opts.purpose === "main" && opts.key && opts.key === params.get("v") ? params.get("proj") : null;
      const projection = (tried === "eac" || tried === "equirect" || tried === "flat" ? tried : walkOf(walksNow, opts.key)?.projection) ?? null;
      const layer: Layer = {
        key: opts.key, video, forcedFlat, flat: forcedFlat || projection === "flat", spin: 0, texture: null, material: null, mesh: null,
        ready: Promise.resolve(), fail: () => {}, released: false, purpose: opts.purpose, projection,
      };
      let viaPath: string | null = null; // the /api/media path the signed link came from (to sign again)
      layer.ready = new Promise<void>((resolve, reject) => {
        let settled = false;
        const timers: number[] = [];
        const finish = (why?: string) => {
          if (settled) return;
          settled = true;
          timers.forEach((t) => window.clearTimeout(t));
          if (why) reject(new Error(why));
          else resolve();
        };
        layer.fail = finish;
        const check = () => {
          if (video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - Math.min(at, video.duration || at)) < 0.5) finish();
        };
        video.addEventListener("loadedmetadata", () => {
          // Its walk may say (a YouTube 360° download is 16:9, which would look flat).
          layer.flat = forcedFlat || (projection ? projection === "flat" : looksFlat(video.videoWidth, video.videoHeight));
          if (at > 0) video.currentTime = Math.min(at, Math.max(0, video.duration - 0.05));
          check();
        });
        for (const ev of ["loadeddata", "canplay", "seeked"]) video.addEventListener(ev, check);
        let retried = false;
        video.addEventListener("error", () => {
          // A signed link that failed (run out, or the file replaced by a cut): once, a freshly signed one.
          if (!retried && !settled && !layer.released && viaPath) {
            retried = true;
            forgetDirectMedia(viaPath);
            void directMediaUrl(viaPath).then((fresh) => { if (!layer.released) { video.src = fresh; video.load(); } });
            return;
          }
          // The walk's own video: find out WHY, and say it (staging, 2026-10-12, got
          // only "is the bucket's CORS set" — which of the causes it was, nobody could tell).
          if (layer.purpose === "main" && video.currentSrc && !/\.mov$/i.test(layer.key ?? "")) void diagnose(video.currentSrc).then((why) => finish(why));
          else finish(errorText(layer));
        });
        // iOS may not decode a frame of a video nobody plays: play a moment, then stand.
        timers.push(window.setTimeout(() => {
          if (settled || layer.released || video.readyState >= 2) return;
          video.play().then(() => {
            video.pause();
            video.currentTime = at;
          }).catch(() => {});
        }, 1500));
        timers.push(window.setTimeout(() => finish("The video took too long to load."), 45000));
      });
      layer.ready.catch(() => {}); // a preload nobody used fails quietly
      void (async () => {
        const via = opts.src !== undefined ? (opts.src && toMediaUrl(opts.src)) : opts.key ? await srcFor(opts.key, walkOf(walksNow, opts.key)?.rev) : null;
        // ⚠️ A SPHERE'S VIDEO MUST NOT ARRIVE BY A CROSS-ORIGIN REDIRECT (iOS Safari taints it): the signed link itself.
        const src = via && !phoneVideo ? await directMediaUrl(via) : via;
        if (via && !phoneVideo && via.startsWith("/api/media/")) viaPath = via;
        if (layer.released) return;
        if (!src) return layer.fail("No address for the video: is NEXT_PUBLIC_SPLAT_BASE_URL set?");
        video.src = src;
        video.load();
      })();
      return layer;
    }

    /** Put a loaded layer on screen, invisible: the cross-fade brings it in. */
    function show(l: Layer, opacity: number) {
      if (l.flat) {
        l.video.style.opacity = String(opacity);
        flatEl!.appendChild(l.video);
        return;
      }
      const texture = videoTexture(l.video);
      const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthTest: false, depthWrite: false });
      // ⚠️ YOUTUBE'S CUBE MAP: the sphere keeps its panorama uv, and each pixel
      // looks itself up in the 3×2 cube-map frame instead (`EAC_GLSL`), so the
      // front, doors and dots stay where a panorama would put them.
      if (l.projection === "eac") {
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader
            .replace("void main() {", `${EAC_GLSL}\nvoid main() {`)
            .replace("#include <map_fragment>", `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, eacUv( vMapUv ) );
  #ifdef DECODE_VIDEO_TEXTURE
    sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
  #endif
  diffuseColor *= sampledDiffuseColor;
#endif
`);
        };
        material.customProgramCacheKey = () => "eac";
      }
      const mesh = new THREE.Mesh(geometry, material);
      // The middle of an equirectangular frame is where the camera faced; turn
      // it to −Z, where a three.js camera looks at yaw 0 — then by its spin.
      mesh.rotation.y = -Math.PI / 2 + l.spin;
      Object.assign(l, { texture, material, mesh });
      scene.add(mesh);
      if (!noReverse && l.key && isWalkKey(l.key)) void attachReverse(l);
    }

    function videoTexture(v: HTMLVideoElement): THREE.VideoTexture {
      const texture = new THREE.VideoTexture(v);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.anisotropy = maxAniso;
      texture.needsUpdate = true; // the paused frame, before any new one is presented
      return texture;
    }

    /**
     * ⚠️ «BACK» PLAYS THE WALK'S REVERSED COPY (owner, 2026-11-03: "the
     * movement … gets stuck"). A video only plays forwards, so walking back
     * was a stream of seeks, and each seek in a heavy 360° video stalled. When
     * `-reverse.mp4` is there (the server makes it, `lib/stores/reverse.ts`),
     * walking back PLAYS it on the same sphere; the walk's own video is kept in
     * step every half second, and takes over again the moment the walk goes on.
     * Not while editing: the operator's tools read the walk's own video.
     */
    async function attachReverse(l: Layer) {
      const base = await sceneBase();
      if (!base || !l.key || l.released) return;
      const r = walkOf(walksNow, l.key)?.rev;
      const url = `${mediaPath(reverseKeyOf(l.key))}${r ? `?r=${r}` : ""}`;
      if (!(await hasPhoneCopy(url)) || l.released) return;
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.muted = true;
      v.playsInline = true;
      v.setAttribute("playsinline", "");
      v.preload = "auto";
      const direct = await directMediaUrl(url);
      if (l.released) return;
      v.src = direct;
      l.rev = { video: v, texture: null, phase: "idle", since: 0 };
    }

    /** The walk's time now: the reversed copy's, mapped back, while it is in charge. */
    function tNow(l: Layer | null = current): number {
      if (!l) return 0;
      const rv = l.rev, D = l.video.duration;
      if (rv && (rv.phase === "on" || rv.phase === "leaving") && Number.isFinite(D) && Number.isFinite(rv.video.duration) && rv.video.duration > 0)
        return Math.max(0, Math.min(D, D * (1 - rv.video.currentTime / rv.video.duration)));
      return l.video.currentTime;
    }
    /**
     * ⚠️ TAGS MOVE WITH THE PICTURE, NOT WITH THE CLOCK (owner, 2026-11-04:
     * "the labels are moving and shaking and dancing!!"). `currentTime` runs
     * on smoothly between frames, but the picture changes only when the next
     * frame is shown — 25 a second as filmed, a few a second at the slow end
     * of the speed bar. Placed by `currentTime`, a tag slid across a still
     * picture, then the books jumped to meet it. So tags and signs are placed
     * at the time of the frame ON SCREEN (`requestVideoFrameCallback`, which
     * the picture's texture follows too). Paused and not seeking, the frame on
     * screen is `currentTime`'s; seeking, it is still the old frame.
     */
    const onScreen = new WeakMap<HTMLVideoElement, number>();
    const watched = new WeakSet<HTMLVideoElement>();
    function frameTime(v: HTMLVideoElement): number {
      type Rvfc = (cb: (now: number, meta: { mediaTime: number }) => void) => number;
      const rvfc = (v as unknown as { requestVideoFrameCallback?: Rvfc }).requestVideoFrameCallback;
      if (!rvfc) return v.currentTime;
      if (!watched.has(v)) {
        watched.add(v);
        const on = (_: number, meta: { mediaTime: number }) => {
          onScreen.set(v, meta.mediaTime);
          if (!disposed) rvfc.call(v, on);
        };
        rvfc.call(v, on);
      }
      const at = onScreen.get(v);
      if (at === undefined) return v.currentTime;
      if (v.seeking) return at;
      // Standing still on a frame the callback never reported (some browsers skip it after a seek): currentTime is that frame.
      if (v.paused && Math.abs(at - v.currentTime) > 0.1) return v.currentTime;
      return at;
    }
    /** The walk's time of the frame on screen (see `frameTime`): where tags and signs are drawn. */
    function tShown(l: Layer | null = current): number {
      if (!l) return 0;
      const rv = l.rev, D = l.video.duration;
      if (rv && (rv.phase === "on" || rv.phase === "leaving") && Number.isFinite(D) && Number.isFinite(rv.video.duration) && rv.video.duration > 0)
        return Math.max(0, Math.min(D, D * (1 - frameTime(rv.video) / rv.video.duration)));
      // While the reversed copy seeks to take over, the walk's own frame is still the one shown.
      return frameTime(l.video);
    }
    /** Hand the picture back to the walk's own video (at once: the bar, a door, leaving the walk). */
    function dropTwin(l: Layer | null = current) {
      const rv = l?.rev;
      if (!l || !rv || rv.phase === "idle") return;
      const t = tNow(l);
      rv.video.pause();
      if (rv.phase !== "entering" && Number.isFinite(l.video.duration)) l.video.currentTime = t;
      if (l.material && l.texture) l.material.map = l.texture;
      rv.phase = "idle";
    }

    /** Let go of a video entirely — its download and its decoder memory. */
    function release(l: Layer | null) {
      if (!l || l.released) return;
      l.released = true;
      l.fail("released");
      if (l.rev) {
        l.rev.video.pause();
        l.rev.video.removeAttribute("src");
        l.rev.video.load();
        l.rev.texture?.dispose();
      }
      l.video.pause();
      l.video.removeAttribute("src");
      l.video.load();
      l.video.remove();
      if (l.mesh) scene.remove(l.mesh);
      l.texture?.dispose();
      l.material?.dispose();
      l.mesh = null;
    }

    const lookDir = new THREE.Vector3();
    /** Which way the visitor faces: 0 is −Z, positive right. */
    const heading = () => {
      camera.getWorldDirection(lookDir);
      return Math.atan2(lookDir.x, -lookDir.z);
    };
    const videoYaw = () => (current ? wrapAngle(heading() + current.spin) : 0);
    /** Half the screen's width, as an angle: how far from the view's middle the screen's edge is. */
    const halfFovNow = () => Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);

    function crossFade(from: Layer, to: Layer): Promise<void> {
      // A flat video always lies over the sphere: going from flat back to a
      // sphere, the sphere is drawn whole underneath and the flat one fades out.
      show(to, to.flat || !from.flat ? 0 : 1);
      if (to.mesh) to.mesh.renderOrder = 1;
      if (from.mesh) from.mesh.renderOrder = 0;
      return new Promise((done) => (fade = { from, to, start: performance.now(), done }));
    }

    async function switchTo(to: Layer, spinFor: (l: Layer) => number) {
      const from = current!;
      dropTwin(from);
      busy = true;
      report(true);
      from.video.pause();
      rate = 0;
      stepDebt = 0;
      try {
        await to.ready;
      } catch (e) {
        release(to);
        busy = false;
        if ((e as Error).message !== "released") setNotice((e as Error).message);
        report(true);
        return false;
      }
      if (disposed) return false;
      to.spin = spinFor(to);
      await crossFade(from, to);
      current = to;
      release(from);
      if (to.mesh) to.mesh.renderOrder = 0;
      setInfo(`${to.video.videoWidth}×${to.video.videoHeight} · ${mmss(to.video.duration)}${to.flat ? " · flat" : ""}`);
      busy = false;
      return true;
    }

    async function enter(door: WalkDoor) {
      // A door with no shop video is the shop's website: a new tab, the walk
      // stays where it is.
      if (isSiteOnlyDoor(door)) return openSite(door.url);
      if (busy || !current?.key || !door.to) return;
      const fromKey = current.key;
      let to = pending && pending.key === door.to && pending.purpose === "door" ? pending : null;
      pending = to ? null : pending;
      if (!to) {
        release(pending);
        pending = null;
        to = makeLayer({ key: door.to, t: 0, flat: isFlatDoor(door), purpose: "door" });
      }
      if (isFlatDoor(door)) to.forcedFlat = to.flat = true;
      // What the visitor faces now becomes the shop video's forward — and is
      // what they face again when they come back out.
      const h = heading();
      const yawIn = videoYaw();
      if (await switchTo(to, () => -h)) {
        trail.push({ key: fromKey, door, yaw: yawIn });
        planFace(door.to);
      }
      report(true);
    }

    /**
     * Another aisle of the store: the same cross-fade as a door, from its start,
     * and no way «back» (the aisles are side by side, not one inside another).
     * The address follows, so a reload or the edit link stays on this aisle.
     */
    async function goToWalk(key: string) {
      if (busy || !current || current.key === key) return;
      release(pending);
      pending = null;
      trail.length = 0;
      const to = makeLayer({ key, t: 0, purpose: "main" });
      const h = heading();
      if (await switchTo(to, () => -h)) {
        planFace(key);
        addressTo(key);
      }
      report(true);
    }

    /**
     * THE WALKS JOINED (owner, 2026-10-30: "connect the area's nicely and
     * seamlessly"): at the end of a walk whose `next` is set, the next one
     * starts from its beginning with the same spin, so the visitor keeps
     * facing the same way and walks on (outside → lobby → hallway).
     */
    let carrying = false;
    async function carryOn(key: string) {
      if (busy || carrying || !current || current.key === key) return;
      carrying = true;
      let to = pending && pending.key === key && pending.purpose === "main" ? pending : null;
      pending = to ? null : pending;
      if (!to) {
        release(pending);
        pending = null;
        to = makeLayer({ key, t: 0, purpose: "main" });
      }
      const spin = current.spin;
      const playing = rate > 0;
      if (await switchTo(to, () => spin)) {
        addressTo(key);
        if (playing) current?.video.play().catch(() => {});
      }
      carrying = false;
      report(true);
    }

    async function back() {
      const top = trail[trail.length - 1];
      if (busy || !top || !current) return;
      const rp = top.door.back ?? { t: returnPoint(top.door).t, yaw: top.yaw };
      let to = pending && pending.key === top.key && pending.purpose === "back" ? pending : null;
      pending = to ? null : pending;
      if (!to) {
        release(pending);
        pending = null;
        to = makeLayer({ key: top.key, t: rp.t, purpose: "back" });
      }
      // The shops they faced going in appear where the visitor faces now.
      const h = heading();
      if (await switchTo(to, () => rp.yaw - h)) trail.pop();
      report(true);
    }

    // ── Telling the screen ────────────────────────────────────────────────
    let shownAt = 0;
    let lastView = "";
    function report(force = false) {
      const now = performance.now();
      if (!force && now - shownAt < 250) return;
      shownAt = now;
      const v = current?.video;
      if (v) setTime({ now: scrubT ?? tNow(), total: v.duration });
      const walk = walkOf(walksNow, current?.key);
      const tv = tNow();
      const near = current && !busy && v && v.readyState >= 1 ? doorsNear(walk, tv, videoYaw(), current.flat ? { dyaw: 4 } : {}) : [];
      const atEnd = Boolean(v && trail.length && Number.isFinite(v.duration) && tv >= v.duration - 0.3);
      const onward = !trail.length && walk?.next && v && Number.isFinite(v.duration) && tv >= v.duration - 0.15 ? walk.next : null;
      if (onward && !busy) void carryOn(onward);
      const site = trail[trail.length - 1]?.door.url ?? null;
      const next: View = { key: current?.key ?? null, inside: trail.length, flat: current?.flat ?? false, near, site, atEnd, busy };
      if (debugOn && v) {
        setDiag(`rate ${rate.toFixed(2)} → ${(driveNow() ?? 0).toFixed(2)} · ${facingBack ? "facing back" : "facing on"} · yaw ${Math.round((videoYaw() * 180) / Math.PI)}° · ${v.paused ? "paused" : `playing ×${v.playbackRate.toFixed(2)}`}${playRefused === v ? " · play refused" : ""}${gyroOn && gyroHave ? " · phone motion" : ""} · ready ${v.readyState}` +
          // The items on this walk: how many, which are on screen now, and when each one's dot shows.
          ` · ${current?.flat ? "flat" : "360°"} · items ${(walk?.items ?? []).length}` +
          `${(walk?.items ?? []).map((it) => ` [${it.label.en}: ${it.pins.length ? `${it.pins[0].t.toFixed(1)}–${it.pins[it.pins.length - 1].t.toFixed(1)}s` : "no dot"}]`).join("")}` +
          ` · shown now ${itemButtons.size + itemSprites.size}`);
      }
      const s = JSON.stringify(next);
      if (s !== lastView) {
        lastView = s;
        setView(next);
      }
    }

    // ── Doors on the sphere, and the next video loading ahead ─────────────
    // ⚠️ THE SIGN IS ON THE DOOR, AND IT IS THE BUTTON (founder, 2026-10-10:
    // "I need ability to move the Step Inside rectangle exactly where the door
    // is"). Each door's «Step inside» card sits where `signAt` says — between
    // the pins the operator put on the door — and a tap on it steps inside.
    const markers = new Map<string, { sprite: THREE.Sprite; door: WalkDoor }>();
    let preview: WalkDoor | null = null;
    let pick: ((pin: SignPin) => void) | null = null;

    // ── Items you can pick up: a dot on each, a tap opens its card ────────
    // On a 360° walk a sprite like a door's sign; on a flat video a button
    // over the picture, where the pins put it (fractions of the frame).
    let itemPick: ((pin: ItemPin) => void) | null = null;
    // ⚠️ SHOPPERS DO NOT SEE THE SHELVES' BORDERS (owner, 2026-11-13: "When operator draw the border around the
    // shelf, that is fine. But do not show that border to shoppers … it gets distorted the lines and everything
    // when they walk, and it's useless. Keep it for the information where we need it"). The border, its name and
    // its 🔍 are drawn only in the operator's editor; the border still says WHEN the shopper is at a shelf, and
    // that shelf's photo shows in a panel above the wheel (`shelfNear`, `ShelfPhoto` below).
    let shelfMarks = false;
    /** The pastry redesign's tour (`setKit`): no lights, and a tap is stop / walk on. */
    let kitOn = false;
    let onPlainTap: (() => void) | null = null;
    let tray: { shelves: Array<{ id: string; outline: Array<{ t: number; c: number[] }>; trayAt?: number; trayEnd?: number }>; cur: string | null; last: string | null; onChange: (id: string | null, dir?: 1 | -1, hide?: boolean) => void; prev: Map<string, number> } | null = null;
    let itemPreview: WalkItem | null = null;
    let onItem: ((item: WalkItem) => void) | null = null;
    let priceText: (item: WalkItem) => string | undefined = (item) => item.price;
    let labelOf: (item: WalkItem) => WalkItem["label"] = (item) => item.label;
    let lightOf: (item: WalkItem) => Light = () => "green";
    /**
     * ⚠️ WHICH PRODUCT IS THIS? (owner, 2026-11-04, on the card of a product in
     * a bookcase: "there are more than 3 titles of books here, which one is the
     * intended product"). While its card is open, the product's outline is
     * drawn on the picture, round exactly what the finder boxed.
     */
    let highlightId: string | null = null;
    const outline = new THREE.Group();
    outline.renderOrder = 12;
    outline.visible = false;
    scene.add(outline);
    /** The outline round (x, y), `size` across and up (rad): three loops a hair apart, so it reads as a thick line. */
    function drawOutline(x: number, y: number, size: { w: number; h: number }) {
      for (const c of [...outline.children]) { outline.remove(c); (c as THREE.Line).geometry.dispose(); }
      const ring = (grow: number) => {
        const pts: THREE.Vector3[] = [];
        const hw = size.w / 2 + grow, hh = size.h / 2 + grow;
        const at = (u: number, v: number) => {
          const pitch = y + v * hh, yaw = x + (u * hw) / Math.max(0.2, Math.cos(pitch));
          const h = yaw - (current?.spin ?? 0), cp = Math.cos(pitch);
          return new THREE.Vector3(Math.sin(h) * cp * MARK_R, Math.sin(pitch) * MARK_R, -Math.cos(h) * cp * MARK_R);
        };
        const N = 8;
        for (let i = 0; i < N; i++) pts.push(at(-1 + (2 * i) / N, -1));
        for (let i = 0; i < N; i++) pts.push(at(1, -1 + (2 * i) / N));
        for (let i = 0; i < N; i++) pts.push(at(1 - (2 * i) / N, 1));
        for (let i = 0; i < N; i++) pts.push(at(-1, 1 - (2 * i) / N));
        const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), outlineMaterial);
        line.renderOrder = 12;
        return line;
      };
      for (const g of [0, 0.0015, 0.003]) outline.add(ring(g));
    }
    const outlineMaterial = new THREE.LineBasicMaterial({ color: 0xffd24a, depthTest: false, depthWrite: false, transparent: true });
    // ── A SHELF WITH A ZOOM PHOTO IS BORDERED IN GREEN (owner, 2026-11-11: "bordered with some line, maybe green
    // line, in a rectangle shape … so the shopper know … this shelf is the one that is fully pictured in a high
    // quality"). The border is the photo's own outline on the shelf (`WalkZoom.outline`), a ribbon about a third of
    // a degree wide whose sides are straight in the view (great arcs on the sphere); a tap anywhere inside opens the
    // photo, and the 🔍 sits in its top right corner. On a flat video it is an SVG shape over the picture.
    const ZOOM_SEG = 10, ZOOM_HALF = 0.003 * MARK_R;
    const zoomRibbonMaterial = new THREE.MeshBasicMaterial({ color: 0x35e07a, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
    const zoomRibbons = new Map<string, THREE.Mesh>();
    const dirOf = (x: number, y: number) => {
      const h = x - (current?.spin ?? 0), cp = Math.cos(y);
      return new THREE.Vector3(Math.sin(h) * cp, Math.sin(y), -Math.cos(h) * cp);
    };
    function ribbonFor(id: string): THREE.Mesh {
      let m = zoomRibbons.get(id);
      if (m) return m;
      const n = 4 * ZOOM_SEG;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
      const idx: number[] = [];
      for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      g.setIndex(idx);
      m = new THREE.Mesh(g, zoomRibbonMaterial);
      m.frustumCulled = false;
      m.renderOrder = 10;
      zoomRibbons.set(id, m);
      scene.add(m);
      return m;
    }
    function drawRibbon(id: string, quad: number[]) {
      const c = [0, 1, 2, 3].map((k) => dirOf(quad[k * 2], quad[k * 2 + 1]));
      const pts: THREE.Vector3[] = [];
      for (let e = 0; e < 4; e++) for (let i = 0; i < ZOOM_SEG; i++) pts.push(c[e].clone().lerp(c[(e + 1) % 4], i / ZOOM_SEG).normalize());
      const pos = (ribbonFor(id).geometry.getAttribute("position") as THREE.BufferAttribute);
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const p = pts[i], side = pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]).cross(p).normalize().multiplyScalar(ZOOM_HALF);
        pos.setXYZ(i * 2, p.x * MARK_R + side.x, p.y * MARK_R + side.y, p.z * MARK_R + side.z);
        pos.setXYZ(i * 2 + 1, p.x * MARK_R - side.x, p.y * MARK_R - side.y, p.z * MARK_R - side.z);
      }
      pos.needsUpdate = true;
    }
    /** Each bordered shelf's name: a sprite on a 360° walk, a plate over a flat video. */
    const shelfNames = new Map<string, THREE.Sprite>();
    const shelfPlates = new Map<string, HTMLDivElement>();
    let zoomSvg: SVGSVGElement | null = null;
    const zoomPolys = new Map<string, { el: SVGPolygonElement; item: WalkItem }>();
    function polyFor(id: string): SVGPolygonElement {
      const had = zoomPolys.get(id);
      if (had) return had.el;
      if (!zoomSvg) {
        zoomSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        zoomSvg.setAttribute("class", "pointer-events-none absolute inset-0 h-full w-full");
        zoomSvg.style.zIndex = "1"; // under the products' lights: a product inside the border still opens its own card
        flatEl.appendChild(zoomSvg);
      }
      const el = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      el.setAttribute("fill", "rgba(53,224,122,0.06)");
      el.setAttribute("stroke", "#35e07a");
      el.setAttribute("stroke-width", "4");
      el.setAttribute("stroke-linejoin", "round");
      el.style.pointerEvents = "all";
      el.style.cursor = "zoom-in";
      el.addEventListener("click", () => { const m = zoomPolys.get(id); if (m && !itemPick) onItem?.(m.item); });
      zoomSvg.appendChild(el);
      zoomPolys.set(id, { el, item: null as unknown as WalkItem });
      return el;
    }
    /** On screen now: each product's sprite (a light, or a special's tag), with where it is and its outline. */
    const itemSprites = new Map<string, { sprite: THREE.Sprite; item: WalkItem; x: number; y: number; size?: { w: number; h: number } }>();
    const itemButtons = new Map<string, { el: HTMLButtonElement; item: WalkItem }>();
    /** Specials in view a moment ago, and when each was last said aloud. */
    let seen = new Set<string>();
    const spokenAt = new Map<string, number>();
    /** Where a flat video's picture sits on the screen (it is shown «contain»). */
    function flatRect(v: HTMLVideoElement) {
      const W = flatEl.clientWidth, H = flatEl.clientHeight;
      const vw = v.videoWidth || W, vh = v.videoHeight || H;
      const k = Math.min(W / vw, H / vh);
      const w = vw * k, h = vh * k;
      return { x: (W - w) / 2, y: (H - h) / 2, w, h };
    }
    function updateItems() {
      const v = current?.video;
      const ready = Boolean(current && !busy && v && v.readyState >= 1);
      const walk = walkOf(walksNow, current?.key);
      const t = v ? tShown() : 0;
      const flat = Boolean(current?.flat);
      let shown = ready && !kitOn ? itemsAt(walk, t, !flat) : [];
      if (ready && itemPreview) {
        shown = shown.filter((s) => s.item.id !== itemPreview!.id);
        const p = itemsAt({ doors: [], items: [itemPreview] }, t, !flat)[0];
        if (p) shown.push(p);
      }
      const wantSprites = new Set<string>();
      const wantButtons = new Set<string>();
      // A special coming into view is said aloud, once a minute at most (not to the operator placing it).
      for (const { item } of shown) {
        const said = specialSay(item);
        if (!said || item === itemPreview || itemPick) continue;
        const key = `${current!.key}#${item.id}`;
        const last = spokenAt.get(key) ?? -Infinity;
        if (!seen.has(key) && performance.now() - last > 60_000) {
          spokenAt.set(key, performance.now());
          sayAloud(said);
        }
      }
      seen = new Set(shown.map(({ item }) => `${current!.key}#${item.id}`));
      for (const { item, x, y } of shown) {
        const sp = item.special;
        const price = priceText(item);
        const label = labelOf(item);
        const light = lightOf(item);
        const id = sp ? `${current!.key}#${item.id}#${label.en}#${price ?? ""}#${sp.was}>${sp.now}` : `${current!.key}#${item.id}#${light}`;
        if (flat) {
          wantButtons.add(id);
          let b = itemButtons.get(id);
          if (!b) {
            const el = document.createElement("button");
            el.type = "button";
            el.style.zIndex = "2"; // above the video, which is put on screen after it on re-entry
            // A price tag on a stick: the stick's foot (the dot) is the product's spot (founder, 2026-10-18).
            el.className = "pointer-events-auto absolute flex flex-col items-center";
            el.style.transform = "translate(-50%, calc(-100% + 10px))";
            const stick = `<span class="h-14 w-[5px] bg-white/95 shadow"></span><span class="h-5 w-5 rounded-full border-[3px] border-white ${sp ? "bg-[#d61424]" : "bg-[#00B8C8]"} shadow-lg"></span>`;
            if (sp) {
              // On special: a big red tag, English only (founder).
              el.innerHTML = `<span class="flex flex-col items-center rounded-2xl border-[3px] border-white bg-[#d61424]/95 px-4 py-2 text-center text-white shadow-xl"><span class="text-[18px] font-black tracking-wide text-[#ffe14d]">SPECIAL</span><span data-n class="max-w-[12rem] truncate text-[14px] font-bold"></span><span data-w class="text-[14px] text-white/80 line-through"></span><span data-p class="text-[26px] font-black leading-tight"></span></span>${stick}`;
              (el.querySelector("[data-w]") as HTMLElement).textContent = sp.was;
              (el.querySelector("[data-p]") as HTMLElement).textContent = sp.now;
            } else {
              // A light on the product; the button is the product's outline, so a tap anywhere on it opens it.
              el.className = "pointer-events-auto absolute flex items-center justify-center";
              el.style.transform = "translate(-50%, -50%)";
              const [core, halo] = LIGHT_COLOUR[light];
              void halo;
              el.innerHTML = `<span style="width:14px;height:14px;border-radius:9999px;background:${core};box-shadow:0 0 0 1.5px rgba(0,0,0,0.45)"></span>`;
              el.setAttribute("aria-label", label.fa ? `${label.en} · ${label.fa}` : label.en);
            }
            const nameEl = el.querySelector("[data-n]") as HTMLElement | null;
            if (nameEl) nameEl.textContent = label.en;
            el.addEventListener("click", () => {
              const m = itemButtons.get(id);
              if (m && m.item !== itemPreview && !itemPick) onItem?.(m.item);
            });
            b = { el, item };
            itemButtons.set(id, b);
            flatEl.appendChild(el);
          }
          b.item = item;
          const r = flatRect(v!);
          b.el.style.left = `${r.x + x * r.w}px`;
          b.el.style.top = `${r.y + y * r.h}px`;
          if (!sp) {
            b.el.style.width = `${Math.max(44, (item.size?.w ?? 0) * r.w)}px`;
            b.el.style.height = `${Math.max(44, (item.size?.h ?? 0) * r.h)}px`;
          }
          b.el.style.opacity = item === itemPreview ? "0.8" : "1";
          // While pinning, taps go through to the picture.
          b.el.style.pointerEvents = itemPick ? "none" : "auto";
        } else {
          wantSprites.add(id);
          let m = itemSprites.get(id);
          if (!m) {
            let sprite: THREE.Sprite;
            if (sp) {
              // A special: its big red tag on a stick, the stick's foot on the product's spot.
              const tag = tagTexture({ ...item, label }, price);
              sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, depthTest: false, depthWrite: false, transparent: true }));
              sprite.scale.set(5.4, 5.4 * tag.aspect, 1);
              sprite.center.set(0.5, tag.foot);
            } else {
              // Every other product: a small light on its middle (the texture is shared, so it is not disposed).
              sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture(light), depthTest: false, depthWrite: false, transparent: true }));
              sprite.scale.set(LIGHT_W, LIGHT_W, 1);
              sprite.userData.shared = true;
            }
            sprite.renderOrder = 11;
            m = { sprite, item, x, y };
            itemSprites.set(id, m);
            scene.add(sprite);
          }
          m.item = item;
          m.x = x;
          m.y = y;
          m.size = item.size;
          const h = x - current!.spin;
          const cp = Math.cos(y);
          m.sprite.position.set(Math.sin(h) * cp * MARK_R, Math.sin(y) * MARK_R, -Math.cos(h) * cp * MARK_R);
          (m.sprite.material as THREE.SpriteMaterial).opacity = item === itemPreview ? 0.8 : 1;
        }
      }
      // Clutter hidden by the Tidy agent: the cover stands where the junk stood (its bottom on the junk's bottom);
      // under the products' lights, and a tap anywhere on it opens the product it shows.
      for (const { item, x, y } of ready && !flat ? coversAt(walk, t, true) : []) {
        const id = `${current!.key}#cover#${item.cover.id}#${item.cover.image}`;
        wantSprites.add(id);
        let m = itemSprites.get(id);
        if (!m) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: coverTexture(item.cover.image), depthTest: false, depthWrite: false, transparent: true }));
          sprite.userData.shared = true;
          sprite.renderOrder = 9;
          m = { sprite, item, x, y };
          itemSprites.set(id, m);
          scene.add(sprite);
        }
        const size = item.size!;
        m.item = item;
        m.x = x;
        m.y = y;
        m.size = size;
        m.sprite.scale.set(2 * MARK_R * Math.tan(size.w / 2), 2 * MARK_R * Math.tan(size.h / 2), 1);
        const h = x - current!.spin;
        const cp = Math.cos(y);
        m.sprite.position.set(Math.sin(h) * cp * MARK_R, Math.sin(y) * MARK_R, -Math.cos(h) * cp * MARK_R);
      }
      // A shelf's zoom photo: its 🔍 on the shelf (a sprite on a 360° walk, a key over a flat video). A tap opens it.
      const wantBorders = new Set<string>();
      const wantNames = new Set<string>();
      for (const { item, x: cx0, y: cy0, quad } of ready && shelfMarks ? zoomsAt(walk, t, !flat) : []) {
        const id = `${current!.key}#zoom#${item.zoom.id}`;
        // A shelf with a zoom photo opens it; one with only its border and name (its photos still to come) does not.
        const hasPhoto = Boolean(item.zoom.manifest);
        // Bordered: the 🔍 sits just inside the border's top right corner (the border itself is the key).
        let x = cx0, y = cy0;
        if (quad) {
          wantBorders.add(id);
          const nameId = `${id}#${item.label.en}#${item.label.fa ?? ""}`;
          wantNames.add(nameId);
          if (flat) {
            const r = flatRect(v!);
            const el = polyFor(id);
            el.setAttribute("points", [0, 1, 2, 3].map((k) => `${(r.x + quad[k * 2] * r.w).toFixed(1)},${(r.y + quad[k * 2 + 1] * r.h).toFixed(1)}`).join(" "));
            el.style.pointerEvents = itemPick || !hasPhoto ? "none" : "all";
            el.style.cursor = hasPhoto ? "zoom-in" : "";
            zoomPolys.get(id)!.item = item;
            x = quad[2] + (cx0 - quad[2]) * 0.14;
            y = quad[3] + (cy0 - quad[3]) * 0.14;
            // The shelf's name, on the border's top left corner.
            let plate = shelfPlates.get(nameId);
            if (!plate) {
              plate = document.createElement("div");
              plate.className = "pointer-events-none absolute whitespace-nowrap rounded-md border-2 border-[#35e07a] bg-[#0e6e3a]/95 px-2 py-0.5 text-[13px] font-extrabold text-white shadow";
              plate.style.zIndex = "2";
              plate.textContent = item.label.fa && item.label.fa !== item.label.en ? `${item.label.en} · ${item.label.fa}` : item.label.en;
              shelfPlates.set(nameId, plate);
              flatEl.appendChild(plate);
            }
            plate.style.left = `${r.x + quad[0] * r.w + 6}px`;
            plate.style.top = `${r.y + quad[1] * r.h + 6}px`;
          } else {
            drawRibbon(id, quad);
            const d = dirOf(quad[2], quad[3]).lerp(dirOf(cx0, cy0), 0.14).normalize();
            y = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
            x = wrapAngle(Math.atan2(d.x, -d.z) + current!.spin);
            // The shelf's name, hung from the border's top left corner, inside it.
            let name = shelfNames.get(nameId);
            if (!name) {
              const tex = shelfNameTexture(item.label.en, item.label.fa);
              name = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.texture, depthTest: false, depthWrite: false, transparent: true }));
              name.center.set(0, 1);
              name.scale.set(SHELF_NAME_H * tex.aspect, SHELF_NAME_H, 1);
              name.renderOrder = 11;
              shelfNames.set(nameId, name);
              scene.add(name);
            }
            name.position.copy(dirOf(quad[0], quad[1]).lerp(dirOf(cx0, cy0), 0.04).normalize().multiplyScalar(MARK_R));
          }
        }
        if (!hasPhoto) continue; // no 🔍 and nothing to open: the border and the name say where the shelf is
        if (flat) {
          wantButtons.add(id);
          let b = itemButtons.get(id);
          if (!b) {
            const el = document.createElement("button");
            el.type = "button";
            el.style.zIndex = "3";
            el.className = "pointer-events-auto absolute h-14 w-14 rounded-full shadow-lg";
            el.style.transform = "translate(-50%, -50%)";
            el.setAttribute("aria-label", `Zoom in on ${item.label.en}`);
            const c = document.createElement("canvas");
            c.width = c.height = 112;
            c.className = "h-full w-full";
            drawZoomMark(c.getContext("2d")!, 112);
            el.appendChild(c);
            el.addEventListener("click", () => { const m = itemButtons.get(id); if (m && !itemPick) onItem?.(m.item); });
            b = { el, item };
            itemButtons.set(id, b);
            flatEl.appendChild(el);
          }
          b.item = item;
          const r = flatRect(v!);
          b.el.style.left = `${r.x + x * r.w}px`;
          b.el.style.top = `${r.y + y * r.h}px`;
          b.el.style.pointerEvents = itemPick ? "none" : "auto";
          continue;
        }
        wantSprites.add(id);
        let m = itemSprites.get(id);
        if (!m) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: zoomTexture(), depthTest: false, depthWrite: false, transparent: true }));
          sprite.scale.set(ZOOM_W, ZOOM_W, 1);
          sprite.userData.shared = true;
          sprite.renderOrder = 12;
          m = { sprite, item, x, y };
          itemSprites.set(id, m);
          scene.add(sprite);
        }
        m.item = item;
        // A tap counts anywhere inside the border (its middle and its size); the 🔍 itself is drawn at (x, y).
        m.x = cx0;
        m.y = cy0;
        m.size = item.size;
        const h = x - current!.spin;
        const cp = Math.cos(y);
        m.sprite.position.set(Math.sin(h) * cp * MARK_R, Math.sin(y) * MARK_R, -Math.cos(h) * cp * MARK_R);
      }
      for (const [id, mesh] of zoomRibbons) if (!wantBorders.has(id)) { scene.remove(mesh); mesh.geometry.dispose(); zoomRibbons.delete(id); }
      for (const [id, p] of zoomPolys) if (!wantBorders.has(id)) { p.el.remove(); zoomPolys.delete(id); }
      for (const [id, n] of shelfNames) if (!wantNames.has(id)) { scene.remove(n); n.material.dispose(); shelfNames.delete(id); }
      for (const [id, el] of shelfPlates) if (!wantNames.has(id)) { el.remove(); shelfPlates.delete(id); }
      // The open card's product, outlined (360°: lines on the picture; flat: the button's border).
      const lit = highlightId ? [...itemSprites.values()].find((m) => m.item.id === highlightId) : undefined;
      if (lit) drawOutline(lit.x, lit.y, lit.size ?? { w: 0.05, h: 0.05 });
      outline.visible = Boolean(lit);
      for (const b of itemButtons.values()) b.el.style.outline = b.item.id === highlightId ? "3px solid #ffd24a" : "";
      for (const [id, m] of itemSprites) {
        if (wantSprites.has(id)) continue;
        scene.remove(m.sprite);
        if (!m.sprite.userData.shared) (m.sprite.material as THREE.SpriteMaterial).map?.dispose();
        m.sprite.material.dispose();
        itemSprites.delete(id);
      }
      for (const [id, b] of itemButtons) {
        if (wantButtons.has(id)) continue;
        b.el.remove();
        itemButtons.delete(id);
      }
    }
    function updateDoors() {
      const v = current?.video;
      const walk = walkOf(walksNow, current?.key);
      const t = v ? tShown() : 0;
      const around = current && !busy && v && v.readyState >= 1 ? doorsAround(walk, t) : [];
      const shown = preview && current && !current.flat ? [...around.filter((d) => d.id !== preview!.id), preview] : around;
      const want = new Set<string>();
      if (current && !current.flat) {
        for (const d of shown) {
          const sign = signAt(d, t);
          if (!sign) continue;
          const site = isSiteOnlyDoor(d);
          const id = `${current.key}#${d.id}#${d.label.en}#${d.label.fa ?? ""}#${site}#${d.image ?? ""}#${d.size ?? ""}`;
          want.add(id);
          let m = markers.get(id);
          if (!m) {
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: d.image ? doorTexture(d, (w, h) => sprite.scale.set(w, h, 1)) : signTexture(d.label.en, d.label.fa, site), depthTest: false, depthWrite: false, transparent: true }));
            if (!d.image) sprite.scale.set(7.4, 3.45, 1);
            sprite.renderOrder = 10;
            m = { sprite, door: d };
            markers.set(id, m);
            scene.add(sprite);
          }
          m.door = d;
          const h = sign.yaw - current.spin;
          const cp = Math.cos(sign.pitch);
          m.sprite.position.set(Math.sin(h) * cp * MARK_R, Math.sin(sign.pitch) * MARK_R, -Math.cos(h) * cp * MARK_R);
          (m.sprite.material as THREE.SpriteMaterial).opacity = d === preview ? 0.85 : 1;
        }
      }
      for (const [id, m] of markers) {
        if (want.has(id)) continue;
        const s = m.sprite;
        scene.remove(s);
        (s.material as THREE.SpriteMaterial).map?.dispose();
        s.material.dispose();
        markers.delete(id);
      }

      if (busy || !current) return;
      // ⚠️ ONE AHEAD, NEVER MORE: the nearest door's shop, or the street to go back to.
      let wantKey: { key: string; t: number; flat: boolean; purpose: Layer["purpose"] } | null = null;
      const ahead = around.find((d) => d.to);
      if (ahead?.to) wantKey = { key: ahead.to, t: 0, flat: isFlatDoor(ahead), purpose: "door" };
      const top = trail[trail.length - 1];
      const onward = walk?.next;
      if (!wantKey && !top && onward && v && Number.isFinite(v.duration) && v.duration - t < PRELOAD_DT) {
        wantKey = { key: onward, t: 0, flat: false, purpose: "main" };
      }
      if (!wantKey && top && v && Number.isFinite(v.duration) && v.duration - t < PRELOAD_DT) {
        wantKey = { key: top.key, t: returnPoint(top.door).t, flat: false, purpose: "back" };
      }
      if (pending && (!wantKey || pending.key !== wantKey.key || pending.purpose !== wantKey.purpose)) {
        release(pending);
        pending = null;
      }
      if (!pending && wantKey) pending = makeLayer(wantKey);
    }

    engine.current = {
      video: () => current?.video ?? document.createElement("video"),
      setMove(x, y) {
        stickX = x;
        stickY = y;
        if (y !== 0) kick(); // the pedal is pressed inside a tap
      },
      setZoom(z) {
        zoomHold = z;
      },
      setGyro(on) {
        gyroOn = on;
      },
      hold(ms) {
        holdUntil = performance.now() + ms;
      },
      setDrive(d) {
        driveDir = d;
      },
      setSpeed(v) {
        driveSpeed = v;
      },
      seekTo(t, exact) {
        // ⚠️ THE BAR IS THE SHOPPER'S WHILE THEY HOLD IT (owner, 2026-11-03:
        // "the time bar of video is also not accessible"). The walk waits,
        // the reversed copy steps aside, and one seek at a time chases the
        // finger; letting go lands exactly there and the walk carries on.
        const v = current?.video;
        if (!v || !Number.isFinite(v.duration)) return;
        dropTwin();
        scrubT = Math.max(0, Math.min(v.duration - 0.05, t));
        scrubbing = !exact;
      },
      kick,
      turn: () => turnNow,
      setWalks(w) {
        walksNow = w;
      },
      enter: (d) => void enter(d),
      setPick(f) {
        pick = f;
      },
      setPreview(d) {
        preview = d;
      },
      setItemPick(f) {
        itemPick = f;
      },
      setItemPreview(item) {
        itemPreview = item;
      },
      setOnItem(f) {
        onItem = f;
      },
      setShelfMarks(on) { shelfMarks = on; },
      setPaused(on) {
        paused = on;
        if (on && current && !current.video.paused) current.video.pause();
        if (!on) clock.getDelta(); // the time spent in the photo is not walked
      },
      setPriceText(f) {
        priceText = f;
      },
      setLightOf(f) {
        lightOf = f;
      },
      setHighlight(id) {
        highlightId = id;
      },
      faceIn() {
        planFace(current?.key ?? null);
      },
      setLabelOf(f) {
        labelOf = f;
      },
      seek(t) {
        if (!current || busy) return;
        dropTwin();
        current.video.pause();
        rate = 0;
        current.video.currentTime = Math.max(0, t);
      },
      back: () => void back(),
      goToWalk: (k) => void goToWalk(k),
      setLockOff(off) {
        lockOff = off;
      },
      here: () => {
        camera.getWorldDirection(lookDir);
        return { key: current?.key ?? null, t: tNow(), yaw: videoYaw(), pitch: Math.asin(Math.max(-1, Math.min(1, lookDir.y))), flat: current?.flat ?? false, projection: current?.projection ?? null, halfFov: halfFovNow() };
      },
      goTo(door) {
        if (!current || busy) return;
        dropTwin();
        current.video.pause();
        rate = 0;
        current.video.currentTime = door.t;
        const sign = signAt(door, door.t, Infinity) ?? { yaw: door.yaw, pitch: DEFAULT_PITCH };
        if (!current.flat) turnYaw += angleDiff(sign.yaw - current.spin, heading());
        pitch = sign.pitch;
      },
      goToItem(item) {
        if (!current || busy || !item.pins.length) return;
        // The middle of its pins INSIDE the store (a product is often first seen through the window, from the street),
        // well inside the stretch it is seen in.
        const w = current.key ? walksNow?.walks[current.key] ?? null : null;
        const inside = w ? item.pins.filter((q) => q.t >= entryOf(w)) : [];
        const use = inside.length ? inside : item.pins;
        const pin = use[Math.floor((use.length - 1) / 2)];
        dropTwin();
        current.video.pause();
        rate = 0;
        current.video.currentTime = Math.max(0, pin.t);
        if (!current.flat) {
          turnYaw += angleDiff(pin.x - current.spin, heading());
          pitch = pin.y;
        }
      },
      snapshot() {
        return new Promise<Blob | null>((resolve) => { snapWanted.push(resolve); });
      },
      setKit(on, f) {
        // A store shopped from its shelf photos opens zoomed out, as wide as the zoom goes (owner, 2026-11-17: "during free
        // tour make the view zoomed out by default if shoppers need they zoom in … we already have high quality photos of
        // type IV and V and III"). Once, when the kit comes on; the shopper's own zoom is kept after that.
        if (on && !kitOn) { camera.fov = 100; camera.updateProjectionMatrix(); }
        kitOn = on;
        onPlainTap = on ? f : null;
      },
      setTray(shelves, start, onChange) {
        tray = shelves && onChange ? { shelves, cur: start, last: start, onChange, prev: new Map() } : null;
      },
      shelfOnScreen(outline, quad) {
        if (!current || busy || current.video.readyState < 1) return null;
        const round = !current.flat;
        const c = outlineAt({ id: "", label: { en: "" }, pins: [], outline }, tShown(), round);
        if (!c) return null;
        const pts: Array<[number, number]> | null = quad
          ? quadPoints(c, [0, 1, 2, 3].map((k) => [quad[k * 2], quad[k * 2 + 1]] as [number, number]), round)
          : [0, 1, 2, 3].map((k) => [c[k * 2], c[k * 2 + 1]] as [number, number]);
        const poly = pts && toScreen(pts);
        return poly ? { poly, cover: coverOf(poly, el.clientWidth, el.clientHeight) } : null;
      },
      face(yaw, p) {
        if (!current || current.flat) return;
        turnYaw += angleDiff(yaw - current.spin, heading());
        pitch = p;
        faceTo = null;
        facePlan = null;
      },
    };
    /** Walk directions (or a flat video's fractions) on the screen, in the walk area's pixels; null if one is behind the view. */
    const projV = new THREE.Vector3(), camDir = new THREE.Vector3();
    function toScreen(pts: Array<[number, number]>): Array<[number, number]> | null {
      if (!current) return null;
      if (current.flat) {
        const r = flatRect(current.video);
        return pts.map(([x, y]) => [r.x + x * r.w, r.y + y * r.h]);
      }
      const W = el.clientWidth, H = el.clientHeight;
      camera.updateMatrixWorld();
      camera.getWorldDirection(camDir);
      const out: Array<[number, number]> = [];
      for (const [x, y] of pts) {
        const d = dirOf(x, y);
        if (d.dot(camDir) < 0.05) return null;
        projV.copy(d).multiplyScalar(MARK_R).project(camera);
        out.push([((projV.x + 1) / 2) * W, ((1 - projV.y) / 2) * H]);
      }
      return out;
    }
    /** THE TRAY'S SHELF (owner, 2026-11-16: "when center of moving tour is past the center of the next shelf then the
     *  bottom tray will change to the next set of sections … in the direction of move of the tour"): each frame, where
     *  each shelf's middle is on the screen; when another shelf's middle crosses the screen's middle, the tray takes it
     *  (`trayCross`), and is told which way the picture moved. The walk's React side hears only of a change. */
    function updateTray() {
      if (!tray || !current || busy || current.video.readyState < 1) return;
      const round = !current.flat, t = tShown(), W = el.clientWidth;
      // The operator's marks, when there are any (owner, 2026-11-16): the shelf whose mark the walk has passed; the new
      // sections come in from the right going forward, from the left going back.
      // Marked start AND end: shown only inside a shelf's stretch, nothing before, between or after (owner, 2026-11-17).
      const inside = trayInside(tray.shelves, t);
      if (inside !== undefined) {
        if (inside !== tray.cur) {
          const order = tray.shelves.map((x) => x.id);
          const dir: 1 | -1 = tray.last === null || inside === null || order.indexOf(inside) > order.indexOf(tray.last) ? -1 : 1;
          tray.cur = inside;
          if (inside) tray.last = inside;
          tray.onChange(inside, dir, true);
        }
        return;
      }
      const byTime = trayByTime(tray.shelves, t);
      if (byTime) {
        if (byTime !== tray.cur) {
          const order = tray.shelves.map((x) => x.id);
          const dir: 1 | -1 = tray.cur === null || order.indexOf(byTime) > order.indexOf(tray.cur) ? -1 : 1;
          tray.cur = byTime;
          tray.onChange(byTime, dir);
        }
        return;
      }
      const now: Array<{ id: string; x: number }> = [];
      for (const s of tray.shelves) {
        const c = outlineAt({ id: "", label: { en: "" }, pins: [], outline: s.outline }, t, round);
        if (!c) continue;
        // The shelf's middle only (a corner behind the view no longer hides the whole shelf).
        const m = quadPoints(c, [[0.5, 0.5]], round);
        const at = m && toScreen(m);
        if (at) now.push({ id: s.id, x: at[0][0] });
      }
      const next = trayCross(tray.cur, tray.prev, now, W);
      tray.prev = new Map(now.map((s) => [s.id, s.x]));
      if (next) { tray.cur = next.id; tray.onChange(next.id, next.dir); }
    }

    // ── The first video: ?src, ?v, or the walk visitors start on ──────────
    void (async () => {
      const w = await loadWalks();
      if (disposed) return;
      walksNow = w;
      serverWalks.current = w;
      setWalks(w);
    })();
    void (async () => {
      const raw = params.get("src");
      let layer: Layer | null = null;
      if (raw) {
        layer = makeLayer({ key: null, src: safeSrc(raw), purpose: "main" });
      } else {
        let key = params.get("v") || "";
        // The walks first: a video's walk may say how it holds its picture (`projection`).
        const w = await loadWalks();
        walksNow = w;
        if (!key) key = startOf(w) ?? "";
        if (disposed) return;
        if (V_RE.test(key) || isWalkKey(key)) layer = makeLayer({ key, purpose: "main" });
      }
      if (!layer) {
        setPhase("error");
        setError("No walk video: open with ?v=scenes/<scene>/<file>.mp4 (from /operator/splats).");
        return;
      }
      current = layer;
      layer.video.addEventListener("loadedmetadata", () => {
        if (current !== layer) return;
        setTime({ now: layer!.video.currentTime, total: layer!.video.duration });
        setInfo(`${layer!.video.videoWidth}×${layer!.video.videoHeight} · ${mmss(layer!.video.duration)}${layer!.flat ? " · flat" : ""}`);
        // ⚠️ NO PHONE PLAYS AN 8K WALK (founder, 2026-10-10: "on mobile-web
        // auto drive does not work, manual drive does not work either" — the
        // plaza was the 8K export, and no `-phone.mp4` next to it). Say so,
        // rather than a walk that won't move.
        if (isTouch() && layer!.video.videoWidth > 4096) {
          setNotice(`This walk is ${layer!.video.videoWidth}×${layer!.video.videoHeight} — too big for a phone; it may not move. Its 4K copy (…-phone.mp4, see scripts/splats/walk-video.md) fixes it. · این ویدیو برای گوشی بزرگ است.`);
        }
      });
      try {
        await layer.ready;
      } catch (e) {
        if (disposed || layer.released) return;
        setPhase("error");
        setError((e as Error).message);
        return;
      }
      if (disposed) return;
      show(layer, 1);
      report(true);
      setPhase((p) => (p === "loading" ? "ready" : p));
    })();

    let stickX = 0;
    let stickY = 0;
    const maxRate = PEDAL_RATE;
    let driveDir: Drive | null = null;
    let driveSpeed = SPEED_DEFAULT;
    /** The bar: where the shopper put it (null: not touched), and whether they still hold it. */
    let scrubT: number | null = null;
    let scrubbing = false;
    /** The self-drive rate on the walk now playing: the bar's speed over the walk's own pace. */
    // ⚠️ ONE STEADY RATE PER WALK (owner, 2026-11-05: "lot of jerk moves … not smooth, even worse than
    // what I did"). "Even speed" (the rate from the pace measured HERE, `paceAt`) followed the measuring's
    // noise (0.13 → 4.2 → 0.3 m/s a second apart) and made the ride race and brake: dropped. The walk plays
    // at the bar's speed over the walk's own pace, steady, as the photographer walked it.
    const driveNow = (): number | null => {
      if (!driveDir) return null;
      const walk = current && !current.flat ? walkOf(walksNow, current.key) : null;
      return driveRate(driveSpeed, driveDir === "back", walk?.pace);
    };
    let playRefused: HTMLVideoElement | null = null;
    function kick() {
      const v = current?.video;
      if (paused || !v || !v.paused || v.currentTime >= v.duration - 0.05) return;
      v.play().then(() => {
        if (playRefused === v) playRefused = null;
      }, () => {});
    }
    // Any tap on the page is a chance to be allowed to play again.
    const onAnyTap = () => {
      if (playRefused && playRefused === current?.video) kick();
    };
    window.addEventListener("pointerdown", onAnyTap, true);
    let facingBack = false;
    /** When the visitor last turned the view themselves (the stick or keys pushed sideways, a drag): `facingBack`. */
    let ownTurnAt = -1e9;
    let gyroOn = false;
    let gyroHave = false;
    let gyroAligned = false;
    const gyroQ = new THREE.Quaternion();
    const turnQ = new THREE.Quaternion();
    let yaw = 0;
    let pitch = 0;
    let turnYaw = 0;
    /** «Share»: who is waiting for the next frame drawn, as a picture. */
    const snapWanted: Array<(b: Blob | null) => void> = [];
    /** Where the view is turning to by itself (rad from the video's forward), till there or the shopper turns. */
    let faceTo: number | null = null;
    /** The turn ease last applied, and on which walk (`turnEase`). */
    /** The turn into the shelf, as a speed (rad/s): it starts and ends gently. */
    let faceVel = 0;
    /** The turn to come: at `t` (the store's door, `entryOf`), to `yaw` (`faceOf`). */
    let facePlan: { key: string; t: number; yaw: number } | null = null;
    function planFace(key: string | null) {
      const walk = walkOf(walksNow, key);
      const yaw = faceOf(walk, key);
      // A store with its own first view (`FACE_BY_STORE`) turns at its own second, unless the walk says otherwise.
      const own = storeFaceOf(key);
      const at = own && walk?.faceAt === undefined && walk?.face === undefined ? own.at : entryOf(walk);
      facePlan = key && yaw !== null ? { key, t: at, yaw } : null;
      faceTo = null;
    }
    let velTurn = 0;
    let rate = 0; // eased walk rate: + forward, − back, in "times as filmed"
    let holdUntil = 0; // the door photo is up: the walk waits
    let paused = false; // a shelf's zoom photo is open over the walk: nothing is drawn or steered
    let stepDebt = 0; // seconds of stepping owed while a seek was in flight

    // ── Looking: finger, wheel/pinch, phone ───────────────────────────────
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    let zoomHold = 0;
    // A FLAT VIDEO HAS NO CAMERA TO ZOOM (2026-12-02: the wheel's middle did nothing on a flat walk: only the 360° camera's
    // field of view changed, and a flat picture is not drawn by that camera). Its picture is scaled in its own box, about
    // the middle, 1× to 4×, by the same wheel and pinch. 360° walks zoom the camera as before.
    let flatZoom = 1;
    const zoom = (f: number) => {
      if (current?.flat) {
        // f < 1 is zoom in (the camera's field of view shrinks), so the picture grows: divide.
        flatZoom = THREE.MathUtils.clamp(flatZoom / f, 1, 4);
        flatEl.style.transform = flatZoom === 1 ? "" : `scale(${flatZoom.toFixed(4)})`;
        return;
      }
      camera.fov = THREE.MathUtils.clamp(camera.fov * f, 30, 100);
      camera.updateProjectionMatrix();
    };
    const canvas = renderer.domElement;
    canvas.style.touchAction = "none";
    // The open hand says "drag to look round" (owner, 2026-11-03: "make the
    // cursor on the walk to be a hand (standard as in other apps)"); it closes
    // while dragging, as in maps and other 360° viewers.
    canvas.style.cursor = "grab";
    let tapFrom: { x: number; y: number; at: number } | null = null;
    const onDown = (e: PointerEvent) => {
      canvas.style.cursor = "grabbing";
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tapFrom = pointers.size === 1 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
    };
    // A tap (not a drag): on a door's sign, step inside; in edit mode while
    // pinning, the spot tapped is where the sign goes at this moment.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    function onTap(x: number, y: number) {
      if (!current || busy) return;
      // The pastry redesign: a tap anywhere on the picture stops the walk, the next walks on (owner, 2026-11-15).
      if (kitOn && onPlainTap && !itemPick && !pick) { onPlainTap(); return; }
      if (current.flat) {
        // A flat video: only the operator's item pins are taps on the picture.
        if (!itemPick) return;
        const box = flatEl.getBoundingClientRect();
        const r = flatRect(current.video);
        const fx = (x - box.left - r.x) / r.w, fy = (y - box.top - r.y) / r.h;
        if (fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1) itemPick({ t: current.video.currentTime, x: Math.round(fx * 1000) / 1000, y: Math.round(fy * 1000) / 1000 });
        return;
      }
      const r = canvas.getBoundingClientRect();
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      if (itemPick) {
        const d = raycaster.ray.direction;
        const worldYaw = Math.atan2(d.x, -d.z);
        itemPick({ t: current.video.currentTime, x: wrapAngle(worldYaw + current.spin), y: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) });
        return;
      }
      const itemHit = raycaster.intersectObjects([...itemSprites.values()].filter((m) => !("cover" in m.item)).map((m) => m.sprite), false)[0];
      // A special's tag first; then anywhere on a product's outline (or near its light).
      let im = itemHit && [...itemSprites.values()].find((m) => m.sprite === itemHit.object);
      if (!im) {
        const d = raycaster.ray.direction;
        im = itemHitAt([...itemSprites.values()], wrapAngle(Math.atan2(d.x, -d.z) + current.spin), Math.asin(THREE.MathUtils.clamp(d.y, -1, 1))) ?? undefined;
      }
      if (im && im.item !== itemPreview) {
        onItem?.(im.item);
        return;
      }
      if (pick) {
        const d = raycaster.ray.direction;
        const worldYaw = Math.atan2(d.x, -d.z);
        pick({ t: current.video.currentTime, yaw: wrapAngle(worldYaw + current.spin), pitch: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) });
        return;
      }
      const hit = raycaster.intersectObjects([...markers.values()].map((m) => m.sprite), false)[0];
      const m = hit && [...markers.values()].find((x) => x.sprite === hit.object);
      if (m && m.door !== preview) void enter(m.door);
    }
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      // A flat video has no "round" to look at. ⚠️ THE FINGER WORKS WITH THE
      // PHONE'S MOTION ON (founder, 2026-10-10: «Look by phone» must be
      // automatic, no button): a sideways drag turns round on top of where the
      // phone points; up and down is the phone's own.
      if (pointers.size === 1 && !current?.flat) {
        const k = (camera.fov / el.clientHeight) * (Math.PI / 180);
        if (gyroOn && gyroHave) turnYaw += (e.clientX - prev.x) * k;
        else {
          yaw += (e.clientX - prev.x) * k;
          pitch = THREE.MathUtils.clamp(pitch + (e.clientY - prev.y) * k, -1.45, 1.45);
        }
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoom(pinch / d);
        pinch = d;
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (!pointers.size) canvas.style.cursor = "grab";
      pinch = 0;
      if (tapFrom && e.type === "pointerup" && Math.hypot(e.clientX - tapFrom.x, e.clientY - tapFrom.y) < 8 && performance.now() - tapFrom.at < 500) onTap(e.clientX, e.clientY);
      tapFrom = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoom(Math.exp(THREE.MathUtils.clamp(px, -40, 40) * 0.0006));
    };
    const onBlur = () => keys.clear();
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      deviceQuaternion(gyroQ, e.alpha, e.beta, e.gamma, screenAngle());
      gyroHave = true;
    };
    const keys = new Set<string>();
    const typing = (t: EventTarget | null) => {
      const tag = (t as HTMLElement | null)?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    };
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) return; // the operator typing a door's name is not walking
      if (e.type === "keydown") keys.add(e.key.toLowerCase());
      else keys.delete(e.key.toLowerCase());
    };
    const onResize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("deviceorientation", onOrient);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onResize);
    // The walk area changes size without the window (the pastry tour's 77% / 23%).
    const sized = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    sized?.observe(el);

    // ── The photographer's turns, for the wheel (`lib/splats/walkTurn.ts`) ──
    // A band round the horizon, a few times a second, compared with the last
    // one: how far it came back rotated over how much video time is the turn.
    const BAND_H = 16;
    const turnCanvas = document.createElement("canvas");
    turnCanvas.width = TURN_COLS;
    turnCanvas.height = BAND_H;
    const turnCtx = turnCanvas.getContext("2d", { willReadFrequently: true });
    let turnPrev: { p: Float32Array; t: number; layer: Layer } | null = null;
    let turnAt = 0;
    let turnNow = 0;
    let turnBlind: Layer | null = null; // a video the browser won't let us read (no CORS)
    function readTurn() {
      const v = current?.video;
      // (A cube map's band is not a ring of the horizon: no reading.)
      if (!turnCtx || !current || current.flat || current.projection === "eac" || busy || current === turnBlind || !v || v.readyState < 2 || v.seeking || !v.videoWidth || (current.rev && current.rev.phase !== "idle")) {
        if (!current || current.flat || current.projection === "eac" || current === turnBlind) turnNow = 0;
        return;
      }
      const now = performance.now();
      if (now - turnAt < (isTouch() ? 250 : 120)) return;
      turnAt = now;
      const t = v.currentTime;
      // Standing still: the wheel stays where it was, as a car's does.
      if (turnPrev && turnPrev.layer === current && Math.abs(t - turnPrev.t) < 0.06) return;
      let p: Float32Array;
      try {
        turnCtx.drawImage(v, 0, v.videoHeight * 0.4, v.videoWidth, v.videoHeight * 0.2, 0, 0, TURN_COLS, BAND_H);
        p = bandProfile(turnCtx.getImageData(0, 0, TURN_COLS, BAND_H).data, TURN_COLS, BAND_H);
      } catch {
        turnBlind = current;
        return;
      }
      const prev = turnPrev;
      turnPrev = { p, t, layer: current };
      if (!prev || prev.layer !== current || Math.abs(t - prev.t) > 1.5) return;
      const m = ringShift(prev.p, p, 24);
      // The turn as the visitor feels it: walking the path backwards, the
      // photographer's right turn comes as a left one.
      const r = m.score > 0.5 ? THREE.MathUtils.clamp(turnRate(m.shift, TURN_COLS, Math.abs(t - prev.t)), -2, 2) : 0;
      turnNow += (r - turnNow) * 0.35;
    }

    // ── The loop: look, then walk the video ───────────────────────────────
    /** A stick pushed sideways more than this (after shaping) is the shopper turning: it takes over the turn into a shelf. */
    const TAKE_OVER = 0.12, FACE_RATE = 1.0;
    const clock = new THREE.Clock();
    const look = new THREE.Euler(0, 0, 0, "YXZ");
    renderer.setAnimationLoop(() => {
      // ⚠️ THE ZOOM PHOTO IS OPEN (owner's brief, 2026-11-11: "pause rendering/input controls on the underlying 360°
      // spherical canvas to conserve client GPU/CPU resources"): the video is stopped and this loop does nothing.
      if (paused) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const ease = 1 - Math.exp(-dt / EASE_S);
      // The wheel's middle held: zoom in or out, smoothly, as long as it is held (same limits as pinch).
      if (zoomHold) zoom(Math.exp(zoomHold * ZOOM_RATE * dt));
      // Walked on to a 360° walk: the flat picture's zoom goes back to 1×.
      if (flatZoom !== 1 && !current?.flat) { flatZoom = 1; flatEl.style.transform = ""; }
      const shape = (v: number) => Math.sign(v) * v * v;

      let wantTurn = shape(stickX);
      if (keys.has("d") || keys.has("arrowright")) wantTurn = 1;
      if (keys.has("a") || keys.has("arrowleft")) wantTurn = -1;
      if (current?.flat) wantTurn = 0;
      velTurn += (wantTurn * TURN_RATE - velTurn) * ease;
      turnYaw += velTurn * dt;
      if (Math.abs(wantTurn) > TAKE_OVER || pointers.size) ownTurnAt = performance.now();
      // Turning in to the shelf: when the walk reaches the store's door (`entryOf`), after the door photo,
      // smoothly; the shopper's own turn or drag takes over.
      if (facePlan && current?.key === facePlan.key && !busy && tShown() >= facePlan.t) {
        faceTo = facePlan.yaw;
        facePlan = null;
      }
      if (faceTo !== null) {
        // ⚠️ ONLY A REAL TURN TAKES OVER (owner, 2026-11-05: "at sec 33 … the camera should turn right 90
        // degree … but still looking straight"): driving with the stick, it is never exactly straight, and
        // the slightest sideways cancelled the turn. Now a deliberate turn (`TAKE_OVER`) or a drag does.
        if (Math.abs(wantTurn) > TAKE_OVER || pointers.size || !current || current.flat) { faceTo = null; faceVel = 0; }
        else if (performance.now() >= holdUntil) {
          const d = angleDiff(faceTo, videoYaw());
          if (Math.abs(d) < 0.01 && Math.abs(faceVel) < 0.05) { faceTo = null; faceVel = 0; }
          else {
            // Smooth: speeds up, cruises at `FACE_RATE`, slows into the shelf (about 2.5 s for 90°).
            const want = Math.sign(d) * Math.min(FACE_RATE, Math.abs(d) / 0.7);
            faceVel += (want - faceVel) * Math.min(1, dt / 0.35);
            turnYaw += faceVel * dt;
          }
        }
      }
      // ⚠️ THE PHONE'S COMPASS IS NOT THE WALK'S FORWARD. Its heading is
      // wherever the phone happened to point, so the first reading is turned
      // to what the visitor already faced — without this, a phone could start
      // facing back along the path, where «on» means back in time from 0:00 and
      // self-drive stood still (founder, 2026-10-10: "self drive does not work
      // on mobile").
      if (gyroOn && gyroHave && !gyroAligned) {
        gyroAligned = true;
        const wanted = yaw + turnYaw;
        camera.quaternion.copy(turnQ.setFromAxisAngle(UP, -turnYaw)).multiply(gyroQ);
        turnYaw += angleDiff(wanted, heading());
      }
      const aim = () => {
        if (gyroOn && gyroHave) camera.quaternion.copy(turnQ.setFromAxisAngle(UP, -turnYaw)).multiply(gyroQ);
        else camera.quaternion.setFromEuler(look.set(-pitch, -(yaw + turnYaw), 0));
      };
      aim();
      // ⚠️ THE VIEW STOPS SHORT OF THE PHOTOGRAPHER (owner, 2026-11-01: in a
      // small store the dark patch "blackened a full side of the store").
      // Then: "lock the zone where I am visible INSTEAD of creating black cloud
      // … remove all black cloud". The view turns on the horizontal plane and
      // stops where the zone would enter the picture, so the photographer is
      // never on screen and nothing is darkened. The operator (`?edit=1`)
      // still turns freely, to find and set the zone.
      // Then (start lock / end lock): the zone is the arc the operator turned
      // the view's MIDDLE through, from their face first showing at one edge
      // of the screen to its going off the other. Stored as where the
      // photographer is (the turn less the operator's screen width), so each
      // shopper's own screen width is added back below.
      const tilt = !lockOff && current && !current.flat ? walkOf(walksNow, current.key)?.tilt : undefined;
      if (tilt && !(gyroOn && gyroHave)) {
        // `pitch` is positive looking DOWN (the camera turns by −pitch); the limits are above the horizon.
        const p = THREE.MathUtils.clamp(pitch, -(tilt.up ?? Math.PI / 2), -(tilt.down ?? -Math.PI / 2));
        if (p !== pitch) { pitch = p; aim(); }
      }
      const hid = !lockOff && current && !current.flat ? walkOf(walksNow, current.key)?.hide : undefined;
      if (hid) {
        const zone = hideAt(hid, tNow());
        // The zone is where the photographer IS; the view's middle stays half
        // this screen's width clear of it, so on any screen they stay off it.
        const lim = Math.min(Math.PI - 0.02, zone.width / 2 + halfFovNow() + 0.02);
        const d = angleDiff(videoYaw(), zone.yaw);
        if (Math.abs(d) < lim) {
          turnYaw += (d >= 0 ? 1 : -1) * (lim - Math.abs(d));
          velTurn = 0;
          aim();
        }
      }

      let wantRate = shape(-stickY);
      if (keys.has("w") || keys.has("arrowup")) wantRate = 1;
      if (keys.has("s") || keys.has("arrowdown")) wantRate = -1;
      // Self-drive walks on unless the pedals or the keys say otherwise.
      const drive = driveNow();
      let target = wantRate !== 0 || drive === null ? wantRate * maxRate : drive;
      // ⚠️ "ON" IS THE WAY THE VISITOR FACES (founder, 2026-10-10: "when we use
      // the wheel to turn the view backward then forward key should move the
      // shopper in that direction"). The video's forward is where the camera
      // went; facing more than a right angle away from it, walking on plays the
      // walk backwards (with a little slack either side, so it doesn't flicker).
      // Looking at the ground or the sky has no "way": keep the last one.
      if (current && !current.flat) {
        const away = Math.abs(videoYaw()); // (fills lookDir)
        if (Math.abs(lookDir.y) < 0.85) {
          // ⚠️ ONLY THE VISITOR'S OWN TURN MAKES "BACK" (owner, 2026-11-13, nuttime: "the route is in a loop on one
          // side of store and even the video bar showing that the video is going back and forth"). The walk
          // turns the view by itself too: 90° to the shelves at the door, and away from the camera operator
          // (the Lock zone, here 170–230° wide and moving). Pushed past a right angle by those, the walk played
          // backwards to where the zone stood elsewhere, turned in again, was pushed again: for ever.
          const own = performance.now() - ownTurnAt < 1500 || (gyroOn && gyroHave);
          if (!facingBack && away > FACE_BACK && own) facingBack = true;
          else if (facingBack && away < Math.PI - FACE_BACK) facingBack = false;
        }
      } else facingBack = false;
      if (facingBack) target = -target;
      if (busy) target = 0;
      if (performance.now() < holdUntil) { target = 0; rate = 0; }
      rate += (target - rate) * ease;

      const video = current?.video;
      const rv = current?.rev;
      const ready = Boolean(video && !busy && Number.isFinite(video.duration));

      // ── The bar, held or just let go: nothing else moves the time. ──
      if (video && scrubT !== null) {
        rate = 0;
        stepDebt = 0;
        if (!video.paused) video.pause();
        if (ready && !video.seeking) {
          if (Math.abs(video.currentTime - scrubT) > 0.03) video.currentTime = scrubT;
          else if (!scrubbing) scrubT = null; // landed: the walk carries on
        }
      } else if (video && ready) {
        // ── Walking back on the reversed copy ──
        const twinOk = Boolean(rv && current?.material && !current.flat && rv.video.readyState >= 1
          && Number.isFinite(rv.video.duration) && Math.abs(rv.video.duration - video.duration) < Math.max(1, video.duration * 0.03));
        const wantBack = twinOk && target < -DEAD;
        const D = video.duration, R = rv?.video.duration ?? 0;
        const now = performance.now();
        if (rv && twinOk) {
          if (wantBack && rv.phase === "idle") {
            // Going in: the reversed copy seeks to this very moment; the picture waits on this frame.
            if (!video.paused) video.pause();
            rv.video.currentTime = Math.max(0, Math.min(R - 0.05, R * (1 - video.currentTime / D)));
            rv.phase = "entering";
            rv.since = now;
            stepDebt = 0;
          } else if (rv.phase === "entering") {
            if (!wantBack) rv.phase = "idle"; // changed their mind before it showed
            else if (rv.video.readyState >= 2 && !rv.video.seeking) {
              rv.texture ??= videoTexture(rv.video);
              current!.material!.map = rv.texture;
              rv.phase = "on";
            } else if (now - rv.since > 4000) rv.phase = "idle"; // never came: step back the old way
          } else if (rv.phase === "on") {
            if (wantBack) {
              rv.video.playbackRate = Math.min(4, Math.max(MIN_PLAY_RATE, -rate));
              if (rv.video.paused && rv.video.currentTime < R - 0.05) void rv.video.play().catch(() => {});
            } else {
              // Going out: the walk's own video seeks to here; the picture waits on the reversed frame.
              rv.video.pause();
              video.currentTime = tNow();
              rv.phase = "leaving";
              rv.since = now;
            }
          } else if (rv.phase === "leaving") {
            if (wantBack) {
              rv.phase = "on"; // back again before it showed: carry on backwards
            } else if ((video.readyState >= 2 && !video.seeking) || now - rv.since > 4000) {
              if (current!.material && current!.texture) current!.material.map = current!.texture;
              rv.phase = "idle";
            }
          }
        } else if (rv && rv.phase !== "idle") dropTwin();

        const twinBusy = Boolean(rv && rv.phase !== "idle");
        if (!twinBusy) {
          if (rate >= MIN_PLAY_RATE && video !== playRefused) {
            // Walking on: let the video play.
            video.playbackRate = Math.min(4, rate);
            if (video.paused && video.currentTime < video.duration - 0.05 && video.readyState >= 2) {
              void video.play().catch((e: unknown) => {
                // ⚠️ A PHONE MAY REFUSE play() OUTSIDE A TAP (an iPhone in Low
                // Power Mode always does). Then walking on steps the time like
                // walking back, until the next tap lets it play (`kick`).
                if ((e as Error)?.name === "NotAllowedError") playRefused = video;
              });
            }
            stepDebt = 0;
          } else {
            if (!video.paused) video.pause();
            if (Math.abs(rate) > DEAD) {
              // Back with no reversed copy (yet), or a phone that won't play: step the time, one seek at a time.
              stepDebt = THREE.MathUtils.clamp(stepDebt + rate * dt, -2, 2);
              if (!video.seeking && Math.abs(stepDebt) >= 1 / 30) {
                const to = THREE.MathUtils.clamp(video.currentTime + stepDebt, 0, video.duration);
                stepDebt = 0;
                if (to !== video.currentTime) video.currentTime = to;
              }
            } else stepDebt = 0;
          }
        }
      }

      if (fade) {
        const k = Math.min(1, (performance.now() - fade.start) / fadeMs);
        const { from, to } = fade;
        if (to.flat) to.video.style.opacity = String(k);
        else if (from.flat) from.video.style.opacity = String(1 - k);
        else if (to.material) to.material.opacity = k;
        if (k >= 1) {
          const done = fade.done;
          fade = null;
          done();
        }
      }

      readTurn();
      // (The "eased turns" of 2026-11-04 are gone: turned from a noisy reading of the heading, they added
      // small swings of their own. The owner's turns as filmed are smoother; the camera's gyro will tell.)
      updateDoors();
      updateItems();
      updateTray();
      nadir.visible = nadirDeg > 0 && Boolean(current && !current.flat);
      renderer.render(scene, camera);
      // The «Share» key: the frame just drawn, read before the browser clears it.
      if (snapWanted.length) {
        const waiting = snapWanted.splice(0);
        renderer.domElement.toBlob((b) => waiting.forEach((r) => r(b)), "image/jpeg", 0.92);
      }
      report();
    });

    return () => {
      disposed = true;
      engine.current = null;
      renderer.setAnimationLoop(null);
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("pointerdown", onAnyTap, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
      sized?.disconnect();
      release(current);
      release(pending);
      for (const { el } of itemButtons.values()) el.remove();
      for (const { sprite } of [...markers.values(), ...itemSprites.values()]) {
        if (!sprite.userData.shared) (sprite.material as THREE.SpriteMaterial).map?.dispose();
        sprite.material.dispose();
      }
      geometry.dispose();
      nadirGeometry.dispose();
      nadirMaterial.dispose();
      nadirTexture.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    engine.current?.setDrive(drive);
  }, [drive]);
  useEffect(() => {
    engine.current?.setHighlight(lit);
  }, [lit]);
  useEffect(() => {
    engine.current?.setSpeed(speed);
  }, [speed]);
  // The store's product list: what the cards show, and what the operator tags by number.
  const store = view.key ? storeOfScene(view.key) : "";
  // ⚠️ TWO WAYS ROUND A STORE (owner, 2026-11-05: "shoppers then can switch between: 1) The Shelf Tour
  // (that is perfectly choreographed for shopping result) & 2) The Free Tour (that gives shopper feeling of
  // walking in and seeing around …)"): this walk is the Free Tour; with a Shelf Tour, the switch shows.
  useEffect(() => {
    setTourOf(null);
    const slug = /^store-([a-z0-9-]+)$/.exec(store)?.[1];
    if (!slug) return;
    let gone = false;
    void fetch(`/api/tour/${slug}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (!gone && j?.ok) setTourOf(slug); }).catch(() => {});
    return () => { gone = true; };
  }, [store]);
  useEffect(() => {
    setCatalogue(null);
    setAisles([]);
    if (!STORE_RE.test(store)) return;
    let gone = false;
    void fetch(`/api/splats/catalogue?store=${encodeURIComponent(store)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (!gone && j?.ok && j.catalogue) setCatalogue(checkCatalogue(j.catalogue).catalogue); })
      .catch(() => { /* no list: the cards show what each product was tagged with */ });
    void fetch(`/api/splats/store?store=${encodeURIComponent(store)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (!gone && j?.ok && Array.isArray(j.aisles)) setAisles(j.aisles); })
      .catch(() => { /* no aisles: no Next / Previous */ });
    return () => { gone = true; };
  }, [store]);
  async function saveCatalogue(c: Catalogue): Promise<string | null> {
    try {
      const res = await fetch("/api/operator/splats", {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": readAdminToken() },
        body: JSON.stringify({ action: "catalogueSave", catalogue: c }),
      });
      const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!json.ok) return json.error || `HTTP ${res.status}`;
      setCatalogue(checkCatalogue(json.catalogue).catalogue);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  // Is the person walking this store its owner (or the operator)? Their store's page says so.
  const slug = store.startsWith("store-") ? store.slice(6) : "";
  const loadOwner = useCallback(async () => {
    if (!slug) { setOwner(null); return; }
    try {
      const token = readAdminToken();
      const res = await fetch(`/api/stores/${encodeURIComponent(slug)}`, { cache: "no-store", credentials: "same-origin", headers: token ? { "x-admin-token": token } : {} });
      const j = await res.json().catch(() => null);
      if (res.ok && j?.ok && !viewChosen.current) setAsShopper(j.who === "operator");
      setOwner(res.ok && j?.ok ? { api: `/api/stores/${encodeURIComponent(slug)}`, products: Array.isArray(j.products) ? j.products : [], book: isBookStore(j.store?.category) } : null);
    } catch {
      setOwner(null); // a shopper: the basket card
    }
  }, [slug]);
  useEffect(() => { void loadOwner(); }, [loadOwner]);
  /** After the owner saves: their list again, and the walk's copy of it (what shoppers see). */
  async function reloadOwner() {
    await loadOwner();
    try {
      const j = await (await fetch(`/api/splats/catalogue?store=${encodeURIComponent(store)}`, { cache: "no-store" })).json();
      if (j?.ok && j.catalogue) setCatalogue(checkCatalogue(j.catalogue).catalogue);
    } catch { /* the card said it was saved; the walk shows it on the next visit */ }
  }
  const ownerRef = useRef(owner);
  ownerRef.current = owner;

  // ── THE PASTRY REDESIGN: the store's shelf kit (owner, 2026-11-15) ──────────────────────────────────────────────
  // "We bring in solid e-commerce features that are in place for 30 years, the bridge between the two is our lower
  // 23% of the screen, the tray." A store with its shelves' photos uploaded (Type III, IV and the products) walks
  // this way: no lights on the picture, a tap stops and walks on, the tray below, and a tap on a tray photo opens the
  // shop for that section. A store without them keeps the walk as it was (owner: "stays the same until operator go
  // to store page and upload TYPE III, IV & Vs"). Not in the editor.
  const kit = useKit(slug || null);
  const kitOn = Boolean(kit && phase !== "loading" && !editing && !spotMode && (!kit.walk || kit.walk === view.key));
  const topRef = useRef<HTMLDivElement>(null);
  /** The tray's shelves: those with section photos and a border on the walk, in the order the walk reaches them. */
  const trayShelves = useMemo(() => (kit?.shelves ?? []).filter((x) => x.sections.length && x.outline.length).sort((a, b) => (a.trayAt ?? a.outline[0].t) - (b.trayAt ?? b.outline[0].t)), [kit]);
  const [trayId, setTrayId] = useState<string | null>(null);
  /** Which way the last change of shelf moved (-1: the picture went left, so the new sections come in from the right). */
  const [trayDir, setTrayDir] = useState<1 | -1>(-1);
  const [trayPaused, setTrayPaused] = useState(false);
  const [kitLang, setKitLang] = useState<KitLang>("en");
  // The live channel the shopper switched to in the tray's music key (owner, 2026-11-17), for this walk and visit;
  // none: the walk's default (`Walk.radio`).
  const [pickRadio, setPickRadio] = useState<{ walk: string; radio: RadioSource | typeof NO_MUSIC | null } | null>(null);
  const picked4 = (key: string | null | undefined) => (pickRadio && pickRadio.walk === key ? pickRadio : null);
  // A phone: one channel, nikoo.tv's French and Italian (channel 4), no picker and no YouTube (owner, 2026-11-18).
  const phone = usePhoneOneChannel();
  const [veil, setVeil] = useState(false);
  type Box = { left: number; top: number; width: number; height: number };
  const [picked, setPicked] = useState<{ section: ShopSection; shelf: ShopShelf; from: Box; area: Box; panel: Box; target: Array<[number, number]> | null; highlight?: string } | null>(null);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const driveRef = useRef(drive);
  driveRef.current = drive;
  // A tap on the picture: stop; the next tap walks on (owner: "user click on anywhere on top screen only means to stop and start the move").
  useEffect(() => {
    engine.current?.setKit(kitOn, () => {
      if (pickedRef.current) return;
      if (driveRef.current) { setDrive(null); setTrayPaused(true); }
      else { engine.current?.kick(); setDrive("on"); setTrayPaused(false); }
    });
    return () => engine.current?.setKit(false, null);
  }, [kitOn, phase]);
  useEffect(() => {
    if (!kitOn || !trayShelves.length) { engine.current?.setTray(null, null, null); return; }
    const first = trayShelves[0].id;
    // With stretches marked, nothing until the walk is inside one (the engine says when).
    const ranged = trayInside(trayShelves, 0) !== undefined;
    setTrayId((cur) => (cur && trayShelves.some((x) => x.id === cur) ? cur : ranged ? null : first));
    engine.current?.setTray(trayShelves.map((x) => ({ id: x.id, outline: x.outline, trayAt: x.trayAt, trayEnd: x.trayEnd })), null, (id, dir, hide) => { if (id || hide) { if (dir) setTrayDir(dir); setTrayId(id); } });
    return () => engine.current?.setTray(null, null, null);
  }, [kitOn, trayShelves, phase]);
  // Phones stay upright: held sideways, the walk asks to be turned back.
  const [sideways, setSideways] = useState(false);
  useEffect(() => {
    const m = window.matchMedia?.("(pointer: coarse) and (orientation: landscape) and (max-height: 600px)");
    if (!m) return;
    const f = () => setSideways(m.matches);
    f();
    m.addEventListener?.("change", f);
    return () => m.removeEventListener?.("change", f);
  }, []);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /**
   * A TAP ON A TRAY PHOTO (owner: "a) stop the move on the top and on bottom, b) the shopper is interested to buy one
   * of the items, c) a small thin arrow connects that photo … to its exact location on the already stopped moving
   * shelf … d) the type IV photo gets enlarged … e) a list of prices and names appear on a rectangle on the top
   * section on the right"). A photo of a shelf no longer in view (the tray loops the last one): the walk goes back to
   * that shelf first, through a short fade, and faces it (owner: "the free tour will smoothly move back there").
   */
  async function pickSection(sec: ShopSection, el: HTMLElement | null, opts: { shelf?: ShopShelf; highlight?: string; jump?: boolean } = {}) {
    const e = engine.current, top = topRef.current;
    const shelf = opts.shelf ?? kit?.shelves.find((x) => x.sections.some((y) => y.id === sec.id));
    if (!e || !top || !shelf || pickedRef.current) return;
    setDrive(null);
    setTrayPaused(true);
    // ⚠️ The tray's own shelf is where the shopper is (the operator's marks say so): no jump back to where its border
    // was drawn, and so no fade to black (owner, 2026-11-16: "when pressing on type IV photos during the walk why
    // screen gets dark momentarily"). Only a share link, landing from elsewhere, goes to the shelf first.
    const seen = e.shelfOnScreen(shelf.outline, null);
    const mayJump = opts.jump ?? shelf.id !== trayId;
    if (mayJump && (!seen || seen.cover < 0.03)) {
      const t = shelfMoment(shelf.outline);
      if (t !== null) {
        setVeil(true);
        await wait(320);
        e.seek(t);
        const round = !e.here().flat;
        const c = outlineAt({ id: "", label: { en: "" }, pins: [], outline: shelf.outline }, t, round);
        if (c) { const b = quadBox(c, round); e.face(b.x, b.y); }
        await wait(650);
        setVeil(false);
        await wait(320);
      }
    }
    const tb = top.getBoundingClientRect();
    // The tray's photo it opens from (a shared whole shelf: the tray's first photo of that shelf, else the tray's middle).
    const slot = el ?? traySlot(sec.id) ?? traySlot(null, shelf.id);
    const r = slot?.getBoundingClientRect() ?? { left: tb.left + tb.width / 2 - 60, top: tb.bottom + 10, width: 120, height: 90 };
    const at = (sec.quad && e.shelfOnScreen(shelf.outline, sec.quad)) || null;
    const whole = at ? null : e.shelfOnScreen(shelf.outline, null);
    const target: Array<[number, number]> | null = at
      ? at.poly.map(([x, y]) => [x + tb.left, y + tb.top])
      : whole ? [[whole.poly.reduce((s, p) => s + p[0], 0) / 4 + tb.left, whole.poly.reduce((s, p) => s + p[1], 0) / 4 + tb.top]] : null;
    // The panel: the right of the walk's part (on a phone a little more than half of it).
    const pw = tb.width < 640 ? tb.width * 0.58 : Math.min(416, tb.width * 0.4);
    const panel = { left: tb.left + tb.width - pw - 10, top: tb.top + 10, width: pw, height: tb.height - 20 };
    setPicked({ section: sec, shelf, from: { left: r.left, top: r.top, width: r.width, height: r.height }, area: { left: tb.left, top: tb.top, width: tb.width, height: tb.height }, panel, target, ...(opts.highlight ? { highlight: opts.highlight } : {}) });
    track("kit-open");
  }
  /** A tray photo on screen now: of that section, or (`shelf`) the first of that shelf; the one in view of its copies. */
  function traySlot(section: string | null, shelf?: string): HTMLElement | null {
    const all = [...document.querySelectorAll<HTMLElement>(section ? `[data-kit-section="${CSS.escape(section)}"]` : `[data-kit-shelf="${CSS.escape(shelf ?? "")}"]`)];
    const w = window.innerWidth;
    return all.find((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= w; }) ?? all[0] ?? null;
  }
  // LANDING FROM A SHARE KEY: once the walk walks (after «Start walking», the tap the video needs, as `?p=`), the
  // walk goes to the shared shelf, stands facing it, the tray shows it, and the same photo and panel open as a tray tap
  // would (a whole shelf: its own photo and all its products; a product: lit in the panel).
  useEffect(() => {
    const to = deepShare.current;
    if (!to || !kitOn || !kit || phase !== "walking") return;
    const shelf = kit.shelves.find((x) => x.id === to.shelf);
    deepShare.current = null;
    if (!shelf) return;
    const sec = sharedSection(shelf.sections, to) ?? wholeShelf(shelf);
    if (!sec) return;
    setDrive(null);
    setTrayPaused(true);
    if (trayShelves.some((x) => x.id === shelf.id)) {
      setTrayId(shelf.id);
      engine.current?.setTray(trayShelves.map((x) => ({ id: x.id, outline: x.outline, trayAt: x.trayAt, trayEnd: x.trayEnd })), shelf.id, (id, dir, hide) => { if (id || hide) { if (dir) setTrayDir(dir); setTrayId(id); } });
    }
    // The tray slides the shelf in (under a second) before its photo is opened from it. Not cancelled by a re-render:
    // the share is used once (`deepShare` is cleared above).
    void wait(1000).then(() => pickSection(sec, null, { shelf, highlight: to.product, jump: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitOn, kit, phase, trayShelves]);
  /** Closing the panel closes the photo and the arrow, and the walk (and the tray) go on (owner: "yes it starts again"). */
  function closePicked() {
    setPicked(null);
    setTrayPaused(false);
    engine.current?.kick();
    setDrive("on");
  }
  useEffect(() => {
    const needs = (p: Product | undefined) => Boolean(p && (p.priceCents === null || (!p.en && !p.fa)));
    // Green for everyone (owner, 2026-11-04: "make the light on each book green"); `needs` stays for the card.
    void needs;
    engine.current?.setLightOf(() => "green");
  }, [owner]);

  // Tags show the store's list price for products tagged by their number.
  useEffect(() => {
    engine.current?.setPriceText((item) => {
      const p = productOf(catalogue, item.n);
      return p && p.priceCents !== null ? unitPriceSay(p, "en") : item.price;
    });
    engine.current?.setLabelOf((item) => {
      const p = productOf(catalogue, item.n);
      if (!p) return item.label;
      if (!p.en && !p.fa) return { en: `#${p.n}` };
      return { en: p.en || p.fa!, ...(p.fa ? { fa: p.fa } : {}) };
    });
  }, [catalogue]);

  // A tap on an item's dot opens its card, and the walk stands while it is open.
  useEffect(() => {
    engine.current?.setOnItem((item) => {
      // A shelf's 🔍: its zoom photo over the walk.
      if ("zoom" in item) {
        if (!(item as WalkItem & { zoom: WalkZoom }).zoom.manifest) return; // marked, its photos still to come
        setDrive(null);
        setZoomOpen((item as WalkItem & { zoom: WalkZoom }).zoom);
        track("zoom-open");
        return;
      }
      setDrive(null);
      // The owner fills in the product; a shopper gets its card (add to basket).
      const o = ownerRef.current;
      setLit(item.id);
      if (o && !asShopperRef.current && item.n && o.products.some((p) => p.n === item.n)) setOwnerCard(item.n);
      else setCard(item);
    });
    return () => engine.current?.setOnItem(null);
  }, []);

  // A product link: once the walk is walking and its products are known, go to it and open its card.
  useEffect(() => {
    const n = deepItem.current;
    if (!n || phase !== "walking" || !view.key) return;
    const item = (walkOf(walks, view.key)?.items ?? []).find((it) => it.n === n && it.pins.length);
    if (!item) return;
    deepItem.current = null;
    setDrive(null);
    engine.current?.goToItem(item);
    setLit(item.id);
    setCard(item);
  }, [phase, walks, view.key]);

  // Stepping into a shop (or back out) ends the drive: the visitor looks round first.
  useEffect(() => {
    setDrive(null);
  }, [view.inside]);
  useEffect(() => {
    engine.current?.setWalks(walks);
  }, [walks]);

  /**
   * «Start walking». ⚠️ ONE TAP, TWO PERMISSIONS, IN THIS ORDER: iOS only
   * shares the phone's motion when asked inside a tap, before any other await;
   * then the video is started once so later play() calls are allowed.
   */
  async function start() {
    const v = engine.current?.video();
    // ⚠️ AUTOMATIC, NO BUTTON: on a phone or tablet (a touch screen) the view
    // follows the device as it is turned; a computer reports the API but has
    // no sensor, so it looks with the mouse. The finger turns the view either way.
    const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    // ⚠️ BOTH CALLS BEFORE ANY AWAIT: play() too must start inside the tap —
    // after the motion permission's dialog the tap has expired, and a phone
    // that only plays from a tap would never walk on.
    const warm = v ? v.play().then(() => v.pause(), () => {}) : Promise.resolve();
    const ok = touch && hasDeviceOrientation() && (await requestDeviceOrientation());
    engine.current?.setGyro(ok);
    await warm;
    setPhase("walking");
    // «Start walking» starts walking (owner, 2026-11-03: "on all scene and
    // stores when shopper press on Start walking the Slow key should starts
    // automatically"): «Walk» is on at the speed bar's speed (the old Slow
    // until the shopper moves it); Stop or any pedal takes over.
    // Not while editing: the operator places doors and products standing still.
    if (!editing && !spotMode) {
      engine.current?.kick();
      setDrive("on");
      // Opened straight on a store's walk: turned to its shelf too, as on coming in by its door.
      engine.current?.faceIn();
    }
  }

  // ⚠️ THE DOOR PHOTO OPENS EVERY STORE WALK (owner, 2026-11-03: "always add
  // the photo of the door of the store for 4 sec to the beginning of the
  // walk"): over the walk, which waits; it fades in its last half second.
  // Once each time the walk is entered; not while editing.
  const photoNow = doorPhotoOf(walks, view.key);
  useEffect(() => {
    if (phase !== "walking" || editing || spotMode || !view.key || !photoNow) return;
    if (doorShown.current === view.key) return;
    doorShown.current = view.key;
    if (deepLinked.current) return; // a product link goes straight to the product
    engine.current?.hold(DOOR_PHOTO_MS);
    setDoorPhoto({ url: photoNow, out: false });
    const fade = setTimeout(() => setDoorPhoto((d) => (d ? { ...d, out: true } : d)), DOOR_PHOTO_MS - 500);
    const done = setTimeout(() => setDoorPhoto(null), DOOR_PHOTO_MS);
    return () => { clearTimeout(fade); clearTimeout(done); };
  }, [phase, editing, spotMode, view.key, photoNow]);
  useEffect(() => {
    // Out of the store: the photo goes, and comes back the next time it is entered.
    if (view.key !== doorShown.current) setDoorPhoto(null);
    if (!photoNow) doorShown.current = null;
  }, [view.key, photoNow]);

  const door = view.near[0];
  const aisleAt = view.key ? aisles.findIndex((a) => a.key === view.key) : -1;
  /** An aisle's name, from its shelf id: «Aisle 3a» (the walk's title is the shop's name, the same on every aisle). */
  const aisleName = (i: number) => (aisles[i] ? `Aisle ${aisles[i].shelf.replace(/^0+(?=\d)/, "")}` : "");

  /** Frames a second the walk plays at, at speed `v` (m/s) on this walk. */
  const fpsOf = (v: number) => Math.round(FILM_FPS * Math.abs(driveRate(v, false, walkOf(walks, view.key)?.pace)));
  const walkPace = walkOf(walks, view.key)?.pace;
  // The starting speed: this store's own default when the operator set one (owner, 2026-11-26), else 7 fps on this walk
  // (owner, 2026-11-06), until the shopper moves the bar.
  const walkDefault = walkOf(walks, view.key)?.speed;
  useEffect(() => {
    if (!speedChosen.current) setSpeed(defaultSpeedOf(walkDefault, walkPace, FILM_FPS));
  }, [walkPace, walkDefault]);
  return (
    <div className="fixed inset-0 bg-black">
      {/* THE PASTRY REDESIGN (owner, 2026-11-15: "77% of the top will be assigned to the 360 recording walk … the 23%
          of the bottom will act as a news ticker moving tray"): with the store's shelf kit, the walk is the top 77%. */}
      {/* A phone held sideways (owner, 2026-11-17: "configure the screen if a shopper decides to hold phone horizontally in
          landscape … make full use of that space"): the walk on the left 72%, full height; the tray a column at the right. */}
      <div ref={topRef} className="absolute left-0 top-0" style={kitOn && sideways ? { height: "100%", width: "72%" } : { height: kitOn ? "77%" : "100%", width: "100%" }}>
      <div ref={host} className="absolute inset-0" />
      {doorPhoto && (
        <div
          className={`pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black transition-opacity duration-500 ${doorPhoto.out ? "opacity-0" : "opacity-100"}`}
          aria-hidden="true"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={doorPhoto.url} alt="" className="max-h-full max-w-full object-contain" />
        </div>
      )}
      {/* A flat (phone) video of a shop is shown here, over the sphere. */}
      <div ref={flatHost} className="pointer-events-none absolute inset-0" />

      {phase === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] text-white/85">
          در حال آماده‌سازی… · Getting ready…
        </div>
      )}
      {phase === "ready" && (
        // z-30: above the items' dots, which are already on the picture (one in the
        // middle covered this button — found 2026-10-12).
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40">
          <button onClick={() => void start()} className="rounded-full border border-amber-300/70 bg-amber-300/25 px-8 py-4 text-[18px] font-bold text-amber-50">
            شروع قدم زدن · Start walking
          </button>
        </div>
      )}
      {phase === "error" && (
        <div dir="ltr" className="absolute inset-x-4 top-16 rounded-xl bg-black/75 p-3 text-center text-[14px] text-rose-200">{error}</div>
      )}
      {notice && (
        <button dir="ltr" onClick={() => setNotice(null)} className="absolute inset-x-4 top-16 z-20 rounded-xl bg-black/80 p-3 text-center text-[14px] text-rose-200">
          {notice} <span className="text-white/50">(tap to close)</span>
        </button>
      )}

      {debug && (
        <div dir="ltr" className="pointer-events-none absolute bottom-16 left-3 rounded-xl bg-black/60 p-2 font-mono text-[11px] text-white/80">
          {info} · {mmss(time.now)} · {shortKey(view.key)}
          {diag && <div>{diag}</div>}
        </div>
      )}

      {phase === "walking" && (
        <>
          {/* The pastry tour: the wheel, Back, Walk and the speed bar all stay, 25% smaller, in the lower right corner
              of the walk (owner, 2026-11-15: "the whole size of all and the wheel will be reduced 25%"). */}
          <div className={kitOn ? "pointer-events-none absolute inset-0 origin-bottom-right scale-75 [&>*]:pointer-events-auto" : "contents"}>
          <SteeringWheel
            zoomOnly={view.flat}
            className={kitOn ? "bottom-[12.75rem] right-5" : "bottom-[9.25rem] right-5"}
            onMove={(x) => engine.current?.setMove(x, 0)}
            onZoom={(z) => engine.current?.setZoom(z)}
            follow={() => engine.current?.turn() ?? 0}
          />
          {/* THE SHELF'S PHOTO, ABOVE THE WHEEL (owner, 2026-11-13: "the photo of that shelf … should appear on the
              screen, not on the video itself … just like a section on top of the wheel … as we get closer to other
              shelf, this photo will change … shopper can click on it, see a better view"). */}
          {!editing && !spotMode && !view.busy && !kitOn && (() => {
            const z = shelfNear(walkOf(walks, view.key)?.zooms, time.now);
            if (!z?.manifest) return null;
            return (
              <button
                type="button" key={z.id} data-track="shelf-photo"
                onClick={() => { setDrive(null); setZoomOpen(z); track("zoom-open"); }}
                aria-label={`Open the photo of ${z.label.en}`}
                className={`absolute overflow-hidden rounded-xl border-2 border-[#35e07a] bg-black/70 text-left shadow-xl bottom-[19.75rem] right-5 w-40 [@media(max-height:620px)]:bottom-[9.25rem] [@media(max-height:620px)]:right-[12rem] [@media(max-height:620px)]:w-32`}
              >
                {z.thumb
                  ? <img src={z.thumb} alt="" className={`w-full object-cover h-28 [@media(max-height:620px)]:h-20`} />
                  : <div className={`flex w-full items-center justify-center text-[28px] h-28`}>🔍</div>}
                <span dir="auto" className="block truncate px-2 py-1 text-[12px] font-bold text-white">🔍 {z.label.fa && z.label.fa !== z.label.en ? `${z.label.en} · ${z.label.fa}` : z.label.en}</span>
              </button>
            );
          })()}
          {/* Self-drive, below the wheel: Back · Walk/Stop, then the speed bar. */}
          <div dir="ltr" className={`absolute flex flex-col gap-1.5 ${kitOn ? "bottom-[4.5rem]" : "bottom-[3.75rem]"} right-5 w-72 max-w-[calc(100vw-2.5rem)]`}>
            <div className="flex gap-1.5">
              {([["back", "◀ عقب · Back"], ["on", "▶ برو · Walk"]] as const).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => {
                    if (drive !== k) engine.current?.kick();
                    setDrive(drive === k ? null : k);
                  }}
                  aria-pressed={drive === k}
                  className={`h-9 flex-1 rounded-full border px-1 text-[12px] leading-tight ${drive === k ? "border-amber-300/90 bg-amber-300/40 font-semibold text-amber-50" : "border-white/25 bg-black/60 text-white/85"}`}
                >
                  {drive === k ? "■ توقف · Stop" : label}
                </button>
              ))}
            </div>
            {/* The speed bar (owner, 2026-11-04): slow end a creep, fast end a brisk walk. Moving it while stopped starts the walk. */}
            <label className="flex h-9 items-center gap-2 rounded-full border border-white/25 bg-black/60 px-3" title="سرعت · Speed">
              {/* "سرعت حرکت" (owner, 2026-11-06: 'add farsi "speed of move" SORATE HAREKAT'). */}
              <span dir="rtl" className="shrink-0 whitespace-nowrap text-[11px] text-white/80">سرعت حرکت</span>
              {/* The bar fills the row: no 🐢/🐇 and no recommended mark (owner, 2026-11-06); the walk starts at 7 fps. */}
              <span className="relative flex min-w-0 flex-1 items-center">
              <input
                type="range"
                min={0}
                max={1}
                step={0.001}
                value={placeOf(speed)}
                aria-label="سرعت · Speed"
                aria-valuetext={`${speed.toFixed(2)} m/s`}
                onPointerDown={() => {
                  if (!drive) {
                    engine.current?.kick();
                    setDrive("on");
                  }
                }}
                onChange={(e) => {
                  speedChosen.current = true;
                  const v = speedAt(Number(e.target.value));
                  setSpeed(v);
                  try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* kept for this visit only */ }
                }}
                className="h-6 min-w-0 flex-1 accent-amber-300"
              />
              </span>
              {/* Only the frame rate (owner, 2026-11-06: "remove the word recommended and extend the bar on its place"). */}
              <span className="shrink-0 whitespace-nowrap text-[10px] tabular-nums text-white/70">{fpsOf(speed)} fps</span>
            </label>
          </div>
          </div>

          {/* A door in reach: step inside. */}
          {/* In a 360° walk the sign on the door is the button; a flat video has no round to put it in. */}
          {/* ⚠️ CENTRED, NOT IN A CORNER: a flat video is shown whole in the middle,
              so a portrait one leaves black margins either side on a wide screen —
              the founder (2026-10-12) found the door's button out in that margin.
              The bottom middle is always on the picture. */}
          {door && !view.busy && view.flat && (
            <button
              dir="ltr"
              onClick={() => engine.current?.enter(door)}
              className="absolute bottom-28 left-1/2 z-10 w-max max-w-[min(22rem,calc(100%-2rem))] -translate-x-1/2 rounded-2xl border border-amber-300/80 bg-amber-300/30 px-5 py-3 text-left text-amber-50 shadow-lg backdrop-blur-sm"
            >
              <span className="block text-[17px] font-bold">{isSiteOnlyDoor(door) ? "Visit website ↗" : "Step inside"} · {door.label.en}</span>
              {door.label.fa && <span dir="rtl" className="block text-right text-[15px] text-amber-100/90">{isSiteOnlyDoor(door) ? "وبسایت" : "ورود"} · {door.label.fa}</span>}
            </button>
          )}

          {/* The hallway's door spots (from /stores/areas): stand where a door should be, face the wall, press. */}
          {spotMode && !view.busy && !view.flat && (
            <div dir="ltr" className="absolute left-1/2 top-16 z-20 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 text-center">
              <button
                onClick={async () => {
                  const h = engine.current?.here();
                  if (!h) return;
                  setSpotSaid("…");
                  try {
                    const res = await fetch("/api/stores/areas", {
                      method: "POST",
                      headers: { "content-type": "application/json", "x-admin-token": readAdminToken() },
                      body: JSON.stringify({ action: "spotAdd", area: new URLSearchParams(window.location.search).get("area") || undefined, t: Math.round(h.t * 100) / 100, yaw: Math.round(h.yaw * 1000) / 1000, pitch: Math.round(h.pitch * 1000) / 1000 }),
                    });
                    const out = await res.json().catch(() => ({}));
                    setSpotSaid(res.ok && out.ok ? `✓ Spot ${out.bazaar?.spots?.length ?? ""} saved at ${mmss(h.t)} · ذخیره شد` : `Not saved: ${out.error || res.status}`);
                  } catch (e) {
                    setSpotSaid(`Not saved: ${(e as Error).message}`);
                  }
                }}
                className="rounded-2xl border border-amber-300/80 bg-amber-300/30 px-5 py-3 text-[16px] font-bold text-amber-50 shadow-lg backdrop-blur-sm"
              >
                جای در اینجا · Door spot here
              </button>
              {spotSaid && <p className="mt-1 rounded-lg bg-black/60 px-2 py-1 text-[12px] text-white/85">{spotSaid}</p>}
            </div>
          )}

          {/* Inside a shop: the way back, always. */}
          {view.inside > 0 && !view.busy && !view.atEnd && (
            <button
              dir="ltr"
              onClick={() => engine.current?.back()}
              className="absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full border border-white/40 bg-black/65 px-5 py-2 text-[15px] font-semibold text-white"
            >
              ← Back to the street · بازگشت به خیابان
            </button>
          )}
          {/* «Shelf Tour | Free Tour» in the header, the same place as the Shelf Tour's (owner, 2026-11-17). */}
          {(kitOn ? slug : tourOf) && !view.busy && !editing && phase === "walking" && (
            !(kitOn && sideways) && <TourSwitch on="free" shelfHref={shelfTourPath(tourOf ?? slug!)} />
          )}
          {/* A store's aisles: «‹ Aisle 2 · Aisle 3 of 6 · Aisle 4 ›» (founder, 2026-10-12: "map later, simple next previous now"). */}
          {aisleAt >= 0 && aisles.length > 1 && !view.busy && (
            <div dir="ltr" className={`absolute left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/20 bg-black/65 p-1 text-[13px] text-white ${view.inside > 0 ? "top-16" : "top-3"}`}>
              <button disabled={aisleAt === 0} onClick={() => engine.current?.goToWalk(aisles[aisleAt - 1].key)}
                className="rounded-full px-3 py-1.5 hover:bg-white/15 disabled:opacity-30">‹ {aisleName(aisleAt - 1)}</button>
              <span className="px-1 text-white/60">{aisleName(aisleAt)} · {aisleAt + 1} / {aisles.length}</span>
              <button disabled={aisleAt === aisles.length - 1} onClick={() => engine.current?.goToWalk(aisles[aisleAt + 1].key)}
                className="rounded-full px-3 py-1.5 hover:bg-white/15 disabled:opacity-30">{aisleName(aisleAt + 1)} ›</button>
            </div>
          )}
          {/* The end of an aisle: on to the next. */}
          {aisleAt >= 0 && aisleAt < aisles.length - 1 && !view.busy && Number.isFinite(time.total) && time.now >= time.total - 0.4 && (
            <div className="absolute inset-x-0 bottom-28 z-10 flex justify-center">
              <button dir="ltr" onClick={() => engine.current?.goToWalk(aisles[aisleAt + 1].key)}
                className="rounded-full border border-amber-300/80 bg-amber-300/30 px-7 py-3.5 text-[17px] font-bold text-amber-50 shadow-lg">
                Next aisle · {aisleName(aisleAt + 1)} → · راهروی بعد
              </button>
            </div>
          )}

          {/* Inside a shop whose door names its website. */}
          {view.inside > 0 && view.site && !view.busy && (
            <button
              dir="ltr"
              onClick={() => openSite(view.site)}
              className={`absolute right-4 z-10 top-[8.5rem] rounded-full border border-sky-300/70 bg-sky-400/25 px-4 py-2 text-[14px] font-semibold text-white`}
            >
              🌐 Visit the website · وبسایت فروشگاه
            </button>
          )}
          {view.inside > 0 && view.atEnd && !view.busy && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/30">
              <button
                dir="ltr"
                onClick={() => engine.current?.back()}
                className="rounded-full border border-amber-300/80 bg-amber-300/30 px-8 py-4 text-[18px] font-bold text-amber-50"
              >
                ← Back to the street · بازگشت به خیابان
              </button>
            </div>
          )}
          {view.busy && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-[13px] text-white/80">
              …
            </div>
          )}

          {/* Where along the walk: drag to jump. */}
          <div dir="ltr" className={`absolute flex items-center gap-3 inset-x-4 bottom-5 sm:right-56`}>
            <span className="w-10 text-right font-mono text-[12px] text-white/70">{mmss(time.now)}</span>
            <input
              type="range"
              min={0}
              max={Number.isFinite(time.total) ? time.total : 0}
              step={0.1}
              value={dragT ?? time.now}
              onPointerDown={(e) => {
                // Hold: the bar is the shopper's until the finger lifts, wherever it lifts.
                const el = e.currentTarget;
                const up = () => {
                  window.removeEventListener("pointerup", up, true);
                  window.removeEventListener("pointercancel", up, true);
                  const t = Number(el.value);
                  engine.current?.seekTo(t, true);
                  setTime((x) => ({ ...x, now: t }));
                  setDragT(null);
                };
                window.addEventListener("pointerup", up, true);
                window.addEventListener("pointercancel", up, true);
                const t = Number(el.value);
                setDragT(t);
                engine.current?.seekTo(t, false);
              }}
              onChange={(e) => {
                const t = Number(e.target.value);
                if (dragT !== null) {
                  setDragT(t);
                  engine.current?.seekTo(t, false);
                } else {
                  // The keyboard (or a tap that ended before this): one exact jump.
                  engine.current?.seekTo(t, true);
                  setTime((x) => ({ ...x, now: t }));
                }
              }}
              aria-label="Where along the walk"
              className="h-8 flex-1 accent-amber-300"
            />
            <span className="w-10 font-mono text-[12px] text-white/70">{mmss(time.total)}</span>
          </div>
        </>
      )}

      {/* The link to vbazaar.app (a bazaar sign) on the right, from the first screen (owner, 2026-11-06); the sound key and the
          website key sit below it. z-40: above the «Start walking» screen (z-30), so it works before the walk starts too. */}
      {phase !== "loading" && <TourBazaarLink overlay className="absolute right-3 top-3 z-40" />}
      {/* «📸 Share to Story» was REMOVED from the walk (owner, 2026-11-17: "remove the camera with text share to story");
          ShareToStory.tsx stays in the repo, unused. Share keys on shelves, sections and products remain. */}
      {/* The store's own logo at the top left (owner, 2026-11-06); out of the way while editing (the editor sits there). */}
      {phase !== "loading" && !editing && (logoOf(walks, view.key) || storeSlugOf(view.key)) && (
        // The logo, and «Send a text to store» on its right (owner, 2026-11-17).
        // dir="ltr": the logo on the LEFT of the message key whatever the page's language (owner, 2026-11-17).
        <div dir="ltr" className="absolute left-3 top-3 z-20 flex items-start gap-2">
          {logoOf(walks, view.key) && <StoreLogo src={logoOf(walks, view.key)!} site={kitOn ? kit?.site : null} name={kit?.name ?? kit?.title} />}
          {storeSlugOf(view.key) && <StoreText slug={storeSlugOf(view.key)!} name={kit?.name ?? walkOf(walks, view.key)?.title ?? null} className="mt-1" iconOnly={sideways} />}
        </div>
      )}
      {/* THE SHELF'S WHOLE PHOTO (Type III) under the store's logo, a sixth of the screen wide, the same shelf as the tray:
          it changes as the shopper walks from shelf to shelf (owner, 2026-11-16: "under the store logo on the left of
          the top section bring the photo of the shelf (Type III) that takes 1/6 of the width of the screen from left
          edge … when walk move on the Type III photo … also need to switch"). A tap opens it with all its products. */}
      {kitOn && kit && phase === "walking" && !editing && (() => {
        const sh = kit.shelves.find((x) => x.id === trayId);
        const all = sh ? wholeShelf(sh) : null;
        if (!sh?.photo || !all) return null;
        // Under the photo, which shelf it is in Farsi words, large (owner, 2026-11-17: "under the photo of type III (the
        // shelf) write قفسه دوم or قفسه اول and so on in larger text"): by the shelf's number, else its place in the walk.
        const nth = sh.n ?? (trayShelves.findIndex((x) => x.id === sh.id) + 1 || 1);
        // Larger on a phone (owner, 2026-11-17: "the shelf photo … it's very small"): a third of an upright phone, a
        // quarter of the walk held sideways, a sixth of a computer's screen (as asked 2026-11-16).
        const shelfPhotoW = sideways ? "18%" : typeof window !== "undefined" && window.innerWidth < 640 ? "36%" : "16.667%";
        return (
          <div key={sh.id} dir="ltr" className={`absolute left-3 z-20 ${logoOf(walks, view.key) ? "top-[9.4rem] sm:top-[6.6rem]" : "top-3"}`} style={{ width: shelfPhotoW }}>
            <button type="button" data-track="kit-shelf-photo" onClick={(ev) => void pickSection(all, ev.currentTarget, { shelf: sh, jump: false })}
              className="relative block w-full cursor-pointer overflow-hidden rounded-lg border border-white/40 bg-black shadow-lg transition-transform duration-200 hover:-translate-y-1 hover:scale-[1.04] hover:border-amber-200/80 hover:shadow-2xl"
              style={{ aspectRatio: sh.photo.w && sh.photo.h ? `${sh.photo.w} / ${sh.photo.h}` : "4 / 3" }}
              aria-label={`${sh.label.en} · ${sh.label.fa}`}>
              <img src={sh.photo.thumb} alt="" data-nosave {...noSave} className="block h-full w-full object-cover" />
              <Watermark size="xs" />
            </button>
            <p dir="rtl" className="mt-1 w-max max-w-[min(26rem,calc(100vw-1.5rem))] rounded-md bg-black/60 px-2 py-0.5 text-center text-[clamp(12px,1.92vw,17.6px)] font-extrabold text-amber-100 shadow">
              {faShelfOrdinal(nth)}
              {/* Its names after it, «(کهن - Oldies)» (owner, 2026-11-17: moved here from the tray, "in the round bracket
                  (farsi - english)"); none when the shelf has only a number. */}
              {(() => {
                const strip = (x: string) => x.replace(/^[\d۰-۹]+\s*·\s*/, "").trim();
                const fa = strip(sh.label.fa), en = strip(sh.label.en);
                const named = (x: string) => x && !/^(shelf|قفسه)\s*[\d۰-۹]+$/i.test(x);
                const parts = [named(fa) ? fa : "", named(en) && en !== fa ? en : ""].filter(Boolean);
                return parts.length ? <span className="ms-1.5">({parts.join(" - ")})</span> : null;
              })()}
            </p>
          </div>
        );
      })()}
      {/* THE HEADER (owner, 2026-11-17: "on both tours make a rectangle block around header with slightly different
          background … lets call them from now on header and footer"): a band behind the logo, the text key, the music,
          the tour switch, the sound key and the arch; the same colour as the footer (the tray) and as the Shelf Tour's. */}
      {kitOn && kit && phase === "walking" && !editing && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[15] h-[8.6rem] border-b border-white/10 bg-[#1c1610] sm:h-[5.4rem]" aria-hidden="true" />
      )}
      {/* THE MUSIC, at the top, in the middle (owner, 2026-11-17: "move the music drop down on top section and centered
          (both tours)"): channel or «No music», and the volume. */}
      {kitOn && kit && phase === "walking" && !editing && !phone && (() => {
        const el = (() => {
              const w = walkOf(walks, view.key);
              if (!w || (!w.radio && !musicOf(w).length)) return null;
              const chans = radiosOf(w);
              const p = picked4(view.key);
              const cur = p?.radio === NO_MUSIC ? NO_MUSIC : (p?.radio ?? radioSourceOf(w.radio))?.id ?? null;
              return <MusicPicker channels={chans.length ? chans : w.radio ? [radioSourceOf(w.radio)].filter((x): x is RadioSource => Boolean(x)) : []} current={chans.length || w.radio ? cur : null} lang={kitLang}
                onPick={(r) => view.key && setPickRadio({ walk: view.key, radio: r })} />;
            })();
        return el ? <div className={sideways ? "absolute left-[12rem] right-[9.5rem] top-3 z-30 max-w-[16rem] rounded-2xl bg-black/60 p-1" : "absolute left-3 top-[4.6rem] z-30 w-[calc(100vw-15rem)] rounded-2xl bg-black/60 p-1 sm:left-1/2 sm:top-3 sm:w-[16rem] sm:-translate-x-1/2"}>{el}</div> : null;
      })()}
      {/* «No music» in the music dropdown (owner, 2026-11-17: "so it stops them all"): no player at all, nothing plays. */}
      {phase !== "loading" && picked4(view.key)?.radio !== NO_MUSIC && (
        // The sound key at the top right, left of the bazaar's arch, and no «nikoo.tv live music» label (owner,
        // 2026-11-16: "remove the nikoo.tv live label, move the speaker sign up to the left of arch logo of vbazaar").
        <WalkSound place="right-[6.75rem] top-4" label={false} audioKeys={musicOf(walkOf(walks, view.key))} srcOf={soundSrc} radio={phone ? 4 : (() => { const p = picked4(view.key); return p && p.radio && p.radio !== NO_MUSIC ? p.radio : walkOf(walks, view.key)?.radio ?? null; })()}
          specials={Boolean(walkOf(walks, view.key)?.items?.some((it) => it.special))} />
      )}

      {/* The walk's own PPD and FPS (owner, 2026-11-11), under the logo and the view switch: only in admin mode
          (AAA): "hide PPD and FPS unless in admin mode (AAA)". */}
      {adminMode && phase === "walking" && !editing && (
        <WalkStats video={statsVideo} projection={view.flat ? "flat" : walkOf(walks, view.key)?.projection ?? null}
          lens={view.flat ? walkOf(walks, view.key)?.lens ?? null : null} className="absolute left-3 top-[7.75rem] z-20" />
      )}
      {/* Only the store's owner or the operator sees this: which card a tap on a product opens for them. */}
      {/* Not with the new layout (owner, 2026-11-16: there are no lights to name, and the editor's address already says
          whose tour it is). */}
      {owner && phase === "walking" && !editing && !spotMode && !kitOn && (
        <div dir="ltr" className="absolute left-3 top-[5.5rem] z-20 flex overflow-hidden rounded-full border border-white/25 bg-black/60 text-[12px] font-bold backdrop-blur">
          {([[true, "👁 Shopper's view · نمای خریدار"], [false, "✎ Owner's view · نمای صاحب فروشگاه"]] as const).map(([shopper, say]) => (
            <button key={String(shopper)} type="button" aria-pressed={asShopper === shopper}
              className={`px-3 py-1.5 ${asShopper === shopper ? "bg-emerald-400 text-black" : "text-white/75"}`}
              onClick={() => {
                viewChosen.current = true;
                setAsShopper(shopper); setOwnerCard(null); setCard(null); setLit(null);
                try { window.localStorage.setItem("vb.walk.asShopper", shopper ? "1" : "0"); } catch { /* not kept: it lasts this visit */ }
              }}>{say}</button>
          ))}
        </div>
      )}
      {ownerCard !== null && owner && (() => {
        const product = owner.products.find((p) => p.n === ownerCard);
        if (!product) return null;
        return (
          <div dir="ltr" className="fixed bottom-24 left-1/2 z-40 max-h-[70vh] w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-y-auto rounded-2xl bg-[#0f1418]/95 text-white shadow-2xl">
            <ProductCard key={product.n} api={owner.api} product={product} others={owner.products.filter((p) => p.n !== product.n)} close={() => { setOwnerCard(null); setLit(null); }} reload={reloadOwner} book={owner.book} />
          </div>
        );
      })()}
      {zoomOpen?.manifest && <DeepZoom manifest={zoomOpen.manifest} title={zoomOpen.label} onClose={() => setZoomOpen(null)} />}
      {card && view.key && (
        <ItemCard item={card} walkKey={view.key} walk={walkOf(walks, view.key)} catalogue={catalogue} onClose={() => { setCard(null); setLit(null); }} />
      )}

      {needSignIn && (
        <OperatorSignIn onIn={() => { setNeedSignIn(false); setEditing(true); }} />
      )}

      {editing && phase !== "loading" && (
        <DoorEditor
          engine={engine}
          walks={walks}
          viewKey={view.key}
          onChange={setWalks}
          serverWalks={serverWalks}
          store={store}
          catalogue={catalogue}
          saveCatalogue={saveCatalogue}
        />
      )}
      </div>
      {kitOn && kit && (
        <div className={sideways ? "absolute bottom-0 right-0 top-0 flex w-[28%] flex-col bg-[#1c1610]" : "absolute inset-x-0 bottom-0 h-[23%]"}>
          {sideways && slug && !editing && <div className="shrink-0 border-l border-white/10 px-2 py-3"><TourSwitch inline on="free" shelfHref={shelfTourPath(tourOf ?? slug)} /></div>}
          <div className={sideways ? "min-h-0 flex-1" : "h-full"}>
          <KitTray vertical={sideways} shelf={kit.shelves.find((x) => x.id === trayId) ?? null} dir={trayDir} picked={picked?.section.id ?? null} onPick={(sec, el) => void pickSection(sec, el)} lang={kitLang} />
          </div>
        </div>
      )}
      {/* Going back to the shelf of a photo tapped in the tray: a short fade over the jump. */}
      <div className={`pointer-events-none fixed inset-0 z-[44] bg-black transition-opacity duration-300 ${veil ? "opacity-100" : "opacity-0"}`} aria-hidden="true" />
      {picked && kitOn && kit && (
        <>
          <KitBridge from={picked.from} area={picked.area} right={picked.panel.left} url={picked.section.url}
            aspect={picked.section.w && picked.section.h ? picked.section.w / picked.section.h : picked.from.width / Math.max(1, picked.from.height)}
            target={picked.target} onClose={closePicked} />
          <div className="fixed z-50" style={{ left: picked.panel.left, top: picked.panel.top, width: picked.panel.width, height: picked.panel.height }}>
            <KitPanel section={picked.section} title={picked.shelf.label} merchant={kit.merchant} storeSlug={kit.store}
              display={picked.shelf.displayUpdatedAt && picked.shelf.photo ? { photo: picked.shelf.photo.url, updatedAt: picked.shelf.displayUpdatedAt } : undefined}
              href={typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : undefined}
              lang={kitLang} onLang={setKitLang} onClose={closePicked} className="h-full w-full"
              share={{ base: kit.link, shelf: picked.shelf.id }} highlight={picked.highlight} />
          </div>
        </>
      )}
      {/* Phones held sideways are no longer asked to turn back (owner, 2026-11-17): the layout above uses the space. */}
    </div>
  );
}

// ── The operator's door editor (?edit=1, with the admin token) ────────────────

/** The door being placed, as the walk draws it (its sign, while pinning). */
function draftDoor(d: { id?: string; t: number; yaw: number; en: string; fa: string; to: string; url: string; pins: SignPin[] }): WalkDoor {
  return {
    id: d.id ?? "__draft", t: d.t, yaw: d.yaw,
    ...(d.to ? { to: d.to } : d.url.trim() ? { url: d.url.trim() } : { to: "scenes/draft/draft.mp4" }),
    label: d.fa.trim() ? { en: d.en.trim() || "…", fa: d.fa.trim() } : { en: d.en.trim() || "…" },
    ...(d.pins.length ? { pins: d.pins } : {}),
  };
}

const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };

type VideoChoice = { key: string; label: string };

function DoorEditor({ engine, walks, viewKey, onChange, serverWalks, store, catalogue, saveCatalogue }: {
  engine: React.MutableRefObject<Engine | null>;
  walks: Walks;
  viewKey: string | null;
  onChange: (w: Walks) => void;
  serverWalks: React.MutableRefObject<Walks>;
  store: string;
  catalogue: Catalogue | null;
  saveCatalogue: (c: Catalogue) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(true);
  const [videos, setVideos] = useState<VideoChoice[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  type Draft = { id?: string; t: number; yaw: number; en: string; fa: string; to: string; url: string; flat: boolean; pins: SignPin[]; pinning: boolean };
  const [draft, setDraft] = useState<null | Draft>(null);
  const [tab, setTab] = useState<"doors" | "items" | "zoom" | "sound" | "cut" | "hide" | "shadow">("doors");
  const [status, setStatus] = useState<{ tone: "ok" | "warn" | "bad"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  // The uploaded videos a door may lead to: the operator API's own listing.
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/operator/splats", { headers: { "x-admin-token": readAdminToken() }, cache: "no-store" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || `HTTP ${res.status}`);
        const list: VideoChoice[] = [];
        for (const o of json.objects as Array<{ key: string; kind: string }>) {
          if (o.kind === "web" && isWalkKey(o.key) && !isPhoneCopy(o.key) && !isReverseCopy(o.key)) list.push({ key: o.key, label: `${shortKey(o.key)} (360°)` });
          else if (o.kind === "master" && isPhoneVideoKey(o.key)) list.push({ key: o.key, label: `${shortKey(o.key)} (phone video, flat)` });
        }
        list.sort((a, b) => a.key.localeCompare(b.key));
        setVideos(list);
      } catch (e) {
        setListError(`The list of uploaded videos could not be read: ${(e as Error).message}`);
        setVideos([]);
      }
    })();
  }, []);

  // The door being placed: its sign shown as it is pinned, and taps on the
  // picture are pins while «Pin the sign» is on.
  const pinning = Boolean(draft?.pinning);
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.setPick(pinning ? (pin) => setDraft((d) => (d ? { ...d, pins: sortPins([...d.pins.filter((q) => Math.abs(q.t - pin.t) >= 0.05), pin]) } : d)) : null);
    return () => e.setPick(null);
  }, [engine, pinning]);
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.setPreview(draft ? draftDoor(draft) : null);
    return () => e.setPreview(null);
  }, [engine, draft]);

  const walk = walkOf(walks, viewKey);
  const change = (w: Walks) => {
    onChange(w);
    setDirty(true);
    setStatus(null);
  };

  function doorHere() {
    const h = engine.current?.here();
    if (!h?.key) return setStatus({ tone: "bad", text: "Doors can only be placed on a video from the bucket (?v=…), not one opened by address." });
    engine.current?.video().pause();
    const first = (videos?.find((v) => v.key !== h.key && isWalkKey(v.key)) ?? videos?.find((v) => v.key !== h.key))?.key ?? "";
    setDraft({ t: h.t, yaw: h.yaw, en: "", fa: "", to: first, url: "", flat: isPhoneVideoKey(first), pins: [], pinning: true });
  }

  function saveDraft() {
    if (!draft || !viewKey) return;
    if (!draft.en.trim()) return setStatus({ tone: "bad", text: "The door needs an English label." });
    const url = draft.url.trim();
    if (url && !isSiteUrl(url)) return setStatus({ tone: "bad", text: "The website must be a full https:// address (e.g. https://alisbakery.ca)." });
    if (draft.to ? !isVideoKey(draft.to) || draft.to === viewKey : !url) {
      return setStatus({ tone: "bad", text: "Choose the shop's video in «Leads to», or give its website." });
    }
    // With pins, the door's moment and heading are its middle pin's.
    const mid = draft.pins.length ? draft.pins[Math.floor((draft.pins.length - 1) / 2)] : null;
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const fields = {
      t: Math.round((mid?.t ?? draft.t) * 100) / 100,
      yaw: r3(mid?.yaw ?? draft.yaw),
      ...(mid ? { pitch: r3(mid.pitch), pins: draft.pins.map((q) => ({ t: Math.round(q.t * 100) / 100, yaw: r3(q.yaw), pitch: r3(q.pitch) })) } : {}),
      label: draft.fa.trim() ? { en: draft.en.trim(), fa: draft.fa.trim() } : { en: draft.en.trim() },
      ...(draft.to ? { to: draft.to } : {}),
      ...(url ? { url } : {}),
      ...(draft.to && draft.flat && !isPhoneVideoKey(draft.to) ? { flat: true } : {}),
    };
    // An edit replaces «flat» too: unticked is no flag (dropped when saved).
    if (draft.id) change(updateDoor(walks, viewKey, draft.id, { to: undefined, url: undefined, flat: undefined, pitch: undefined, pins: undefined, ...fields }));
    else change(addDoor(walks, viewKey, fields));
    setDraft(null);
  }

  async function save() {
    setStatus({ tone: "ok", text: "Saving…" });
    try {
      const res = await fetch("/api/operator/splats", {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": readAdminToken() },
        // `base`: the walks as last read — the server merges (`mergeWalks`).
        body: JSON.stringify({ action: "walksSave", walks, base: serverWalks.current }),
      });
      const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!json.ok) throw new Error(json.error || `HTTP ${res.status}`);
      const saved = parseWalks(json.walks);
      serverWalks.current = saved;
      onChange(saved);
      setDirty(false);
      const conflicts: string[] = json.conflicts ?? [];
      setStatus(conflicts.length
        ? { tone: "warn", text: `Saved, but someone else changed the walks meanwhile:\n${conflicts.join("\n")}` }
        : { tone: "ok", text: "Saved — shoppers see it now." });
    } catch (e) {
      setStatus({ tone: "bad", text: `Not saved: ${(e as Error).message}` });
    }
  }

  // ⚠️ SAVED BY ITSELF, A SECOND AFTER EACH CHANGE (founder, 2026-10-12:
  // "dots I added on a product does not show up on shopper's walk" — «Add
  // item» changed only the operator's own screen until «Save» was pressed,
  // and nothing made that plain). A failed save stays «unsaved» and says why;
  // the next change, or «Save», tries again.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => void saveRef.current(), 1000);
    return () => window.clearTimeout(timer);
  }, [dirty, walks]);
  // Leaving with a change not yet saved: the browser asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const isStart = Boolean(viewKey && walks.start === viewKey);
  const btn = "rounded-md border border-white/25 bg-white/10 px-2 py-1 text-[12px] hover:bg-white/20 disabled:opacity-40";
  const field = "w-full rounded-md border border-white/20 bg-black/50 px-2 py-1 text-[13px] text-white";

  return (<>
    {viewKey && <ProjectionCard engine={engine} viewKey={viewKey} projection={walk?.projection ?? null}
      onKeep={(p) => change(setProjection(walks, viewKey, p))} />}
    <div dir="ltr" data-walk-editor className={`absolute left-3 top-3 z-30 w-[min(22rem,calc(100%-1.5rem))] rounded-xl border border-white/20 bg-black/80 p-3 text-[13px] text-white/90 shadow-xl ${tab === "items" && catalogue?.products.length ? PRODUCTS_PANEL_SHIFT : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(["doors", "items", "zoom", "sound", "cut", "hide", "shadow"] as const).map((k) => (
            <button key={k} className={`${btn} ${tab === k ? "border-white/60 bg-white/25 font-semibold" : ""}`} onClick={() => setTab(k)}>
              {k === "doors" ? "Doors" : k === "items" ? "Products" : k === "zoom" ? "Shelves" : k === "sound" ? "Sound" : k === "cut" ? "Cut" : k === "hide" ? "Lock" : "Shadow"}
            </button>
          ))}
        </div>
        <button className={btn} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"}</button>
      </div>
      {open && (
        <div className="mt-2 max-h-[70vh] space-y-2 overflow-y-auto">
          <div className="truncate text-[11px] text-white/60">This walk: {shortKey(viewKey)}{walk?.doors.length ? ` · ${walk.doors.length} door(s)` : ""}</div>
          {listError && <div className="text-rose-300">{listError}</div>}

          {tab === "hide" && <HideEditor engine={engine} walks={walks} viewKey={viewKey} change={change} />}
          {tab === "cut" && <CutEditor video={() => engine.current?.video() ?? null} viewKey={viewKey} />}
          {tab === "shadow" && <ShadowEditor viewKey={viewKey} />}
          {tab === "zoom" && <ShelfEditor engine={engine} walks={walks} viewKey={viewKey} change={change} setStatus={setStatus} />}
          {tab === "sound" && <SoundEditor walks={walks} viewKey={viewKey} change={change} setStatus={setStatus} />}
          {tab === "items" && <TagsFromControl engine={engine} walks={walks} viewKey={viewKey} change={change} />}
          {tab === "items" && <ItemsEditor engine={engine} walks={walks} viewKey={viewKey} change={change} setStatus={setStatus} store={store} catalogue={catalogue} saveCatalogue={saveCatalogue} />}

          {tab === "doors" && !draft && (
            <button className={`${btn} w-full border-amber-300/60 bg-amber-300/20 py-2 text-[13px] font-semibold`} disabled={!viewKey} onClick={doorHere}>
              Door here (this moment, the way I look)
            </button>
          )}

          {tab === "doors" && draft && (
            <div className="space-y-1.5 rounded-lg border border-amber-300/40 p-2">
              <div className="text-[11px] text-white/60">
                At {mmss(draft.t)} ({draft.t.toFixed(2)} s), heading {Math.round((draft.yaw * 180) / Math.PI)}° in the video
              </div>
              <input className={field} placeholder="English label (e.g. Ali's Bakery)" value={draft.en} onChange={(e) => setDraft({ ...draft, en: e.target.value })} autoFocus />
              <input className={field} dir="rtl" placeholder="برچسب فارسی (optional)" value={draft.fa} onChange={(e) => setDraft({ ...draft, fa: e.target.value })} />
              <label className="block text-[11px] text-white/60">Leads to</label>
              <select className={field} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value, flat: isPhoneVideoKey(e.target.value) })}>
                <option value="">— no video (the website only) —</option>
                {(videos ?? []).filter((v) => v.key !== viewKey).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
              {videos === null && <div className="text-[11px] text-white/50">Reading the uploaded videos…</div>}
              <label className="block text-[11px] text-white/60">The shop's website (optional)</label>
              <input className={field} type="url" inputMode="url" placeholder="https://…" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
              <div className="text-[11px] leading-snug text-white/45">
                {draft.to ? "Inside the shop, a «Visit the website» button opens it in a new tab." : "No video chosen: the sign says «Visit website» and opens it in a new tab."}
              </div>
              <label className="flex items-center gap-2 text-[12px]">
                <input type="checkbox" checked={draft.flat || isPhoneVideoKey(draft.to)} disabled={!draft.to || isPhoneVideoKey(draft.to)} onChange={(e) => setDraft({ ...draft, flat: e.target.checked })} />
                Flat video (filmed with a phone, not 360°)
              </label>
              <div className="space-y-1 rounded-md border border-white/15 p-1.5">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-[12px]">Sign on the door</b>
                  <button className={`${btn} ${draft.pinning ? "border-amber-300/70 bg-amber-300/25" : ""}`} onClick={() => setDraft({ ...draft, pinning: !draft.pinning })}>
                    {draft.pinning ? "Pinning: on" : "Pin the sign"}
                  </button>
                </div>
                {draft.pinning && (
                  <div className="text-[11px] leading-snug text-white/65">
                    Tap the door in the picture: the sign goes there at this moment. Walk on a little (stick, or W/S) and tap the door again —
                    2 or 3 pins: where it comes into view, in the middle, where it leaves. The sign follows the door between pins.
                  </div>
                )}
                {draft.pins.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {draft.pins.map((q) => (
                      <span key={q.t} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px]">
                        {mmss(q.t)}.{Math.floor((q.t % 1) * 10)}
                        <button className="ms-1 text-white/60" title="Remove this pin" onClick={() => setDraft({ ...draft, pins: draft.pins.filter((x) => x !== q) })}>×</button>
                      </span>
                    ))}
                    <button className="text-[11px] text-white/50 underline" onClick={() => setDraft({ ...draft, pins: [] })}>clear</button>
                  </div>
                ) : (
                  <div className="text-[11px] text-white/45">No pins: the sign stands at the heading you looked when you pressed «Door here».</div>
                )}
              </div>
              <div className="flex gap-2">
                <button className={`${btn} border-amber-300/60`} onClick={saveDraft}>{draft.id ? "Apply" : "Add door"}</button>
                {draft.id && (
                  <button className={btn} onClick={() => { const h = engine.current?.here(); if (h) setDraft({ ...draft, t: h.t, yaw: h.yaw }); }}>
                    Move here
                  </button>
                )}
                <button className={btn} onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </div>
          )}

          {tab === "doors" && <ul className="space-y-1">
            {(walk?.doors ?? []).map((d) => (
              <li key={d.id} className="rounded-md bg-white/5 p-1.5">
                <div className="truncate">
                  <span className="font-mono text-white/60">{mmss(d.t)}</span> {d.label.en}
                  {d.label.fa && <span className="text-white/60"> · {d.label.fa}</span>}
                </div>
                <div className="truncate text-[11px] text-white/50">→ {d.to ? shortKey(d.to) : "website only"}{isFlatDoor(d) ? " (flat)" : ""}{d.url ? ` · 🌐 ${hostOf(d.url)}` : ""}</div>
                <div className="mt-1 flex gap-1.5">
                  <button className={btn} onClick={() => engine.current?.goTo(d)}>Go to</button>
                  <button className={btn} onClick={() => setDraft({ id: d.id, t: d.t, yaw: d.yaw, en: d.label.en, fa: d.label.fa ?? "", to: d.to ?? "", url: d.url ?? "", flat: isFlatDoor(d), pins: d.pins ?? [], pinning: false })}>Edit</button>
                  <button className={btn} onClick={() => { if (viewKey && window.confirm(`Delete the door «${d.label.en}»?`)) change(removeDoor(walks, viewKey, d.id)); }}>Delete</button>
                </div>
              </li>
            ))}
            {walk && !walk.doors.length && <li className="text-white/50">No doors on this walk yet.</li>}
          </ul>}

          {tab === "doors" && (
            <button className={`${btn} w-full`} disabled={!viewKey || !isWalkKey(viewKey) || isStart} onClick={() => viewKey && change(setStart(walks, viewKey))}>
              {isStart ? "✓ Visitors start on this walk" : "Set as the street walk visitors start on"}
            </button>
          )}
          {/* It saves by itself; the key is for saving again after a failure. */}
          <button className={`${btn} w-full border-emerald-300/60 bg-emerald-300/20 py-2 text-[13px] font-semibold`} onClick={() => void save()}>
            {dirty ? "Saving… (or press to save now)" : "✓ Saved"}
          </button>
          {status && (
            <div className={`whitespace-pre-wrap text-[12px] ${status.tone === "bad" ? "text-rose-300" : status.tone === "warn" ? "text-amber-200" : "text-emerald-200"}`}>
              {status.text}
            </div>
          )}
        </div>
      )}
    </div>
  </>);
}

/**
 * «IS THIS A 360° VIDEO?» (founder, 2026-10-17: a YouTube 360° download showed
 * flat). A landscape video that is not 2:1 is shown flat by its shape; in
 * edit mode this card asks, one question at a time: «Yes» reloads it as
 * YouTube's cube map (?proj=eac), and «Does it look right?» keeps it, tries the
 * other layout (a squeezed panorama, ?proj=equirect), or says it is flat.
 * What is kept is the walk's `projection`, saved by itself.
 */
function ProjectionCard({ engine, viewKey, projection, onKeep }: {
  engine: React.MutableRefObject<Engine | null>;
  viewKey: string;
  projection: Projection | null;
  onKeep: (p: Projection) => void;
}) {
  const params = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);
  const trying = params?.get("v") === viewKey ? params.get("proj") : null;
  const v = engine.current?.video();
  const w = v?.videoWidth ?? 0, h = v?.videoHeight ?? 0;
  const [done, setDone] = useState(false);
  // A big video knows its size only seconds after the page draws: look again
  // until it does, or the question never comes and the walk stays flat.
  const [, setSeen] = useState("");
  useEffect(() => {
    if (done || projection) return;
    const id = window.setInterval(() => {
      const el = engine.current?.video();
      setSeen(el && el.videoWidth ? `${el.currentSrc}|${el.videoWidth}x${el.videoHeight}` : "");
    }, 500);
    return () => window.clearInterval(id);
  }, [engine, done, projection]);
  const reloadWith = (p: string | null) => {
    const u = new URL(window.location.href);
    if (p) u.searchParams.set("proj", p);
    else u.searchParams.delete("proj");
    window.location.href = u.toString();
  };
  const primary = "rounded-xl bg-[#00B8C8] px-4 py-2.5 text-[15px] font-bold text-black";
  const quiet = "rounded-xl border border-white/25 px-4 py-2.5 text-[14px] text-white/85";
  const box = "fixed bottom-24 left-1/2 z-40 w-[min(27rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-2xl border border-[#00B8C8]/60 bg-[#0f1418]/95 p-4 text-white shadow-2xl";
  if (done) return null;

  if (trying === "eac" || trying === "equirect") {
    const name = trying === "eac" ? "YouTube's cube map" : "a squeezed panorama";
    return (
      <div dir="ltr" className={box}>
        <div className="mb-1 text-[11px] text-white/45">Showing it as {name}</div>
        <div className="mb-2 text-[19px] font-bold">Does it look right?</div>
        <p className="mb-3 text-[13px] text-white/70">Look around (drag the picture): straight lines and one whole scene mean right; a picture cut into squares, or stretched, means try the other.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button className="me-auto text-[14px] text-white/70 underline" onClick={() => { onKeep("flat"); setDone(true); window.setTimeout(() => reloadWith(null), 2500); /* after it saves (a second) */ }}>It&apos;s flat</button>
          <button className={quiet} onClick={() => reloadWith(trying === "eac" ? "equirect" : "eac")}>Try the other way</button>
          <button className={primary} onClick={() => { onKeep(trying); setDone(true); }}>✓ Looks right</button>
        </div>
      </div>
    );
  }
  // Asked only of a landscape video, not 2:1, that nothing has decided yet.
  if (projection || !v || !w || !h || h >= w || Math.abs(w / h - 2) < 0.05) return null;
  return (
    <div dir="ltr" className={box}>
      <div className="mb-1 text-[11px] text-white/45">{w}×{h} · shown flat by its shape</div>
      <div className="mb-2 text-[19px] font-bold">Is this a 360° video?</div>
      <p className="mb-3 text-[13px] text-white/70">360° videos downloaded from YouTube come in this shape. Tell it once; it is saved for this video.</p>
      <div className="flex items-center gap-2">
        <button className={`${quiet} me-auto`} onClick={() => { onKeep("flat"); setDone(true); }}>No, it&apos;s flat</button>
        <button className={primary} onClick={() => reloadWith("eac")}>Yes, 360°</button>
      </div>
    </div>
  );
}

/** The edit link opened in a browser not signed in as operator on this site: sign in here. */
function OperatorSignIn({ onIn }: { onIn: () => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      dir="ltr"
      className="absolute left-3 top-3 z-30 w-[min(22rem,calc(100%-1.5rem))] space-y-2 rounded-xl border border-amber-300/50 bg-black/85 p-3 text-[13px] text-white shadow-xl"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (await armAdminMode(typed)) onIn();
        else setError("That admin token was refused on this site.");
      }}
    >
      <b>Edit mode needs the operator sign-in</b>
      <div className="text-[12px] text-white/65">
        This browser is not signed in as operator on {typeof window === "undefined" ? "this site" : window.location.host} (each site address keeps its own sign-in).
      </div>
      <input
        type="password"
        autoComplete="current-password"
        placeholder="Admin token"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="w-full rounded-md border border-white/20 bg-black/50 px-2 py-1.5 text-[13px] text-white"
      />
      {error && <div className="text-rose-300">{error}</div>}
      <button type="submit" disabled={!typed.trim()} className="w-full rounded-md border border-amber-300/60 bg-amber-300/20 py-1.5 font-semibold disabled:opacity-40">
        Sign in · ورود
      </button>
    </form>
  );
}

/**
 * «Lock» on the walk's edit page (owner, 2026-11-01): "I rotate the view
 * until the first part of my face appears I press start lock and then when my
 * face disappear I press end lock and then that angle should be locked". The
 * arc the view's middle turned through between the two presses is locked at
 * that moment; done again after a turn in the walk, the zone turns with it.
 */
function HideEditor({ engine, walks, viewKey, change }: {
  engine: React.MutableRefObject<Engine | null>;
  walks: Walks;
  viewKey: string | null;
  change: (w: Walks) => void;
}) {
  const walk = walkOf(walks, viewKey);
  const hide = walk?.hide ?? null;
  const [start, setStart] = useState<{ t: number; yaw: number; halfFov: number } | null>(null);
  const [tooShort, setTooShort] = useState(false);
  const [following, setFollowing] = useState<{ done: number; total: number } | null>(null);
  const [followError, setFollowError] = useState<string | null>(null);
  const follow = useRef({ cancelled: false });
  const walksRef = useRef(walks);
  walksRef.current = walks;
  const [swept, setSwept] = useState(0);
  const last = useRef(0);
  const btn = "rounded-md border border-white/25 bg-white/10 px-2 py-1 text-[12px] hover:bg-white/20 disabled:opacity-40";
  const deg = (r: number) => Math.round((r * 180) / Math.PI);
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

  // While this tab is open the view turns freely, so the operator can see themselves.
  useEffect(() => {
    engine.current?.setLockOff(true);
    return () => engine.current?.setLockOff(false);
  }, [engine]);

  // Between the two presses: how far, and which way, the view has turned.
  useEffect(() => {
    if (!start) return;
    last.current = start.yaw;
    const id = window.setInterval(() => {
      const h = engine.current?.here();
      if (!h) return;
      const step = wrapAngle(h.yaw - last.current);
      last.current = h.yaw;
      setSwept((s) => s + step);
    }, 50);
    return () => window.clearInterval(id);
  }, [start, engine]);

  if (!viewKey) return <p className="text-white/70">Open a walk video from the bucket (?v=scenes/…) to lock a direction on it.</p>;
  if (engine.current?.here().flat) return <p className="text-white/70">This is a flat video: there is nothing behind the camera to lock.</p>;

  const begin = () => {
    const h = engine.current?.here();
    if (!h) return;
    engine.current?.video().pause();
    setSwept(0);
    setStart({ t: h.t, yaw: h.yaw, halfFov: h.halfFov });
    setTooShort(false);
  };
  /** Save the operator's locks, then follow them through the whole walk. */
  const saveLocks = async (locks: Array<{ t: number; yaw: number; width: number }>) => {
    if (!viewKey) return;
    if (!locks.length) { change(setHide(walksRef.current, viewKey, null)); return; }
    const base = { yaw: locks[0].yaw, width: locks[0].width, top: 0, locks };
    change(setHide(walksRef.current, viewKey, { ...base, at: locks }));
    const video = engine.current?.video();
    const here = engine.current?.here();
    if (!video || !here || here.projection === "eac") return;
    const sig = { cancelled: false };
    follow.current.cancelled = true;
    follow.current = sig;
    setFollowing({ done: 0, total: 1 });
    setFollowError(null);
    try {
      const at = await followZoneThroughWalk(video.currentSrc, locks, (p) => { if (!sig.cancelled) setFollowing(p); }, sig);
      if (sig.cancelled) return;
      change(setHide(walksRef.current, viewKey, { ...base, at }));
    } catch (e) {
      if (!sig.cancelled) setFollowError(`Could not follow you through the walk (${e instanceof Error ? e.message : String(e)}); the lock holds only near the moments you locked.`);
    } finally {
      if (!sig.cancelled) setFollowing(null);
    }
  };
  const finish = () => {
    if (!start) return;
    // The turn spans the photographer AND one screen width (from appearing
    // at one edge to leaving by the other): where they are is the rest.
    const width = Math.abs(swept) - 2 * start.halfFov;
    if (width < HIDE_WIDTH.min) {
      setTooShort(true);
      setStart(null);
      return;
    }
    const middle = wrapAngle(start.yaw + swept / 2);
    const lock = { t: start.t, yaw: middle, width: Math.min(HIDE_WIDTH.max, width) };
    setStart(null);
    void saveLocks([...locks.filter((p) => Math.abs(p.t - lock.t) > 0.5), lock].sort((x, y) => x.t - y.t));
  };
  const locks = hide ? (hide.locks?.length ? hide.locks : (hide.at?.length && hide.at.length <= 50 ? hide.at.map((p) => ({ t: p.t, yaw: p.yaw, width: p.width ?? hide.width })) : [{ t: 0, yaw: hide.yaw, width: hide.width }])) : [];
  const dropPoint = (t: number) => void saveLocks(locks.filter((p) => p.t !== t));
  /** One side of a lock out by 10° (`dir` −1: the left side, +1: the right). */
  const widen = (t: number, dir: -1 | 1) => {
    const step = (10 * Math.PI) / 180;
    void saveLocks(locks.map((p) => (p.t !== t || p.width + step > HIDE_WIDTH.max ? p : { ...p, width: p.width + step, yaw: wrapAngle(p.yaw + (dir * step) / 2) })));
  };
  const points = locks;

  return (
    <div className="space-y-2">
      {!start ? (<>
        {tooShort && <p className="text-rose-300">Not locked: End lock was pressed while you were still on the screen. Start again and keep turning until the last of you has gone off the other edge.</p>}
        <p className="text-white/80">Stop the walk. Turn the view slowly towards yourself. The moment the first part of you appears at the edge of the screen, press:</p>
        <button className={`${btn} w-full border-amber-300/60 bg-amber-300/20 py-2 text-[13px] font-semibold`} onClick={begin}>
          Start lock
        </button>
      </>) : (<>
        <p className="text-white/80">Keep turning the same way, past yourself. When the last of you has gone off the other edge of the screen, press:</p>
        <button className={`${btn} w-full border-emerald-300/60 bg-emerald-300/20 py-2 text-[13px] font-semibold`} onClick={finish}>
          End lock ({Math.abs(deg(swept))}° so far)
        </button>
        <button className={`${btn} w-full`} onClick={() => setStart(null)}>Cancel</button>
      </>)}
      <p className="text-[11px] text-white/60">
        Shoppers cannot turn the view into the locked zone. After a lock, the zone follows you through the whole walk by itself. If it loses you somewhere (try it as a shopper), lock again at that moment.
      </p>
      {points.length > 0 && (
        <ul className="space-y-1">
          {points.map((p) => (
            <li key={p.t} className="flex items-center justify-between gap-2 rounded-md bg-white/5 px-2 py-1">
              <span>At {mmss(p.t)}: you take {deg(p.width ?? hide!.width)}°</span>
              <span className="flex gap-1">
                <button className={btn} title="Lock 10° more on the left" onClick={() => widen(p.t, -1)}>◀ +10°</button>
                <button className={btn} title="Lock 10° more on the right" onClick={() => widen(p.t, 1)}>+10° ▶</button>
                <button className={btn} onClick={() => dropPoint(p.t)}>Remove</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {following && <p className="text-amber-200">Following you through the walk… {Math.round((100 * following.done) / Math.max(1, following.total))}%</p>}
      {followError && <p className="text-rose-300">{followError}</p>}
      {!following && hide?.at && hide.at.length > locks.length && <p className="text-emerald-300">✓ The lock follows you through the whole walk.</p>}
      {hide && <button className={`${btn} w-full`} onClick={() => { follow.current.cancelled = true; setFollowing(null); change(setHide(walks, viewKey, null)); }}>Remove all locks</button>}
      <div className="space-y-1 border-t border-white/15 pt-2">
        <p className="text-white/80">Up and down: tilt the view as far as shoppers may look, then press.</p>
        {(["up", "down"] as const).map((side) => {
          const v = walk?.tilt?.[side];
          return (
            <div key={side} className="flex items-center justify-between gap-2">
              <span>{side === "up" ? "Up" : "Down"}: {v === undefined ? "free" : `${Math.abs(deg(v))}° ${side === "up" ? "above" : "below"} the horizon`}</span>
              <span className="flex gap-1">
                <button className={btn} onClick={() => { const h = engine.current?.here(); if (h) change(setTilt(walks, viewKey, side, h.pitch)); }}>
                  {side === "up" ? "Highest here" : "Lowest here"}
                </button>
                {v !== undefined && <button className={btn} onClick={() => change(setTilt(walks, viewKey, side, null))}>Free</button>}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-white/60">To try it, open the walk without &amp;edit=1 (here the view turns freely).</p>
    </div>
  );
}

/**
 * In «Products»: price tags only from here on (`Walk.tagsFrom`) — the first
 * part of a one-take store walk is the overall look, without tags.
 */
export function TagsFromControl({ engine, walks, viewKey, change }: {
  engine: React.MutableRefObject<Engine | null>;
  walks: Walks;
  viewKey: string | null;
  change: (w: Walks) => void;
}) {
  const from = walkOf(walks, viewKey)?.tagsFrom ?? null;
  const btn = "rounded-md border border-white/25 bg-white/10 px-2 py-1 text-[12px] hover:bg-white/20 disabled:opacity-40";
  if (!viewKey) return null;
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  return (
    <div className="space-y-1 rounded-md border border-white/15 p-2">
      <div>{from ? `Price tags show from ${mmss(from)} on (none before).` : "Price tags show for the whole walk."}</div>
      <div className="flex gap-1">
        <button className={btn} onClick={() => { const h = engine.current?.here(); if (h) change(setTagsFrom(walks, viewKey, h.t)); }}>
          Tags only from this moment on
        </button>
        {from && <button className={btn} onClick={() => change(setTagsFrom(walks, viewKey, null))}>Whole walk</button>}
      </div>
    </div>
  );
}
