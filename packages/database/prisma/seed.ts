/**
 * Seeds the database. Safe to run again: existing users and businesses are left alone.
 *
 * Always (when SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are set): the first Snap2Snap platform admin.
 *
 * With SEED_DEMO=true, DEMO data to try the dashboard with (never on a production database):
 *   staff@demo.test    platform admin (Snap2Snap team)
 *   owner@demo.test    owner of "Demo Foto Studio"  (3 photoboxes, guests pay into its own Midtrans account)
 *   crew@demo.test     operator at "Demo Foto Studio"
 *   owner2@demo.test   owner of "Demo Event Booth"  (2 photoboxes, guests pay into the central account)
 *   newowner@demo.test signed up, no business yet (sees onboarding)
 * Every demo photobox gets 30 days of made-up payments, sessions, prints (with frames) and failures,
 * plus 24 hours of health samples, so every page has something to show.
 * All demo accounts use SEED_DEMO_PASSWORD (default "demo-password-123").
 *
 * Run with `pnpm db:seed` from the repo root.
 */
import { randomUUID } from "node:crypto";
import { generateLicenseKey, hashLicenseKey, hashPassword, licenseKeyHint, randomToken, sha256 } from "@memori-abadi/security";
import "../load-env";
import { getPrisma, type Prisma } from "../src/index";
import { assertDemoSeedAllowed } from "../src/seed-guards";

const db = getPrisma();
const DAY = 86400_000;
const MIN = 60_000;

/** Small deterministic PRNG so every seed run produces the same-looking demo data. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function ensureUser(email: string, name: string, password: string, isPlatformAdmin: boolean): Promise<{ id: string; created: boolean }> {
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    console.log(`  user   ${email}  (already exists)`);
    return { id: existing.id, created: false };
  }
  const user = await db.user.create({ data: { email, name, isPlatformAdmin, passwordHash: await hashPassword(password) } });
  console.log(`  user   ${email}  created${isPlatformAdmin ? " (platform admin)" : ""}`);
  return { id: user.id, created: true };
}

type DemoBox = {
  name: string;
  location: string;
  lifetime: boolean;
  /** Busy-ness: average paid sessions per day. */
  perDay: number;
  state: "healthy" | "paper-low" | "offline" | "printer-error";
};

type DemoTenant = {
  name: string;
  slug: string;
  phone: string;
  paymentMode: "OWN" | "CENTRAL";
  owner: { email: string; name: string };
  crew?: { email: string; name: string };
  price: number;
  boxes: DemoBox[];
  frames: string[];
  request?: { photoboxName: string; note: string };
};

const TENANTS: DemoTenant[] = [
  {
    name: "Demo Foto Studio",
    slug: "demo-foto-studio",
    phone: "0812-0000-0001",
    paymentMode: "OWN",
    owner: { email: "owner@demo.test", name: "Dewi (demo)" },
    crew: { email: "crew@demo.test", name: "Raka (demo crew)" },
    price: 35000,
    boxes: [
      { name: "Demo Booth Grand Mall", location: "Demo Grand Mall, L2 atrium", lifetime: true, perDay: 38, state: "healthy" },
      { name: "Demo Booth Kota Tua", location: "Demo Kota Tua, near the museum", lifetime: false, perDay: 24, state: "paper-low" },
      { name: "Demo Booth Campus", location: "Demo University, student center", lifetime: false, perDay: 12, state: "offline" },
    ],
    frames: ["Classic Strip", "Polaroid Duo", "Kawaii Pastel", "Neon Party", "Grid 2x2", "Retro Film"],
    request: { photoboxName: "Demo Booth Airport", note: "Lifetime please, opening next month (demo request)" },
  },
  {
    name: "Demo Event Booth",
    slug: "demo-event-booth",
    phone: "0812-0000-0002",
    paymentMode: "CENTRAL",
    owner: { email: "owner2@demo.test", name: "Budi (demo)" },
    price: 50000,
    boxes: [
      { name: "Demo Wedding Booth", location: "Demo Ballroom, Jakarta", lifetime: true, perDay: 20, state: "healthy" },
      { name: "Demo Pop-up Booth", location: "Demo Car Free Day", lifetime: false, perDay: 15, state: "printer-error" },
    ],
    frames: ["Wedding Floral", "Gold Elegance", "Classic Strip", "Grid 2x2"],
  },
];

