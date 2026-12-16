/**
 * Device WebSocket gateway — not used in Phase 2.
 *
 * Heartbeat, telemetry, and logs stay on HTTP (`/api/device/v1/*`).
 * A payment-only WebSocket (QR + verified status) belongs in Phase 4.
 * Do not add a general-purpose command channel here.
 */
export {};
