import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadToFile, readWalks, uploadFile, webObjectExists } from "@/lib/splats/r2";
import { phoneKeyOf } from "@/lib/splats/walks";
import { probe, run } from "./media";
import { setJob } from "./jobState";
import { smoothWalkKey } from "./smoothWalkKey";

export const SMOOTH_WALK_JOB = "nuttime-smooth-walk";
let running = false;

export function startSmoothWalk(key: string, outputKey: string): boolean {
  if (running) return false;
  running = true;
  void makeSmoothWalk(key, outputKey).finally(() => { running = false; });
  return true;
}

async function makeSmoothWalk(key: string, outputKey: string): Promise<void> {
  let dir: string | undefined;
  await setJob(SMOOTH_WALK_JOB, { busy: true, key: outputKey, note: "Generating in-between frames…" });
  try {
    dir = await mkdtemp(join(tmpdir(), "nuttime-smooth-"));
    const input = join(dir, "input.mp4");
    const output = join(dir, "smooth.mp4");
    const phone = phoneKeyOf(key);
    await downloadToFile(await webObjectExists(phone) ? phone : key, input);
    const source = await probe(input);
    if (source.width !== 2 * source.height || source.fps !== 25 || source.seconds <= 0) {
      throw new Error("The smooth copy requires a 2:1, 25 fps source video.");
    }
    await run("ffmpeg", [
      "-nostdin", "-v", "error", "-threads", "2", "-i", input, "-filter_threads", "2",
      "-vf", "scale='min(iw,3840)':-2:flags=lanczos,tpad=stop_mode=clone:stop_duration=0.2,minterpolate=fps=50:mi_mode=mci:mc_mode=aobmc:me=hexbs:search_param=16:vsbmc=1",
      "-t", String(source.seconds), "-an", "-c:v", "libx264", "-threads", "3", "-preset", "fast",
      "-crf", "20", "-g", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output,
    ]);
    const result = await probe(output);
    if (result.fps !== 50 || Math.abs(result.seconds - source.seconds) > 0.04) {
      throw new Error("The smooth copy does not match the original timeline.");
    }
    const walk = (await readWalks()).walks[key];
    if (!walk || walk.projection === "flat" || smoothWalkKey(key, walk.rev) !== outputKey) {
      throw new Error("The source walk changed during processing.");
    }
    await uploadFile(outputKey, output, "video/mp4");
    await setJob(SMOOTH_WALK_JOB, { busy: false, key: outputKey, note: "Smooth copy ready." });
  } catch (error) {
    console.error("[smooth walk]", key, error);
    await setJob(SMOOTH_WALK_JOB, { busy: false, key: outputKey, note: "The smooth copy could not be made. Try again or check the server logs." });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(console.error);
  }
}
