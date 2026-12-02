import { test } from "node:test";
import assert from "node:assert/strict";
import { filesAfterRemoval, removable, sizeOf, uploadsOf } from "./uploadsClear.ts";

const up = (key: string, size = 10) => ({ key, name: key.split("/").pop()!, size, at: "2026-12-02T00:00:00.000Z" });
const slug = "nuttime";
const files = {
  video: up(`stores/${slug}/uploads/video/20261201-120000-a.mp4`, 100),
  sheet: up(`stores/${slug}/uploads/sheet/20261201-120001-b.xlsx`, 5),
  photos: [up(`stores/${slug}/uploads/photo/20261201-120002-c.jpg`, 7)],
  door: undefined,
  logo: undefined,
  raw: [up(`stores/${slug}/uploads/raw/20261201-120003-d.insv`, 1000)],
  shelf: [],
  gigapan: [{ ...up(`stores/${slug}/uploads/gigapan/20261201-120004-e.jpg`, 3), set: "shelf-1" }],
};

test("lists every uploaded source file", () => {
  assert.equal(uploadsOf(files as never).length, 5);
});

test("sizes add up", () => {
  assert.equal(sizeOf(uploadsOf(files as never)), 1115);
});

test("only this store's own upload keys are removable, never kit uploads or another store's", () => {
  const odd = { ...files, photos: [up(`stores/${slug}/uploads/kit/20261201-120005-f.jpg`), up("stores/other/uploads/photo/20261201-120006-g.jpg")] };
  const keys = removable(slug, odd as never).map((u) => u.key);
  assert.deepEqual(keys, [`stores/${slug}/uploads/video/20261201-120000-a.mp4`, `stores/${slug}/uploads/sheet/20261201-120001-b.xlsx`, `stores/${slug}/uploads/raw/20261201-120003-d.insv`, `stores/${slug}/uploads/gigapan/20261201-120004-e.jpg`]);
  assert.ok(!keys.some((k) => k.includes("/uploads/kit/")));
  assert.ok(!keys.some((k) => k.startsWith("stores/other/")));
});

test("after removal nothing deleted is left on the record; failures stay", () => {
  const failed = new Set([`stores/${slug}/uploads/sheet/20261201-120001-b.xlsx`]);
  const all = new Set(removable(slug, files as never).map((u) => u.key).filter((k) => !failed.has(k)));
  const after = filesAfterRemoval(files as never, all);
  assert.equal(after.video, undefined);
  assert.deepEqual(after.photos, []);
  assert.deepEqual(after.raw, []);
  assert.equal(after.sheet?.key, `stores/${slug}/uploads/sheet/20261201-120001-b.xlsx`);
});
