import { getPrisma } from "@snap2snap/database";
import { deviceError, deviceJson } from "@/lib/server/device-api";
import { deviceWithOrg } from "@/lib/server/payments/device-routes";
import { currentStatus, toView } from "@/lib/server/payments/service";

/** Payment status for the booth to poll while the QR code is shown. */
export async function GET(request: Request, ctx: { params: Promise<{ paymentId: string }> }): Promise<Response> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth.response;
  const { paymentId } = await ctx.params;
  const payment = await getPrisma().payment.findFirst({
    where: { id: paymentId, photoboxId: auth.device.id },
    include: { organization: true },
  });
  if (!payment) return deviceError(404, "NOT_FOUND", "Payment not found");
  return deviceJson(toView(await currentStatus(payment)));
}
