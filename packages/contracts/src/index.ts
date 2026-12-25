/**
 * Device API contract (v1): what the photobooth desktop app sends to Snap2Snap Cloud and gets back.
 * Shared by the web app (validation) and, later, the desktop app (types).
 */
import { z } from "zod";

export const DEVICE_API_VERSION = 1 as const;

/** How often the desktop app should send a heartbeat. */
export const HEARTBEAT_INTERVAL_SECONDS = 60;

/** How long the desktop app may keep running without reaching the server. */
export const OFFLINE_GRACE_HOURS = 24;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export const DEVICE_ERROR_CODES = [
  "BAD_REQUEST",
  "UNAUTHORIZED", // missing/unknown device token
  "LICENSE_NOT_FOUND",
  "LICENSE_DISABLED",
  "LICENSE_EXPIRED",
  "LICENSE_IN_USE", // already bound to another PC
  "DEVICE_UNBOUND", // valid device token, no license assigned (payments)
  "SERVER_MISCONFIGURED",
  "NOT_FOUND",
  "PAYMENT_NOT_CONFIGURED", // the owner's Midtrans account is not set up: use vouchers
  "PAYMENT_PROVIDER_ERROR", // Midtrans refused or did not answer: try again or use vouchers
  "RATE_LIMITED", // too many requests; back off and retry
] as const;
export type DeviceErrorCode = (typeof DEVICE_ERROR_CODES)[number];

export type DeviceApiError = { error: { code: DeviceErrorCode; message: string } };

// ---------------------------------------------------------------------------
// Health (mirrors the desktop app's hardware-agent HardwareStatus/DeviceStatus)
// ---------------------------------------------------------------------------

const deviceConnectionState = z.enum(["disconnected", "connecting", "connected", "error", "unknown"]);

const hardwareDeviceStatus = z.object({
  state: deviceConnectionState,
  model: z.string().max(200).nullable().optional(),
  errorMessage: z.string().max(1000).nullable().optional(),
});

export const healthSchema = z.object({
  agentConnected: z.boolean().optional(),
  agentVersion: z.string().max(64).optional(),
  camera: hardwareDeviceStatus.optional(),
  printer: hardwareDeviceStatus
    .extend({
      jobsQueued: z.number().int().min(0).optional(),
      mediaRemaining: z.number().int().min(0).nullable().optional(),
      mediaFormat: z.string().max(50).nullable().optional(),
    })
    .optional(),
  disk: z.object({ freeBytes: z.number().min(0), totalBytes: z.number().min(0).optional() }).optional(),
  memory: z.object({ usedBytes: z.number().min(0), totalBytes: z.number().min(0) }).optional(),
  cpuPercent: z.number().min(0).max(100).optional(),
  /** What the booth is doing right now, e.g. "idle", "in-session", "printing". */
  activity: z.string().max(50).optional(),
  uptimeSeconds: z.number().min(0).optional(),
});
export type DeviceHealth = z.infer<typeof healthSchema>;

// ---------------------------------------------------------------------------
// POST /api/device/v1/activate
// ---------------------------------------------------------------------------

export const activateRequestSchema = z.object({
  licenseKey: z.string().min(10).max(64),
  /** Stable per-PC id (e.g. Windows MachineGuid hashed by the app). */
  hardwareId: z.string().min(8).max(200),
  deviceName: z.string().min(1).max(100).optional(),
  appVersion: z.string().max(64).optional(),
  os: z.string().max(100).optional(),
});
export type ActivateRequest = z.infer<typeof activateRequestSchema>;

export type LicenseStatus = "active" | "disabled" | "expired";

export type LicenseState = {
  status: LicenseStatus;
  type: "LIFETIME" | "EXPIRING";
  expiresAt: string | null;
  /** Operator-facing warning. Expired/disabled must not shut down booth operations. */
  message: string | null;
};

export type ActivateResponse = {
  deviceId: string;
  /** Secret for later calls: `Authorization: Bearer <deviceToken>`. Store it in the OS credential store. */
  deviceToken: string;
  license: LicenseState;
  /** Ed25519-signed lease, verifiable offline with the public key below. */
  lease: string;
  leasePublicKey: string;
  heartbeatIntervalSeconds: number;
};

// ---------------------------------------------------------------------------
// POST /api/device/v1/heartbeat   (Authorization: Bearer <deviceToken>)
// ---------------------------------------------------------------------------

export const heartbeatRequestSchema = z.object({
  appVersion: z.string().max(64).optional(),
  /** If sent, must match the bound Photobox.hardwareId; omitted on older Booth builds. */
  hardwareId: z.string().min(8).max(200).optional(),
  health: healthSchema.optional(),
});
export type HeartbeatRequest = z.infer<typeof heartbeatRequestSchema>;

export type HeartbeatResponse = {
  serverTime: string;
  license: LicenseState;
  /**
   * Fresh lease while a license is bound (including expired/disabled).
   * Null only when the device is unbound. Use `license.status` for warnings — do not treat
   * expired/disabled as an operational shutdown. `lease: null` is not a shutdown reason by itself.
   */
  lease: string | null;
  heartbeatIntervalSeconds: number;
};

