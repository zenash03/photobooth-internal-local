import { decryptSecret, encryptSecret, parseSecretsKey } from "@memori-abadi/security";

function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  if (!raw) throw new Error("SECRETS_KEY is not set");
  return parseSecretsKey(raw);
}

export function sealVoucherCode(code: string): string {
  return encryptSecret(code, secretsKey());
}

export function openVoucherCode(sealed: string): string {
  return decryptSecret(sealed, secretsKey());
}
