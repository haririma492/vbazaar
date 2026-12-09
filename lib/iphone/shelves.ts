import { readMastersText, updateMastersJson } from "@/lib/splats/r2";

type ShelfPhoto = { key: string; takenAt: string; width: number; height: number; products: number[] };
const displayKey = (store: string) => `stores/${store}/iphone-shelves.json`;

export async function shelfPhotos(store: string): Promise<Record<string, ShelfPhoto>> {
  const raw = await readMastersText(displayKey(store));
  return raw ? JSON.parse(raw) : {};
}

export function publishShelfPhoto(store: string, shelf: string, photo: ShelfPhoto) {
  return updateMastersJson<Record<string, ShelfPhoto>>(displayKey(store), {}, (current) => ({ ...current, [shelf]: photo }));
}
