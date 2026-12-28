# Device API (v1) — desktop app integration

How the Photobox desktop app (`zenash03/photobooth-ps`) talks to Snap2Snap Cloud for licensing and health.
Types and validation live in `packages/contracts/src/index.ts`; copy the types into the desktop app or share the package.

Base URL: `https://<cloud-host>/api/device/v1`. All bodies are JSON. Errors look like:

```json
{ "error": { "code": "LICENSE_DISABLED", "message": "Human-readable text for the operator" } }
```

## Flow

1. **First start / no token stored:** the operator types the license key in the staff panel → `POST /activate`.
2. Store `deviceToken` in the Windows credential store, and the `lease` + `leasePublicKey` on disk.
3. **Every 60 s** (`heartbeatIntervalSeconds`): `POST /heartbeat` with the hardware status. Replace the stored lease with the new one.
4. **Before starting a guest session:** allow it if the stored lease is valid (signature OK, `validUntil` in the future). If `license.status` is `expired` or `disabled`, show `license.message` as a warning — do not block sessions, vouchers, camera, or printing.
5. **Offline:** heartbeats fail → keep running on the stored lease for 24 h after the last successful check-in (`validUntil`). After that, connect to the internet to refresh the lease. License calendar expiry (`licenseExpiresAt`) is a warning, not an offline shutdown.

Ideally this runs in the Electron main process (not the renderer), per the app's AGENTS.md rule 8.

## `POST /activate`

```json
{
  "licenseKey": "S2S-TT44J-Q8V9A-2QXDB-22GSH",
  "hardwareId": "sha256 of Windows MachineGuid (stable per PC)",
  "deviceName": "Booth Grand Indonesia",
  "appVersion": "0.4.0",
  "os": "Windows 11 Pro 23H2"
}
```

The key is not case-sensitive and dashes/spaces are optional.

`201` →

```json
{
  "deviceId": "uuid",
  "deviceToken": "secret — send as Authorization: Bearer <deviceToken>",
  "license": { "status": "active", "type": "EXPIRING", "expiresAt": "2027-12-31T16:59:59.000Z", "message": null },
  "lease": "<base64url payload>.<base64url Ed25519 signature>",
  "leasePublicKey": "-----BEGIN PUBLIC KEY-----\n...",
  "heartbeatIntervalSeconds": 60
}
```

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Body invalid |
| 404 | `LICENSE_NOT_FOUND` | Wrong key |
| 403 | `LICENSE_DISABLED` | Turned off by the provider (`message` has the reason). Existing bound devices keep their token. |
| 409 | `LICENSE_IN_USE` | Already bound to a different PC; an admin must reset the binding |

Activating again from the **same** PC (same `hardwareId`, e.g. after a reinstall) succeeds and issues a new token.

## `POST /heartbeat`

Header: `Authorization: Bearer <deviceToken>`

```json
{
  "appVersion": "0.4.1",
  "health": {
    "agentConnected": true,
    "agentVersion": "1.2.0",
    "camera": { "state": "connected", "model": "Canon EOS 60D", "errorMessage": null },
    "printer": { "state": "connected", "model": "DNP DS-RX1HS", "jobsQueued": 0, "mediaRemaining": 312, "mediaFormat": "6x4" },
    "disk": { "freeBytes": 123456789, "totalBytes": 512000000000 },
    "memory": { "usedBytes": 4000000000, "totalBytes": 16000000000 },
    "cpuPercent": 12.5,
    "activity": "idle",
    "uptimeSeconds": 3600
  }
}
```

Every field in `health` is optional, but send what you have: the dashboard and notifications use it.

| Reported | Raises |
| --- | --- |
| `camera.state` / `printer.state` becomes `disconnected` or `error` | Critical notification (with `errorMessage` as detail); "working again" when back to `connected` |
| `printer.mediaRemaining` drops to 20 or less / to 0 | Warning "paper low" / critical "out of paper" |
| `disk.freeBytes` drops under 5 GB | Warning "disk space low" |
| No heartbeat for 3 minutes | Critical "booth offline"; "back online" on the next heartbeat |

