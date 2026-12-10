import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const reviewCookie = "vb_app_review";
export const reviewSessionSeconds = 48 * 60 * 60;

function configuration() {
  const match = process.env.VB_APP_REVIEW_AUTH?.match(/^([a-f0-9]{64})\.([a-f0-9]{64})$/);
  return match ? { passwordHash: match[1], cookieKey: match[2] } : null;
}

export function reviewEnabled() {
  return configuration() !== null;
}

function signature(payload: string, key: string) {
  return createHmac("sha256", Buffer.from(key, "hex")).update(payload).digest("hex");
}

export function openReviewSession(password: string) {
  const config = configuration();
  if (!config || password.length > 128) return null;
  const hash = createHash("sha256").update(password).digest();
  if (!timingSafeEqual(hash, Buffer.from(config.passwordHash, "hex"))) return null;
  const payload = [randomUUID(), Date.now() + reviewSessionSeconds * 1000].join(".");
  return [payload, signature(payload, config.cookieKey)].join(".");
}

export function readReviewSession(cookie?: string) {
  const config = configuration();
  const match = cookie?.match(/^([0-9a-f-]{36})\.(\d{13})\.([0-9a-f]{64})$/);
  if (!config || !match) return null;
  const [, id, expiry, proof] = match;
  const expiresAt = Number(expiry);
  if (expiresAt <= Date.now()) return null;
  const expected = signature([id, expiry].join("."), config.cookieKey);
  if (!timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(proof, "hex"))) return null;
  return { id, expiresAt };
}