// ---------------------------------------------------------------------------
// POST /api/device/v1/logs   (Authorization: Bearer <deviceToken>)
// ---------------------------------------------------------------------------

/** Operational events the dashboard understands (counts, failure rates, notifications). */
export const DEVICE_EVENTS = [
  "app.started",
  "app.crashed",
  "session.started",
  "session.completed",
  "capture.succeeded",
  "capture.failed",
  "print.succeeded",
  "print.failed",
] as const;
export type DeviceEvent = (typeof DEVICE_EVENTS)[number];

export const LOG_LEVELS = ["debug", "info", "warn", "error", "fatal"] as const;
export type LogLevelName = (typeof LOG_LEVELS)[number];

export const MAX_LOG_BATCH = 200;
export const MAX_LOG_CONTEXT_BYTES = 8 * 1024;

export const logEntrySchema = z.object({
  /** Unique per entry (UUID), generated on the booth; resending the same id is ignored. */
  id: z.string().min(8).max(64),
  /** When it happened on the booth (ISO 8601). */
  at: z.iso.datetime({ offset: true }),
  level: z.enum(LOG_LEVELS),
  /** Where it came from, e.g. "main", "renderer", "hardware-agent". */
  source: z.string().max(50).optional(),
  event: z.enum(DEVICE_EVENTS).optional(),
  /** Stable error code, e.g. "CAPTURE_TIMEOUT", "PRINTER_OFFLINE". */
  code: z.string().max(64).optional(),
  message: z.string().min(1).max(2000),
  sessionId: z.string().max(64).optional(),
  /** Frame (template) used: send on session.completed and print.* events for the "most used frames" report. */
  frameId: z.string().min(1).max(64).optional(),
  frameName: z.string().min(1).max(100).optional(),
  /** Sheets printed in this job (print.succeeded). Defaults to 1. */
  quantity: z.number().int().min(1).max(50).optional(),
  /** Extra structured data (no photos, no personal data). Max 8 KB as JSON. */
  context: z
    .record(z.string(), z.unknown())
    .refine((v) => JSON.stringify(v).length <= MAX_LOG_CONTEXT_BYTES, "context is larger than 8 KB")
    .optional(),
});
export type LogEntry = z.infer<typeof logEntrySchema>;

export const logsRequestSchema = z.object({
  entries: z.array(logEntrySchema).min(1).max(MAX_LOG_BATCH),
});
export type LogsRequest = z.infer<typeof logsRequestSchema>;

export type LogsResponse = {
  /** Entries stored now. */
  accepted: number;
  /** Entries already received earlier (same id), safe to drop from the local queue. */
  duplicates: number;
};

// ---------------------------------------------------------------------------
// Payments (Midtrans QRIS)
//   POST /api/device/v1/payments              create (idempotent on `reference`)
//   GET  /api/device/v1/payments/{paymentId}  status (poll every 2-3 s while the QR is shown)
//   POST /api/device/v1/payments/{paymentId}/cancel
// ---------------------------------------------------------------------------

export const MIN_PAYMENT_IDR = 1_000;
export const MAX_PAYMENT_IDR = 10_000_000;
export const PAYMENT_EXPIRY_MINUTES = 10;

export const createPaymentRequestSchema = z.object({
  /** Idempotency key from the booth (e.g. a UUID per payment attempt). Retrying with it returns the same payment. */
  reference: z.string().min(8).max(64),
  /** Whole rupiah. */
  amount: z.number().int().min(MIN_PAYMENT_IDR).max(MAX_PAYMENT_IDR),
  /** What the guest pays for, e.g. the package name. Shown in reports. */
  description: z.string().max(100).optional(),
  sessionId: z.string().max(64).optional(),
  /** Frame the guest picked, for revenue per frame. */
  frameName: z.string().min(1).max(100).optional(),
});
export type CreatePaymentRequest = z.infer<typeof createPaymentRequestSchema>;

export type PaymentStatusView = "pending" | "paid" | "expired" | "cancelled" | "failed" | "refunded";

export type PaymentView = {
  paymentId: string;
  /** Booth idempotency key (`reference` on create). */
  clientReference: string;
  orderId: string;
  status: PaymentStatusView;
  amount: number;
  /**
   * Midtrans `actions[].url` for `generate-qr-code` (PNG). Primary way to show QRIS.
   * Null on status polls after expiry/cancel if Cloud never stored a URL.
   */
  qrCodeUrl: string | null;
  /**
   * Midtrans `qr_string` when the charge response included it. Do not invent this;
   * Cloud never generates EMV payload itself.
   */
  qrCodeData: string | null;
  /** @deprecated Alias of qrCodeData. Prefer qrCodeData. */
  qrString: string | null;
  /** @deprecated Alias of qrCodeUrl. Prefer qrCodeUrl. */
  qrImageUrl: string | null;
  expiresAt: string | null;
  paidAt: string | null;
};
export * from "./frames";
export * from "./frame-design";
export * from "./frame-templates";
export * from "./booth-theme";
export * from "./schedule";