Send camera and printer state from the hardware agent's `DeviceStatus` as-is; omit a part you could not read (omitted parts never raise anything). `camera`/`printer` mirror the hardware agent's `DeviceStatus`
(`state`: `disconnected | connecting | connected | error | unknown`).

`200` →

```json
{
  "serverTime": "2026-12-14T08:45:44.741Z",
  "license": { "status": "disabled", "type": "LIFETIME", "expiresAt": null, "message": "Pembayaran tertunda" },
  "lease": null,
  "heartbeatIntervalSeconds": 60
}
```

- `license.status` is `active`, `disabled` or `expired`. Show `license.message` as a warning when status is not `active`. **Do not shut down sessions, vouchers, camera, or printing because of `expired` or `disabled`.** Use `license.status`, not `lease: null`, to decide what to display.
- A bound license (including expired/disabled) still returns a fresh `lease` so the booth can keep running offline. `lease: null` means the device is **unbound** (no license assigned), not that the license expired.
- `401 UNAUTHORIZED`: unknown token → go back to the activation screen.
- No license assigned (admin reset the binding): heartbeat still succeeds. `license.status` is `disabled`, `lease` is `null`. Keep the stored token. `401 DEVICE_UNBOUND` is reserved for payment calls when the token is valid but no license is assigned.

## Verifying the lease offline

`lease = base64url(JSON payload) + "." + base64url(signature)`; the signature is Ed25519 over the first part (as UTF-8 bytes).
Node/Electron main process:

```ts
import { createPublicKey, verify } from "node:crypto";

function verifyLease(lease: string, publicKeyPem: string, hardwareId: string): boolean {
  const [body, sig] = lease.split(".");
  if (!body || !sig) return false;
  const ok = verify(null, Buffer.from(body), createPublicKey(publicKeyPem), Buffer.from(sig, "base64url"));
  if (!ok) return false;
  const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  const now = Date.now();
  return p.hardwareId === hardwareId && Date.parse(p.validUntil) > now;
}
```

Embed the public key in the app build (from `pnpm --filter @memori-abadi/web license:keygen`) rather than trusting the one in the activation response, so a fake server cannot issue leases.

## `POST /logs`

Header: `Authorization: Bearer <deviceToken>`. Send log lines and operational events in batches
(at most 200 entries and 1 MB per request), for example every 10–30 s or as soon as an error happens.

Queue entries on disk first and remove them only after a `200`: if the booth is offline, send the
queue when it is back. Each entry has its own `id`, so resending a batch never stores it twice.

```json
{
  "entries": [
    {
      "id": "6f1c2d3e-…",                // UUID made on the booth, unique per entry
      "at": "2026-12-14T09:03:34.120Z",  // when it happened on the booth
      "level": "error",                  // debug | info | warn | error | fatal
      "source": "hardware-agent",        // optional: main | renderer | hardware-agent | …
      "event": "print.failed",           // optional, see the table below
      "code": "SPOOLER_ERROR",           // optional stable error code
      "message": "Print job failed: spooler reported an error",
      "sessionId": "sess-1010",          // optional: ties entries to one guest session
      "frameId": "tpl-classic-strip",    // optional: template ref.id, on session.* and print.* events
      "frameName": "Classic Strip",      // optional: template name as the owner sees it
      "quantity": 2,                     // optional: sheets printed in this job (print.succeeded), default 1
      "context": { "printer": "DNP DS-RX1HS", "jobId": "job-10" }  // optional, max 8 KB, no photos or personal data
    }
  ]
}
```

`200` → `{ "accepted": 1, "duplicates": 0 }`. Errors: `401 UNAUTHORIZED`, `400 BAD_REQUEST` with the
failing field in `message`, `413` for a batch over 1 MB. Unassigned licenses still accept logs.

### Events

Send these from the places where they happen; the dashboard counts them ("Today": sessions, photos taken, prints, failure rates).

**Frames:** put the selected template's `frameId` (`ref.id`) and `frameName` on `session.completed`,
`print.succeeded` and `print.failed`, and the number of sheets in `quantity` on `print.succeeded`.
The "Prints & frames" page and the "Most used frames" lists are built only from these fields.

