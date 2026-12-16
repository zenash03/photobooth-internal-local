import { getPrisma } from "@snap2snap/database";
import { deviceError, deviceJson } from "@/lib/server/device-api";
import { deviceWithOrg, paymentError } from "@/lib/server/payments/device-routes";
import { cancelPayment, toView } from "@/lib/server/payments/service";

/** The guest gave up: cancel the QR so it cannot be paid any more. Returns the final status (may be "paid"). */
export async function POST(request: Request, ctx: { params: Promise<{ paymentId: string }> }): Promise<Response> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth.response;
  const { paymentId } = await ctx.params;
  const payment = await getPrisma().payment.findFirst({
    where: { id: paymentId, photoboxId: auth.device.id },
    include: { organization: true },
  });
  if (!payment) return deviceError(404, "NOT_FOUND", "Payment not found");
  try {
    return deviceJson(toView(await cancelPayment(payment)));
  } catch (err) {
    return paymentError(err);
  }
}