function healthFor(box: DemoBox, paper: number): Prisma.InputJsonValue {
  return {
    agentConnected: true,
    agentVersion: "1.4.0",
    camera: { state: "connected", model: "Canon EOS 1500D" },
    printer: {
      state: box.state === "printer-error" ? "error" : "connected",
      model: "DNP DS-RX1HS",
      mediaRemaining: paper,
      mediaFormat: "4x6",
      jobsQueued: 0,
      ...(box.state === "printer-error" ? { errorMessage: "Paper jam (demo)" } : {}),
    },
    disk: { freeBytes: 84 * 1024 ** 3, totalBytes: 240 * 1024 ** 3 },
    memory: { usedBytes: 5.1 * 1024 ** 3, totalBytes: 16 * 1024 ** 3 },
    cpuPercent: 18,
    activity: "idle",
    uptimeSeconds: 6 * 3600,
  };
}

async function seedTenant(t: DemoTenant, password: string, seed: number): Promise<void> {
  if (await db.organization.findUnique({ where: { slug: t.slug } })) {
    console.log(`  tenant ${t.name}  (already exists)`);
    return;
  }
  const rand = rng(seed);
  const owner = await ensureUser(t.owner.email, t.owner.name, password, false);
  const org = await db.organization.create({
    data: {
      name: t.name,
      slug: t.slug,
      contactPhone: t.phone,
      paymentMode: t.paymentMode,
      members: { create: [{ userId: owner.id, role: "OWNER" }] },
    },
  });
  if (t.crew) {
    const crew = await ensureUser(t.crew.email, t.crew.name, password, false);
    await db.organizationMember.create({ data: { userId: crew.id, organizationId: org.id, role: "OPERATOR" } });
  }
  if (t.request) {
    await db.licenseRequest.create({
      data: { organizationId: org.id, requestedById: owner.id, requestedBy: t.owner.email, photoboxName: t.request.photoboxName, note: t.request.note },
    });
  }

  const now = Date.now();
  const keys: string[] = [];
  for (const [i, box] of t.boxes.entries()) {
    const key = generateLicenseKey();
    keys.push(`${key}  ${box.name}`);
    const license = await db.license.create({
      data: {
        organizationId: org.id,
        label: box.name,
        keyHash: hashLicenseKey(key)!,
        keyHint: licenseKeyHint(key),
        type: box.lifetime ? "LIFETIME" : "EXPIRING",
        expiresAt: box.lifetime ? null : new Date(now + (i === 1 ? 20 : 90) * DAY),
      },
    });
    const paper = box.state === "paper-low" ? 14 : 180 + Math.floor(rand() * 150);
    const lastSeen = box.state === "offline" ? new Date(now - 47 * MIN) : new Date(now - 20_000);
    const photobox = await db.photobox.create({
      data: {
        organizationId: org.id,
        licenseId: license.id,
        name: box.name,
        location: box.location,
        hardwareId: `demo-${sha256(box.name).slice(0, 24)}`,
        tokenHash: sha256(randomToken()), // nobody holds this token: demo boxes cannot call the API
        appVersion: "0.9.2",
        os: "Windows 11 Pro",
        activatedAt: new Date(now - 32 * DAY),
        lastSeenAt: lastSeen,
        lastHealth: healthFor(box, paper),
        connectionState: box.state === "offline" ? "OFFLINE" : "ONLINE",
        connectionChangedAt: box.state === "offline" ? new Date(now - 44 * MIN) : new Date(now - 6 * 3600_000),
      },
    });

    // 30 days of sessions → payments, captures, prints (with frames) and a few failures.
    const payments: Prisma.PaymentCreateManyInput[] = [];
    const logs: Prisma.DeviceLogCreateManyInput[] = [];
    const weights = t.frames.map((_, k) => 1 / (k + 1.2));
    const wsum = weights.reduce((a, b) => a + b, 0);
    const pickFrame = () => {
      let r = rand() * wsum;
      for (const [k, w] of weights.entries()) if ((r -= w) <= 0) return t.frames[k]!;
      return t.frames[0]!;
    };
    let n = 0;
    for (let d = 30; d >= 0; d--) {
      const dayStart = now - d * DAY;
      const weekend = new Date(dayStart).getUTCDay() % 6 === 0;
      const sessions = Math.round(box.perDay * (weekend ? 1.5 : 1) * (0.6 + rand() * 0.8) * (d === 0 ? 0.5 : 1));
      for (let s = 0; s < sessions; s++) {
        // Between 10:00 and 21:30 WIB (03:00–14:30 UTC) of that day.
        const base = new Date(dayStart);
        base.setUTCHours(3, 0, 0, 0);
        const at = new Date(base.getTime() + rand() * 11.5 * 3600_000);
        if (at.getTime() > now - 2 * MIN) continue;
        if (box.state === "offline" && at.getTime() > lastSeen.getTime()) continue;
        n++;
        const ref = `demo-${n}`;
        const sessionId = `${photobox.id.slice(0, 8)}-${n}`;
        const frame = pickFrame();
        const paid = rand() > 0.12;
        payments.push({
          organizationId: org.id,
          photoboxId: photobox.id,
          orderId: `DEMO-${photobox.id.slice(0, 8)}-${n}`,
          clientReference: ref,
          requestFingerprint: `demo|${t.price}|${frame}`,
          sessionId,
          frameName: frame,
          description: `Demo session · ${frame}`,
          amount: t.price,
          mode: t.paymentMode,
          environment: "SANDBOX",
          status: paid ? "PAID" : rand() > 0.3 ? "EXPIRED" : "CANCELLED",
          issuer: paid ? ["gopay", "ovo", "dana", "shopeepay", "bca"][Math.floor(rand() * 5)]! : null,
          acquirer: paid ? "gopay" : null,
          paidAt: paid ? new Date(at.getTime() + 40_000) : null,
          createdAt: at,
        });
        if (!paid) continue;
        const t0 = at.getTime() + 60_000;
        const log = (offset: number, level: "INFO" | "WARN" | "ERROR", event: string, message: string, extra: Partial<Prisma.DeviceLogCreateManyInput> = {}) =>
          logs.push({
            organizationId: org.id,
            photoboxId: photobox.id,
            clientId: randomUUID(),
            level,
            source: "demo-seed",
            event,
            message,
            sessionId,
            at: new Date(t0 + offset),
            ...extra,
          });
        log(0, "INFO", "session.started", "Session started", { frameName: frame });
        const shots = 4;
        for (let k = 0; k < shots; k++) {
          if (rand() < 0.015) log(5_000 + k * 6_000, "WARN", "capture.failed", "Camera did not focus (demo)", { code: "CAMERA_FOCUS" });
          log(6_000 + k * 6_000, "INFO", "capture.succeeded", "Photo taken");
        }
        const qty = rand() > 0.7 ? 2 : 1;
        if (rand() < 0.02 || (box.state === "printer-error" && d === 0 && s === sessions - 1)) {
          log(40_000, "ERROR", "print.failed", "Printer reported an error (demo)", { code: "PRINTER_JAM", frameName: frame, quantity: qty });
        } else {
          log(45_000, "INFO", "print.succeeded", `Printed ${qty} sheet${qty > 1 ? "s" : ""}`, { frameName: frame, quantity: qty });
        }
        log(60_000, "INFO", "session.completed", "Session completed", { frameName: frame });
      }
    }
    await db.payment.createMany({ data: payments });
    await db.deviceLog.createMany({ data: logs });

    // 24 hours of health samples every 5 minutes (paper going down).
    const samples: Prisma.HealthSampleCreateManyInput[] = [];
    const end = box.state === "offline" ? lastSeen.getTime() : now;
    for (let at = now - DAY; at <= end; at += 5 * MIN) {
      const left = Math.max(0, paper + Math.round(((end - at) / DAY) * box.perDay * 1.3));
      samples.push({
        photoboxId: photobox.id,
        recordedAt: new Date(at),
        cameraState: "connected",
        printerState: box.state === "printer-error" && end - at < 25 * MIN ? "error" : "connected",
        mediaRemaining: left,
        diskFreeBytes: BigInt(84 * 1024 ** 3),
        cpuPercent: 10 + rand() * 25,
        memoryUsedPct: 28 + rand() * 12,
        appVersion: "0.9.2",
      });
    }
    await db.healthSample.createMany({ data: samples });

    const notes: Prisma.NotificationCreateManyInput[] = [];
    const note = (minutesAgo: number, severity: "INFO" | "WARNING" | "CRITICAL", type: string, title: string, body: string) =>
      notes.push({ organizationId: org.id, photoboxId: photobox.id, severity, type, title, body, createdAt: new Date(now - minutesAgo * MIN), lastOccurredAt: new Date(now - minutesAgo * MIN) });
    if (box.state === "offline") note(44, "CRITICAL", "photobox.offline", `${box.name} is offline`, "No check-in for 3 minutes (demo).");
    if (box.state === "paper-low") note(35, "WARNING", "printer.paper-low", `${box.name}: paper low`, `${paper} prints left (demo).`);
    if (box.state === "printer-error") note(20, "CRITICAL", "printer.problem", `${box.name}: printer error`, "Paper jam (demo).");
    note(60 * 26, "INFO", "photobox.online", `${box.name} is back online`, "Checked in again after 12 minutes (demo).");
    await db.notification.createMany({ data: notes });
    console.log(`         photobox ${box.name}: ${payments.length} payments, ${logs.length} log entries, ${samples.length} health samples`);
  }
  console.log(`  tenant ${t.name} (/t/${t.slug}) created, owner ${t.owner.email}`);
  for (const k of keys) console.log(`         license ${k}  (already bound to a demo photobox)`);
}

