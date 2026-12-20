/**
 * Pure health rules: compare the previous and the new heartbeat health of a booth and decide which
 * notifications to raise. No I/O here, so it is unit-tested (rules.test.ts) and safe to import anywhere.
 */
import type { DeviceHealth } from "@memori-abadi/contracts";

export const PAPER_LOW_AT = 20; // prints left
export const DISK_LOW_BYTES = 5 * 1024 ** 3; // 5 GB
/** Store a health sample at most this often, unless camera/printer state changed. */
export const SAMPLE_EVERY_MS = 5 * 60_000;

export type SeverityLevel = "INFO" | "WARNING" | "CRITICAL";

export type NotificationDraft = {
  type: string;
  severity: SeverityLevel;
  title: string;
  body: string | null;
};

type HardwareState = NonNullable<DeviceHealth["camera"]>["state"];

const PROBLEM_STATES: ReadonlySet<HardwareState> = new Set(["disconnected", "error"]);

function hardwareChange(
  part: "camera" | "printer",
  label: string,
  boothName: string,
  prev: DeviceHealth["camera"] | undefined,
  next: DeviceHealth["camera"] | undefined,
): NotificationDraft | null {
  if (!next) return null; // not reported this time: no information, no change
  const wasProblem = prev ? PROBLEM_STATES.has(prev.state) : false;
  const isProblem = PROBLEM_STATES.has(next.state);

  if (isProblem && (!wasProblem || prev?.state !== next.state)) {
    const what = next.state === "error" ? "error" : "disconnected";
    return {
      type: `${part}.problem`,
      severity: "CRITICAL",
      title: `${boothName}: ${label} ${what}`,
      body: next.errorMessage ?? (next.model ? `${next.model} is ${what}.` : null),
    };
  }
  if (wasProblem && next.state === "connected") {
    return {
      type: `${part}.recovered`,
      severity: "INFO",
      title: `${boothName}: ${label} is working again`,
      body: next.model ?? null,
    };
  }
  return null;
}

export function evaluateHealth(boothName: string, prev: DeviceHealth | null, next: DeviceHealth): NotificationDraft[] {
  const out: NotificationDraft[] = [];

  if (next.agentConnected === false && prev?.agentConnected !== false) {
    out.push({
      type: "agent.problem",
      severity: "CRITICAL",
      title: `${boothName}: hardware agent disconnected`,
      body: next.agentVersion ? `Hardware agent ${next.agentVersion} is not connected.` : "The desktop app cannot talk to the camera/printer agent.",
    });
  } else if (next.agentConnected === true && prev?.agentConnected === false) {
    out.push({
      type: "agent.recovered",
      severity: "INFO",
      title: `${boothName}: hardware agent is working again`,
      body: next.agentVersion ?? null,
    });
  }

  const camera = hardwareChange("camera", "camera", boothName, prev?.camera, next.camera);
  if (camera) out.push(camera);
  const printer = hardwareChange("printer", "printer", boothName, prev?.printer, next.printer);
  if (printer) out.push(printer);

  const prevPaper = prev?.printer?.mediaRemaining ?? null;
  const paper = next.printer?.mediaRemaining ?? null;
  if (paper !== null) {
    if (paper === 0 && (prevPaper === null || prevPaper > 0)) {
      out.push({
        type: "printer.paper-out",
        severity: "CRITICAL",
        title: `${boothName}: printer is out of paper`,
        body: "Load new media so guests can print.",
      });
    } else if (paper > 0 && paper <= PAPER_LOW_AT && (prevPaper === null || prevPaper > PAPER_LOW_AT)) {
      out.push({
        type: "printer.paper-low",
        severity: "WARNING",
        title: `${boothName}: printer paper low`,
        body: `${paper} prints left.`,
      });
    }
  }

  const prevDisk = prev?.disk?.freeBytes ?? null;
  const disk = next.disk?.freeBytes ?? null;
  if (disk !== null && disk < DISK_LOW_BYTES && (prevDisk === null || prevDisk >= DISK_LOW_BYTES)) {
    out.push({
      type: "disk.low",
      severity: "WARNING",
      title: `${boothName}: disk space low`,
      body: `${(disk / 1024 ** 3).toFixed(1)} GB free. Old sessions may need to be cleared.`,
    });
  }

  return out;
}

/** Whether this heartbeat should be stored as a history sample. */
export function shouldSample(lastSample: { recordedAt: Date; cameraState: string | null; printerState: string | null } | null, next: DeviceHealth | undefined, now: Date): boolean {
  if (!lastSample) return true;
  if (now.getTime() - lastSample.recordedAt.getTime() >= SAMPLE_EVERY_MS) return true;
  if (next?.camera && next.camera.state !== lastSample.cameraState) return true;
  if (next?.printer && next.printer.state !== lastSample.printerState) return true;
  return false;
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 48) return rest ? `${hours} h ${rest} min` : `${hours} h`;
  return `${Math.round(hours / 24)} days`;
}

export type Issue = { severity: SeverityLevel; label: string };

/** Problems visible in the latest health report (for lists and badges). */
export function currentIssues(h: DeviceHealth | null): Issue[] {
  if (!h) return [];
  const out: Issue[] = [];
  if (h.agentConnected === false) out.push({ severity: "CRITICAL", label: "Hardware agent disconnected" });
  if (h.camera && PROBLEM_STATES.has(h.camera.state)) out.push({ severity: "CRITICAL", label: `Camera ${h.camera.state}` });
  if (h.printer && PROBLEM_STATES.has(h.printer.state)) out.push({ severity: "CRITICAL", label: `Printer ${h.printer.state}` });
  const paper = h.printer?.mediaRemaining;
  if (paper === 0) out.push({ severity: "CRITICAL", label: "Out of paper" });
  else if (paper != null && paper <= PAPER_LOW_AT) out.push({ severity: "WARNING", label: "Paper low" });
  if (h.disk && h.disk.freeBytes < DISK_LOW_BYTES) out.push({ severity: "WARNING", label: "Disk low" });
  return out;
}
