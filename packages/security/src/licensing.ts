import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  verify,
  type KeyObject,
} from "node:crypto";


// ---------------------------------------------------------------------------
// Tokens and hashing
// ---------------------------------------------------------------------------

/** SHA-256 hex. Used for high-entropy secrets (license keys, session/device tokens), not passwords. */
export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Random URL-safe token (default 32 bytes = 256 bits). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

// ---------------------------------------------------------------------------
// License keys: S2S-XXXXX-XXXXX-XXXXX-XXXXX (Crockford base32, 100 random bits)
// ---------------------------------------------------------------------------

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const KEY_PREFIX = "S2S";
const KEY_GROUPS = 4;
const GROUP_LEN = 5;

export function generateLicenseKey(): string {
  const chars = KEY_GROUPS * GROUP_LEN; // 20 chars * 5 bits = 100 bits
  const bytes = randomBytes(chars);
  let body = "";
  for (let i = 0; i < chars; i++) {
    body += CROCKFORD[bytes[i]! & 31];
  }
  const groups: string[] = [];
  for (let g = 0; g < KEY_GROUPS; g++) {
    groups.push(body.slice(g * GROUP_LEN, (g + 1) * GROUP_LEN));
  }
  return [KEY_PREFIX, ...groups].join("-");
}

/**
 * Canonical form used for hashing: upper case, no spaces/dashes, Crockford look-alikes mapped
 * (O→0, I/L→1), so a key typed by hand still matches. Returns null when it cannot be a key.
 */
export function normalizeLicenseKey(input: string): string | null {
  const cleaned = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  const body = cleaned.startsWith(KEY_PREFIX) ? cleaned.slice(KEY_PREFIX.length) : cleaned;
  if (body.length !== KEY_GROUPS * GROUP_LEN) return null;
  for (const ch of body) {
    if (!CROCKFORD.includes(ch)) return null;
  }
  return KEY_PREFIX + body;
}

export function hashLicenseKey(key: string): string | null {
  const normalized = normalizeLicenseKey(key);
  return normalized ? sha256(normalized) : null;
}

/** Last group of the key, safe to show in lists ("…-7KQ2M"). */
export function licenseKeyHint(key: string): string {
  return key.slice(-GROUP_LEN);
}


// ---------------------------------------------------------------------------
// License lease: a short-lived, Ed25519-signed statement the desktop app can verify offline.
// Format: base64url(JSON payload) + "." + base64url(signature over the first part).
// ---------------------------------------------------------------------------

export type LicenseLeasePayload = {
  v: 1;
  licenseId: string;
  deviceId: string;
  organizationId: string;
  hardwareId: string;
  type: "LIFETIME" | "EXPIRING";
  /** License end (ISO) for EXPIRING licenses, null for LIFETIME. */
  licenseExpiresAt: string | null;
  /** When this lease was issued (ISO). */
  issuedAt: string;
  /** The app may run offline until this time (ISO); renewed on every heartbeat. */
  validUntil: string;
};

export function generateSigningKeyPair(): { privateKeyPem: string; publicKeyPem: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

export function loadPrivateKey(pem: string): KeyObject {
  return createPrivateKey(pem);
}

export function publicKeyPemFromPrivate(privateKey: KeyObject): string {
  return createPublicKey(privateKey).export({ type: "spki", format: "pem" }).toString();
}

export function signLease(payload: LicenseLeasePayload, privateKey: KeyObject): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(null, Buffer.from(body, "utf8"), privateKey).toString("base64url");
  return `${body}.${signature}`;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function parseTime(value: unknown): number | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function parseLeasePayload(raw: unknown): LicenseLeasePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  if (p.v !== 1) return null;
  if (!isNonEmptyString(p.licenseId) || !isNonEmptyString(p.deviceId) || !isNonEmptyString(p.organizationId) || !isNonEmptyString(p.hardwareId)) {
    return null;
  }
  if (p.type !== "LIFETIME" && p.type !== "EXPIRING") return null;
  if (p.licenseExpiresAt !== null && parseTime(p.licenseExpiresAt) === null) return null;
  if (parseTime(p.issuedAt) === null || parseTime(p.validUntil) === null) return null;
  return {
    v: 1,
    licenseId: p.licenseId,
    deviceId: p.deviceId,
    organizationId: p.organizationId,
    hardwareId: p.hardwareId,
    type: p.type,
    licenseExpiresAt: p.licenseExpiresAt as string | null,
    issuedAt: p.issuedAt as string,
    validUntil: p.validUntil as string,
  };
}

/**
 * Reference verifier (what the desktop app should do). Returns the payload or null.
 * Never throws on malformed input. `hardwareId` must match the signed payload (the PC's real id).
 */
export function verifyLease(
  lease: string,
  publicKeyPem: string,
  hardwareId: string,
  now = new Date(),
): LicenseLeasePayload | null {
  try {
    if (!isNonEmptyString(lease) || !isNonEmptyString(publicKeyPem) || !isNonEmptyString(hardwareId)) return null;
    const parts = lease.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [body, signature] = parts;
    const ok = verify(
      null,
      Buffer.from(body, "utf8"),
      createPublicKey(publicKeyPem),
      Buffer.from(signature, "base64url"),
    );
    if (!ok) return null;
    const payload = parseLeasePayload(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
    if (!payload) return null;
    if (payload.hardwareId !== hardwareId) return null;
    const nowMs = now.getTime();
    const validUntilMs = parseTime(payload.validUntil);
    if (validUntilMs === null || validUntilMs <= nowMs) return null;
    // licenseExpiresAt is informational (Booth warning). Operational validity is validUntil only.
    return payload;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Secrets at rest (e.g. owners' Midtrans server keys): AES-256-GCM.
// Format: "v1:" + base64url(12-byte IV | 16-byte tag | ciphertext).
// ---------------------------------------------------------------------------

/** Parse a 32-byte key given as base64 (e.g. from `openssl rand -base64 32`). */
export function parseSecretsKey(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("Secrets key must be 32 bytes (base64)");
  return key;
}

export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64url")}`;
}

export function decryptSecret(sealed: string, key: Buffer): string {
  if (!sealed.startsWith("v1:")) throw new Error("Unknown secret format");
  const buf = Buffer.from(sealed.slice(3), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}
