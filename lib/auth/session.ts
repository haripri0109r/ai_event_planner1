/**
 * Stateless signed session cookie (HMAC-SHA256 via Web Crypto). It runs in both
 * the Edge proxy and Node route handlers. Tokens expire after 8 hours.
 */
export const SESSION_COOKIE = "aep_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;

const encoder = new TextEncoder();
const DEV_FALLBACK_SECRET = "dev-only-insecure-secret-change-me";

function getSecret(): string | null {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV !== "production") return DEV_FALLBACK_SECRET;
  return null;
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const b of arr) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionToken(
  userId: string,
  now: number = Date.now()
): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({ sub: userId, exp: now + SESSION_TTL_SECONDS * 1000 })
    )
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret),
    encoder.encode(payload)
  );
  return `${payload}.${toBase64Url(signature)}`;
}

export async function verifySessionToken(
  token: string | undefined,
  now: number = Date.now()
): Promise<boolean> {
  const secret = getSecret();
  if (!secret || !token) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromBase64Url(signature),
      encoder.encode(payload)
    );
    if (!valid) return false;
    const claims = JSON.parse(
      new TextDecoder().decode(fromBase64Url(payload))
    ) as { exp?: unknown };
    return typeof claims.exp === "number" && claims.exp > now;
  } catch {
    return false;
  }
}