| `event` | When | Notification |
| --- | --- | --- |
| `app.started` | App launched | – |
| `app.crashed` | Renderer/main process crashed (send on next start if needed) | Critical |
| `session.started` / `session.completed` | Guest session begins / ends | – |
| `capture.succeeded` / `capture.failed` | Each photo; failure with `code` such as `CAPTURE_TIMEOUT`, `CAMERA_BUSY` | Warning on failure |
| `print.succeeded` / `print.failed` | Each print job; failure with `code` such as `SPOOLER_ERROR`, `PRINTER_OFFLINE`, `MEDIA_MISMATCH` | **Critical** on failure |

Without an `event`, `level: "error"` raises a warning and `level: "fatal"` a critical notification.
Repeats of the same problem on the same booth within 10 minutes are folded into one notification with
a count (×3), so a broken printer does not flood the owner. Plain log lines are kept 14 days; session,
capture and print events 400 days, because the revenue and print reports use them.

## Frames

Frames are uploaded on the website (Frames page): a transparent PNG with photo boxes placed over its
transparent holes. Its shape decides what it can be (the editor scales bigger pictures down to print
size, 300 dpi):

| Print type | Picture | Booth `format` | Printed |
| --- | --- | --- | --- |
| Strip, cut | 1:3, stored as 600×1800 | `strip` | twice side by side, cut in half (DNP 2-inch cut) |
| Two strips, cut | 2:3, stored as 1200×1800 | `strip` + `svgBPath` | left half and right half are different strips, cut in half |
| Postcard, no cut | 2:3, stored as 1200×1800 | `postcard` | the whole 4×6 sheet, not cut |

The booth already picks the printer queue from `format`: `strip` → the queue with 2-inch cut on,
`postcard` → the queue with it off. The website turns each
one into the desktop app's own template format, so the booth renders it like a built-in frame:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1800" width="600" height="1800">
  <rect width="600" height="1800" fill="#FFFFFF"/>
  <rect id="photo-1" x="44" y="64" width="512" height="452" fill="#D9D9D9"/>
  …
  <image x="0" y="0" width="600" height="1800" href="data:image/png;base64,…"/>  <!-- the PNG, on top -->
