import "server-only";
import { authenticateDevice, deviceError } from "@/lib/server/device-api";
import { licenseState } from "@/lib/server/licenses";

type LicensedDevice = NonNullable<Awaited<ReturnType<typeof authenticateDevice>>>;

/** A booth with a valid token whose license is on and not expired; otherwise the error to send. */
export async function authenticateLicensedDevice(
  request: Request,
): Promise<{ device: LicensedDevice } | { response: Response }> {
  const device = await authenticateDevice(request);
  if (!device) return { response: deviceError(401, "UNAUTHORIZED", "Unknown device token") };
  if (!device.license) {
    return { response: deviceError(401, "DEVICE_UNBOUND", "This PC is no longer bound to a license. Activate again.") };
  }
  const state = licenseState(device.license);
  if (state.status === "disabled") return { response: deviceError(403, "LICENSE_DISABLED", state.message ?? "License is off") };
  if (state.status === "expired") return { response: deviceError(403, "LICENSE_EXPIRED", state.message ?? "License expired") };
  return { device };
}
