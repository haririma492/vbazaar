import { z } from "zod";
import { launchShop } from "./release";

const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
const shop = z.string().transform((value) => launchShop(value)?.slug).pipe(z.enum(["nuttime", "oranous-bakery"]));
// Only local paths or HTTPS images; never executable URLs.
const productImage = z.string().max(600).refine((value) =>
  (/^\/(?![\/\\])/.test(value) && !value.includes("\\")) || /^https:\/\//i.test(value)
);
export const orderCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sendCode"), phone }),
  z.object({ action: z.literal("checkCode"), phone, code: z.string().regex(/^\d{4,10}$/) }),
  z.object({ action: z.literal("signOut") }),
  z.object({ action: z.literal("deleteAccount") }),
  z.object({ action: z.literal("order"), shop, id: z.uuid(),
    items: z.array(z.object({ label: z.string().trim().min(1).max(200), quantity: z.number().int().min(1).max(99), detail: z.string().max(200).optional(), imageUrl: productImage.optional() })).min(1).max(80),
    fulfillment: z.enum(["pickup", "delivery"]), details: z.string().trim().max(1000) }),
  z.object({ action: z.literal("message"), shop, orderId: z.uuid(), id: z.uuid(),
    asShop: z.boolean(), text: z.string().trim().min(1).max(2000) }),
]);
