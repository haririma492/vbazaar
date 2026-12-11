// Assemble the exact approved export; no access to the private tour originals is needed.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const partsDir = new URL("../content/reels/nutime/", import.meta.url);
const publicDir = new URL("../public/media/reels/", import.meta.url);
const parts = await Promise.all(
  Array.from({ length: 7 }, (_, index) =>
    readFile(new URL(`part-${String(index).padStart(2, "0")}`, partsDir)),
  ),
);

const reel = Buffer.concat(parts);
const sha256 = createHash("sha256").update(reel).digest("hex");
if (sha256 !== "48a196c505641e76ed1ae0faf8fbd5c5e23d958f195da8fdb7d8c50ae9f50aad") {
  throw new Error("The Nutime reel does not match the approved export");
}

await mkdir(publicDir, { recursive: true });
await writeFile(new URL("nutime-vbazaar-reel.mp4", publicDir), reel);