async function main() {
  console.log("Seeding:");
  assertDemoSeedAllowed();
  const email = process.env["SEED_ADMIN_EMAIL"]?.trim().toLowerCase();
  const password = process.env["SEED_ADMIN_PASSWORD"];
  if (email && password) {
    const existingAdmin = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (!existingAdmin && password.length < 10) {
      throw new Error("SEED_ADMIN_PASSWORD must be at least 10 characters");
    }
    const admin = await ensureUser(email, "Snap2Snap admin", password, true);
    if (!admin.created) await db.user.update({ where: { email }, data: { isPlatformAdmin: true } });
  } else {
    console.log("  (no SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD: skipping the first platform admin)");
  }

  if (process.env["SEED_DEMO"] === "true") {
    const demoPassword = process.env["SEED_DEMO_PASSWORD"] || "demo-password-123";
    if (demoPassword.length < 10) throw new Error("SEED_DEMO_PASSWORD must be at least 10 characters");
    await ensureUser("staff@demo.test", "Snap2Snap staff (demo)", demoPassword, true);
    await ensureUser("newowner@demo.test", "New owner (demo)", demoPassword, false);
    for (const [i, t] of TENANTS.entries()) await seedTenant(t, demoPassword, 1000 + i);
    console.log(`Demo accounts sign in with ${process.env["SEED_DEMO_PASSWORD"] ? "SEED_DEMO_PASSWORD" : `"${demoPassword}"`}.`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
