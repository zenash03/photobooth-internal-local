/**
 * Installers of the Photobox desktop app (repo photobooth-ps), newest first.
 *
 * PLACEHOLDER DATA: where the files will be stored is not decided yet. Until an entry has a `url`, its button is off
 * and the page says the installer is not available. To go live, either:
 *  - put the real versions here with their https links, or
 *  - make `listReleases()` read them from storage or a database (the page only uses that function).
 * If the links must stay private, let `url` point to a route on this site that checks the session first.
 */

export type DesktopRelease = {
  version: string;
  /** Day it came out, "2026-12-24". Null when not released. */
  releasedOn: string | null;
  fileName: string;
  sizeBytes: number | null;
  /** https link, or a path on this site. Null = not available yet. */
  url: string | null;
  notes: string[];
  /** Made-up entry that only shows how the page will look. */
  example?: boolean;
};

const fileName = (version: string) => `ArusPhoto-Windows-${version}-Setup.exe`;

const RELEASES: DesktopRelease[] = [
  {
    version: "0.3.0",
    releasedOn: null,
    fileName: fileName("0.3.0"),
    sizeBytes: null,
    url: null,
    notes: [
      "Guests can leave their email for a soft copy while the print is running.",
      "Bigger keys on the on-screen keyboard.",
      "Frames from this website appear in the booth, grouped by category.",
    ],
  },
  { version: "0.2.0", releasedOn: null, fileName: fileName("0.2.0"), sizeBytes: null, url: null, notes: ["What changed in this version goes here."], example: true },
  { version: "0.1.0", releasedOn: null, fileName: fileName("0.1.0"), sizeBytes: null, url: null, notes: ["What changed in this version goes here."], example: true },
];

export async function listReleases(): Promise<DesktopRelease[]> {
  return RELEASES;
}

/** The link to use, or null when there is none or it is not https / a path on this site. */
export function downloadHref(release: Pick<DesktopRelease, "url">): string | null {
  const url = release.url?.trim();
  if (!url) return null;
  if (/^\/(?![/\\])/.test(url)) return url;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.max(1, Math.round(mb))} MB`;
}
