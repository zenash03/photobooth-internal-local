import type { DeviceErrorCode } from "@memori-abadi/contracts";

export class GuestPhotoError extends Error {
  readonly code: DeviceErrorCode;
  readonly status: number;

  constructor(status: number, code: DeviceErrorCode, message: string) {
    super(message);
    this.name = "GuestPhotoError";
    this.status = status;
    this.code = code;
  }
}