</svg>
```

Which frames a booth gets: its business's own frames, plus Snap2Snap staff frames published to every
business or to that business; minus frames the business turned off or limited to other photoboxes.
Only while the license is on and not expired (otherwise `403 LICENSE_DISABLED` / `LICENSE_EXPIRED`).

### `GET /frames`

```json
{
  "frames": [
    {
      "id": "67a1a9ce-…",
      "templateId": "cloud-67a1a9ce-…",
      "name": "Coral Party",
      "format": "strip",
      "shots": 3,
      "layout": "3-row",
      "layoutName": "Strip · 3 photos",
      "categories": ["Christmas", "Party"],
      "version": 2,
      "updatedAt": "2026-12-17T15:46:14.236Z",
      "svgPath": "/api/device/v1/frames/67a1a9ce-…/strip.svg?v=2",
      "svgBPath": "/api/device/v1/frames/67a1a9ce-…/strip-b.svg?v=2",
      "previewPath": "/api/device/v1/frames/67a1a9ce-…/preview.png?v=2"
    }
  ]
}
```

- `templateId` is the booth's template id (folder name, session `frameId`, `frameId` in logs). It never
  changes, so the "most used frames" reports keep counting the same frame across versions.
- `categories` are free tags typed by whoever uploaded the frame (0–6, each up to 30 characters, no
  duplicates ignoring case). The booth groups its designs by them; an empty list means "no category".
- `version` goes up on every change (picture, boxes, name, categories) and when the frame is removed. Download again
  when it differs from the cached one; stop showing frames that are no longer listed.
- `layout` uses the same ids as the built-in templates (`3-row`, `4-row`, `postcard-4`…), so website frames
  appear as extra designs of the existing layouts.

- `svgBPath` is only present for a two-strip sheet: the right strip's design (the booth's `strip-b.svg`,
  same photo boxes, filled with the same photos). Older booths ignore it and print the left strip twice.

### Schedules and events

The website decides which frames a booth gets; the booth needs no special handling:

- A frame with a schedule (first and last day, WIB) is left out of `GET /frames` outside those days.
- During an **event** for this photobox, `GET /frames` returns only the event's frames, in the event's order, and `GET /theme` returns the event's look (when it has one). Frames that belong to any event of the business are left out at other times.
- The booth already removes frames that are no longer in the list and clears its look when `theme` is `null`, so it follows the change on its next sync (about 5 minutes).
- File downloads (`strip.svg`, `strip-b.svg`, `preview.png`) answer `404` for a frame that is not in the booth's current list.

### `GET /frames/{id}/strip.svg`, `strip-b.svg` and `preview.png`

Same `Authorization: Bearer <deviceToken>`. `404 NOT_FOUND` if the frame is not (or no longer) available
to this photobox. `preview.png` is 400×1200 (strip) or 800×1200 (postcard), like the built-in previews.

The desktop app (photobooth-ps, `electron/cloud/`) syncs at start-up and every 5 minutes, keeps each
version in its own folder so a running session never sees its frame change, and lists new frames
between sessions.

## Booth look (`GET /theme`)

Each business can give its photobox screens its own look on the website (**Booth look**): colours,
fonts, logo, start picture and the guest-facing words. One look is the business default; a photobox
can be given another look instead (e.g. a wedding booth).

```http
GET /api/device/v1/theme
Authorization: Bearer <deviceToken>
```

```json
{
  "theme": {
    "id": "9fabc1f5-…",
    "name": "Wedding night",
    "version": "00a4acab0a5e2264",
    "override": {
      "meta": { "id": "cloud", "name": "Wedding night" },
      "colors": { "background": "#0f0e13", "text": "#f6f1e7", "primary": "#d4af37", "…": "…" },
      "fonts": { "display": { "family": "Playfair Display", "fallback": "Georgia, serif",
                              "faces": [{ "src": "cloud-theme:playfair-display-latin-700-normal.woff2", "weight": 700 }] } },
      "typography": { "displayWeight": 700, "buttonWeight": 700, "…": "…" },
      "radius": { "sm": "8px", "md": "16px", "lg": "28px", "pill": "999px" },
      "assets": { "logo": "", "logoWithName": true,
                  "attractBackground": "cloud-theme:background-<assetId>.jpg", "attractScrim": 0.6 },
      "copy": { "attractTitle": "Selamat menempuh hidup baru" }
    },
    "files": [
      { "name": "playfair-display-latin-700-normal.woff2", "url": "/booth-fonts/playfair-display-latin-700-normal.woff2" },
      { "name": "background-<assetId>.jpg", "url": "/api/device/v1/theme/assets/<assetId>" }
    ]
  }
}
```

- `theme: null`: no look is set; the booth keeps its own built-in look.
- `override` is a partial desktop `Theme` (photobooth-ps `src/theme/types.ts`). Every
  `cloud-theme:<name>` value is one of `files`; the booth downloads them and serves them itself.
- `version` changes whenever anything in the look changes; the booth only downloads when it changed.
- Fonts are free OFL fonts served from `/booth-fonts/` (licences next to them). Logo and start
  picture come from `GET /theme/assets/{assetId}` with the device token, only while the look uses them.
- Only `copy` words the owner filled in are sent; the others stay the booth's defaults.
- `attractScrim`: the background colour is laid over the start picture at this strength so the words
  stay readable on any picture.

The desktop app (photobooth-ps, `electron/cloud/themeCache.ts`) fetches the look with every frame sync
(start-up, every 5 minutes, **Sync now**), checks every file (name, size, file type), keeps it on disk
so it also works offline, and switches to a new look only while the booth is idle between guests.
An older website without this endpoint (`404`) simply leaves the booth's own look.

## Payments (QRIS through Midtrans)

The booth never talks to Midtrans and never holds a Midtrans key. It asks Cloud for a QR code; Cloud charges
the right Midtrans account (the business's own, or the central Snap2Snap one, as set by staff) and tracks the result.
Vouchers stay as they are: they need no call here.

### `POST /payments`

Start a payment when the guest picks a package. Header: `Authorization: Bearer <deviceToken>`.
The photobox must exist and have a **bound license**. Expired or disabled licenses still allow
payments (same policy as heartbeat). Unbound tokens return `401 DEVICE_UNBOUND`. Unknown tokens
return `401 UNAUTHORIZED`.

```json
{ "reference": "sess-7f3a91c2-pay1", "amount": 35000, "description": "Paket 2 strip", "sessionId": "sess-7f3a91c2", "frameName": "Classic Strip" }
```

| Field | Required | Rules |
| --- | --- | --- |
| `reference` | yes | 8–64 chars. Booth idempotency key for this guest attempt. Same `reference` + same amount/details returns the existing payment. Same `reference` + different amount → `409 BAD_REQUEST`. New guest attempt → new `reference`. |
| `amount` | yes | Integer IDR, 1,000–10,000,000. When Cloud pricing is configured this must equal `capturePrice + printPrice * printQuantity`. |
| `printQuantity` | when priced | Whole copies, 0–50. Required after the photobox has Cloud pricing. |
| `description` | no | max 100 |
| `sessionId` | no | max 64 |
| `frameName` | no | 1–100; shown in revenue |

Cloud charges Midtrans Core API QRIS (`POST /v2/charge`). The booth never receives a Server Key.
Cloud does **not** generate QRIS locally.

`201` response (fields Booth should consume):

```json
{
  "paymentId": "be639694-…",
  "clientReference": "sess-7f3a91c2-pay1",
  "orderId": "S2S-261214-7GFTIEP7L5",
  "status": "pending",
  "amount": 35000,
  "qrCodeUrl": "https://api.sandbox.midtrans.com/v2/qris/<transaction_id>/qr-code",
  "qrCodeData": "00020101021226…",
  "qrImageUrl": "https://api.sandbox.midtrans.com/v2/qris/<transaction_id>/qr-code",
  "qrString": "00020101021226…",
  "expiresAt": "2026-12-14T09:40:26.000Z",
  "paidAt": null
}
```

- `qrCodeUrl` (and alias `qrImageUrl`): Midtrans `actions` entry `generate-qr-code` (PNG). **Required for a successful create.** If Midtrans omits it, Cloud returns `502 PAYMENT_PROVIDER_ERROR`.
- `qrCodeData` (and alias `qrString`): Midtrans `qr_string` when present. May be `null`; do not assume an EMV payload.
- Show the QR by loading `qrCodeUrl` in an image tag, or by rendering `qrCodeData` if it is non-null.
- Expiry is 10 minutes (`PAYMENT_EXPIRY_MINUTES`).

If the previous charge failed or timed out before a QR URL was stored, Cloud probes Midtrans for the old `orderId`, then may issue a new Midtrans `orderId` on the same payment row.

### `GET /payments/{paymentId}`

Poll every 2–3 s while the QR is on screen. Same `Authorization`. Cloud only returns a payment that
belongs to **this photobox** (`404 NOT_FOUND` otherwise). Body is the same `PaymentView` as create
(status/amount/`expiresAt`/`paidAt` plus QR fields). `status` is one of:

| `status` | Booth does |
| --- | --- |
| `pending` | Keep showing the QR |
| `paid` | Start the session |
| `expired` / `cancelled` / `failed` | Back to package selection (or offer a voucher) |
| `refunded` | Only seen later, in reports |

Authoritative state is the Cloud database. While `pending`, Cloud also re-queries Midtrans at most
every 5 seconds so a lost webhook does not leave the guest waiting. `PAID` never regresses to
`pending`. The booth cannot set status; there is no “mark paid” API.

Midtrans HTTP notifications go to `POST /api/midtrans/notification` (`PUBLIC_BASE_URL` + that path,
sent as `X-Append-Notification` on charge). The signature is SHA512 of `order_id + status_code +
gross_amount + Signature Secret Key`. New payments require a Signature Secret; Cloud does not use
the Server Key as the webhook HMAC secret for those charges. Payments created before this rule
(`midtransLegacyServerKeyHmac`) may still verify with the historical Server Key. During Signature
Secret rotation, Cloud also accepts the previous secret until its expiry. Cloud then re-fetches
GET `/v2/{order_id}/status` with the Server Key before updating the payment. Unknown order ids and
invalid signatures both return `200 { ignored: true }` and do not change payment state.

### `POST /payments/{paymentId}/cancel`

The guest pressed "back" or the screen timed out. Returns the final payment. **If it comes back `paid`**
(the guest paid at the last second), start the session anyway.

### Errors

| HTTP | `code` | Booth does |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | Unknown or missing device token → activation screen |
| 401 | `DEVICE_UNBOUND` | Token valid, no license assigned → activation / wait for admin |
| 400 | `BAD_REQUEST` | Invalid body (amount, reference, …) |
| 409 | `BAD_REQUEST` | Same `reference` reused with different amount/details |
| 503 | `PAYMENT_NOT_CONFIGURED` | Owner has not entered a Midtrans key yet: offer vouchers only |
| 502 | `PAYMENT_PROVIDER_ERROR` | Midtrans refused, timed out, or returned no QR URL: "Try again", same `reference` (Cloud will not double-charge; it probes Midtrans first) |
| 429 | `RATE_LIMITED` | Too many requests; wait for `Retry-After` then retry |
| 404 | `NOT_FOUND` | Payment id is not from this booth |

Payments need the booth to be online; the offline lease covers vouchers only.

## `GET /pricing`

Authenticated with the device Bearer token. Organization and photobox come from the token.

`200` →

```json
{
  "capturePrice": 10000,
  "printPrice": 5000,
  "currency": "IDR",
  "version": 1,
  "updatedAt": "2026-12-26T10:00:00.000Z"
}
```

| HTTP | `code` | Meaning |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` / `DEVICE_UNBOUND` | Same as payments |
| 404 | `PRICING_NOT_CONFIGURED` | This photobox has no Cloud pricing yet |
| 429 | `RATE_LIMITED` | Wait for `Retry-After` |

