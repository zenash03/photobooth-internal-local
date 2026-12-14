import "server-only";
import type { KeyObject } from "node:crypto";
import { loadPrivateKey, publicKeyPemFromPrivate } from "@snap2snap/security";

let signingKey: { privateKey: KeyObject; publicKeyPem: string } | null = null;

/**
 * Ed25519 key used to sign license leases. Set LICENSE_SIGNING_PRIVATE_KEY to the PKCS#8 PEM
 * (literal "\n" sequences are accepted so it fits on one env line). Generate one with
 * `pnpm --filter @snap2snap/web license:keygen`.
 */
export function getLeaseSigningKey(): { privateKey: KeyObject; publicKeyPem: string } {
  if (signingKey) return signingKey;
  const raw = process.env["LICENSE_SIGNING_PRIVATE_KEY"];
  if (!raw) {
    throw new Error("LICENSE_SIGNING_PRIVATE_KEY is not set");
  }
  const privateKey = loadPrivateKey(raw.replace(/\\n/g, "\n"));
  signingKey = { privateKey, publicKeyPem: publicKeyPemFromPrivate(privateKey) };
  return signingKey;
}

export const SESSION_COOKIE = "s2s_session";
export const SESSION_TTL_DAYS = 7;

/** A booth that has not sent a heartbeat for this long is shown as offline. */
export const OFFLINE_AFTER_SECONDS = 180;
