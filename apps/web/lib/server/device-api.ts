import "server-only";
import type { DeviceApiError, DeviceErrorCode } from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import { sha256 } from "@memori-abadi/security";
import type { z } from "zod";

export function deviceError(status: number, code: DeviceErrorCode, message: string): Response {
  const body: DeviceApiError = { error: { code, message } };
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function deviceJson<T>(body: T, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Parse and validate a JSON body. Returns the data or an error Response. */
export async function parseBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<{ data: z.infer<S> } | { response: Response }> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return { response: deviceError(400, "BAD_REQUEST", "Body must be JSON") };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.join(".") || "body";
    return { response: deviceError(400, "BAD_REQUEST", `${where}: ${issue?.message ?? "invalid"}`) };
  }
  return { data: parsed.data };
}

/** Resolve the device from `Authorization: Bearer <deviceToken>`, including its license. */
export async function authenticateDevice(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match?.[1]) return null;
  return getPrisma().photobox.findUnique({
    where: { tokenHash: sha256(match[1]) },
    include: { license: true },
  });
}
