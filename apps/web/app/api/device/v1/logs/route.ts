import { logsRequestSchema } from "@snap2snap/contracts";
import { authenticateDevice, deviceError, deviceJson, parseBody } from "@/lib/server/device-api";
import { ingestLogs } from "@/lib/server/monitoring/logs";

const MAX_BODY_BYTES = 1024 * 1024;

/**
 * Batch of log lines and events from the desktop app (up to 200 entries, 1 MB). The app should
 * queue entries locally and resend them until this returns 200: ids make resending safe.
 */
export async function POST(request: Request): Promise<Response> {
  const device = await authenticateDevice(request);
  if (!device) return deviceError(401, "UNAUTHORIZED", "Unknown device token");
  if (!device.license) {
    return deviceError(401, "DEVICE_UNBOUND", "This PC is no longer bound to a license. Activate again.");
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return deviceError(413, "BAD_REQUEST", "Batch larger than 1 MB; send fewer entries");

  const parsed = await parseBody(request, logsRequestSchema);
  if ("response" in parsed) return parsed.response;

  return deviceJson(await ingestLogs(device, parsed.data.entries));
}
