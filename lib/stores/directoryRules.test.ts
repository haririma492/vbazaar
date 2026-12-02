import { test } from "node:test";
import assert from "node:assert/strict";
import { featuredFirst } from "./directoryRules.ts";

const s = (slug: string) => ({ slug });

test("the featured stores come first, in their order", () => {
  const out = featuredFirst([s("a"), s("nuttime"), s("b"), s("oranous-bakery"), s("helogolab")]).map((x) => x.slug);
  assert.deepEqual(out, ["helogolab", "oranous-bakery", "nuttime", "a", "b"]);
});

test("the others keep their order when none is featured", () => {
  assert.deepEqual(featuredFirst([s("x"), s("y")], []).map((x) => x.slug), ["x", "y"]);
});