## Guest photo upload (private digital delivery)

After payment (or for voucher sessions), the booth creates a **guest session**, uploads
original/framed photos to a **presigned private URL**, then asks Cloud to verify each object
before the session can be marked complete. Image bytes never enter PostgreSQL. Cloud generates
opaque object keys; the booth never supplies storage keys or credentials.

Auth matches payments: `Authorization: Bearer <deviceToken>`, bound license required
(`401 DEVICE_UNBOUND` / `UNAUTHORIZED`). Expired or disabled licenses still allow uploads.
Organization and photobox always come from the authenticated device — never from the body.

Rate limit bucket: `device-upload` (60/min per device+IP). Exceeded → `429 RATE_LIMITED` with
`Retry-After`.

Types: `packages/contracts/src/index.ts` (`createGuestSessionRequestSchema`,
`authorizeGuestUploadRequestSchema`, …).

### `POST /guest-sessions`

Create or retrieve a guest session. Idempotent on `boothSessionId` for this photobox.

```json
{ "boothSessionId": "sess-7f3a91c2", "customerEmail": "guest@example.com", "paymentId": "be639694-…" }
```

| Field | Required | Rules |
| --- | --- | --- |
| `boothSessionId` | yes | 8–64 chars, `[A-Za-z0-9._:-]+` |
| `customerEmail` | no | Valid email, max 320 |
| `paymentId` | no | UUID of a payment belonging to **this** photobox |

