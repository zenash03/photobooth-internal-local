import type { DeviceErrorCode } from "@memori-abadi/contracts";

export class VoucherError extends Error {
  readonly status: number;
  readonly code: DeviceErrorCode;

  constructor(status: number, code: DeviceErrorCode, message: string) {
    super(message);
    this.name = "VoucherError";
    this.status = status;
    this.code = code;
  }
}

export class VoucherAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VoucherAdminError";
  }
}
