/**
 * «Remove all uploads» (owner's choice 2026-12-02, option 2: the store's uploaded source files are deleted from the
 * private masters bucket and taken off the store's record; what the crew built from them is kept). Operator only,
 * on any store, behind a confirmation on the store's page. Pure rules; the route does the deleting.
 *
 * Not included: the shelf kit's photos (`uploads/kit/`), which the kit's shelves, sections and products refer to
 * in `kit.json`. Removing those means editing the kit, a separate decision.
 */

import type { StoreRecord, Uploaded } from "./store";
import { isUploadKeyOf } from "./store";

type Files = StoreRecord["files"];

/** Every uploaded source file the store's record holds. */
export function uploadsOf(files: Files): Uploaded[] {
  return [files.video, files.sheet, files.door, files.logo, ...files.photos, ...(files.raw ?? []), ...(files.shelf ?? []), ...(files.gigapan ?? [])]
    .filter((u): u is Uploaded => Boolean(u));
}

/** The uploads that may be deleted: only keys under this store's own `uploads/` folder (kit uploads excluded). */
export function removable(slug: string, files: Files): Uploaded[] {
  return uploadsOf(files).filter((u) => isUploadKeyOf(slug, u.key) && !u.key.includes("/uploads/kit/"));
}

/** The record's files once the uploads in `removed` are gone. Those that could not be deleted stay on the record. */
export function filesAfterRemoval(files: Files, removed: Set<string>): Files {
  const keep = (u?: Uploaded) => (u && removed.has(u.key) ? undefined : u);
  const keepAll = <T extends Uploaded>(xs?: T[]) => (xs ?? []).filter((u) => !removed.has(u.key));
  return {
    video: keep(files.video),
    sheet: keep(files.sheet),
    door: keep(files.door),
    logo: keep(files.logo),
    photos: keepAll(files.photos),
    raw: keepAll(files.raw),
    shelf: keepAll(files.shelf),
    gigapan: keepAll(files.gigapan),
  };
}

export function sizeOf(list: Uploaded[]): number {
  return list.reduce((n, u) => n + (Number(u.size) || 0), 0);
}
