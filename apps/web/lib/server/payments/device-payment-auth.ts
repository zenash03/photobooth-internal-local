/** Payment routes: token unknown vs photobox with no bound license. */
export function classifyPhotoboxForPayments(device: { license: object | null } | null): "unauthorized" | "unbound" | "ok" {
  if (!device) return "unauthorized";
  if (!device.license) return "unbound";
  return "ok";
}