`200` response (`GuestSessionView`):

```json
{
  "sessionId": "…",
  "boothSessionId": "sess-7f3a91c2",
  "status": "OPEN",
  "deliveryStatus": "PENDING",
  "paymentId": null,
  "customerEmail": "guest@example.com",
  "expiresAt": "2026-12-26T06:00:00.000Z",
  "completedAt": null,
  "createdAt": "2026-12-24T06:00:00.000Z",
  "photos": [],
  "pendingUploads": 0
}
```

Retention default is **48 hours** (`expiresAt`). Cleanup of expired objects is a later phase.

### `GET /guest-sessions/{sessionId}`

Upload status for a session owned by this photobox (`404 NOT_FOUND` otherwise). Same
`GuestSessionView` body.

### `POST /guest-sessions/{sessionId}/payment`

Attach a payment after create:

```json
{ "paymentId": "be639694-…" }
```

Cross-photobox / cross-org payments → `404 NOT_FOUND`.

### `POST /guest-sessions/{sessionId}/uploads`

Authorize one photo PUT. Cloud returns a temporary upload URL; the booth PUTs bytes directly to
storage with the required headers, then calls complete.

```json
{
  "boothSessionId": "sess-7f3a91c2",
  "kind": "ORIGINAL",
  "sequence": 1,
  "contentType": "image/jpeg",
  "byteSize": 184320,
  "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}
```

