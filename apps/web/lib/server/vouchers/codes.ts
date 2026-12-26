import { randomBytes } from "node:crypto";
import { VOUCHER_ALPHABET, VOUCHER_LENGTH } from "@memori-abadi/contracts";
import { sha256 } from "@memori-abadi/security";

const ALPHABET = VOUCHER_ALPHABET;

/** Canonical form: uppercase, no spaces. Returns null when the code cannot be a voucher. */
export function normalizeVoucherCode(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[\s-]/g, "");
  if (cleaned.length !== VOUCHER_LENGTH) return null;
  for (const ch of cleaned) {
    if (!ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

export function hashVoucherCode(code: string): string | null {
  const normalized = normalizeVoucherCode(code);
  return normalized ? sha256(normalized) : null;
}

export function voucherCodeHint(code: string): string {
  return code.slice(-2);
}

/** Uniform random code from VOUCHER_ALPHABET (rejection sampling, no modulo bias). */
export function generateVoucherCode(): string {
  const n = ALPHABET.length;
  const limit = 256 - (256 % n);
  let code = "";
  while (code.length < VOUCHER_LENGTH) {
    const bytes = randomBytes(VOUCHER_LENGTH);
    for (const b of bytes) {
      if (b < limit && code.length < VOUCHER_LENGTH) code += ALPHABET[b % n];
    }
  }
  return code;
}
