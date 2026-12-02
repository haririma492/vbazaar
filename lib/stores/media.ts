/**
 * The crew's hands on video and pictures: ffmpeg and ffprobe, in the server's
 * image (`Dockerfile`). Server only.
 *
 *   probe        a video's size, length and codec
 *   encode       the walk's web copy and its 4K phone copy: H.264, a
 *                keyframe every 10 frames (walking BACK stays smooth), no
 *                sound, playable while it downloads (scripts/splats/walk-video.md)
 *   views        normal camera views cut out of one moment of a 360° walk
 *                (ffmpeg's v360, which turns the same way as the walk:
 *                yaw + right, pitch + up — checked against `viewDir`)
 *   grayFrames   the walk as small grey panoramas, for following a product
 *                from frame to frame (`lib/splats/track.ts`)
 *   jpegOf       any picture as a JPEG of at most `max` px a side
 */

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lensAspect, v360In, type FlatLens } from "../splats/lens";

export function run(bin: string, args: string[], opts: { input?: Uint8Array; onLine?: (line: string) => void } = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let tail = "";
    p.stdout.on("data", (b: Buffer) => {
      out.push(b);
      if (opts.onLine) for (const line of b.toString().split("\n")) if (line.trim()) opts.onLine(line.trim());
    });
    p.stderr.on("data", (b: Buffer) => { tail = (tail + b.toString()).slice(-1500); });
    p.on("error", (e) => reject(new Error(`${bin} is not on this server (${e.message})`)));
    p.on("close", (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${bin} stopped (${code}): ${tail.trim().split("\n").slice(-2).join(" ")}`))));
    // ⚠️ A tool that stops early closes its input: without this handler the
    // write's EPIPE is an uncaught error and takes the whole server down
    // (the Shadow agent's first run, 2026-11-03). The exit code reports it.
    p.stdin.on("error", () => {});
    if (opts.input) p.stdin.end(Buffer.from(opts.input));
    else p.stdin.end();
  });
}

export type Probe = { width: number; height: number; seconds: number; codec: string; fps: number };

export async function probe(path: string): Promise<Probe> {
  const out = JSON.parse((await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,codec_name,avg_frame_rate:stream_side_data=rotation:stream_tags=rotate:format=duration", "-of", "json", path])).toString());
  const s = out.streams?.[0] ?? {};
  const [a, b] = String(s.avg_frame_rate ?? "0/1").split("/").map(Number);
  // A phone's portrait video is stored sideways with a rotation tag (ffprobe's width and height ignore it): the
  // picture is shown turned a quarter, so its width and height are swapped here, as a viewer sees them.
  const turn = Math.abs(Number(s.side_data_list?.find((d: { rotation?: number }) => d.rotation !== undefined)?.rotation ?? s.tags?.rotate ?? 0)) % 360;
  const quarter = turn === 90 || turn === 270;
  const w = Number(s.width) || 0, h = Number(s.height) || 0;
  return { width: quarter ? h : w, height: quarter ? w : h, seconds: Number(out.format?.duration) || 0, codec: String(s.codec_name ?? ""), fps: b ? a / b : 0 };
}


/** One H.264 copy of a walk, at most `width` across, with ffmpeg's progress as 0–100. */
export function encode(input: string, output: string, width: number, crf: number, seconds: number, onPercent: (p: number) => void, fps: number | null = null): Promise<Buffer> {
  return run("ffmpeg", [
    // Memory: an 8K HEVC upload decoded on 4 threads, x264 on 6 with a shorter look-ahead (the defaults, one thread a
    // core and 40 frames of 5760 px, were killed for memory on 2026-11-16).
    "-v", "error", "-y", "-threads", "4", "-i", input,
    "-vf", `${fps ? `fps=${fps},` : ""}scale='min(${width},iw)':-2:flags=lanczos`,
    "-c:v", "libx264", "-preset", "medium", "-threads", "6", "-x264-params", "rc-lookahead=20", "-crf", String(crf), "-g", "10", "-pix_fmt", "yuv420p",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
    "-an", "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", output,
  ], {
    onLine: (line) => {
      const m = /^out_time_us=(\d+)/.exec(line);
      if (m && seconds > 0) onPercent(Math.min(99, Math.round((Number(m[1]) / 1e6 / seconds) * 100)));
    },
  });
}

/**
 * A heading (radians, any value) as the yaw ffmpeg's v360 accepts: degrees in −180…180.
 * v360 refuses anything outside that range, and a heading of 240° stopped the Tagger with
 * "Error initializing complex filters. Numerical result out of range".
 */
export const v360Yaw = (r: number) => ((((r * 180) / Math.PI) % 360) + 540) % 360 - 180;

/** Normal camera views (`n`×`n`, JPEG) of the walk at `t` s, one per heading, all at `pitch` with `fov` (radians). */
export async function views(input: string, t: number, yaws: number[], pitch: number, fov: number, n: number, lens?: FlatLens | null): Promise<Uint8Array[]> {
  const dir = mkdtempSync(join(tmpdir(), "views-"));
  try {
    const deg = (r: number) => ((r * 180) / Math.PI).toFixed(3);
    const split = `[0:v]split=${yaws.length}${yaws.map((_, i) => `[s${i}]`).join("")}`;
    const each = yaws.map((y, i) => `[s${i}]v360=${v360In(lens)}:output=flat:yaw=${v360Yaw(y).toFixed(3)}:pitch=${deg(pitch)}:h_fov=${deg(fov)}:v_fov=${deg(fov)}:w=${n}:h=${n}[o${i}]`);
    await run("ffmpeg", [
      "-v", "error", "-y", "-ss", t.toFixed(2), "-i", input, "-frames:v", "1", "-filter_complex", [split, ...each].join(";"),
      // ⚠️ ONE THREAD PER PICTURE (2026-11-04): 8 outputs, each JPEG encoder starting a thread per core,
      // ran the server out of threads ("ff_frame_thread_encoder_init failed") on the bookshop's first run.
      ...yaws.flatMap((_, i) => ["-map", `[o${i}]`, "-frames:v", "1", "-threads", "1", "-q:v", "3", join(dir, `v${i}.jpg`)]),
    ]);
    return yaws.map((_, i) => new Uint8Array(readFileSync(join(dir, `v${i}.jpg`))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * ⚠️ A PRODUCT'S PHOTO IS ITS OWN BOOKS, BOXED (owner, 2026-11-04: "there are
 * more than 3 titles of books here, which one is the intended product"; "the
 * photo is misleading because is not zoomed enough"). A square view aimed at
 * the product's middle, only a little wider than the product (`size`, its
 * outline in radians: `PHOTO_MARGIN` × the larger side), with a thin yellow
 * box drawn round exactly what the finder boxed. `n` px a side.
 */
export const PHOTO_MARGIN = 1.35;
export function photoFrame(size: { w: number; h: number }, n: number): { fov: number; box: { x: number; y: number; w: number; h: number } } {
  const fov = Math.min(0.8, Math.max(0.06, Math.max(size.w, size.h) * PHOTO_MARGIN));
  const half = (a: number) => (Math.tan(Math.min(a, fov) / 2) / Math.tan(fov / 2)) * (n / 2);
  const hw = half(size.w), hh = half(size.h);
  return { fov, box: { x: Math.round(n / 2 - hw), y: Math.round(n / 2 - hh), w: Math.round(2 * hw), h: Math.round(2 * hh) } };
}
export async function productPhoto(input: string, t: number, lon: number, lat: number, size: { w: number; h: number }, n = 640, lens?: FlatLens | null): Promise<Uint8Array> {
  const deg = (r: number) => ((r * 180) / Math.PI).toFixed(3);
  const { fov, box } = photoFrame(size, n);
  const vf = `v360=${v360In(lens)}:output=flat:yaw=${v360Yaw(lon).toFixed(3)}:pitch=${deg(lat)}:h_fov=${deg(fov)}:v_fov=${deg(fov)}:w=${n}:h=${n},` +
    `drawbox=x=${box.x}:y=${box.y}:w=${box.w}:h=${box.h}:color=yellow@0.9:t=3`;
  return new Uint8Array(await run("ffmpeg", ["-v", "error", "-ss", t.toFixed(2), "-i", input, "-frames:v", "1", "-vf", vf, "-threads", "1", "-q:v", "3", "-f", "image2", "-c:v", "mjpeg", "pipe:1"]));
}

/**
 * How sharp the product is at a moment: a small grey view of just its
 * outline, and the mean squared change from each pixel to the next (blur and
 * motion smear make it small). Used to pick the clearest moments to read a
 * title from (`lib/stores/titles.ts`).
 */
export async function sharpnessAt(input: string, t: number, lon: number, lat: number, size: { w: number; h: number }, n = 160, lens?: FlatLens | null): Promise<number> {
  const deg = (r: number) => ((r * 180) / Math.PI).toFixed(3);
  const fov = Math.min(0.8, Math.max(0.03, Math.max(size.w, size.h)));
  const raw = await run("ffmpeg", ["-v", "error", "-ss", t.toFixed(2), "-i", input, "-frames:v", "1", "-vf",
    `v360=${v360In(lens)}:output=flat:yaw=${v360Yaw(lon).toFixed(3)}:pitch=${deg(lat)}:h_fov=${deg(fov)}:v_fov=${deg(fov)}:w=${n}:h=${n},format=gray`,
    "-threads", "1", "-f", "rawvideo", "pipe:1"]);
  if (raw.length < n * n) return 0;
  let sum = 0;
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      const v = raw[y * n + x], dx = raw[y * n + x + 1] - v, dy = raw[(y + 1) * n + x] - v;
      sum += dx * dx + dy * dy;
    }
  }
  return sum / ((n - 1) * (n - 1));
}

/**
 * The walk as grey frames, `fps` a second (one byte a pixel), from `start` s for `seconds`: W×W/2 panoramas, or
 * with a `lens` (a flat video) frames of its own shape holding about as many pixels.
 */
export async function grayFrames(input: string, fps: number, W: number, start: number, seconds: number, lens?: FlatLens | null): Promise<{ frames: Uint8Array[]; W: number; H: number }> {
  let H = W / 2;
  if (lens) {
    const a = lensAspect(lens), even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
    W = even(Math.sqrt(W * H * a));
    H = even(W / a);
  }
  const raw = await run("ffmpeg", ["-v", "error", "-ss", start.toFixed(2), "-t", seconds.toFixed(2), "-i", input, "-vf", `fps=${fps},scale=${W}:${H},format=gray`, "-f", "rawvideo", "pipe:1"]);
  const frames: Uint8Array[] = [];
  for (let at = 0; at + W * H <= raw.length; at += W * H) frames.push(new Uint8Array(raw.buffer, raw.byteOffset + at, W * H));
  return { frames, W, H };
}

/** A picture (any format ffmpeg reads) as a JPEG, at most `max` px a side. */
export async function jpegOf(bytes: Uint8Array, max: number): Promise<Uint8Array> {
  return new Uint8Array(await run("ffmpeg", [
    "-v", "error", "-i", "pipe:0", "-frames:v", "1",
    "-vf", `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease`, "-q:v", "3", "-f", "image2", "-c:v", "mjpeg", "pipe:1",
  ], { input: bytes }));
}

/** A picture as a PNG (its transparency kept), at most `max` px a side: a store's logo. */
export async function pngOf(bytes: Uint8Array, max: number): Promise<Uint8Array> {
  return new Uint8Array(await run("ffmpeg", [
    "-v", "error", "-i", "pipe:0", "-frames:v", "1",
    "-vf", `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease,format=rgba`, "-f", "image2", "-c:v", "png", "pipe:1",
  ], { input: bytes }));
}

/** The part of a JPEG inside `box` ([left, top, right, bottom], thousandths), with a little margin, as a JPEG. */
export async function cropJpeg(bytes: Uint8Array, box: [number, number, number, number], margin = 0.08): Promise<Uint8Array> {
  const [l, t, r, b] = box.map((v) => Math.min(1000, Math.max(0, v)) / 1000);
  const mx = (r - l) * margin, my = (b - t) * margin;
  const x0 = Math.max(0, l - mx), y0 = Math.max(0, t - my), x1 = Math.min(1, r + mx), y1 = Math.min(1, b + my);
  return new Uint8Array(await run("ffmpeg", [
    "-v", "error", "-i", "pipe:0", "-frames:v", "1",
    "-vf", `crop=iw*${(x1 - x0).toFixed(4)}:ih*${(y1 - y0).toFixed(4)}:iw*${x0.toFixed(4)}:ih*${y0.toFixed(4)}`,
    "-q:v", "2", "-f", "image2", "-c:v", "mjpeg", "pipe:1",
  ], { input: bytes }));
}