| Field | Required | Rules |
| --- | --- | --- |
| `boothSessionId` | yes | Must match the session |
| `kind` | yes | `ORIGINAL` \| `FRAMED` |
| `sequence` | yes | Integer 1–100; unique per `(kind, sequence)` once verified |
| `contentType` | yes | `image/jpeg` \| `image/png` \| `image/webp` |
| `byteSize` | yes | 1…configured max (default 25 MiB, hard max 50 MiB) |
| `sha256` | yes | 64 lowercase hex chars of the file the booth will PUT |

`201` response:

```json
{
  "uploadId": "…",
  "uploadUrl": "https://…presigned…",
  "requiredHeaders": { "content-type": "image/jpeg" },
  "expiresAt": "2026-12-24T06:15:00.000Z",
  "kind": "ORIGINAL",
  "sequence": 1,
  "contentType": "image/jpeg",
  "byteSize": 184320,
  "sha256": "aaaa…"
}
```

- Object key is **not** returned. Do not log `uploadUrl`.
- PUT must send `requiredHeaders` exactly (at least `Content-Type`).
- Re-requesting the same slot with the same metadata before expiry reuses the authorization.
- Different metadata for the same open slot retires the previous authorization and deletes any
  incomplete object at the old key.
- Already-verified `(kind, sequence)` → `409 BAD_REQUEST`.
- Closed/expired/cancelled session → `409 SESSION_CLOSED`.

### Booth upload step

`PUT {uploadUrl}` with body = file bytes and `Content-Type` from `requiredHeaders`.
On network failure, retry the PUT while the authorization is unexpired, or call authorize again.

### `POST /guest-sessions/{sessionId}/uploads/{uploadId}/complete`

Finalize after a successful PUT. Body optional:

```json
{ "boothSessionId": "sess-7f3a91c2" }
```

Cloud then:

1. Loads the upload authorization (must belong to this session + photobox).
2. Rejects if authorization expired (`410 UPLOAD_EXPIRED`) or session closed.
3. `HEAD`s the private object — must exist; size must match; content-type must match when present.
4. Streams the object and computes **SHA-256** server-side (storage providers are not trusted for
   app-level checksums). Must equal the authorized `sha256`.
5. Creates a `SessionPhoto` metadata row only after verification succeeds.

Idempotency: repeating complete for the same `uploadId` after success returns the existing photo.
Replay with a substituted object / wrong size / wrong checksum → `422 UPLOAD_VERIFICATION_FAILED`
and **no** `SessionPhoto` row. Failed verification marks the authorization `FAILED` and deletes the
incomplete object when safe. Verified objects are never deleted on retry.

### `POST /guest-sessions/{sessionId}/complete`

Mark the session `COMPLETED` only when required verified photos exist and no non-expired
`AUTHORIZED` uploads are pending.

```json
{
  "required": [
    { "kind": "ORIGINAL", "sequence": 1 },
    { "kind": "FRAMED", "sequence": 1 }
  ]
}
```

| Field | Required | Rules |
| --- | --- | --- |
| `required` | no | Explicit list of verified `(kind, sequence)`. When omitted, Cloud requires **≥1 ORIGINAL**. Do not assume a fixed one-original + one-framed pair. |

Pending uploads or missing required photos → `409 SESSION_INCOMPLETE`. Empty body `{}` is allowed.

### Errors (guest photos)

