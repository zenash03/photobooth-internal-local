export class PricingError extends Error {
  readonly status: number;
  readonly code: "BAD_REQUEST" | "NOT_FOUND" | "PRICING_NOT_CONFIGURED";

  constructor(status: number, code: PricingError["code"], message: string) {
    super(message);
    this.name = "PricingError";
    this.status = status;
    this.code = code;
  }
}

export class PricingAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingAdminError";
  }
}