| HTTP | `code` | Booth does |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` / `DEVICE_UNBOUND` | Same as payments |
| 400 | `BAD_REQUEST` | Invalid body, content type, size, boothSessionId mismatch, sequence conflict |
| 404 | `NOT_FOUND` | Session / upload / payment not from this booth |
| 409 | `SESSION_CLOSED` | Session completed, cancelled, or expired |
| 409 | `SESSION_INCOMPLETE` | Complete called with pending uploads or missing required photos |
| 410 | `UPLOAD_EXPIRED` | Authorization window elapsed; re-authorize and re-PUT |
| 422 | `UPLOAD_VERIFICATION_FAILED` | Missing object, size/type/checksum mismatch; do not invent success |
| 503 | `STORAGE_UNAVAILABLE` | Storage misconfigured or unreachable; retry later |
| 429 | `RATE_LIMITED` | Wait for `Retry-After` |

On successful `POST /guest-sessions/{sessionId}/complete`, Cloud may include `galleryUrl`
(HTTPS customer gallery link, or `http://localhost` in local deployments). The booth must
persist that URL for the QR code and must never invent a gallery URL. Email delivery of the
same link is best-effort on Cloud (Resend/outbox) and must not block printing or uploads.
Customers open `GET /d/{token}` (no login); `/api/d/{token}/photos/{photoId}` issues a short-lived
signed download redirect. Booth does not call those public routes.

## Vouchers

Cloud is the source of truth. Each voucher belongs to **one** photobox. Organization and photobox come from the device token; do not send `organizationId` or `photoboxId`. A bound license is required (`401 DEVICE_UNBOUND` otherwise).

Print events stay on `POST /logs`. Redeeming a voucher is not a print.

### `GET /vouchers`

Assigned inventory for this booth. Query: `cursor`, `limit` (max 200).

```json
{
  "serverTime": "2026-12-26T09:00:00.000Z",
  "vouchers": [
    {
      "id": "uuid",
      "code": "ABC234",
      "status": "UNUSED",
      "expiresAt": "2026-12-31T16:59:59.000Z",
      "updatedAt": "2026-12-26T09:00:00.000Z",
      "version": 1,
      "photoboxId": "uuid",
      "batchId": null
    }
  ],
  "nextCursor": null
}
```

### `GET /vouchers/changes`

Incremental inventory. First sync can use `GET /vouchers`; later polls send the last `nextCursor`.

```json
{
  "serverTime": "2026-12-26T09:00:00.000Z",
  "changes": [
    { "kind": "UPSERT", "voucherId": "uuid", "voucher": { "id": "uuid", "code": "ABC234", "status": "UNUSED", "expiresAt": "2026-12-31T16:59:59.000Z", "updatedAt": "2026-12-26T09:00:00.000Z", "version": 1, "photoboxId": "uuid", "batchId": null } },
    { "kind": "REMOVE", "voucherId": "uuid", "voucher": null }
  ],
  "nextCursor": null
}
```

### `POST /vouchers/redemptions`

```json
{
  "eventId": "booth-generated-uuid",
  "code": "ABC234",
  "redeemedAt": "2026-12-26T09:00:00.000Z",
  "guestSessionId": "booth-session-id",
  "source": "OFFLINE"
}
```

`eventId` is stable and idempotent. `source` defaults to `ONLINE`. Offline events stay distinct until Cloud confirms or records a conflict.

`201` →

```json
{
  "eventId": "booth-generated-uuid",
  "voucherId": "uuid",
  "status": "CONFIRMED",
  "source": "OFFLINE",
  "redeemedAt": "2026-12-26T09:00:00.000Z",
  "confirmedAt": "2026-12-26T09:00:01.000Z",
  "conflictReason": null
}
```

### `GET /vouchers/redemptions/{eventId}`

Returns the stored synchronization result for this booth.

| HTTP | `code` | Meaning |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` / `DEVICE_UNBOUND` | Same as payments |
| 404 | `VOUCHER_NOT_FOUND` / `NOT_FOUND` | Unknown code or event |
| 409 | `VOUCHER_WRONG_PHOTOBOX` | Code belongs to another booth |
| 409 | `VOUCHER_EXPIRED` / `VOUCHER_DISABLED` | Cannot redeem |
| 409 | `VOUCHER_CONFLICT` | Another event already redeemed it |
| 429 | `RATE_LIMITED` | Wait for `Retry-After` |
